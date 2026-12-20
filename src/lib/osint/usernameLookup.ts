import { DiscoveredEntity } from '../types';
import { fetchWithRetry, fetchWithTimeout } from './utils';

interface WmnSite {
  name: string;
  uri_check: string;
  uri_pretty?: string;
  e_code: number;
  e_string?: string;
  m_string?: string;
  valid?: boolean;
  cat?: string;
  protection?: string[];
}

const WMN_URL = 'https://raw.githubusercontent.com/WebBreacher/WhatsMyName/main/wmn-data.json';
const wmnCache = { expiresAt: 0, sites: [] as WmnSite[] };

async function getWhatsMyNameSites(): Promise<WmnSite[]> {
  if (wmnCache.sites.length > 0 && Date.now() < wmnCache.expiresAt) {
    return wmnCache.sites;
  }
  try {
    const res = await fetchWithRetry(WMN_URL, {}, { timeoutMs: 6000, retries: 2 });
    if (res.ok) {
      const json = (await res.json()) as { sites?: WmnSite[] };
      // Só checagens confiáveis: e_string presente (evita falso positivo por
      // status), sem proteção anti-bot declarada e fora de NSFW/dating.
      const priority = ['social', 'coding', 'tech', 'video', 'music', 'gaming', 'blog', 'business', 'images', 'art', 'hobby', 'misc', 'news', 'finance'];
      const filtered = (json.sites ?? [])
        .filter(
          (s) =>
            s.valid !== false &&
            s.e_code === 200 &&
            Boolean(s.e_string) &&
            s.uri_check?.includes('{account}') &&
            !(s.protection && s.protection.length > 0) &&
            s.cat !== 'xx NSFW xx' &&
            s.cat !== 'dating' &&
            s.cat !== 'archived'
        )
        .sort((a, b) => priority.indexOf(a.cat ?? 'misc') - priority.indexOf(b.cat ?? 'misc'));
      if (filtered.length > 0) {
        // Teto p/ serverless: ~120 sites, concorrência limitada abaixo.
        wmnCache.sites = filtered.slice(0, 120);
        wmnCache.expiresAt = Date.now() + 24 * 60 * 60 * 1000;
        return wmnCache.sites;
      }
    }
  } catch {
    // Fallback below
  }

  return [
    { name: 'Dev.to', uri_check: 'https://dev.to/{account}', e_code: 200 },
    { name: 'GitLab', uri_check: 'https://gitlab.com/{account}', e_code: 200 },
    { name: 'Linktree', uri_check: 'https://linktr.ee/{account}', e_code: 200 },
    { name: 'Telegram', uri_check: 'https://t.me/{account}', e_code: 200 },
    { name: 'PyPI', uri_check: 'https://pypi.org/user/{account}/', e_code: 200 },
    { name: 'npm', uri_check: 'https://www.npmjs.com/~{account}', e_code: 200 },
    { name: 'Medium', uri_check: 'https://medium.com/@{account}', e_code: 200 },
    { name: 'Behance', uri_check: 'https://www.behance.net/{account}', e_code: 200 },
    { name: 'Dribbble', uri_check: 'https://dribbble.com/{account}', e_code: 200 },
    { name: 'Chess.com', uri_check: 'https://www.chess.com/member/{account}', e_code: 200 },
    { name: 'Lichess', uri_check: 'https://lichess.org/@/{account}', e_code: 200 },
    { name: 'HuggingFace', uri_check: 'https://huggingface.co/{account}', e_code: 200 },
    { name: 'DockerHub', uri_check: 'https://hub.docker.com/u/{account}', e_code: 200 },
    { name: 'Mastodon.social', uri_check: 'https://mastodon.social/@{account}', e_code: 200 },
    { name: 'Bitbucket', uri_check: 'https://bitbucket.org/{account}/', e_code: 200 },
  ];
}

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  let idx = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const current = items[idx++];
      await worker(current);
    }
  });
  await Promise.all(runners);
}

export async function investigateUsername(rawInput: string): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const username = rawInput.trim().replace(/^@/, '');
  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = [];
  const warnings: string[] = [];
  const updatedDetails: Record<string, string | number | boolean | null> = {
    username,
  };

  if (!username) {
    return {
      discoveries: [],
      sourceSummary: [],
      updatedDetails,
      warnings: ['Informe um username válido.'],
    };
  }

  const wmnSitesPromise = getWhatsMyNameSites();

  // 1. GitHub Public API
  try {
    const ghRes = await fetchWithRetry(
      `https://api.github.com/users/${encodeURIComponent(username)}`,
      {},
      { timeoutMs: 4000, retries: 2 }
    );
    if (!ghRes.ok && ghRes.status !== 404) {
      warnings.push(`GitHub API indisponível (HTTP ${ghRes.status}).`);
    }
    if (ghRes.ok) {
      const gh = (await ghRes.json()) as {
        name?: string;
        html_url: string;
        avatar_url?: string;
        bio?: string;
        blog?: string;
        company?: string;
        location?: string;
        public_repos?: number;
        followers?: number;
      };
      sourceSummary.push('GitHub API');
      discoveries.push({
        type: 'social',
        label: `GitHub: @${username}`,
        value: gh.html_url,
        relation: 'Perfil GitHub',
        subtitle: `${gh.public_repos ?? 0} repos • ${gh.followers ?? 0} seguidores`,
        avatarUrl: gh.avatar_url,
        source: 'GitHub API',
        sourceUrl: gh.html_url,
        confidence: 'confirmado',
        details: {
          bio: gh.bio ?? null,
          localizacao: gh.location ?? null,
          empresa: gh.company ?? null,
        },
      });
      if (gh.name?.trim()) {
        discoveries.push({
          type: 'name',
          label: gh.name.trim(),
          value: gh.name.trim(),
          relation: 'Nome no GitHub',
          avatarUrl: gh.avatar_url,
          source: 'GitHub API',
          sourceUrl: gh.html_url,
          confidence: 'provável',
        });
      }
      if (gh.blog?.trim() && gh.blog.includes('.')) {
        discoveries.push({
          type: 'domain',
          label: gh.blog.replace(/^https?:\/\//, '').split('/')[0],
          value: gh.blog,
          relation: 'Site no perfil GitHub',
          source: 'GitHub API',
          sourceUrl: gh.html_url,
          confidence: 'confirmado',
        });
      }
    }
  } catch {
    warnings.push('GitHub API indisponível.');
  }

  // 2. Reddit, Keybase, HackerNews & Bluesky
  await Promise.allSettled([
    (async () => {
      const rdRes = await fetchWithTimeout(
        `https://www.reddit.com/user/${encodeURIComponent(username)}/about.json`,
        {},
        3500
      );
      if (rdRes.ok) {
        const rd = (await rdRes.json()) as { data?: { name?: string; total_karma?: number; icon_img?: string; snoovatar_img?: string } };
        if (rd.data?.name) {
          sourceSummary.push('Reddit');
          discoveries.push({
            type: 'social',
            label: `Reddit: u/${rd.data.name}`,
            value: `https://www.reddit.com/user/${rd.data.name}`,
            relation: 'Perfil Reddit',
            subtitle: `Karma: ${rd.data.total_karma ?? 0}`,
            avatarUrl: rd.data.icon_img?.split('?')[0] || rd.data.snoovatar_img || undefined,
            source: 'Reddit JSON',
            sourceUrl: `https://www.reddit.com/user/${rd.data.name}`,
            confidence: 'confirmado',
          });
        }
      }
    })(),
    (async () => {
      const kbRes = await fetchWithTimeout(
        `https://keybase.io/_/api/1.0/user/lookup.json?usernames=${encodeURIComponent(username)}`,
        {},
        3500
      );
      if (kbRes.ok) {
        const kb = (await kbRes.json()) as {
          them?: Array<{ basics?: { username?: string }; profile?: { full_name?: string }; pictures?: { primary?: { url?: string } } }>;
        };
        const person = kb.them?.[0];
        if (person?.basics?.username) {
          sourceSummary.push('Keybase');
          discoveries.push({
            type: 'social',
            label: `Keybase: ${person.basics.username}`,
            value: `https://keybase.io/${person.basics.username}`,
            relation: 'Perfil Keybase',
            subtitle: person.profile?.full_name || undefined,
            avatarUrl: person.pictures?.primary?.url || undefined,
            source: 'Keybase API',
            sourceUrl: `https://keybase.io/${person.basics.username}`,
            confidence: 'confirmado',
          });
        }
      }
    })(),
    (async () => {
      const hnRes = await fetchWithTimeout(
        `https://hacker-news.firebaseio.com/v0/user/${encodeURIComponent(username)}.json`,
        {},
        3000
      );
      if (hnRes.ok) {
        const hn = (await hnRes.json()) as { id?: string; karma?: number } | null;
        if (hn?.id) {
          sourceSummary.push('HackerNews');
          discoveries.push({
            type: 'social',
            label: `HackerNews: ${hn.id}`,
            value: `https://news.ycombinator.com/user?id=${hn.id}`,
            relation: 'Perfil HackerNews',
            subtitle: `Karma: ${hn.karma ?? 0}`,
            source: 'HN API',
            sourceUrl: `https://news.ycombinator.com/user?id=${hn.id}`,
            confidence: 'confirmado',
          });
        }
      }
    })(),
    (async () => {
      const bskyRes = await fetchWithTimeout(
        `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(username)}.bsky.social`,
        {},
        3000
      );
      if (bskyRes.ok) {
        const bsky = (await bskyRes.json()) as {
          handle?: string;
          displayName?: string;
          avatar?: string;
          followersCount?: number;
        };
        if (bsky.handle) {
          sourceSummary.push('Bluesky API');
          discoveries.push({
            type: 'social',
            label: `Bluesky: @${bsky.handle}`,
            value: `https://bsky.app/profile/${bsky.handle}`,
            relation: 'Perfil Bluesky',
            subtitle: `${bsky.displayName || ''} • ${bsky.followersCount ?? 0} seguidores`,
            avatarUrl: bsky.avatar,
            source: 'Bluesky API',
            sourceUrl: `https://bsky.app/profile/${bsky.handle}`,
            confidence: 'confirmado',
          });
        }
      }
    })(),
  ]);

  // 3. WhatsMyName Official Dataset (bounded concurrency = 15, timeout = 2200ms)
  const wmnSites = await wmnSitesPromise;
  const foundWmn: Array<{ name: string; url: string }> = [];

  await runWithConcurrency(wmnSites, 20, async (site) => {
    const checkUrl = site.uri_check.replace('{account}', encodeURIComponent(username));
    try {
      const res = await fetchWithTimeout(
        checkUrl,
        { method: site.e_string ? 'GET' : 'HEAD' },
        2500
      );
      if (res.status === site.e_code) {
        if (site.e_string) {
          const text = (await res.text()).slice(0, 40000);
          if (!text.includes(site.e_string)) return;
          if (site.m_string && text.includes(site.m_string)) return;
        }
        foundWmn.push({ name: site.name, url: (site.uri_pretty ?? site.uri_check).replace('{account}', encodeURIComponent(username)) });
      }
    } catch {
      // Timeout or network error per site
    }
  });

  if (foundWmn.length > 0) {
    sourceSummary.push(`WhatsMyName (${foundWmn.length}/${wmnSites.length} sites)`);
    updatedDetails.whatsMyNameEncontrados = foundWmn.map((p) => p.name).join(', ');
    updatedDetails.whatsMyNameVerificados = wmnSites.length;
    for (const p of foundWmn.slice(0, 20)) {
      discoveries.push({
        type: 'social',
        label: `${p.name}: @${username}`,
        value: p.url,
        relation: `Conta encontrada (${p.name})`,
        source: 'WhatsMyName',
        sourceUrl: p.url,
        confidence: 'provável',
      });
    }
  }

  return {
    discoveries,
    sourceSummary: Array.from(new Set(sourceSummary)),
    updatedDetails,
    warnings,
  };
}
