import { DiscoveredEntity } from '../types';
import { fetchWithTimeout, formatCNPJ, formatCPF, normalizeDomain, onlyDigits } from './utils';

interface RdapResponse {
  ldhName?: string;
  status?: string[];
  events?: Array<{ eventAction?: string; eventDate?: string }>;
  entities?: Array<{
    roles?: string[];
    handle?: string;
    publicIds?: Array<{ type?: string; identifier?: string }>;
    vcardArray?: [string, Array<[string, Record<string, unknown>, string, unknown]>];
  }>;
  nameservers?: Array<{ ldhName?: string }>;
}

interface DohResponse {
  Answer?: Array<{ name: string; type: number; data: string }>;
}

export async function investigateDomain(rawInput: string): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const domain = normalizeDomain(rawInput);
  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = [];
  const warnings: string[] = [];
  const updatedDetails: Record<string, string | number | boolean | null> = {
    dominio: domain,
  };

  if (!domain || !domain.includes('.')) {
    return {
      discoveries: [],
      sourceSummary: [],
      updatedDetails,
      warnings: ['Domínio inválido. Informe algo como exemplo.com.br'],
    };
  }

  // 1. RDAP Lookup (Registro.br for .br domains, rdap.org for others)
  try {
    const rdapUrl = domain.endsWith('.br')
      ? `https://rdap.registro.br/domain/${encodeURIComponent(domain)}`
      : `https://rdap.org/domain/${encodeURIComponent(domain)}`;
    const res = await fetchWithTimeout(rdapUrl, {
      headers: { Accept: 'application/rdap+json, application/json' },
    });
    if (res.ok) {
      const rdap = (await res.json()) as RdapResponse;
      sourceSummary.push(domain.endsWith('.br') ? 'RDAP Registro.br' : 'RDAP.org');

      const regDate = rdap.events?.find((e) => e.eventAction === 'registration')?.eventDate;
      const expDate = rdap.events?.find((e) => e.eventAction === 'expiration')?.eventDate;
      if (regDate) updatedDetails.criadoEm = regDate.slice(0, 10);
      if (expDate) updatedDetails.expiraEm = expDate.slice(0, 10);
      if (rdap.status?.length) updatedDetails.statusRdap = rdap.status.join(', ');

      for (const entity of rdap.entities ?? []) {
        const vcard = entity.vcardArray?.[1] ?? [];
        const fnEntry = vcard.find((item) => item[0] === 'fn');
        const orgEntry = vcard.find((item) => item[0] === 'org');
        const emailEntry = vcard.find((item) => item[0] === 'email');
        const holderName = String(fnEntry?.[3] ?? orgEntry?.[3] ?? '').trim();
        const role = entity.roles?.join(', ') || 'Entidade';

        if (holderName && !holderName.toLowerCase().includes('redacted')) {
          discoveries.push({
            type: 'company',
            label: holderName,
            value: holderName,
            relation: `Titular (${role})`,
            subtitle: entity.handle ? `Handle: ${entity.handle}` : undefined,
            source: 'RDAP',
            details: { role, handle: entity.handle ?? null },
          });
        }

        if (emailEntry?.[3]) {
          const email = String(emailEntry[3]).trim();
          discoveries.push({
            type: 'email',
            label: email,
            value: email,
            relation: 'Contato RDAP',
            source: 'RDAP',
          });
        }

        for (const pub of entity.publicIds ?? []) {
          const digits = onlyDigits(pub.identifier ?? '');
          if (digits.length === 14) {
            const cnpj = formatCNPJ(digits);
            discoveries.push({
              type: 'cnpj',
              label: cnpj,
              value: cnpj,
              relation: 'CNPJ Titular',
              subtitle: holderName || undefined,
              source: 'RDAP Registro.br',
            });
          } else if (digits.length === 11) {
            const cpf = formatCPF(digits);
            discoveries.push({
              type: 'cpf',
              label: cpf,
              value: cpf,
              relation: 'CPF Titular',
              subtitle: holderName || undefined,
              source: 'RDAP Registro.br',
            });
          }
        }
      }
    }
  } catch {
    warnings.push('RDAP indisponível ou atingiu timeout.');
  }

  // 2. DNS over HTTPS (A & MX records)
  try {
    const [aRes, mxRes] = await Promise.all([
      fetchWithTimeout(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=A`, {
        headers: { Accept: 'application/dns-json' },
      }),
      fetchWithTimeout(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=MX`, {
        headers: { Accept: 'application/dns-json' },
      }),
    ]);

    if (aRes.ok) {
      const aJson = (await aRes.json()) as DohResponse;
      const ips = (aJson.Answer ?? []).filter((a) => a.type === 1).map((a) => a.data);
      if (ips.length) {
        sourceSummary.push('Cloudflare DNS');
        const primaryIp = ips[0];
        updatedDetails.ipPrincipal = primaryIp;
        discoveries.push({
          type: 'ip',
          label: primaryIp,
          value: primaryIp,
          relation: 'Registro A (Servidor)',
          subtitle: ips.length > 1 ? `+${ips.length - 1} IP(s)` : undefined,
          source: 'DNS DoH',
          details: { todosIps: ips.join(', ') },
        });
      }
    }

    if (mxRes.ok) {
      const mxJson = (await mxRes.json()) as DohResponse;
      const mxHosts = (mxJson.Answer ?? []).filter((a) => a.type === 15).map((a) => a.data);
      if (mxHosts.length) {
        updatedDetails.mx = mxHosts.slice(0, 2).join(' | ');
      }
    }
  } catch {
    warnings.push('Falha ao consultar DNS DoH.');
  }

  // 3. HTML Metadata & Exposed Contacts Scrape
  try {
    const pageRes = await fetchWithTimeout(`https://${domain}`, {}, 4500);
    if (pageRes.ok) {
      const html = (await pageRes.text()).slice(0, 120000);
      sourceSummary.push('HTML Scraper');
      const titleMatch = html.match(/<title[^>]*>([^<]{1,120})<\/title>/i);
      if (titleMatch?.[1]) {
        updatedDetails.tituloPagina = titleMatch[1].trim();
      }

      const emailMatches = html.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [];
      const uniqueEmails = Array.from(new Set(emailMatches.map((e) => e.toLowerCase()))).slice(0, 3);
      for (const email of uniqueEmails) {
        if (!email.endsWith('.png') && !email.endsWith('.jpg')) {
          discoveries.push({
            type: 'email',
            label: email,
            value: email,
            relation: 'E-mail exposto no site',
            source: 'HTML Metadata',
          });
        }
      }

      const socialRegex =
        /https?:\/\/(?:www\.)?(instagram\.com|linkedin\.com|github\.com|x\.com|twitter\.com|youtube\.com)\/[a-zA-Z0-9_.\-/]+/gi;
      const socialMatches = html.match(socialRegex) ?? [];
      const uniqueSocials = Array.from(new Set(socialMatches)).slice(0, 3);
      for (const url of uniqueSocials) {
        discoveries.push({
          type: 'social',
          label: url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40),
          value: url,
          relation: 'Link social no site',
          source: 'HTML Metadata',
          details: { url },
        });
      }
    }
  } catch {
    // Site may block bots or not listen on HTTPS; non-fatal
  }

  // Deduplicate by type+value
  const seen = new Set<string>();
  const deduped = discoveries.filter((d) => {
    const key = `${d.type}:${d.value.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return {
    discoveries: deduped,
    sourceSummary: Array.from(new Set(sourceSummary)),
    updatedDetails,
    warnings,
  };
}
