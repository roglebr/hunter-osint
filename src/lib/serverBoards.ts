import { InvestigationBoard } from './types';

function getRedisConfig(): { url: string; token: string } | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL
  )?.replace(/\/+$/, '');
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token) return { url, token };
  return null;
}

export async function getCloudBoards(userId: string): Promise<{
  boards: InvestigationBoard[] | null;
  storageMode: 'upstash' | 'local-only';
}> {
  const redis = getRedisConfig();
  if (!redis) {
    return { boards: null, storageMode: 'local-only' };
  }

  try {
    const res = await fetch(redis.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${redis.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(['GET', `hunter_boards_${userId}`]),
      cache: 'no-store',
    });
    if (res.ok) {
      const json = (await res.json()) as { result?: string | null };
      if (!json.result) return { boards: [], storageMode: 'upstash' };
      let parsed: unknown = JSON.parse(json.result);
      if (typeof parsed === 'string') {
        parsed = JSON.parse(parsed);
      }
      return {
        boards: Array.isArray(parsed) ? (parsed as InvestigationBoard[]) : [],
        storageMode: 'upstash',
      };
    }
  } catch {
    // Fallback
  }
  return { boards: null, storageMode: 'local-only' };
}

export async function saveCloudBoards(
  userId: string,
  boards: InvestigationBoard[]
): Promise<'upstash' | 'local-only'> {
  const redis = getRedisConfig();
  if (!redis) return 'local-only';

  try {
    const res = await fetch(redis.url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${redis.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(['SET', `hunter_boards_${userId}`, JSON.stringify(boards)]),
      cache: 'no-store',
    });
    if (res.ok) return 'upstash';
  } catch {
    // Fallback
  }
  return 'local-only';
}
