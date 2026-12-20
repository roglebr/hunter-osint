import { domainToUnicode } from 'node:url';
import { DiscoveredEntity } from '../types';
import { fetchJson, normalizeDomain } from './utils';

/**
 * DNSTwist — permutações de domínio para detectar domínios parecidos
 * registrados (possível phishing/golpe). Inspirado no módulo dnstwist do
 * maltego-ltc (MaltegoTech, licença MIT), reimplementado em TypeScript.
 * Só consulta DNS público (DoH): nunca acessa os domínios gerados.
 */

const QWERTY_NEIGHBORS: Record<string, string> = {
  q: 'wa', w: 'qeas', e: 'wrds', r: 'etdf', t: 'ryfg', y: 'tugh', u: 'yijh',
  i: 'uokj', o: 'iplk', p: 'ol', a: 'qwsz', s: 'awedxz', d: 'serfcx',
  f: 'drtgcv', g: 'ftyhvb', h: 'gyujnb', j: 'huikmn', k: 'jiolm', l: 'kop',
  z: 'asx', x: 'zsdc', c: 'xdfv', v: 'cfgb', b: 'vghn', n: 'bhjm', m: 'njk',
  '1': '2q', '2': '13qw', '3': '24we', '4': '35er', '5': '46rt',
  '6': '57ty', '7': '68yu', '8': '79ui', '9': '80io', '0': '9op',
};

const COMMON_TLDS = ['com', 'com.br', 'net', 'org', 'info', 'site', 'online', 'app', 'io', 'co'];
const AFFIXES = ['login', 'seguro', 'oficial', 'suporte', 'atendimento', 'conta', 'verificar', 'acesso'];

export interface Permutation {
  domain: string;
  technique: string;
}

function splitDomain(domain: string): { name: string; tld: string } | null {
  const clean = normalizeDomain(domain);
  const parts = clean.split('.');
  if (parts.length < 2) return null;
  // TLD composto brasileiro (com.br, net.br, org.br, gov.br...)
  if (parts.length >= 3 && parts[parts.length - 1] === 'br' && parts[parts.length - 2].length <= 3) {
    return { name: parts.slice(0, -2).join('.'), tld: parts.slice(-2).join('.') };
  }
  return { name: parts.slice(0, -1).join('.'), tld: parts[parts.length - 1] };
}

export function generatePermutations(rawDomain: string, cap = 300): Permutation[] {
  const split = splitDomain(rawDomain);
  if (!split) return [];
  const { name, tld } = split;
  const base = name.split('.').pop() ?? name; // rótulo principal
  const prefix = name.includes('.') ? `${name.slice(0, name.lastIndexOf('.'))}.` : '';
  const seen = new Map<string, string>();
  const original = `${name}.${tld}`;

  const add = (candidateName: string, candidateTld: string, technique: string) => {
    const clean = candidateName.toLowerCase().replace(/^-+|-+$/g, '');
    if (!clean || clean.length < 2 || clean.includes('..')) return;
    const domain = `${prefix}${clean}.${candidateTld}`;
    if (domain === original || seen.has(domain)) return;
    seen.set(domain, technique);
  };

  // Troca de TLD comum
  for (const t of COMMON_TLDS) if (t !== tld) add(base, t, 'troca de TLD');
  // Prefixo/sufixo comuns de golpe + www-
  for (const a of AFFIXES) {
    add(`${a}-${base}`, tld, 'prefixo comum');
    add(`${base}-${a}`, tld, 'sufixo comum');
    add(`${a}${base}`, tld, 'prefixo comum');
  }
  add(`www-${base}`, tld, 'www com hífen');
  // Hífen: inserção entre caracteres e remoção
  for (let i = 1; i < base.length; i++) add(`${base.slice(0, i)}-${base.slice(i)}`, tld, 'inserção de hífen');
  if (base.includes('-')) add(base.replace(/-/g, ''), tld, 'remoção de hífen');
  // Omissão de um caractere
  for (let i = 0; i < base.length; i++) add(base.slice(0, i) + base.slice(i + 1), tld, 'omissão');
  // Troca adjacente (transposição)
  for (let i = 0; i < base.length - 1; i++) {
    if (base[i] === base[i + 1]) continue;
    add(base.slice(0, i) + base[i + 1] + base[i] + base.slice(i + 2), tld, 'troca adjacente');
  }
  // Repetição de caractere
  for (let i = 0; i < base.length; i++) add(base.slice(0, i + 1) + base[i] + base.slice(i + 1), tld, 'repetição');
  // Substituição por tecla vizinha QWERTY
  for (let i = 0; i < base.length; i++) {
    for (const n of QWERTY_NEIGHBORS[base[i]] ?? '') {
      add(base.slice(0, i) + n + base.slice(i + 1), tld, 'tecla vizinha');
    }
  }
  // Inserção de tecla vizinha
  for (let i = 0; i < base.length; i++) {
    for (const n of (QWERTY_NEIGHBORS[base[i]] ?? '').slice(0, 2)) {
      add(base.slice(0, i) + n + base.slice(i), tld, 'inserção');
      add(base.slice(0, i + 1) + n + base.slice(i + 1), tld, 'inserção');
    }
  }
  // Substituições visuais clássicas (homógrafos ASCII)
  const visual: Record<string, string[]> = { o: ['0'], l: ['1', 'i'], i: ['1', 'l'], e: ['3'], a: ['4'], s: ['5'], rn: ['m'], m: ['rn'], cl: ['d'], vv: ['w'] };
  for (const [from, tos] of Object.entries(visual)) {
    let idx = base.indexOf(from);
    while (idx !== -1) {
      for (const to of tos) add(base.slice(0, idx) + to + base.slice(idx + from.length), tld, 'substituição visual');
      idx = base.indexOf(from, idx + 1);
    }
  }

  return Array.from(seen.entries())
    .slice(0, cap)
    .map(([domain, technique]) => ({ domain, technique }));
}

/** Decodifica punycode (xn--) e sinaliza possível homógrafo. */
export function punycodeAlert(domain: string): { decoded: string; isPunycode: boolean } {
  const clean = normalizeDomain(domain);
  const isPunycode = clean.split('.').some((label) => label.startsWith('xn--'));
  let decoded = clean;
  try {
    decoded = domainToUnicode(clean);
  } catch {
    decoded = clean;
  }
  return { decoded, isPunycode };
}

interface DohAnswer {
  Status?: number;
  Answer?: Array<{ name: string; type: number; data: string }>;
}

async function resolveCandidate(domain: string): Promise<{ a: string[]; mx: string[] } | null> {
  const [aRes, mxRes] = await Promise.all([
    fetchJson<DohAnswer>(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=A`,
      { headers: { Accept: 'application/dns-json' } },
      { timeoutMs: 4500, retries: 1 }
    ),
    fetchJson<DohAnswer>(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=MX`,
      { headers: { Accept: 'application/dns-json' } },
      { timeoutMs: 4500, retries: 1 }
    ),
  ]);
  // NXDOMAIN (Status 3) nos dois = não registrado/sem DNS. Erro de rede = inconclusivo (null).
  if (!aRes.ok && !mxRes.ok) return null;
  const a = (aRes.data?.Answer ?? []).filter((x) => x.type === 1).map((x) => x.data);
  const aaaa = (aRes.data?.Answer ?? []).filter((x) => x.type === 28).map((x) => x.data);
  const mx = (mxRes.data?.Answer ?? []).filter((x) => x.type === 15).map((x) => x.data.replace(/^\d+\s+/, '').replace(/\.$/, '')).filter((h) => h && h !== '.');
  if (a.length || aaaa.length || mx.length) return { a: [...a, ...aaaa], mx };
  return { a: [], mx: [] };
}

export async function investigateDnstwist(
  rawDomain: string,
  opts: { cap?: number; budgetMs?: number; concurrency?: number } = {}
): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const domain = normalizeDomain(rawDomain);
  const discoveries: DiscoveredEntity[] = [];
  const warnings: string[] = [];
  const updatedDetails: Record<string, string | number | boolean | null> = {};

  const { decoded, isPunycode } = punycodeAlert(domain);
  if (isPunycode) {
    updatedDetails.punycodeDecodificado = decoded;
    discoveries.push({
      type: 'metadata',
      label: `Punycode/homógrafo: ${decoded}`,
      value: decoded,
      relation: 'Alerta punycode (possível homógrafo)',
      subtitle: `${domain} decodifica para "${decoded}" — confira caracteres parecidos`,
      source: 'DNSTwist (punycode)',
      confidence: 'provável',
    });
    warnings.push(`Domínio em punycode: ${domain} = ${decoded}. Possível homógrafo — verifique visualmente.`);
  }

  const permutations = generatePermutations(domain, opts.cap ?? 300);
  if (!permutations.length) {
    return { discoveries, sourceSummary: [], updatedDetails, warnings: [...warnings, 'DNSTwist: domínio inválido para permutações.'] };
  }

  const budgetMs = opts.budgetMs ?? 12000;
  const concurrency = opts.concurrency ?? 12;
  const started = Date.now();
  let verified = 0;
  let inconclusive = 0;
  const registered: Array<{ domain: string; technique: string; a: string[]; mx: string[] }> = [];

  let index = 0;
  const workers = Array.from({ length: Math.min(concurrency, permutations.length) }, async () => {
    while (index < permutations.length) {
      if (Date.now() - started > budgetMs) return;
      const perm = permutations[index++];
      const res = await resolveCandidate(perm.domain);
      if (res === null) {
        inconclusive++;
        continue;
      }
      verified++;
      if (res.a.length || res.mx.length) registered.push({ ...perm, a: res.a, mx: res.mx });
    }
  });
  await Promise.allSettled(workers);

  const checked = verified + inconclusive;
  updatedDetails.dnstwistGeradas = permutations.length;
  updatedDetails.dnstwistVerificadas = checked;
  updatedDetails.dnstwistRegistradas = registered.length;

  for (const r of registered.slice(0, 25)) {
    discoveries.push({
      type: 'domain',
      label: r.domain,
      value: r.domain,
      relation: 'Domínio parecido registrado (possível golpe)',
      subtitle: [
        r.technique,
        r.a.length ? `IP: ${r.a.slice(0, 2).join(', ')}` : null,
        r.mx.length ? `MX: ${r.mx.slice(0, 2).join(', ')}` : null,
      ]
        .filter(Boolean)
        .join(' • '),
      source: 'DNSTwist + Cloudflare DoH',
      confidence: 'provável',
      details: { tecnica: r.technique, ips: r.a.join(', ') || null, mx: r.mx.join(', ') || null },
    });
  }
  if (registered.length > 25) {
    updatedDetails.dnstwistRegistradasLista = registered.map((r) => r.domain).join(', ');
  }

  warnings.push(
    `DNSTwist: ${permutations.length} permutações geradas, ${checked} verificadas via DNS, ${registered.length} registrada(s) com A/MX` +
      (checked < permutations.length ? ' (orçamento de tempo atingido — verificação parcial)' : '') +
      (inconclusive ? `, ${inconclusive} inconclusiva(s)` : '') +
      '. Domínio parecido registrado é alerta, não prova de golpe — pode ser do próprio dono.'
  );

  return {
    discoveries,
    sourceSummary: ['DNSTwist (permutações + DoH)'],
    updatedDetails,
    warnings,
  };
}
