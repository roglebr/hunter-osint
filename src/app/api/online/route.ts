import { NextRequest, NextResponse } from 'next/server';

const ONLINE_TTL_MS = 90_000; // 90 seconds active window
const REDIS_KEY = 'hunter_online_users';

const memOnline =
  (globalThis as unknown as { __hunterOnlineMem?: Map<string, number> })
    .__hunterOnlineMem ?? new Map<string, number>();
(globalThis as unknown as { __hunterOnlineMem?: Map<string, number> }).__hunterOnlineMem =
  memOnline;

function getRedisConfig(): { url: string; token: string } | null {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL
  )?.replace(/\/+$/, '');
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token) return { url, token };
  return null;
}

async function touchAndCount(sid?: string): Promise<number> {
  const now = Date.now();
  const cutoff = now - ONLINE_TTL_MS;
  const redis = getRedisConfig();

  if (redis) {
    try {
      const commands: Array<Array<string | number>> = [
        ['ZREMRANGEBYSCORE', REDIS_KEY, 0, cutoff],
      ];
      if (sid) {
        commands.push(['ZADD', REDIS_KEY, now, sid]);
      }
      commands.push(['ZCARD', REDIS_KEY]);

      const res = await fetch(`${redis.url}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${redis.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(commands),
        cache: 'no-store',
      });

      if (res.ok) {
        const results = (await res.json()) as Array<{ result?: number }>;
        const count = Number(results[results.length - 1]?.result ?? 1);
        return Math.max(1, count);
      }
    } catch {
      // Fallback to in-memory
    }
  }

  for (const [k, ts] of memOnline.entries()) {
    if (ts < cutoff) memOnline.delete(k);
  }
  if (sid) memOnline.set(sid, now);
  return Math.max(1, memOnline.size);
}

export async function GET() {
  const online = await touchAndCount();
  return NextResponse.json({ online });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => ({}))) as { sid?: string };
    const sid =
      typeof body.sid === 'string' && /^[a-zA-Z0-9_-]{8,64}$/.test(body.sid)
        ? body.sid
        : undefined;
    const online = await touchAndCount(sid);
    return NextResponse.json({ online });
  } catch {
    return NextResponse.json({ online: 1 });
  }
}
