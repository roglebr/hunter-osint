import { InvestigationBoard } from './types';

function getRedisConfig(): { url: string; token: string } | null {
  const url =
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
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
    const res = await fetch(
      `${redis.url}/get/hunter_boards_${encodeURIComponent(userId)}`,
      {
        headers: { Authorization: `Bearer ${redis.token}` },
      }
    );
    if (res.ok) {
      const json = (await res.json()) as { result?: string | null };
      if (!json.result) return { boards: [], storageMode: 'upstash' };
      const parsed = JSON.parse(json.result) as InvestigationBoard[];
      return {
        boards: Array.isArray(parsed) ? parsed : [],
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
    const res = await fetch(
      `${redis.url}/set/hunter_boards_${encodeURIComponent(userId)}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redis.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(JSON.stringify(boards)),
      }
    );
    if (res.ok) return 'upstash';
  } catch {
    // Fallback
  }
  return 'local-only';
}
