import { DiscoveredEntity, UserApiKeys } from '../types';
import { fetchJson } from './utils';

/**
 * Busca web real via API oficial com chave do usuário (sem scraping):
 * - SerpApi (serpApiKey): plano gratuito em serpapi.com
 * - Google Custom Search JSON API (googleSearchKey + googleSearchCx):
 *   100 consultas/dia grátis em developers.google.com/custom-search
 * Sem chave configurada retorna vazio + aviso curto (nunca quebra a busca).
 */

export interface WebSearchResult {
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  warnings: string[];
  configured: boolean;
}

interface SerpApiResponse {
  organic_results?: Array<{ title?: string; link?: string; snippet?: string; source?: string }>;
  error?: string;
}

interface GoogleCseResponse {
  items?: Array<{ title?: string; link?: string; snippet?: string; displayLink?: string }>;
  error?: { message?: string };
}

const MAX_RESULTS = 5;

export function hasWebSearchKey(apiKeys?: UserApiKeys): boolean {
  return Boolean(
    apiKeys?.serpApiKey?.trim() ||
      (apiKeys?.googleSearchKey?.trim() && apiKeys?.googleSearchCx?.trim())
  );
}

export async function webSearch(
  query: string,
  apiKeys: UserApiKeys | undefined,
  relation = 'Menção na web'
): Promise<WebSearchResult> {
  const serpKey = apiKeys?.serpApiKey?.trim();
  const googleKey = apiKeys?.googleSearchKey?.trim();
  const googleCx = apiKeys?.googleSearchCx?.trim();

  if (!serpKey && !(googleKey && googleCx)) {
    return {
      discoveries: [],
      sourceSummary: [],
      configured: false,
      warnings: [
        'Busca web real: configure SerpApi ou Google Custom Search (grátis) em Configurações para resultados dentro do quadro.',
      ],
    };
  }

  const seen = new Set<string>();
  const discoveries: DiscoveredEntity[] = [];
  const push = (title?: string, link?: string, snippet?: string, source = '') => {
    if (!link || seen.has(link) || discoveries.length >= MAX_RESULTS) return;
    seen.add(link);
    discoveries.push({
      type: 'social',
      label: (title || link).slice(0, 120),
      value: link,
      relation,
      subtitle: snippet?.replace(/\s+/g, ' ').trim().slice(0, 200) || undefined,
      source,
      sourceUrl: link,
      confidence: 'possível',
    });
  };

  if (serpKey) {
    const url =
      `https://serpapi.com/search.json?engine=google&hl=pt-br&gl=br&num=${MAX_RESULTS}` +
      `&q=${encodeURIComponent(query)}&api_key=${encodeURIComponent(serpKey)}`;
    const res = await fetchJson<SerpApiResponse>(url, {}, { timeoutMs: 9000, retries: 2 });
    if (res.ok && res.data && !res.data.error) {
      for (const r of res.data.organic_results ?? []) {
        push(r.title, r.link, r.snippet, 'SerpApi (Google)');
      }
      return {
        discoveries,
        sourceSummary: discoveries.length ? ['SerpApi (Google)'] : [],
        configured: true,
        warnings: discoveries.length ? [] : ['SerpApi: nenhum resultado web para esta consulta.'],
      };
    }
    return {
      discoveries: [],
      sourceSummary: [],
      configured: true,
      warnings: [`SerpApi indisponível (${res.data?.error ?? res.error ?? 'erro'}); verifique a chave/cota.`],
    };
  }

  const url =
    `https://www.googleapis.com/customsearch/v1?num=${MAX_RESULTS}` +
    `&q=${encodeURIComponent(query)}&key=${encodeURIComponent(googleKey!)}&cx=${encodeURIComponent(googleCx!)}`;
  const res = await fetchJson<GoogleCseResponse>(url, {}, { timeoutMs: 9000, retries: 2 });
  if (res.ok && res.data && !res.data.error) {
    for (const r of res.data.items ?? []) {
      push(r.title, r.link, r.snippet, 'Google Custom Search');
    }
    return {
      discoveries,
      sourceSummary: discoveries.length ? ['Google Custom Search'] : [],
      configured: true,
      warnings: discoveries.length ? [] : ['Google Custom Search: nenhum resultado web para esta consulta.'],
    };
  }
  return {
    discoveries: [],
    sourceSummary: [],
    configured: true,
    warnings: [
      `Google Custom Search indisponível (${res.data?.error?.message ?? res.error ?? 'erro'}); verifique chave/CX/cota.`,
    ],
  };
}
