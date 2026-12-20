import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { UserApiKeys } from './types';

export const KEYS_COOKIE_NAME = 'hunter_api_keys';

function getAesKey(): Buffer {
  const secret =
    process.env.AUTH_SECRET ||
    'hunter-osint-session-secret-configure-AUTH_SECRET-in-vercel';
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptKeys(keys: UserApiKeys): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAesKey(), iv);
  const json = JSON.stringify(keys);
  const encrypted = Buffer.concat([cipher.update(json, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptKeys(token: string | undefined): UserApiKeys {
  if (!token) return {};
  try {
    const [ivB64, tagB64, dataB64] = token.split('.');
    if (!ivB64 || !tagB64 || !dataB64) return {};
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      getAesKey(),
      Buffer.from(ivB64, 'base64url')
    );
    decipher.setAuthTag(Buffer.from(tagB64, 'base64url'));
    const dec = Buffer.concat([
      decipher.update(Buffer.from(dataB64, 'base64url')),
      decipher.final(),
    ]);
    return JSON.parse(dec.toString('utf8')) as UserApiKeys;
  } catch {
    return {};
  }
}

function getRedisConfig(): { url: string; token: string } | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token) return { url, token };
  return null;
}

export async function getCloudKeys(userId: string): Promise<{
  keys: UserApiKeys;
  storageMode: 'upstash' | 'encrypted-cookie';
}> {
  const redis = getRedisConfig();
  if (redis) {
    try {
      const url = `${redis.url}/get/hunter_keys_${encodeURIComponent(userId)}`;
      const res = await fetch(url, {
        headers: {
          Authorization: `Bearer ${redis.token}`,
        },
      });
      if (res.ok) {
        const json = (await res.json()) as { result?: string | null };
        if (json.result) {
          return { keys: decryptKeys(json.result), storageMode: 'upstash' };
        }
        return { keys: {}, storageMode: 'upstash' };
      }
    } catch {
      // Fallback to encrypted cookie
    }
  }

  const cookieStore = await cookies();
  const token = cookieStore.get(KEYS_COOKIE_NAME)?.value;
  return { keys: decryptKeys(token), storageMode: 'encrypted-cookie' };
}

export async function saveCloudKeys(
  userId: string,
  keys: UserApiKeys
): Promise<'upstash' | 'encrypted-cookie'> {
  const encrypted = encryptKeys(keys);
  const redis = getRedisConfig();
  if (redis) {
    try {
      const url = `${redis.url}/set/hunter_keys_${encodeURIComponent(userId)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redis.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(encrypted),
      });
      if (res.ok) return 'upstash';
    } catch {
      // Fallback to encrypted cookie
    }
  }
  return 'encrypted-cookie';
}
