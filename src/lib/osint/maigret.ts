import { DiscoveredEntity } from '../types';
import { getPersistentValue, setPersistentValue } from './cache';
import maigretData from './maigretSites.json';

/**
 * Busca profunda de username inspirada no Maigret (soxoj/maigret, licença
 * MIT), reimplementada em TypeScript. Usa um recorte do banco de sites do
 * Maigret (maigretSites.json, gerado em 2026-12-21): sites com ranking de
 * tráfego, sites brasileiros (tag "br") e instâncias de engines JSON
 * (Discourse, Mastodon, Lemmy, Misskey, PeerTube, Gitea, GitLab), sem
 * sites desativados, protegidos por anti-bot ou adultos.
 *
 * Semântica de checagem do Maigret: checkType status_code/message/
 * response_url, presenseStrs/absenceStrs e mapa de erros por site
 * (login/rate-limit = inconclusivo, nunca ausência). Engines JSON são
 * checadas pela API pública da instância (confirmado) e têm o perfil
 * extraído (nome, avatar, bio, links). Em páginas HTML encontradas,
 * extrai og:/JSON-LD/rel=me (nome, avatar, descrição e contas ligadas).
 * Mesmo username em vários sites é pista, não prova de identidade.
 */

interface MaigretSite {
  url?: string;
  urlProbe?: string;
  urlMain?: string;
  urlSubpath?: string;
  checkType?: string;
  presenseStrs?: string[];
  absenceStrs?: string[];
  errors?: Record<string, string>;
  tags?: string[];
  alexaRank?: number;
  engine?: string;
  regexCheck?: string;
  headers?: Record<string, string>;
  requestMethod?: string;
  requestPayload?: Record<string, unknown>;
  ignore403?: boolean;
  errorUrl?: string;
  type?: string;
}

const DATA = maigretData as unknown as {
  engines: Record<string, MaigretSite>;
  sites: Record<string, MaigretSite>;
};

const JSON_ENGINES = new Set([
  'DiscourseJson', 'Mastodon', 'Lemmy', 'Misskey', 'PeerTube',
]);
export const MAIGRET_BUDGET_MS = 24_000;
const MAIGRET_CONCURRENCY = 64;
const MAX_LINKED_USERNAMES = 12;

const enc = encodeURIComponent;

/**
 * Fetch com timeout cobrindo cabeçalhos E corpo. Sem isso, um corpo que
 * trava segura o runner além do orçamento e a expansão inteira espera.
 */
async function fetchProbe(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<{ status: number; url: string; text: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'User-Agent': 'HunterOSINT/1.0 (+https://hunter-osint.vercel.app)',
        ...((init.headers as Record<string, string>) ?? {}),
      },
    });
    const text = (await res.text()).slice(0, 120_000);
    return { status: res.status, url: res.url || url, text };
  } finally {
    clearTimeout(timer);
  }
}

function fill(template: string, username: string, site: MaigretSite): string {
  return template
    .replaceAll('{username}', enc(username))
    .replaceAll('{urlMain}', (site.urlMain ?? '').replace(/\/$/, ''))
    .replaceAll('{urlSubpath}', site.urlSubpath ?? '');
}

function resolveSite(name: string, raw: MaigretSite): MaigretSite & { name: string } {
  const engineDef = raw.engine ? DATA.engines[raw.engine] ?? {} : {};
  return { ...engineDef, ...raw, name } as MaigretSite & { name: string };
}

/** Prioridade: BR primeiro, depois ranking de tráfego, engines JSON, resto. */
function priority(site: MaigretSite): number {
  const br = site.tags?.includes('br') ?? false;
  // Ranking de tráfego manda; site brasileiro ganha impulso (rank/4) sem
  // empurrar os grandes sites globais para fora do orçamento. Sem ranking:
  // brasileiro entra no meio da fila, instância JSON depois, resto no fim.
  if (site.alexaRank) return site.alexaRank * (br ? 0.25 : 1);
  if (br) return 50_000;
  if (site.engine && JSON_ENGINES.has(site.engine)) return 200_000;
  return 1_000_000;
}

export interface MaigretResult {
  /** Contas encontradas, já ordenadas por prioridade (BR/ranking/API). */
  found: Array<{
    prio: number;
    entity: DiscoveredEntity & { networkKey: string };
    linkedUsernames: Array<{ username: string; from: string; url: string }>;
  }>;
  verified: number;
  total: number;
  inconclusive: number;
  skippedRegex: number;
  /** Posição inicial desta expansão na fila ordenada por prioridade. */
  queueOffset: number;
  /** Sites já cobertos no ciclo atual (acumulado entre expansões). */
  coveredInCycle: number;
  /** True quando o ciclo fechou a base inteira. */
  cycleComplete: boolean;
}

interface ExtractedProfile {
  displayName?: string;
  avatarUrl?: string;
  bio?: string;
  links: string[];
}

function stripTags(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function metaContent(html: string, prop: string): string | undefined {
  const re = new RegExp(
    `<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`,
    'i'
  );
  const reAlt = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`,
    'i'
  );
  const m = html.match(re) ?? html.match(reAlt);
  return m ? stripTags(m[1]).slice(0, 300) : undefined;
}

/** Extração leve de perfil de página HTML pública (og:, JSON-LD, rel=me). */
function extractFromHtml(html: string, baseUrl: string): ExtractedProfile {
  const links = new Set<string>();
  for (const m of html.matchAll(/<link[^>]+rel=["'][^"']*me[^"']*["'][^>]+href=["']([^"']+)["']/gi)) {
    links.add(m[1]);
  }
  for (const m of html.matchAll(/"sameAs"\s*:\s*(\[[^\]]*\]|"[^"]+")/g)) {
    try {
      const parsed = JSON.parse(m[1]) as string | string[];
      for (const u of Array.isArray(parsed) ? parsed : [parsed]) {
        if (typeof u === 'string' && u.startsWith('http')) links.add(u);
      }
    } catch {
      // JSON-LD malformado: ignora
    }
  }
  let avatar = metaContent(html, 'og:image') ?? metaContent(html, 'twitter:image');
  if (avatar && !avatar.startsWith('http')) {
    try {
      avatar = new URL(avatar, baseUrl).toString();
    } catch {
      avatar = undefined;
    }
  }
  return {
    displayName: metaContent(html, 'og:title')?.slice(0, 120),
    avatarUrl: avatar,
    bio:
      metaContent(html, 'og:description') ?? metaContent(html, 'description'),
    links: Array.from(links).slice(0, 8),
  };
}

/** Extração de perfil das APIs JSON das engines (fediverso/Discourse). */
function extractFromJson(
  engine: string | undefined,
  json: unknown,
  urlMain: string
): ExtractedProfile {
  const out: ExtractedProfile = { links: [] };
  if (!json || typeof json !== 'object') return out;
  const j = json as Record<string, any>;
  const abs = (u?: string) => {
    if (!u) return undefined;
    try {
      return new URL(u, urlMain).toString();
    } catch {
      return undefined;
    }
  };
  if (engine === 'Mastodon') {
    out.displayName = j.display_name || undefined;
    out.avatarUrl = j.avatar || undefined;
    out.bio = j.note ? stripTags(String(j.note)).slice(0, 300) : undefined;
    for (const f of Array.isArray(j.fields) ? j.fields : []) {
      const v = stripTags(String(f?.value ?? ''));
      if (v.startsWith('http')) out.links.push(v);
    }
  } else if (engine === 'DiscourseJson') {
    const u = j.user ?? {};
    out.displayName = u.name || undefined;
    out.avatarUrl = u.avatar_template
      ? abs(String(u.avatar_template).replace('{size}', '120'))
      : undefined;
    out.bio = u.bio_raw ? stripTags(String(u.bio_raw)).slice(0, 300) : undefined;
    if (u.website) out.links.push(String(u.website));
  } else if (engine === 'Lemmy') {
    const p = j.person_view?.person ?? {};
    out.displayName = p.display_name || undefined;
    out.avatarUrl = p.avatar || undefined;
    out.bio = p.bio ? stripTags(String(p.bio)).slice(0, 300) : undefined;
  } else if (engine === 'PeerTube') {
    out.displayName = j.displayName || undefined;
    out.avatarUrl = abs(j.avatars?.[0]?.path);
    out.bio = j.description ? stripTags(String(j.description)).slice(0, 300) : undefined;
  } else if (engine === 'Misskey') {
    out.displayName = j.name || undefined;
    out.avatarUrl = j.avatarUrl || undefined;
    out.bio = j.description ? stripTags(String(j.description)).slice(0, 300) : undefined;
    for (const f of Array.isArray(j.fields) ? j.fields : []) {
      const v = String(f?.value ?? '');
      if (v.startsWith('http')) out.links.push(v);
    }
  }
  out.links = out.links.slice(0, 8);
  return out;
}

/** Username a partir de uma URL de perfil ligada (rel=me/sameAs/campos). */
function usernameFromProfileUrl(url: string): string | null {
  try {
    const u = new URL(url);
    const parts = u.pathname.split('/').filter(Boolean);
    const last = parts[parts.length - 1]?.replace(/^@/, '');
    if (last && /^[a-zA-Z0-9_.-]{3,40}$/.test(last) && !last.includes('.')) {
      return last;
    }
  } catch {
    // URL inválida
  }
  return null;
}

export async function investigateMaigret(
  username: string,
  alreadyFoundNetworks: Set<string>
): Promise<MaigretResult> {
  const sorted = Object.entries(DATA.sites)
    .map(([name, raw]) => resolveSite(name, raw))
    .filter((s) => s.url || s.urlProbe)
    .sort((a, b) => priority(a) - priority(b));

  // Rotação da fila: cada expansão começa onde a anterior parou (estado
  // por username, TTL 7 dias), dando a volta ao fim da base. Assim,
  // expansões repetidas cobrem os 5.677 sites em vez de rechecar sempre
  // o começo da fila. Primeira expansão começa do topo (prioridade).
  const queueKey = `maigret_queue_${username.toLowerCase()}`;
  let queueOffset = 0;
  let coveredBefore = 0;
  try {
    const rawState = await getPersistentValue(queueKey);
    if (rawState) {
      const state = JSON.parse(rawState) as { offset?: number; covered?: number };
      if (typeof state.offset === 'number') {
        queueOffset = ((state.offset % sorted.length) + sorted.length) % sorted.length;
      }
      if (typeof state.covered === 'number') coveredBefore = state.covered;
    }
  } catch {
    // estado ilegível: recomeça do topo
  }
  const entries = [...sorted.slice(queueOffset), ...sorted.slice(0, queueOffset)];

  const found: MaigretResult['found'] = [];
  let verified = 0;
  let inconclusive = 0;
  let skippedRegex = 0;
  const deadline = Date.now() + MAIGRET_BUDGET_MS;
  let idx = 0;

  const checkOne = async (site: MaigretSite & { name: string }) => {
    const networkKey = site.name.toLowerCase().trim();
    if (alreadyFoundNetworks.has(networkKey)) return;
    if (site.regexCheck) {
      try {
        if (!new RegExp(site.regexCheck).test(username)) {
          skippedRegex++;
          return;
        }
      } catch {
        // regex inválida no banco: segue sem filtrar
      }
    }
    const profileUrl = fill(site.url ?? site.urlProbe ?? '', username, site);
    const probeUrl = fill(site.urlProbe ?? site.url ?? '', username, site);
    const isJsonEngine = Boolean(site.engine && JSON_ENGINES.has(site.engine));
    try {
      const init: RequestInit = {
        redirect: 'follow',
        headers: { ...(site.headers ?? {}) },
      };
      if (site.requestMethod) init.method = site.requestMethod;
      if (site.requestPayload) {
        init.body = JSON.stringify(site.requestPayload).replaceAll(
          '{username}',
          username
        );
        init.headers = { 'Content-Type': 'application/json', ...init.headers };
      }
      verified++;
      const res = await fetchProbe(probeUrl, init, 1600);

      if (res.status === 404 || res.status === 410) return;
      if (
        res.status === 401 ||
        res.status === 429 ||
        res.status >= 500 ||
        (res.status === 403 && !site.ignore403)
      ) {
        inconclusive++;
        return;
      }

      const checkType = site.checkType ?? 'message';
      let exists: boolean | null = null;
      let confidence: DiscoveredEntity['confidence'] = 'provável';
      let extracted: ExtractedProfile = { links: [] };

      if (checkType === 'status_code') {
        if (res.status >= 200 && res.status < 300) {
          exists = true;
          confidence = isJsonEngine ? 'confirmado' : 'provável';
          if (isJsonEngine) {
            let json: unknown = null;
            try { json = JSON.parse(res.text); } catch { /* corpo não-JSON */ }
            extracted = extractFromJson(site.engine, json, site.urlMain ?? profileUrl);
          }
        } else if (res.status === 403 && site.ignore403) {
          exists = true;
          confidence = 'possível';
        }
      } else if (checkType === 'response_url') {
        const finalUrl = res.url || probeUrl;
        if (site.errorUrl && finalUrl.includes(site.errorUrl)) return;
        exists = res.status >= 200 && res.status < 300 && finalUrl.toLowerCase().includes(username.toLowerCase());
        confidence = 'provável';
      } else {
        // message: presença/ausência/erros no corpo
        if (res.status < 200 || res.status >= 300) {
          inconclusive++;
          return;
        }
        const text = res.text;
        if (site.errors) {
          for (const [needle, _reason] of Object.entries(site.errors)) {
            if (text.includes(needle)) {
              inconclusive++;
              return;
            }
          }
        }
        if (site.absenceStrs?.some((s) => text.includes(s))) return;
        if (site.presenseStrs && site.presenseStrs.length > 0) {
          exists = site.presenseStrs.some((s) => text.includes(s));
          confidence = 'provável';
        } else {
          exists = true;
          confidence = 'possível';
        }
        if (exists) extracted = extractFromHtml(text, profileUrl);
      }

      if (!exists) return;

      const tags = site.tags ?? [];
      const TAG_LABEL: Record<string, string> = {
        social: 'Rede social', coding: 'Código', tech: 'Tecnologia',
        gaming: 'Games', music: 'Música', photo: 'Imagens', video: 'Vídeo',
        blog: 'Blog', business: 'Negócios', education: 'Educação',
        news: 'Notícias', art: 'Arte', hobby: 'Hobby', sport: 'Esporte',
        finance: 'Finanças', shopping: 'Compras', messaging: 'Mensagens',
        discussion: 'Discussão', forum: 'Fórum', wiki: 'Wiki',
      };
      const category = tags.includes('br')
        ? 'Site brasileiro'
        : site.engine
          ? `Instância ${site.engine}`
          : (tags.map((t) => TAG_LABEL[t]).find(Boolean) ?? 'Web');
      const linkedUsernames: MaigretResult['found'][number]['linkedUsernames'] = [];
      for (const link of extracted.links) {
        const linked = usernameFromProfileUrl(link);
        if (linked && linked.toLowerCase() !== username.toLowerCase()) {
          linkedUsernames.push({ username: linked, from: site.name, url: link });
        }
      }
      found.push({
        prio: priority(site),
        entity: {
          networkKey,
          type: 'social',
          label: `${site.name}: @${username}`,
          value: profileUrl,
          relation: `Conta encontrada (${site.name})`,
          subtitle: `${category}${extracted.displayName ? ` • ${extracted.displayName}` : ''}`,
          avatarUrl: extracted.avatarUrl,
          source: 'Maigret (banco de sites)',
          sourceUrl: profileUrl,
          confidence,
          details: {
            bio: extracted.bio ?? null,
            siteBrasileiro: tags.includes('br') ? 'sim' : null,
            engine: site.engine ?? null,
          },
        },
        linkedUsernames,
      });
    } catch {
      inconclusive++;
    }
  };

  const runners = Array.from(
    { length: Math.min(MAIGRET_CONCURRENCY, entries.length) },
    async () => {
      while (idx < entries.length && Date.now() < deadline) {
        await checkOne(entries[idx++]);
      }
    }
  );
  await Promise.all(runners);

  found.sort((a, b) => a.prio - b.prio);

  const consumed = Math.min(idx, entries.length);
  const coveredInCycle = Math.min(entries.length, coveredBefore + consumed);
  const cycleComplete = coveredInCycle >= entries.length;
  const nextOffset = cycleComplete ? 0 : (queueOffset + consumed) % entries.length;
  await setPersistentValue(
    queueKey,
    JSON.stringify({
      offset: nextOffset,
      covered: cycleComplete ? 0 : coveredInCycle,
      updatedAt: new Date().toISOString(),
    }),
    7 * 24 * 60 * 60 * 1000
  ).catch(() => undefined);

  return {
    found: found.slice(0, 400),
    verified,
    total: entries.length,
    inconclusive,
    skippedRegex,
    queueOffset,
    coveredInCycle,
    cycleComplete,
  };
}

export { MAX_LINKED_USERNAMES };
