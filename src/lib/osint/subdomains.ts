import { DiscoveredEntity } from '../types';
import { fetchJson, normalizeDomain } from './utils';

/**
 * Subdomínios: nomes já vistos em certificados (crt.sh, coletados pelo
 * domainLookup) + wordlist curta de prefixos comuns verificada só via DNS
 * público (DoH A/CNAME). Inspirado na enumeração de subdomínios do X-osint
 * (GPL-3.0), reimplementada do zero — nunca acessa os subdomínios.
 */

export const SUBDOMAIN_WORDLIST = [
  'www', 'mail', 'webmail', 'admin', 'api', 'dev', 'staging', 'homolog',
  'portal', 'intranet', 'vpn', 'ftp', 'blog', 'loja', 'suporte', 'app',
  'm', 'cpanel', 'autodiscover',
];

interface DohAnswer {
  Status?: number;
  Answer?: Array<{ name: string; type: number; data: string }>;
}

async function resolves(host: string): Promise<{ ips: string[]; cname?: string } | null> {
  const res = await fetchJson<DohAnswer>(
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=A`,
    { headers: { Accept: 'application/dns-json' } },
    { timeoutMs: 4500, retries: 1 }
  );
  if (!res.ok || !res.data) return null; // inconclusivo
  const answers = res.data.Answer ?? [];
  const ips = answers.filter((a) => a.type === 1).map((a) => a.data);
  const cname = answers.find((a) => a.type === 5)?.data.replace(/\.$/, '');
  return { ips, cname };
}

/** Extrai subdomínios de nomes de certificado (name_value do crt.sh). */
export function subdomainsFromCertNames(domain: string, names: string[]): string[] {
  const subs = new Set<string>();
  for (const raw of names) {
    for (const line of raw.split('\n')) {
      const clean = line.trim().toLowerCase().replace(/^\*\./, '').replace(/\.$/, '');
      if (clean && clean !== domain && clean.endsWith(`.${domain}`) && /^[a-z0-9.-]+$/.test(clean)) {
        subs.add(clean);
      }
    }
  }
  return Array.from(subs).sort();
}

export async function investigateSubdomains(
  rawDomain: string,
  certNames: string[] = []
): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const domain = normalizeDomain(rawDomain);
  const warnings: string[] = [];
  const fromCerts = subdomainsFromCertNames(domain, certNames);

  // Wordlist: só prefixos ainda não vistos nos certificados.
  const candidates = SUBDOMAIN_WORDLIST.map((p) => `${p}.${domain}`).filter(
    (h) => !fromCerts.includes(h)
  );
  const checked = await Promise.all(
    candidates.map(async (host) => ({ host, result: await resolves(host) }))
  );
  const fromWordlist = checked.filter(
    (c) => c.result && (c.result.ips.length > 0 || c.result.cname)
  );
  const inconclusive = checked.filter((c) => c.result === null).length;

  const all = [
    ...fromCerts.map((host) => ({ host, origin: 'crt.sh (certificado)', detail: '' })),
    ...fromWordlist.map((c) => ({
      host: c.host,
      origin: 'wordlist + DNS',
      detail: c.result?.ips.length
        ? `IP: ${c.result.ips.slice(0, 2).join(', ')}`
        : `CNAME: ${c.result?.cname ?? ''}`,
    })),
  ].sort((a, b) => a.host.localeCompare(b.host));

  const discoveries: DiscoveredEntity[] = all.slice(0, 30).map((s) => ({
    type: 'domain',
    label: s.host,
    value: s.host,
    relation: 'Subdomínio',
    subtitle: [s.origin, s.detail].filter(Boolean).join(' • '),
    source: s.origin.startsWith('crt.sh') ? 'crt.sh' : 'Subdomínios (wordlist + DoH)',
    confidence: 'confirmado',
    details: { origem: s.origin },
  }));

  const updatedDetails: Record<string, string | number | boolean | null> = {
    subdominiosTotal: all.length,
    subdominiosCrtSh: fromCerts.length,
    subdominiosWordlist: fromWordlist.length,
    subdominios: all.length ? all.map((s) => s.host).join(', ') : null,
  };

  warnings.push(
    `Subdomínios: ${all.length} encontrado(s) (${fromCerts.length} via crt.sh, ${fromWordlist.length} via wordlist de ${SUBDOMAIN_WORDLIST.length} prefixos verificados no DNS` +
      (inconclusive ? `, ${inconclusive} inconclusivo(s)` : '') +
      (all.length > 30 ? '; exibidos 30 nós, lista completa nos detalhes' : '') +
      '). Subdomínio em certificado pode não estar mais ativo.'
  );

  return {
    discoveries,
    sourceSummary: all.length ? ['Subdomínios (crt.sh + wordlist DoH)'] : [],
    updatedDetails,
    warnings,
  };
}
