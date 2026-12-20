import { DiscoveredEntity, UserApiKeys } from '../types';
import { fetchJson } from './utils';
import { hasWebSearchKey, webSearch } from './webSearch';

/**
 * Cruzamento de dados (só fontes públicas/gratuitas):
 * sócio→outras empresas, endereço/telefone/e-mail compartilhados,
 * parentesco provável (HIPÓTESE), sócio em sanção/processo e
 * servidor público sócio. Homônimos são o principal risco: tudo que
 * vem de busca por nome é marcado como verificar/hipótese.
 */

export const COMMON_SURNAMES = new Set([
  'silva', 'santos', 'oliveira', 'souza', 'sousa', 'costa', 'pereira',
  'almeida', 'ferreira', 'rodrigues', 'gomes', 'martins', 'araujo',
  'ribeiro', 'carvalho', 'alves', 'lima', 'nascimento', 'moreira',
  'fernandes', 'rocha', 'dias', 'teixeira', 'correia', 'cardoso',
]);

const PARTICLES = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'di', 'du', 'del']);

export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Último sobrenome (ignora partículas e sufixos como Júnior/Filho/Neto). */
export function surnameOf(name: string): string | null {
  const parts = normalizeName(name).split(' ').filter((p) => p && !PARTICLES.has(p));
  const suffixes = new Set(['junior', 'filho', 'neto', 'sobrinho', 'segundo', 'terceiro']);
  while (parts.length > 1 && suffixes.has(parts[parts.length - 1])) parts.pop();
  if (parts.length < 2) return null;
  const surname = parts[parts.length - 1];
  return surname.length >= 3 ? surname : null;
}

export function isUncommonSurname(surname: string | null): surname is string {
  return Boolean(surname && !COMMON_SURNAMES.has(surname));
}

/** Pares com sobrenome incomum compartilhado → hipótese de parentesco. */
export function kinshipHypotheses(names: string[], context: string): DiscoveredEntity[] {
  const out: DiscoveredEntity[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < names.length && out.length < 5; i++) {
    for (let j = i + 1; j < names.length && out.length < 5; j++) {
      const a = surnameOf(names[i]);
      const b = surnameOf(names[j]);
      if (!a || a !== b || !isUncommonSurname(a)) continue;
      if (normalizeName(names[i]) === normalizeName(names[j])) continue;
      const key = `${a}|${[names[i], names[j]].sort().join('|')}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const pretty = a.charAt(0).toUpperCase() + a.slice(1);
      out.push({
        type: 'metadata',
        label: `Possível parentesco (hipótese): ${names[i]} e ${names[j]}`,
        value: `Sobrenome incomum compartilhado: ${pretty} (${context})`,
        relation: 'Parentesco provável (hipótese — verificar)',
        subtitle: 'Inferência por sobrenome, NÃO confirmada. Confirme por outra fonte antes de afirmar.',
        source: 'Cruzamento Hunter (heurística)',
        confidence: 'possível',
        details: { cruzamento: 'parentesco-hipotese', sobrenome: pretty },
      });
    }
  }
  return out;
}

export async function queridoDiarioCrossing(
  term: string,
  relation: string,
  limit = 3
): Promise<{ discoveries: DiscoveredEntity[]; warning?: string }> {
  const res = await fetchJson<{
    gazettes?: Array<{ territory_name?: string; date?: string; url?: string; excerpts?: string[] }>;
  }>(
    `https://api.queridodiario.ok.org.br/gazettes?querystring=${encodeURIComponent(`"${term}"`)}&size=${limit}&excerpt_size=200`,
    {},
    { timeoutMs: 7000, retries: 2 }
  );
  if (!res.ok) return { discoveries: [], warning: `Querido Diário indisponível (${res.error ?? `HTTP ${res.status}`}).` };
  return {
    discoveries: (res.data?.gazettes ?? []).slice(0, limit).map((g) => ({
      type: 'metadata' as const,
      label: `Diário oficial: ${g.territory_name ?? 'município'} ${g.date ?? ''}`.trim(),
      value: g.url ?? 'https://queridodiario.ok.org.br',
      relation,
      subtitle: (g.excerpts?.[0] ?? '').replace(/<[^>]+>/g, '').slice(0, 180) || undefined,
      source: 'Querido Diário (OKBR)',
      confidence: 'provável' as const,
      details: { cruzamento: 'diario-oficial' },
    })),
  };
}

export function namePivots(name: string): DiscoveredEntity[] {
  const q = encodeURIComponent(name);
  return [
    {
      type: 'social',
      label: `Transparência: ${name}`,
      value: `https://portaldatransparencia.gov.br/busca?termo=${q}`,
      relation: 'Pivô sócio (servidor/sanções — verificar homônimo)',
      source: 'OSINT Pivot',
      confidence: 'possível',
      details: { cruzamento: 'pivo-socio' },
    },
    {
      type: 'social',
      label: `Escavador: ${name}`,
      value: `https://www.escavador.com/busca?q=${q}`,
      relation: 'Pivô sócio (processos/diários — verificar homônimo)',
      source: 'OSINT Pivot',
      confidence: 'possível',
      details: { cruzamento: 'pivo-socio' },
    },
    {
      type: 'social',
      label: `Jusbrasil: ${name}`,
      value: `https://www.jusbrasil.com.br/busca?q=${q}`,
      relation: 'Pivô sócio (processos — verificar homônimo)',
      source: 'OSINT Pivot',
      confidence: 'possível',
      details: { cruzamento: 'pivo-socio' },
    },
  ];
}

interface CrossResult {
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  warnings: string[];
}

/**
 * Sócio → outras empresas/menções: busca web (chave do usuário) +
 * Querido Diário por sócio. Tetos: 5 sócios, 3 resultados web e
 * 2 diários por sócio.
 */
export async function partnerOtherCompanies(
  socios: string[],
  apiKeys?: UserApiKeys
): Promise<CrossResult> {
  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = [];
  const warnings: string[] = [];
  const list = [...new Set(socios.map((s) => s.trim()).filter(Boolean))].slice(0, 5);
  if (!list.length) return { discoveries, sourceSummary, warnings };

  const tasks = list.map(async (nome) => {
    const local: DiscoveredEntity[] = [];
    const [web, qd] = await Promise.allSettled([
      hasWebSearchKey(apiKeys)
        ? webSearch(`"${nome}" (CNPJ OR sócio OR empresa)`, apiKeys, `Outra empresa/menção do sócio (verificar homônimo)`)
        : Promise.resolve(null),
      queridoDiarioCrossing(nome, 'Menção do sócio em diário oficial (verificar homônimo)', 2),
    ]);
    if (web.status === 'fulfilled' && web.value) {
      local.push(
        ...web.value.discoveries.slice(0, 3).map((d) => ({
          ...d,
          subtitle: [nome, d.subtitle].filter(Boolean).join(' — '),
          details: { ...(d.details ?? {}), cruzamento: 'socio-outra-empresa', socio: nome },
        }))
      );
      if (web.value.discoveries.length) sourceSummary.push('Busca web (sócios)');
      warnings.push(...web.value.warnings);
    }
    if (qd.status === 'fulfilled') {
      local.push(...qd.value.discoveries);
      if (qd.value.discoveries.length) sourceSummary.push('Querido Diário (sócios)');
      if (qd.value.warning) warnings.push(qd.value.warning);
    }
    return local;
  });

  const settled = await Promise.allSettled(tasks);
  for (const r of settled) if (r.status === 'fulfilled') discoveries.push(...r.value);

  if (!hasWebSearchKey(apiKeys)) {
    warnings.push(
      'Cruzamento sócio→outras empresas: configure SerpApi/Google Custom Search (grátis) para busca web automática; pivôs e diários já incluídos.'
    );
  }
  // Pivôs só dos 2 primeiros sócios para não poluir o quadro.
  for (const nome of list.slice(0, 2)) discoveries.push(...namePivots(nome));
  return { discoveries, sourceSummary: [...new Set(sourceSummary)], warnings: [...new Set(warnings)] };
}

/**
 * Sócio em sanção (CEIS/CNEP por nome) e servidor federal (por nome),
 * via Portal da Transparência com a chave do usuário. Limite 3 sócios.
 * Resultado por nome = provável, sempre "verificar homônimo".
 */
export async function partnerSanctionsAndServant(
  socios: string[],
  apiKeys?: UserApiKeys
): Promise<CrossResult> {
  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = [];
  const warnings: string[] = [];
  const key = apiKeys?.transparenciaKey?.trim();
  const list = [...new Set(socios.map((s) => s.trim()).filter(Boolean))].slice(0, 3);
  if (!key || !list.length) return { discoveries, sourceSummary, warnings };

  const headers = { 'chave-api-dados': key };
  const tasks = list.map(async (nome) => {
    const local: DiscoveredEntity[] = [];
    const calls: Array<[string, string]> = [
      ['CEIS', `https://api.portaldatransparencia.gov.br/api-de-dados/ceis?nomeSancionado=${encodeURIComponent(nome)}&pagina=1`],
      ['CNEP', `https://api.portaldatransparencia.gov.br/api-de-dados/cnep?nomeSancionado=${encodeURIComponent(nome)}&pagina=1`],
      ['Servidor', `https://api.portaldatransparencia.gov.br/api-de-dados/servidores?nome=${encodeURIComponent(nome)}&pagina=1`],
    ];
    const results = await Promise.allSettled(
      calls.map(([, url]) => fetchJson<unknown[]>(url, { headers }, { timeoutMs: 6000, retries: 2 }))
    );
    results.forEach((r, i) => {
      const kind = calls[i][0];
      if (r.status !== 'fulfilled' || !r.value.ok) {
        warnings.push(`Transparência (${kind} por nome do sócio) indisponível; use o pivô.`);
        return;
      }
      const lista = Array.isArray(r.value.data) ? r.value.data : [];
      if (!lista.length) return;
      sourceSummary.push(`Portal da Transparência (${kind} por nome)`);
      if (kind === 'Servidor') {
        local.push({
          type: 'metadata',
          label: `Sócio é servidor federal? ${nome}`,
          value: `https://portaldatransparencia.gov.br/busca?termo=${encodeURIComponent(nome)}`,
          relation: 'Sócio servidor federal (verificar homônimo)',
          subtitle: `${lista.length} registro(s) de servidor com esse nome — confirme CPF mascarado/órgão`,
          source: 'Portal da Transparência API',
          confidence: 'provável',
          details: { cruzamento: 'socio-servidor', socio: nome },
        });
      } else {
        local.push({
          type: 'breach',
          label: `${kind}: sócio sancionado? ${nome}`,
          value: `https://portaldatransparencia.gov.br/busca?termo=${encodeURIComponent(nome)}`,
          relation: `Sanção ${kind} do sócio (verificar homônimo)`,
          subtitle: `${lista.length} sanção(ões) com esse nome — confirme documento antes de afirmar`,
          source: 'Portal da Transparência API',
          confidence: 'provável',
          details: { cruzamento: 'socio-sancao', socio: nome },
        });
      }
    });
    return local;
  });

  const settled = await Promise.allSettled(tasks);
  for (const r of settled) if (r.status === 'fulfilled') discoveries.push(...r.value);
  return { discoveries, sourceSummary: [...new Set(sourceSummary)], warnings: [...new Set(warnings)] };
}

/** Busca web exata de telefone/e-mail/endereço → outras empresas. */
export async function sharedContactCrossing(
  items: Array<{ kind: 'telefone' | 'e-mail' | 'endereço'; value: string }>,
  apiKeys?: UserApiKeys
): Promise<CrossResult> {
  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = [];
  const warnings: string[] = [];
  if (!items.length) return { discoveries, sourceSummary, warnings };
  if (!hasWebSearchKey(apiKeys)) {
    warnings.push('Cruzamento de contato compartilhado: busca web automática requer SerpApi/Google Custom Search (grátis).');
    return { discoveries, sourceSummary, warnings };
  }
  const settled = await Promise.allSettled(
    items.slice(0, 3).map(async (item) => {
      const web = await webSearch(
        `"${item.value}"`,
        apiKeys,
        `Mesmo ${item.kind} em outra empresa (verificar)`
      );
      warnings.push(...web.warnings);
      if (web.discoveries.length) sourceSummary.push('Busca web (contato compartilhado)');
      return web.discoveries.slice(0, 3).map((d) => ({
        ...d,
        details: { ...(d.details ?? {}), cruzamento: `compartilhado-${item.kind}` },
      }));
    })
  );
  for (const r of settled) if (r.status === 'fulfilled') discoveries.push(...r.value);
  return { discoveries, sourceSummary: [...new Set(sourceSummary)], warnings: [...new Set(warnings)] };
}
