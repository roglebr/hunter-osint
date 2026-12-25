import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { deriveUserId, getAdminEmail, isAdminSession, SessionUser } from './auth';
import { UserApiKeys } from './types';

export const KEYS_COOKIE_NAME = 'hunter_api_keys';
const ADMIN_KEYS_REDIS_KEY = 'hunter_keys_admin_global';

export const API_KEY_FIELDS = [
  'transparenciaKey',
  'datajudKey',
  'hibpKey',
  'virustotalKey',
  'shodanKey',
  'serpApiKey',
  'googleSearchKey',
  'googleSearchCx',
  'abuseIpdbKey',
  'abuseChKey',
  'intelbaseKey',
] as const satisfies readonly (keyof UserApiKeys)[];

export type ApiKeyField = (typeof API_KEY_FIELDS)[number];
export type MaskedApiKeys = Partial<
  Record<ApiKeyField, { configured: boolean; masked: string | null }>
>;

function getAesKey(): Buffer {
  const secret =
    process.env.AUTH_SECRET ||
    'hunter-osint-session-secret-configure-AUTH_SECRET-in-vercel';
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptKeys(keys: UserApiKeys): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getAesKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(keys), 'utf8'),
    cipher.final(),
  ]);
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
    return cleanApiKeys(JSON.parse(dec.toString('utf8')) as UserApiKeys);
  } catch {
    return {};
  }
}

export function cleanApiKeys(input: UserApiKeys | undefined): UserApiKeys {
  const clean: UserApiKeys = {};
  for (const field of API_KEY_FIELDS) {
    const value = input?.[field];
    if (typeof value === 'string' && value.trim()) clean[field] = value.trim();
  }
  return clean;
}

/**
 * Applies an admin update without ever needing the browser to hold existing
 * raw keys: omitted/blank fields are preserved, `null` explicitly clears.
 */
export function mergeApiKeyUpdate(
  current: UserApiKeys,
  update: Partial<Record<ApiKeyField, string | null | undefined>> | undefined
): UserApiKeys {
  const next = cleanApiKeys(current);
  for (const field of API_KEY_FIELDS) {
    if (!update || !(field in update)) continue;
    const value = update[field];
    if (value === null) {
      delete next[field];
    } else if (typeof value === 'string' && value.trim()) {
      next[field] = value.trim();
    }
  }
  return next;
}

export function maskApiKeys(keys: UserApiKeys): MaskedApiKeys {
  const masked: MaskedApiKeys = {};
  for (const field of API_KEY_FIELDS) {
    const value = keys[field]?.trim();
    masked[field] = value
      ? { configured: true, masked: `••••••••${value.slice(-4)}` }
      : { configured: false, masked: null };
  }
  return masked;
}

function getRedisConfig(): { url: string; token: string } | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL
  )?.replace(/\/+$/, '');
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}

async function redisGet(key: string): Promise<string | null> {
  const redis = getRedisConfig();
  if (!redis) return null;
  const res = await fetch(redis.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${redis.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['GET', key]),
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('redis_get_failed');
  const json = (await res.json()) as { result?: string | null };
  return json.result ?? null;
}

async function redisSet(key: string, value: string): Promise<boolean> {
  const redis = getRedisConfig();
  if (!redis) return false;
  const res = await fetch(redis.url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${redis.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(['SET', key, value]),
    cache: 'no-store',
  });
  return res.ok;
}

function envApiKeys(): UserApiKeys {
  return cleanApiKeys({
    transparenciaKey: process.env.TRANSPARENCIA_API_KEY,
    datajudKey: process.env.DATAJUD_API_KEY,
    hibpKey: process.env.HIBP_API_KEY,
    virustotalKey: process.env.VIRUSTOTAL_API_KEY,
    shodanKey: process.env.SHODAN_API_KEY,
    serpApiKey: process.env.SERPAPI_API_KEY,
    googleSearchKey: process.env.GOOGLE_SEARCH_API_KEY,
    googleSearchCx: process.env.GOOGLE_SEARCH_CX,
    abuseIpdbKey: process.env.ABUSEIPDB_API_KEY,
    abuseChKey: process.env.ABUSECH_AUTH_KEY,
    intelbaseKey: process.env.INTELBASE_API_KEY,
  });
}

export interface AdminKeysResult {
  keys: UserApiKeys;
  storageMode: 'upstash' | 'encrypted-cookie' | 'env';
  /** True only when stored server-side where every user's request can read it. */
  globallyAvailable: boolean;
}

/**
 * Server-only source of truth for provider keys.
 *
 * Keys saved by the admin in Upstash (global record, with the legacy
 * per-admin record as fallback) are used for every authenticated user's
 * investigation. The encrypted-cookie fallback lives only in the admin's
 * browser, so it is read only on the admin's own requests — never from a
 * regular user's cookie. Environment keys are the final fallback.
 */
export async function getAdminApiKeys(
  session?: Pick<SessionUser, 'email'> | null
): Promise<AdminKeysResult> {
  const envKeys = envApiKeys();
  if (getRedisConfig()) {
    try {
      const globalToken = await redisGet(ADMIN_KEYS_REDIS_KEY);
      const globalKeys = decryptKeys(globalToken ?? undefined);
      if (Object.keys(globalKeys).length) {
        return {
          keys: { ...envKeys, ...globalKeys },
          storageMode: 'upstash',
          globallyAvailable: true,
        };
      }
      // Compatibility: keys the admin saved before the global record existed.
      const legacyToken = await redisGet(
        `hunter_keys_${deriveUserId(getAdminEmail())}`
      );
      const legacyKeys = decryptKeys(legacyToken ?? undefined);
      if (Object.keys(legacyKeys).length) {
        return {
          keys: { ...envKeys, ...legacyKeys },
          storageMode: 'upstash',
          globallyAvailable: true,
        };
      }
      return {
        keys: envKeys,
        storageMode: Object.keys(envKeys).length ? 'env' : 'upstash',
        globallyAvailable: true,
      };
    } catch {
      // Fall through to cookie/env without logging key material.
    }
  }

  if (isAdminSession(session)) {
    const cookieStore = await cookies();
    const cookieKeys = decryptKeys(cookieStore.get(KEYS_COOKIE_NAME)?.value);
    if (Object.keys(cookieKeys).length) {
      return {
        keys: { ...envKeys, ...cookieKeys },
        storageMode: 'encrypted-cookie',
        globallyAvailable: false,
      };
    }
  }

  return {
    keys: envKeys,
    storageMode: 'env',
    globallyAvailable: Object.keys(envKeys).length > 0,
  };
}

export async function saveAdminApiKeys(
  keys: UserApiKeys
): Promise<{ storageMode: 'upstash' | 'encrypted-cookie'; globallyAvailable: boolean }> {
  const encrypted = encryptKeys(cleanApiKeys(keys));
  if (getRedisConfig()) {
    try {
      if (await redisSet(ADMIN_KEYS_REDIS_KEY, encrypted)) {
        return { storageMode: 'upstash', globallyAvailable: true };
      }
    } catch {
      // Caller still sets the admin's encrypted cookie as backup.
    }
  }
  return { storageMode: 'encrypted-cookie', globallyAvailable: false };
}
