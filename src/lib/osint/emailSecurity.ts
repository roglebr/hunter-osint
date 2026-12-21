import { DiscoveredEntity } from '../types';
import { fetchJson, normalizeDomain } from './utils';

/**
 * Segurança de e-mail do domínio: SPF, DKIM, DMARC e MX via DNS público
 * (DoH). Inspirado na função "SMTP Analysis" do X-osint (GPL-3.0),
 * reimplementada do zero — nenhuma conexão SMTP é feita e nenhum e-mail
 * é enviado; só registros TXT/MX públicos são lidos.
 */

const DKIM_SELECTORS = [
  'google', 'default', 'selector1', 'selector2', 'k1', 'mail',
  'dkim', 's1', 's2', 'mandrill', 'sendgrid', 'amazonses',
  'pro', // UOL Host (ex.: pro._domainkey via CNAME para uhserver.com)
];

interface DohAnswer {
  Status?: number;
  Answer?: Array<{ name: string; type: number; data: string }>;
}

async function dohQuery(name: string, type: 'TXT' | 'MX'): Promise<DohAnswer | null> {
  // Cloudflare primeiro; Google DoH como fallback (a expansão de domínio
  // dispara muitas consultas em paralelo e uma fonte pode falhar).
  for (const base of [
    'https://cloudflare-dns.com/dns-query',
    'https://dns.google/resolve',
  ]) {
    const res = await fetchJson<DohAnswer>(
      `${base}?name=${encodeURIComponent(name)}&type=${type}`,
      { headers: { Accept: 'application/dns-json' } },
      { timeoutMs: 4500, retries: 2 }
    );
    if (res.ok && res.data) return res.data;
  }
  return null;
}

async function dohTxt(name: string): Promise<string[] | null> {
  const data = await dohQuery(name, 'TXT');
  if (!data) return null;
  return (data.Answer ?? [])
    .filter((a) => a.type === 16)
    .map((a) => a.data.replace(/^"|"$/g, '').replace(/"\s+"/g, ''));
}

async function dohMx(domain: string): Promise<string[] | null> {
  const data = await dohQuery(domain, 'MX');
  if (!data) return null;
  return (data.Answer ?? [])
    .filter((a) => a.type === 15)
    .map((a) => a.data.replace(/\.$/, ''))
    .filter((h) => h && !/^\d+\s+\.?$/.test(h));
}

export interface SpfInfo {
  record: string;
  policy: '-all' | '~all' | '?all' | '+all' | 'sem all';
  includes: string[];
}
export interface DmarcInfo {
  record: string;
  policy: string;
  subdomainPolicy?: string;
  rua?: string;
  pct?: string;
}

export function parseSpf(txts: string[]): SpfInfo | null {
  const record = txts.find((t) => /^v=spf1(\s|$)/i.test(t.trim()));
  if (!record) return null;
  const policy = (['-all', '~all', '?all', '+all'] as const).find((p) =>
    new RegExp(`(^|\\s)${p.replace('+', '\\+')}(\\s|$)`).test(record)
  ) ?? 'sem all';
  const includes = Array.from(record.matchAll(/include:([^\s]+)/gi)).map((m) => m[1]);
  return { record, policy, includes };
}

export function parseDmarc(txts: string[]): DmarcInfo | null {
  const record = txts.find((t) => /^v=dmarc1(\s|;|$)/i.test(t.trim()));
  if (!record) return null;
  const tag = (name: string) =>
    record.match(new RegExp(`(?:^|;)\\s*${name}=([^;]+)`, 'i'))?.[1]?.trim();
  return {
    record,
    policy: (tag('p') ?? 'none').toLowerCase(),
    subdomainPolicy: tag('sp')?.toLowerCase(),
    rua: tag('rua'),
    pct: tag('pct'),
  };
}

export async function investigateEmailSecurity(rawDomain: string): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const domain = normalizeDomain(rawDomain);
  const discoveries: DiscoveredEntity[] = [];
  const warnings: string[] = [];
  const updatedDetails: Record<string, string | number | boolean | null> = {};

  const [rootTxt, dmarcTxt, mx, ...dkimResults] = await Promise.all([
    dohTxt(domain),
    dohTxt(`_dmarc.${domain}`),
    dohMx(domain),
    ...DKIM_SELECTORS.map(async (selector) => ({
      selector,
      txts: await dohTxt(`${selector}._domainkey.${domain}`),
    })),
  ]);

  if (rootTxt === null && dmarcTxt === null && mx === null) {
    return {
      discoveries: [],
      sourceSummary: [],
      updatedDetails,
      warnings: ['Segurança de e-mail: DNS DoH indisponível (inconclusivo, não é ausência de SPF/DMARC).'],
    };
  }

  const spf = rootTxt ? parseSpf(rootTxt) : null;
  const dmarc = dmarcTxt ? parseDmarc(dmarcTxt) : null;
  const dkimFound = dkimResults.filter(
    (r) => r.txts?.some((t) => /v=dkim1|k=rsa|p=[A-Za-z0-9+/=]{20,}/i.test(t))
  );
  const dkimInconclusive = dkimResults.filter((r) => r.txts === null).length;

  updatedDetails.mx = mx?.length ? mx.slice(0, 3).join(' | ') : null;
  updatedDetails.spf = spf ? spf.record.slice(0, 200) : null;
  updatedDetails.spfPolitica = spf?.policy ?? null;
  updatedDetails.spfIncludes = spf?.includes.length ? spf.includes.join(', ') : null;
  updatedDetails.dmarc = dmarc ? dmarc.record.slice(0, 200) : null;
  updatedDetails.dmarcPolitica = dmarc?.policy ?? null;
  updatedDetails.dmarcRua = dmarc?.rua ?? null;
  updatedDetails.dkimSeletores = dkimFound.length
    ? dkimFound.map((r) => r.selector).join(', ')
    : null;

  // Avaliação de risco de falsificação (spoofing)
  let risk: 'baixo' | 'médio' | 'alto';
  const reasons: string[] = [];
  if (dmarc?.policy === 'reject' || dmarc?.policy === 'quarantine') {
    risk = spf && spf.policy !== '+all' ? 'baixo' : 'médio';
    reasons.push(`DMARC p=${dmarc.policy}`);
  } else if (dmarc) {
    risk = 'alto';
    reasons.push('DMARC p=none (só monitora, não bloqueia falsificação)');
  } else {
    risk = 'alto';
    reasons.push('sem DMARC');
  }
  if (!spf) reasons.push('sem SPF');
  else if (spf.policy === '+all') reasons.push('SPF +all (autoriza qualquer servidor)');
  else if (spf.policy === '~all' || spf.policy === '?all') reasons.push(`SPF ${spf.policy} (brando)`);
  else reasons.push('SPF -all (rígido)');
  if (!dkimFound.length) reasons.push('nenhum DKIM nos seletores comuns');
  if (!mx?.length) reasons.push('sem MX (domínio não recebe e-mail)');

  discoveries.push({
    type: 'metadata',
    label: `Segurança de e-mail: risco ${risk} de falsificação`,
    value: `SPF: ${spf ? spf.policy : 'ausente'} • DMARC: ${dmarc ? `p=${dmarc.policy}` : 'ausente'} • DKIM: ${dkimFound.length ? dkimFound.map((r) => r.selector).join(', ') : 'não achado'} • MX: ${mx?.length ?? 0}`,
    relation: 'SPF/DKIM/DMARC (DNS público)',
    subtitle: reasons.join(' • '),
    source: 'Cloudflare DoH (TXT/MX)',
    confidence: 'confirmado',
    details: {
      ...updatedDetails,
      riscoFalsificacao: risk,
      dkimSeletoresTestados: DKIM_SELECTORS.join(', '),
    },
  });

  if (mx?.length) {
    for (const host of mx.slice(0, 3)) {
      const hostname = host.replace(/^\d+\s+/, '').toLowerCase();
      if (hostname && hostname !== domain) {
        discoveries.push({
          type: 'domain',
          label: hostname,
          value: hostname,
          relation: 'Servidor de e-mail (MX)',
          subtitle: host,
          source: 'Cloudflare DoH (MX)',
          confidence: 'confirmado',
        });
      }
    }
  }

  if (!dmarc) {
    warnings.push(`Segurança de e-mail: ${domain} NÃO tem DMARC — e-mails falsificados em nome do domínio têm mais chance de passar.`);
  } else if (dmarc.policy === 'none') {
    warnings.push(`Segurança de e-mail: DMARC de ${domain} está em p=none (monitoramento) — não bloqueia falsificação.`);
  }
  if (dkimInconclusive > 0) {
    warnings.push(`DKIM: ${dkimInconclusive} seletor(es) inconclusivo(s) por falha de DNS; seletor fora da lista comum também não apareceria.`);
  }

  return {
    discoveries,
    sourceSummary: ['SPF/DKIM/DMARC + MX (DoH)'],
    updatedDetails,
    warnings,
  };
}
