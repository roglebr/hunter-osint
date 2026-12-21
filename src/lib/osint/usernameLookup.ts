import { DiscoveredEntity, UserApiKeys } from '../types';
import { fetchJson, fetchWithRetry, fetchWithTimeout } from './utils';
import { webSearch } from './webSearch';
import { investigateMaigret, MAX_LINKED_USERNAMES } from './maigret';

/**
 * Username → redes sociais vinculadas (só fontes públicas/gratuitas):
 * 1. APIs públicas sem chave (confirmado): GitHub, GitLab, Reddit, Keybase,
 *    HackerNews, Bluesky, Dev.to, Hashnode, Mastodon (instâncias públicas),
 *    StackExchange, Steam (XML público).
 * 2. Checagem direta da URL pública do perfil nas grandes redes sem API
 *    aberta (Instagram, Facebook, TikTok, X, YouTube, LinkedIn, Pinterest,
 *    Snapchat, Threads, Twitch, Spotify, SoundCloud, Medium, Substack,
 *    Telegram): 200 + marcador no HTML = provável; só 200 = possível;
 *    404 = não existe; bloqueio/redirect p/ login = inconclusivo (nunca afirma).
 * 3. WhatsMyName oficial completo (só checks confiáveis), com orçamento de
 *    tempo e concorrência limitada p/ serverless.
 * 3b. Maigret (banco de sites filtrado: ranqueados + brasileiros +
 *    engines JSON do fediverso/Discourse), em paralelo ao WhatsMyName,
 *    com extração de perfil e usernames ligados (rel=me/sameAs).
 * 4. Busca web exata (chave do usuário) + pivôs Google/Bing e variantes
 *    do username como sugestões separadas (nunca misturadas aos confirmados).
 */

interface WmnSite {
  name: string;
  uri_check: string;
  uri_pretty?: string;
  e_code: number;
  e_string?: string;
  m_code?: number;
  m_string?: string;
  valid?: boolean;
  cat?: string;
  protection?: string[];
}

const WMN_URL = 'https://raw.githubusercontent.com/WebBreacher/WhatsMyName/main/wmn-data.json';
const wmnCache = { expiresAt: 0, sites: [] as WmnSite[] };
const WMN_BUDGET_MS = 25_000;
const WMN_CONCURRENCY = 48;
const MAX_SOCIAL_NODES = 60;

const CATEGORY_ORDER = [
  'social', 'video', 'music', 'images', 'gaming', 'business', 'blog',
  'coding', 'tech', 'art', 'hobby', 'news', 'finance', 'health',
  'political', 'shopping', 'misc',
];
const CATEGORY_LABEL: Record<string, string> = {
  social: 'Rede social', video: 'Vídeo', music: 'Música', images: 'Imagens',
  gaming: 'Games', business: 'Negócios', blog: 'Blog', coding: 'Código',
  tech: 'Tecnologia', art: 'Arte', hobby: 'Hobby', news: 'Notícias',
  finance: 'Finanças', health: 'Saúde', political: 'Política',
  shopping: 'Compras', misc: 'Outros',
};

async function getWhatsMyNameSites(): Promise<WmnSite[]> {
  if (wmnCache.sites.length > 0 && Date.now() < wmnCache.expiresAt) return wmnCache.sites;
  try {
    const res = await fetchWithRetry(WMN_URL, {}, { timeoutMs: 6000, retries: 2 });
    if (res.ok) {
      const json = (await res.json()) as { sites?: WmnSite[] };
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
        .sort(
          (a, b) =>
            CATEGORY_ORDER.indexOf(a.cat ?? 'misc') - CATEGORY_ORDER.indexOf(b.cat ?? 'misc')
        );
      if (filtered.length > 0) {
        wmnCache.sites = filtered;
        wmnCache.expiresAt = Date.now() + 24 * 60 * 60 * 1000;
        return filtered;
      }
    }
  } catch {
    // fallback abaixo
  }
  return [
    { name: 'Dev.to', uri_check: 'https://dev.to/{account}', e_code: 200, cat: 'coding' },
    { name: 'GitLab', uri_check: 'https://gitlab.com/{account}', e_code: 200, cat: 'coding' },
    { name: 'Linktree', uri_check: 'https://linktr.ee/{account}', e_code: 200, cat: 'social' },
    { name: 'Telegram', uri_check: 'https://t.me/{account}', e_code: 200, cat: 'social' },
    { name: 'Medium', uri_check: 'https://medium.com/@{account}', e_code: 200, cat: 'blog' },
    { name: 'Behance', uri_check: 'https://www.behance.net/{account}', e_code: 200, cat: 'art' },
    { name: 'Mastodon.social', uri_check: 'https://mastodon.social/@{account}', e_code: 200, cat: 'social' },
  ];
}

/** Pool com concorrência limitada e orçamento total de tempo. */
async function runPool<T>(
  items: T[],
  limit: number,
  deadline: number,
  worker: (item: T) => Promise<void>
): Promise<number> {
  let idx = 0;
  let done = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length && Date.now() < deadline) {
      const current = items[idx++];
      await worker(current);
      done++;
    }
  });
  await Promise.all(runners);
  return done;
}

const enc = encodeURIComponent;

interface ProfileCheck {
  network: string;
  category: string;
  url: (u: string) => string;
  /** Marcadores que só aparecem quando o perfil existe. */
  markers: (u: string) => string[];
  /** Marcadores de página de login/bloqueio → inconclusivo. */
  blockedMarkers?: string[];
}

/** Grandes redes sem API pública: checagem conservadora da URL do perfil. */
const PROFILE_CHECKS: ProfileCheck[] = [
  { network: 'Instagram', category: 'Rede social', url: (u) => `https://www.instagram.com/${enc(u)}/`, markers: (u) => [`@${u}`, 'instagram.com/' + u], blockedMarkers: ['accounts/login', 'Login • Instagram'] },
  { network: 'Facebook', category: 'Rede social', url: (u) => `https://www.facebook.com/${enc(u)}`, markers: (u) => [u], blockedMarkers: ['login', 'checkpoint'] },
  { network: 'TikTok', category: 'Vídeo', url: (u) => `https://www.tiktok.com/@${enc(u)}`, markers: (u) => [`@${u}`, 'uniqueId'] },
  { network: 'X (Twitter)', category: 'Rede social', url: (u) => `https://x.com/${enc(u)}`, markers: (u) => [`@${u}`], blockedMarkers: ['login', 'suspended'] },
  { network: 'Threads', category: 'Rede social', url: (u) => `https://www.threads.net/@${enc(u)}`, markers: (u) => [`@${u}`] },
  { network: 'YouTube', category: 'Vídeo', url: (u) => `https://www.youtube.com/@${enc(u)}`, markers: (u) => [`@${u}`, 'subscriberCount'] },
  { network: 'LinkedIn', category: 'Negócios', url: (u) => `https://www.linkedin.com/in/${enc(u)}`, markers: (u) => [u], blockedMarkers: ['authwall', 'login', 'uas/login'] },
  { network: 'Pinterest', category: 'Imagens', url: (u) => `https://www.pinterest.com/${enc(u)}/`, markers: (u) => [u] },
  { network: 'Snapchat', category: 'Rede social', url: (u) => `https://www.snapchat.com/add/${enc(u)}`, markers: (u) => [u] },
  { network: 'Twitch', category: 'Vídeo', url: (u) => `https://www.twitch.tv/${enc(u)}`, markers: (u) => [u.toLowerCase(), 'channel'] },
  { network: 'Spotify', category: 'Música', url: (u) => `https://open.spotify.com/user/${enc(u)}`, markers: (u) => [u] },
  { network: 'SoundCloud', category: 'Música', url: (u) => `https://soundcloud.com/${enc(u)}`, markers: (u) => [u] },
  { network: 'Medium', category: 'Blog', url: (u) => `https://medium.com/@${enc(u)}`, markers: (u) => [`@${u}`] },
  { network: 'Substack', category: 'Blog', url: (u) => `https://${enc(u)}.substack.com`, markers: (u) => [u] },
  { network: 'Telegram', category: 'Rede social', url: (u) => `https://t.me/${enc(u)}`, markers: () => ['tgme_page_title', 'tgme_page_description'] },
  { network: 'Discord', category: 'Games', url: (u) => `https://discord.com/users/${enc(u)}`, markers: () => [] },
  { network: 'PlayStation', category: 'Games', url: (u) => `https://psnprofiles.com/${enc(u)}`, markers: (u) => [u] },
  { network: 'Xbox', category: 'Games', url: (u) => `https://xboxgamertag.com/search/${enc(u)}`, markers: (u) => [u] },
];

function usernameVariants(username: string): string[] {
  const base = username.toLowerCase();
  const set = new Set<string>();
  const noSep = base.replace(/[._-]/g, '');
  if (noSep !== base) set.add(noSep);
  if (!base.includes('_')) set.add(base.replace(/\./g, '_'));
  if (!base.includes('.')) set.add(base.replace(/_/g, '.'));
  const noDigits = base.replace(/\d+$/, '');
  if (noDigits && noDigits !== base) set.add(noDigits);
  set.add(`${noSep}oficial`);
  set.add(`${noSep}.oficial`);
  set.add(`eu${noSep}`);
  return Array.from(set).filter((v) => v && v !== base).slice(0, 6);
}

export async function investigateUsername(
  rawInput: string,
  apiKeys?: UserApiKeys
): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const username = (() => {
    let v = rawInput.trim();
    if (/^https?:\/\//i.test(v)) {
      try {
        const parts = new URL(v).pathname.split('/').filter(Boolean);
        if (parts.length > 0) v = parts[parts.length - 1];
      } catch {
        // ignore
      }
    }
    return v.replace(/^@/, '').trim();
  })();
  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = [];
  const warnings: string[] = [];
  const updatedDetails: Record<string, string | number | boolean | null> = { username };
  const seenNetworks = new Set<string>();

  if (!username) {
    return { discoveries: [], sourceSummary: [], updatedDetails, warnings: ['Informe um username válido.'] };
  }

  const NETWORK_ALIASES: Record<string, string> = {
    'bluesky username': 'bluesky', 'bluesky domain as user': 'bluesky',
    'mastodon api': 'mastodon', 'mastodon.social': 'mastodon',
    'twitter': 'x (twitter)', 'x': 'x (twitter)', 'youtube channel': 'youtube',
    'youtube user': 'youtube', 'youtube user2': 'youtube', 'dev.to': 'dev.to',
    'discord (user)': 'discord', 'hacker news': 'hackernews',
  };
  const addSocial = (d: DiscoveredEntity & { networkKey: string }) => {
    const raw = d.networkKey.toLowerCase().trim();
    const key = NETWORK_ALIASES[raw] ?? raw;
    if (seenNetworks.has(key)) return;
    seenNetworks.add(key);
    const { networkKey: _ignored, ...entity } = d;
    discoveries.push(entity);
  };

  const seenBioEntities = new Set<string>();
  const extractBioEntities = (
    bio: string | null | undefined,
    sourceLabel: string,
    sourceUrl: string
  ) => {
    if (!bio || !bio.trim()) return;

    const emails = bio.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [];
    for (const email of emails.slice(0, 2)) {
      const low = email.toLowerCase();
      if (seenBioEntities.has(`email:${low}`)) continue;
      seenBioEntities.add(`email:${low}`);
      discoveries.push({
        type: 'email',
        label: low,
        value: low,
        relation: `E-mail na bio (${sourceLabel})`,
        source: `${sourceLabel} Bio`,
        sourceUrl,
        confidence: 'confirmado',
      });
    }

    const waMatches =
      bio.match(/https?:\/\/(?:wa\.me|api\.whatsapp\.com\/send\?phone=)\/?(\d{10,15})/gi) ?? [];
    for (const wa of waMatches.slice(0, 2)) {
      const digits = wa.replace(/\D/g, '');
      if (digits.length >= 10 && !seenBioEntities.has(`phone:${digits}`)) {
        seenBioEntities.add(`phone:${digits}`);
        discoveries.push({
          type: 'phone',
          label: `+${digits}`,
          value: `+${digits}`,
          relation: `WhatsApp na bio (${sourceLabel})`,
          source: `${sourceLabel} Bio`,
          sourceUrl,
          confidence: 'confirmado',
        });
      }
    }

    const mentions = bio.match(/(?:^|\s)@([a-zA-Z0-9_.]{3,30})/g) ?? [];
    for (const rawM of mentions.slice(0, 2)) {
      const m = rawM.trim().replace(/^@/, '');
      if (
        m.toLowerCase() !== username.toLowerCase() &&
        !seenBioEntities.has(`user:${m.toLowerCase()}`)
      ) {
        seenBioEntities.add(`user:${m.toLowerCase()}`);
        discoveries.push({
          type: 'username',
          label: `@${m}`,
          value: m,
          relation: `Mencionado na bio (${sourceLabel})`,
          source: `${sourceLabel} Bio`,
          sourceUrl,
          confidence: 'provável',
        });
      }
    }
  };

  const wmnSitesPromise = getWhatsMyNameSites();
  const deadline = Date.now() + WMN_BUDGET_MS + 8000;

  // ---- 1. APIs públicas (confirmado) ----
  const apiTasks: Array<Promise<void>> = [
    (async () => {
      const r = await fetchJson<{
        name?: string; html_url: string; avatar_url?: string; bio?: string;
        blog?: string; company?: string; location?: string; email?: string;
        public_repos?: number; followers?: number;
      }>(`https://api.github.com/users/${enc(username)}`, {}, { timeoutMs: 4000, retries: 2 });
      if (!r.ok) {
        if (r.status !== 404) warnings.push(`GitHub API indisponível (HTTP ${r.status || 'rede'}).`);
        return;
      }
      const gh = r.data!;
      sourceSummary.push('GitHub API');
      addSocial({
        networkKey: 'github', type: 'social', label: `GitHub: @${username}`, value: gh.html_url,
        relation: 'Perfil GitHub', subtitle: `Código • ${gh.public_repos ?? 0} repos • ${gh.followers ?? 0} seguidores`,
        avatarUrl: gh.avatar_url, source: 'GitHub API', sourceUrl: gh.html_url, confidence: 'confirmado',
        details: { bio: gh.bio ?? null, localizacao: gh.location ?? null, empresa: gh.company ?? null },
      });
      if (gh.name?.trim()) {
        discoveries.push({
          type: 'name', label: gh.name.trim(), value: gh.name.trim(), relation: 'Nome no GitHub',
          avatarUrl: gh.avatar_url, source: 'GitHub API', sourceUrl: gh.html_url, confidence: 'provável',
        });
      }
      if (gh.blog?.trim() && gh.blog.includes('.')) {
        discoveries.push({
          type: 'domain', label: gh.blog.replace(/^https?:\/\//, '').split('/')[0], value: gh.blog,
          relation: 'Site no perfil GitHub', source: 'GitHub API', sourceUrl: gh.html_url, confidence: 'confirmado',
        });
      }
      if (gh.email?.trim() && gh.email.includes('@')) {
        const em = gh.email.trim().toLowerCase();
        if (!seenBioEntities.has(`email:${em}`)) {
          seenBioEntities.add(`email:${em}`);
          discoveries.push({
            type: 'email', label: em, value: em, relation: 'E-mail público no GitHub',
            source: 'GitHub API', sourceUrl: gh.html_url, confidence: 'confirmado',
          });
        }
      }
      extractBioEntities(gh.bio, 'GitHub', gh.html_url);
    })(),
    // GitHub Public Commits (PushEvent author email)
    (async () => {
      const ev = await fetchJson<Array<{
        type?: string;
        payload?: { commits?: Array<{ author?: { email?: string; name?: string } }> };
      }>>(`https://api.github.com/users/${enc(username)}/events/public?per_page=15`, {}, { timeoutMs: 4000, retries: 1 });
      if (!ev.ok || !Array.isArray(ev.data)) return;
      for (const item of ev.data) {
        if (item.type !== 'PushEvent') continue;
        for (const c of item.payload?.commits ?? []) {
          const rawEm = c.author?.email?.trim().toLowerCase();
          if (
            rawEm &&
            rawEm.includes('@') &&
            !rawEm.endsWith('users.noreply.github.com') &&
            !seenBioEntities.has(`email:${rawEm}`)
          ) {
            seenBioEntities.add(`email:${rawEm}`);
            sourceSummary.push('GitHub Commits');
            discoveries.push({
              type: 'email', label: rawEm, value: rawEm,
              relation: 'E-mail em commit público (GitHub)',
              subtitle: c.author?.name ? `Autor: ${c.author.name}` : undefined,
              source: 'GitHub Public Events',
              sourceUrl: `https://github.com/${enc(username)}`,
              confidence: 'confirmado',
            });
            return;
          }
        }
      }
    })(),
    // npm Registry Maintainer Email
    (async () => {
      const npmRes = await fetchJson<{
        objects?: Array<{
          package?: {
            name?: string;
            publisher?: { username?: string; email?: string };
            maintainers?: Array<{ username?: string; email?: string }>;
          };
        }>;
      }>(`https://registry.npmjs.org/-/v1/search?text=maintainer:${enc(username)}&size=3`, {}, { timeoutMs: 3500, retries: 1 });
      if (!npmRes.ok || !npmRes.data?.objects) return;
      for (const obj of npmRes.data.objects) {
        const pub = obj.package?.publisher;
        const m = obj.package?.maintainers?.find(
          (x) => x.username?.toLowerCase() === username.toLowerCase()
        );
        const rawEm = (
          pub?.username?.toLowerCase() === username.toLowerCase() ? pub.email : m?.email
        )?.trim().toLowerCase();
        if (rawEm && rawEm.includes('@') && !seenBioEntities.has(`email:${rawEm}`)) {
          seenBioEntities.add(`email:${rawEm}`);
          sourceSummary.push('npm Registry');
          discoveries.push({
            type: 'email', label: rawEm, value: rawEm,
            relation: `Maintainer npm (${obj.package?.name || 'pacote'})`,
            source: 'npm Registry',
            sourceUrl: `https://www.npmjs.com/~${enc(username)}`,
            confidence: 'confirmado',
          });
          break;
        }
      }
    })(),
    (async () => {
      const r = await fetchJson<Array<{ username?: string; name?: string; avatar_url?: string; web_url?: string; bio?: string }>>(
        `https://gitlab.com/api/v4/users?username=${enc(username)}`, {}, { timeoutMs: 4000, retries: 1 });
      const u = r.data?.[0];
      if (r.ok && u?.username?.toLowerCase() === username.toLowerCase()) {
        sourceSummary.push('GitLab API');
        addSocial({
          networkKey: 'gitlab', type: 'social', label: `GitLab: @${u.username}`,
          value: u.web_url ?? `https://gitlab.com/${u.username}`, relation: 'Perfil GitLab',
          subtitle: `Código${u.name ? ` • ${u.name}` : ''}`, avatarUrl: u.avatar_url,
          source: 'GitLab API', sourceUrl: u.web_url, confidence: 'confirmado',
          details: { bio: u.bio ?? null },
        });
      }
    })(),
    (async () => {
      const r = await fetchJson<{ data?: { name?: string; total_karma?: number; icon_img?: string; snoovatar_img?: string } }>(
        `https://www.reddit.com/user/${enc(username)}/about.json`, {}, { timeoutMs: 3500, retries: 1 });
      if (r.ok && r.data?.data?.name) {
        sourceSummary.push('Reddit');
        addSocial({
          networkKey: 'reddit', type: 'social', label: `Reddit: u/${r.data.data.name}`,
          value: `https://www.reddit.com/user/${r.data.data.name}`, relation: 'Perfil Reddit',
          subtitle: `Rede social • Karma: ${r.data.data.total_karma ?? 0}`,
          avatarUrl: r.data.data.icon_img?.split('?')[0] || r.data.data.snoovatar_img || undefined,
          source: 'Reddit JSON', sourceUrl: `https://www.reddit.com/user/${r.data.data.name}`, confidence: 'confirmado',
        });
      }
    })(),
    (async () => {
      const r = await fetchJson<{ them?: Array<{ basics?: { username?: string }; profile?: { full_name?: string; bio?: string }; pictures?: { primary?: { url?: string } } }> }>(
        `https://keybase.io/_/api/1.0/user/lookup.json?usernames=${enc(username)}`, {}, { timeoutMs: 3500, retries: 1 });
      const p = r.data?.them?.[0];
      if (r.ok && p?.basics?.username) {
        sourceSummary.push('Keybase');
        addSocial({
          networkKey: 'keybase', type: 'social', label: `Keybase: ${p.basics.username}`,
          value: `https://keybase.io/${p.basics.username}`, relation: 'Perfil Keybase',
          subtitle: `Tecnologia${p.profile?.full_name ? ` • ${p.profile.full_name}` : ''}`,
          avatarUrl: p.pictures?.primary?.url || undefined, source: 'Keybase API',
          sourceUrl: `https://keybase.io/${p.basics.username}`, confidence: 'confirmado',
          details: { bio: p.profile?.bio ?? null },
        });
      }
    })(),
    (async () => {
      const r = await fetchJson<{ id?: string; karma?: number } | null>(
        `https://hacker-news.firebaseio.com/v0/user/${enc(username)}.json`, {}, { timeoutMs: 3000, retries: 1 });
      if (r.ok && r.data?.id) {
        sourceSummary.push('HackerNews');
        addSocial({
          networkKey: 'hackernews', type: 'social', label: `HackerNews: ${r.data.id}`,
          value: `https://news.ycombinator.com/user?id=${r.data.id}`, relation: 'Perfil HackerNews',
          subtitle: `Tecnologia • Karma: ${r.data.karma ?? 0}`, source: 'HN API',
          sourceUrl: `https://news.ycombinator.com/user?id=${r.data.id}`, confidence: 'confirmado',
        });
      }
    })(),
    (async () => {
      const r = await fetchJson<{ handle?: string; displayName?: string; avatar?: string; description?: string; followersCount?: number }>(
        `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${enc(username)}.bsky.social`,
        {}, { timeoutMs: 3000, retries: 1 });
      if (r.ok && r.data?.handle) {
        sourceSummary.push('Bluesky API');
        addSocial({
          networkKey: 'bluesky', type: 'social', label: `Bluesky: @${r.data.handle}`,
          value: `https://bsky.app/profile/${r.data.handle}`, relation: 'Perfil Bluesky',
          subtitle: `Rede social • ${r.data.displayName || ''} • ${r.data.followersCount ?? 0} seguidores`,
          avatarUrl: r.data.avatar, source: 'Bluesky API',
          sourceUrl: `https://bsky.app/profile/${r.data.handle}`, confidence: 'confirmado',
          details: { bio: r.data.description ?? null },
        });
        extractBioEntities(
          r.data.description,
          'Bluesky',
          `https://bsky.app/profile/${r.data.handle}`
        );
      }
    })(),
    (async () => {
      const r = await fetchJson<{ username?: string; name?: string; profile_image?: string; summary?: string; joined_at?: string }>(
        `https://dev.to/api/users/by_username?url=${enc(username)}`, {}, { timeoutMs: 3500, retries: 1 });
      if (r.ok && r.data?.username) {
        sourceSummary.push('Dev.to API');
        addSocial({
          networkKey: 'dev.to', type: 'social', label: `Dev.to: @${r.data.username}`,
          value: `https://dev.to/${r.data.username}`, relation: 'Perfil Dev.to',
          subtitle: `Código${r.data.name ? ` • ${r.data.name}` : ''}`, avatarUrl: r.data.profile_image,
          source: 'Dev.to API', sourceUrl: `https://dev.to/${r.data.username}`, confidence: 'confirmado',
          details: { bio: r.data.summary ?? null },
        });
        extractBioEntities(r.data.summary, 'Dev.to', `https://dev.to/${r.data.username}`);
      }
    })(),
    (async () => {
      const r = await fetchJson<{ data?: { user?: { username?: string; name?: string; profilePicture?: string; tagline?: string } } }>(
        'https://gql.hashnode.com/',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: 'query($u:String!){user(username:$u){username name profilePicture tagline}}',
            variables: { u: username },
          }),
        },
        { timeoutMs: 3500, retries: 1 });
      const u = r.data?.data?.user;
      if (r.ok && u?.username) {
        sourceSummary.push('Hashnode API');
        addSocial({
          networkKey: 'hashnode', type: 'social', label: `Hashnode: @${u.username}`,
          value: `https://hashnode.com/@${u.username}`, relation: 'Perfil Hashnode',
          subtitle: `Blog${u.name ? ` • ${u.name}` : ''}`, avatarUrl: u.profilePicture,
          source: 'Hashnode API', sourceUrl: `https://hashnode.com/@${u.username}`, confidence: 'confirmado',
          details: { bio: u.tagline ?? null },
        });
      }
    })(),
    (async () => {
      // Mastodon: lookup em instâncias públicas conhecidas (sem login)
      const instances = ['mastodon.social', 'mastodon.online', 'fosstodon.org', 'mstdn.social'];
      for (const inst of instances) {
        const r = await fetchJson<{ username?: string; display_name?: string; avatar?: string; note?: string; url?: string; followers_count?: number }>(
          `https://${inst}/api/v1/accounts/lookup?acct=${enc(username)}`, {}, { timeoutMs: 3000, retries: 1 });
        if (r.ok && r.data?.username) {
          sourceSummary.push('Mastodon API');
          addSocial({
            networkKey: 'mastodon', type: 'social', label: `Mastodon: @${r.data.username}@${inst}`,
            value: r.data.url ?? `https://${inst}/@${r.data.username}`, relation: 'Perfil Mastodon',
            subtitle: `Rede social • ${r.data.display_name || ''} • ${r.data.followers_count ?? 0} seguidores`,
            avatarUrl: r.data.avatar, source: 'Mastodon API', sourceUrl: r.data.url, confidence: 'confirmado',
          });
          break;
        }
      }
    })(),
    (async () => {
      const r = await fetchJson<{ items?: Array<{ display_name?: string; link?: string; profile_image?: string; reputation?: number }> }>(
        `https://api.stackexchange.com/2.3/users?order=desc&sort=reputation&inname=${enc(username)}&site=stackoverflow`,
        {}, { timeoutMs: 3500, retries: 1 });
      const u = r.data?.items?.find((i) => i.display_name?.toLowerCase() === username.toLowerCase());
      if (r.ok && u?.link) {
        sourceSummary.push('StackExchange API');
        addSocial({
          networkKey: 'stackoverflow', type: 'social', label: `StackOverflow: ${u.display_name}`,
          value: u.link, relation: 'Perfil StackOverflow',
          subtitle: `Código • Reputação: ${u.reputation ?? 0}`, avatarUrl: u.profile_image,
          source: 'StackExchange API', sourceUrl: u.link, confidence: 'confirmado',
        });
      }
    })(),
    (async () => {
      try {
        const res = await fetchWithTimeout(
          `https://steamcommunity.com/id/${enc(username)}/?xml=1`, {}, 3500);
        if (res.ok) {
          const xml = (await res.text()).slice(0, 20000);
          const name = xml.match(/<steamID><!\[CDATA\[(.*?)\]\]><\/steamID>/)?.[1];
          const avatar = xml.match(/<avatarFull><!\[CDATA\[(.*?)\]\]><\/avatarFull>/)?.[1];
          if (name) {
            sourceSummary.push('Steam');
            addSocial({
              networkKey: 'steam', type: 'social', label: `Steam: ${name}`,
              value: `https://steamcommunity.com/id/${username}`, relation: 'Perfil Steam',
              subtitle: 'Games', avatarUrl: avatar, source: 'Steam XML público',
              sourceUrl: `https://steamcommunity.com/id/${username}`, confidence: 'confirmado',
            });
          }
        }
      } catch { /* inconclusivo */ }
    })(),
  ];

  // ---- 2. Checagem direta das grandes redes (provável/possível) ----
  const inconclusive: string[] = [];
  const profileTasks = PROFILE_CHECKS.map((check) => async () => {
    const url = check.url(username);
    try {
      const res = await fetchWithTimeout(url, { redirect: 'follow' }, 3000);
      const finalUrl = res.url || url;
      if (res.status === 404 || res.status === 410) return;
      if (res.status === 401 || res.status === 403 || res.status === 429 || res.status >= 500) {
        inconclusive.push(check.network);
        return;
      }
      if (/\/login|accounts\/login|authwall|checkpoint/i.test(finalUrl)) {
        inconclusive.push(check.network);
        return;
      }
      if (!res.ok) { inconclusive.push(check.network); return; }
      const html = (await res.text()).slice(0, 60000);
      if (check.blockedMarkers?.some((m) => html.includes(m)) && !check.markers(username).some((m) => html.includes(m))) {
        inconclusive.push(check.network);
        return;
      }
      const hasMarker = check.markers(username).some((m) => m && html.toLowerCase().includes(m.toLowerCase()));
      sourceSummary.push('Checagem direta de perfil');
      addSocial({
        networkKey: check.network, type: 'social', label: `${check.network}: @${username}`,
        value: url, relation: `Conta encontrada (${check.network})`,
        subtitle: check.category, source: 'URL pública do perfil', sourceUrl: url,
        confidence: hasMarker ? 'provável' : 'possível',
      });
    } catch {
      inconclusive.push(check.network);
    }
  });

  await Promise.allSettled([...apiTasks, ...profileTasks.map((t) => t())]);

  // ---- 3. WhatsMyName + Maigret em paralelo, com orçamento ----
  const wmnSites = await wmnSitesPromise;
  // Maigret pula redes já cobertas pelas APIs/checagem direta/WhatsMyName:
  // o orçamento vai para sites novos (brasileiros, instâncias, ranqueados).
  const maigretSkip = new Set(seenNetworks);
  for (const site of wmnSites) maigretSkip.add(site.name.toLowerCase().trim());
  const maigretPromise = investigateMaigret(username, maigretSkip).catch(
    () => null
  );
  const found: Array<{ name: string; url: string; cat: string }> = [];
  let wmnInconclusive = 0;
  const wmnDeadline = Math.min(deadline, Date.now() + WMN_BUDGET_MS);
  const verified = await runPool(wmnSites, WMN_CONCURRENCY, wmnDeadline, async (site) => {
    const checkUrl = site.uri_check.replace('{account}', enc(username));
    try {
      const res = await fetchWithTimeout(checkUrl, {}, 2200);
      if (site.m_code && res.status === site.m_code) return;
      if (res.status !== site.e_code) {
        if (res.status === 403 || res.status === 429 || res.status >= 500) wmnInconclusive++;
        return;
      }
      if (site.e_string) {
        const text = (await res.text()).slice(0, 40000);
        if (!text.includes(site.e_string)) return;
        if (site.m_string && text.includes(site.m_string)) return;
      }
      found.push({
        name: site.name,
        url: (site.uri_pretty ?? site.uri_check).replace('{account}', enc(username)),
        cat: site.cat ?? 'misc',
      });
    } catch {
      wmnInconclusive++;
    }
  });

  found.sort(
    (a, b) => CATEGORY_ORDER.indexOf(a.cat) - CATEGORY_ORDER.indexOf(b.cat) || a.name.localeCompare(b.name)
  );
  let wmnAdded = 0;
  for (const p of found) {
    if (discoveries.filter((d) => d.type === 'social').length >= MAX_SOCIAL_NODES) break;
    const before = discoveries.length;
    addSocial({
      networkKey: p.name, type: 'social', label: `${p.name}: @${username}`, value: p.url,
      relation: `Conta encontrada (${p.name})`, subtitle: CATEGORY_LABEL[p.cat] ?? 'Outros',
      source: 'WhatsMyName', sourceUrl: p.url, confidence: 'provável',
    });
    if (discoveries.length > before) wmnAdded++;
  }
  if (found.length > 0) sourceSummary.push(`WhatsMyName (${found.length} contas)`);
  updatedDetails.whatsMyNameVerificados = verified;
  updatedDetails.whatsMyNameTotal = wmnSites.length;
  updatedDetails.whatsMyNameEncontrados = found.map((p) => p.name).join(', ') || null;
  if (verified < wmnSites.length) {
    warnings.push(
      `WhatsMyName: ${verified} de ${wmnSites.length} sites verificados dentro do orçamento de tempo; rode de novo para cobrir o restante (cache ajuda).`
    );
  }
  if (found.length > wmnAdded && discoveries.filter((d) => d.type === 'social').length >= MAX_SOCIAL_NODES) {
    warnings.push(`Teto de ${MAX_SOCIAL_NODES} nós sociais atingido; lista completa em updatedDetails.whatsMyNameEncontrados.`);
  }

  // ---- 3b. Maigret: banco filtrado + engines JSON + extração ----
  const maigret = await maigretPromise;
  if (maigret) {
    let maigretAdded = 0;
    let linkedAdded = 0;
    for (const item of maigret.found) {
      if (discoveries.filter((d) => d.type === 'social').length >= MAX_SOCIAL_NODES) break;
      const before = discoveries.length;
      addSocial(item.entity);
      if (discoveries.length > before) {
        maigretAdded++;
        const bio = item.entity.details?.bio;
        if (typeof bio === 'string') {
          extractBioEntities(bio, item.entity.networkKey, item.entity.value);
        }
        for (const linked of item.linkedUsernames) {
          if (linkedAdded >= MAX_LINKED_USERNAMES) break;
          const key = `user:${linked.username.toLowerCase()}`;
          if (seenBioEntities.has(key)) continue;
          seenBioEntities.add(key);
          linkedAdded++;
          discoveries.push({
            type: 'username',
            label: `@${linked.username}`,
            value: linked.username,
            relation: `Username ligado no perfil (${linked.from})`,
            subtitle: 'Expandir para verificar se é a mesma pessoa',
            source: 'Maigret (extração de perfil)',
            sourceUrl: linked.url,
            confidence: 'provável',
          });
        }
      }
    }
    if (maigret.found.length > 0) {
      sourceSummary.push(`Maigret (${maigret.found.length} contas)`);
    }
    updatedDetails.maigretVerificados = maigret.verified;
    updatedDetails.maigretTotal = maigret.total;
    updatedDetails.maigretCoberturaAcumulada = maigret.coveredInCycle;
    updatedDetails.maigretFilaPosicao = maigret.queueOffset;
    updatedDetails.maigretEncontrados =
      maigret.found.map((f) => f.entity.label.split(':')[0]).join(', ') || null;
    if (maigret.cycleComplete) {
      warnings.push(
        `Maigret: base completa coberta neste ciclo (${maigret.total} sites). A próxima expansão recomeça do topo da fila.`
      );
    } else if (maigret.verified < maigret.total) {
      warnings.push(
        `Maigret: ${maigret.verified} sites verificados nesta expansão; cobertura acumulada do ciclo ${maigret.coveredInCycle} de ${maigret.total}. Expanda de novo (após ~1 min) para continuar de onde parou.`
      );
    }
    if (maigret.inconclusive > 0) {
      warnings.push(
        `Maigret: ${maigret.inconclusive} sites inconclusivos (bloqueio/login/timeout, não significa ausência).`
      );
    }
    if (maigret.found.length > maigretAdded && discoveries.filter((d) => d.type === 'social').length >= MAX_SOCIAL_NODES) {
      warnings.push(
        `Teto de ${MAX_SOCIAL_NODES} nós sociais atingido; lista completa do Maigret em updatedDetails.maigretEncontrados.`
      );
    }
  } else {
    warnings.push('Maigret indisponível nesta expansão.');
  }

  // ---- 4. Busca web exata + pivôs ----
  const ws = await webSearch(`"@${username}" OR "${username}" perfil rede social`, apiKeys, 'Menção ao username');
  discoveries.push(...ws.discoveries);
  sourceSummary.push(...ws.sourceSummary);
  if (!ws.configured) warnings.push(...ws.warnings);
  discoveries.push(
    {
      type: 'social', label: `Google: "@${username}"`,
      value: `https://www.google.com/search?q=${enc(`"@${username}"`)}`,
      relation: 'Pivô OSINT público', subtitle: 'Menções públicas exatas',
      source: 'OSINT Pivot', confidence: 'possível',
    },
    {
      type: 'social', label: `Bing: "@${username}"`,
      value: `https://www.bing.com/search?q=${enc(`"@${username}"`)}`,
      relation: 'Pivô OSINT público', subtitle: 'Menções públicas exatas',
      source: 'OSINT Pivot', confidence: 'possível',
    }
  );

  // ---- 5. Variantes (sugestões separadas) ----
  for (const variant of usernameVariants(username)) {
    discoveries.push({
      type: 'username', label: `@${variant}`, value: variant,
      relation: 'Variante sugerida (não verificada)',
      subtitle: 'Expandir para verificar se é a mesma pessoa',
      source: 'Heurística de variantes', confidence: 'possível',
    });
  }

  if (inconclusive.length > 0) {
    warnings.push(
      `Inconclusivo (bloqueio/login/timeout, não significa ausência): ${Array.from(new Set(inconclusive)).join(', ')}.`
    );
  }
  if (wmnInconclusive > 0) {
    warnings.push(`WhatsMyName: ${wmnInconclusive} sites inconclusivos (bloqueio/timeout).`);
  }

  // Pivôs públicos Instagram (histórico Wayback + Google Dork sem login)
  addSocial({
    networkKey: 'instagram-dork',
    type: 'social',
    label: `Instagram Dork: @${username}`,
    value: `https://www.google.com/search?q=${enc(`site:instagram.com "${username}"`)}`,
    relation: 'Busca indexada Instagram',
    source: 'OSINT Pivot',
    confidence: 'possível',
  });
  addSocial({
    networkKey: 'instagram-wayback',
    type: 'social',
    label: `Wayback Instagram: @${username}`,
    value: `https://web.archive.org/web/*/instagram.com/${enc(username)}`,
    relation: 'Histórico arquivado (Wayback)',
    source: 'OSINT Pivot',
    confidence: 'possível',
  });

  updatedDetails.redesEncontradas = discoveries.filter((d) => d.type === 'social').length;

  // Ordena: confirmado → provável → possível, mantendo nome/domínio/variantes no fim
  const rank = { confirmado: 0, provável: 1, possível: 2 } as const;
  discoveries.sort((a, b) => {
    const ta = a.type === 'social' ? 0 : 1;
    const tb = b.type === 'social' ? 0 : 1;
    if (ta !== tb) return ta - tb;
    return (rank[a.confidence ?? 'possível'] ?? 2) - (rank[b.confidence ?? 'possível'] ?? 2);
  });

  return {
    discoveries,
    sourceSummary: Array.from(new Set(sourceSummary)),
    updatedDetails,
    warnings,
  };
}
