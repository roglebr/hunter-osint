import { NextRequest } from 'next/server';
import { getServerSession } from '@/lib/auth';
import { hasPremium } from '@/lib/premium';
import { fetchWithRetry } from '@/lib/osint/utils';

export type PlatformCategory = 'Social' | 'Dev & Tech' | 'Criadores' | 'Games' | 'Links';

interface ScanTarget {
  name: string;
  category: PlatformCategory;
  url: (u: string) => string;
  mode: 'github' | 'reddit' | 'bluesky' | 'devto' | 'hn' | 'head';
  rule?: RegExp;
}

const TARGETS: ScanTarget[] = [
  { name: 'GitHub', category: 'Dev & Tech', url: (u) => `https://api.github.com/users/${u}`, mode: 'github', rule: /^[a-zA-Z0-9-]{1,39}$/ },
  { name: 'GitLab', category: 'Dev & Tech', url: (u) => `https://gitlab.com/${u}`, mode: 'head', rule: /^[a-zA-Z0-9_.-]{2,40}$/ },
  { name: 'Dev.to', category: 'Dev & Tech', url: (u) => `https://dev.to/api/users/by_username?url=${u}`, mode: 'devto', rule: /^[a-zA-Z0-9_]{2,30}$/ },
  { name: 'HackerNews', category: 'Dev & Tech', url: (u) => `https://hacker-news.firebaseio.com/v0/user/${u}.json`, mode: 'hn', rule: /^[a-zA-Z0-9_-]{2,20}$/ },
  { name: 'PyPI', category: 'Dev & Tech', url: (u) => `https://pypi.org/user/${u}/`, mode: 'head', rule: /^[a-zA-Z0-9._-]{2,40}$/ },
  { name: 'npm', category: 'Dev & Tech', url: (u) => `https://www.npmjs.com/~${u}`, mode: 'head', rule: /^[a-zA-Z0-9._-]{2,40}$/ },
  { name: 'HuggingFace', category: 'Dev & Tech', url: (u) => `https://huggingface.co/${u}`, mode: 'head', rule: /^[a-zA-Z0-9-]{2,40}$/ },
  { name: 'DockerHub', category: 'Dev & Tech', url: (u) => `https://hub.docker.com/u/${u}`, mode: 'head', rule: /^[a-zA-Z0-9]{4,30}$/ },
  { name: 'CodePen', category: 'Dev & Tech', url: (u) => `https://codepen.io/${u}`, mode: 'head' },
  { name: 'Replit', category: 'Dev & Tech', url: (u) => `https://replit.com/@${u}`, mode: 'head' },

  { name: 'Bluesky', category: 'Social', url: (u) => `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${u}.bsky.social`, mode: 'bluesky', rule: /^[a-zA-Z0-9-]{3,30}$/ },
  { name: 'Reddit', category: 'Social', url: (u) => `https://www.reddit.com/user/${u}/about.json`, mode: 'reddit', rule: /^[a-zA-Z0-9_-]{3,20}$/ },
  { name: 'Telegram', category: 'Social', url: (u) => `https://t.me/${u}`, mode: 'head', rule: /^[a-zA-Z0-9_]{5,32}$/ },
  { name: 'Mastodon.social', category: 'Social', url: (u) => `https://mastodon.social/@${u}`, mode: 'head', rule: /^[a-zA-Z0-9_]{1,30}$/ },
  { name: 'Keybase', category: 'Social', url: (u) => `https://keybase.io/${u}`, mode: 'head', rule: /^[a-zA-Z0-9_]{2,16}$/ },

  { name: 'Medium', category: 'Criadores', url: (u) => `https://medium.com/@${u}`, mode: 'head' },
  { name: 'Behance', category: 'Criadores', url: (u) => `https://www.behance.net/${u}`, mode: 'head' },
  { name: 'Dribbble', category: 'Criadores', url: (u) => `https://dribbble.com/${u}`, mode: 'head' },
  { name: 'SoundCloud', category: 'Criadores', url: (u) => `https://soundcloud.com/${u}`, mode: 'head' },
  { name: 'Vimeo', category: 'Criadores', url: (u) => `https://vimeo.com/${u}`, mode: 'head' },
  { name: 'Twitch', category: 'Criadores', url: (u) => `https://www.twitch.tv/${u}`, mode: 'head' },

  { name: 'Chess.com', category: 'Games', url: (u) => `https://www.chess.com/member/${u}`, mode: 'head' },
  { name: 'Lichess', category: 'Games', url: (u) => `https://lichess.org/@/${u}`, mode: 'head' },
  { name: 'Steam', category: 'Games', url: (u) => `https://steamcommunity.com/id/${u}`, mode: 'head' },
  { name: 'Roblox', category: 'Games', url: (u) => `https://www.roblox.com/user.aspx?username=${u}`, mode: 'head' },

  { name: 'Linktree', category: 'Links', url: (u) => `https://linktr.ee/${u}`, mode: 'head' },
  { name: 'About.me', category: 'Links', url: (u) => `https://about.me/${u}`, mode: 'head' },
  { name: 'BuyMeACoffee', category: 'Links', url: (u) => `https://www.buymeacoffee.com/${u}`, mode: 'head' },
  { name: 'Ko-fi', category: 'Links', url: (u) => `https://ko-fi.com/${u}`, mode: 'head' },
];

export function normalizeUsername(raw: string): string {
  let v = raw.trim();
  if (/^https?:\/\//i.test(v)) {
    try {
      const u = new URL(v);
      const parts = u.pathname.split('/').filter(Boolean);
      const last = parts[parts.length - 1] || '';
      v = last.replace(/^@/, '');
    } catch {
      // ignore
    }
  }
  return v.replace(/^@/, '').trim();
}

export async function GET(req: NextRequest) {
  const session = await getServerSession();
  if (!(await hasPremium())) return new Response('Premium required: ative seu código em /premium', { status: 403 });
  if (!session) {
    return new Response('Unauthorized', { status: 401 });
  }

  const rawQ = req.nextUrl.searchParams.get('q') || '';
  const categoryFilter = req.nextUrl.searchParams.get('category') || 'All';
  const username = normalizeUsername(rawQ);
  if (!username) {
    return new Response('Missing q', { status: 400 });
  }

  const activeTargets =
    categoryFilter && categoryFilter !== 'All'
      ? TARGETS.filter((t) => t.category === categoryFilter)
      : TARGETS;

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      send('init', {
        username,
        total: activeTargets.length,
        targets: activeTargets.map((t) => ({ name: t.name, category: t.category })),
      });

      const enc = encodeURIComponent(username);
      let idx = 0;

      const worker = async () => {
        while (idx < activeTargets.length) {
          const target = activeTargets[idx++];
          if (target.rule && !target.rule.test(username)) {
            send('result', {
              name: target.name,
              category: target.category,
              found: false,
              invalidFormat: true,
            });
            continue;
          }
          const checkUrl = target.url(enc);
          let found = false;
          let profileUrl = checkUrl;
          let subtitle = '';
          let avatarUrl: string | undefined;
          let score = 1;

          try {
            if (target.mode === 'github') {
              const r = await fetchWithRetry(checkUrl, {}, { timeoutMs: 2800, retries: 0 });
              if (r.ok) {
                const j = (await r.json()) as {
                  html_url?: string;
                  name?: string;
                  avatar_url?: string;
                  followers?: number;
                  public_repos?: number;
                };
                found = true;
                profileUrl = j.html_url || `https://github.com/${enc}`;
                subtitle = `${j.name || ''} • ${j.public_repos ?? 0} repos • ${j.followers ?? 0} seg.`;
                avatarUrl = j.avatar_url;
                score = 10 + (j.followers ?? 0);
              }
            } else if (target.mode === 'bluesky') {
              const r = await fetchWithRetry(checkUrl, {}, { timeoutMs: 2500, retries: 0 });
              if (r.ok) {
                const j = (await r.json()) as {
                  handle?: string;
                  displayName?: string;
                  avatar?: string;
                  followersCount?: number;
                };
                if (j.handle) {
                  found = true;
                  profileUrl = `https://bsky.app/profile/${j.handle}`;
                  subtitle = `${j.displayName || ''} • ${j.followersCount ?? 0} seg.`;
                  avatarUrl = j.avatar;
                  score = 9 + (j.followersCount ?? 0);
                }
              }
            } else if (target.mode === 'reddit') {
              const r = await fetchWithRetry(checkUrl, {}, { timeoutMs: 2500, retries: 0 });
              if (r.ok) {
                const j = (await r.json()) as { data?: { name?: string; total_karma?: number } };
                if (j.data?.name) {
                  found = true;
                  profileUrl = `https://www.reddit.com/user/${j.data.name}`;
                  subtitle = `Karma: ${j.data.total_karma ?? 0}`;
                  score = 8;
                }
              }
            } else if (target.mode === 'devto') {
              const r = await fetchWithRetry(checkUrl, {}, { timeoutMs: 2500, retries: 0 });
              if (r.ok) {
                const j = (await r.json()) as { username?: string; name?: string; profile_image?: string };
                if (j.username) {
                  found = true;
                  profileUrl = `https://dev.to/${j.username}`;
                  subtitle = j.name || 'Dev.to';
                  avatarUrl = j.profile_image;
                  score = 7;
                }
              }
            } else if (target.mode === 'hn') {
              const r = await fetchWithRetry(checkUrl, {}, { timeoutMs: 2500, retries: 0 });
              if (r.ok) {
                const j = (await r.json()) as { id?: string; karma?: number } | null;
                if (j?.id) {
                  found = true;
                  profileUrl = `https://news.ycombinator.com/user?id=${j.id}`;
                  subtitle = `Karma: ${j.karma ?? 0}`;
                  score = 6;
                }
              }
            } else {
              const r = await fetchWithRetry(checkUrl, { method: 'HEAD' }, { timeoutMs: 2200, retries: 0 });
              if (r.status === 200) {
                found = true;
                score = 3;
              }
            }
          } catch {
            found = false;
          }

          send('result', {
            name: target.name,
            category: target.category,
            found,
            profileUrl,
            subtitle,
            avatarUrl,
            score,
          });
        }
      };

      await Promise.all(Array.from({ length: 10 }, () => worker()));
      send('done', { ok: true });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
