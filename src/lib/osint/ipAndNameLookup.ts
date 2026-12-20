import { DiscoveredEntity } from '../types';
import { fetchWithTimeout } from './utils';

export async function investigateIP(rawInput: string): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const ip = rawInput.trim();
  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = [];
  const warnings: string[] = [];
  const updatedDetails: Record<string, string | number | boolean | null> = { ip };

  try {
    const res = await fetchWithTimeout(`https://ipwho.is/${encodeURIComponent(ip)}`, {}, 5000);
    if (res.ok) {
      const data = (await res.json()) as {
        success?: boolean;
        country?: string;
        region?: string;
        city?: string;
        latitude?: number;
        longitude?: number;
        timezone?: { id?: string; utc?: string };
        connection?: { asn?: number; org?: string; isp?: string; domain?: string };
      };
      if (data.success !== false) {
        sourceSummary.push('ipwho.is');
        updatedDetails.pais = data.country ?? null;
        updatedDetails.regiao = data.region ?? null;
        updatedDetails.cidade = data.city ?? null;
        updatedDetails.fusoHorario = data.timezone?.id ?? null;
        updatedDetails.coordenadas =
          typeof data.latitude === 'number' && typeof data.longitude === 'number'
            ? `${data.latitude.toFixed(4)}, ${data.longitude.toFixed(4)}`
            : null;
        updatedDetails.isp = data.connection?.isp ?? null;
        updatedDetails.asn = data.connection?.asn ?? null;

        if (data.connection?.org || data.connection?.isp) {
          discoveries.push({
            type: 'company',
            label: data.connection.org || data.connection.isp || 'Provedor ASN',
            value: data.connection.org || data.connection.isp || '',
            relation: `ASN ${data.connection.asn ?? ''}`,
            subtitle: `${data.city ?? ''}, ${data.country ?? ''}`,
            source: 'ipwho.is',
          });
        }
        if (data.connection?.domain) {
          discoveries.push({
            type: 'domain',
            label: data.connection.domain,
            value: data.connection.domain,
            relation: 'Domínio do provedor',
            source: 'ipwho.is',
          });
        }
      }
    }
  } catch {
    warnings.push('Falha ao consultar geolocalização de IP.');
  }

  // Reverse DNS (PTR) for IPv4 via Cloudflare DoH
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
    try {
      const rev = ip.split('.').reverse().join('.') + '.in-addr.arpa';
      const ptrRes = await fetchWithTimeout(
        `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(rev)}&type=PTR`,
        { headers: { Accept: 'application/dns-json' } },
        4000
      );
      if (ptrRes.ok) {
        const ptrJson = (await ptrRes.json()) as { Answer?: Array<{ type: number; data: string }> };
        const host = ptrJson.Answer?.find((a) => a.type === 12)?.data?.replace(/\.$/, '');
        if (host) {
          sourceSummary.push('Cloudflare Reverse DNS');
          updatedDetails.ptrHostname = host;
          discoveries.push({
            type: 'domain',
            label: host,
            value: host,
            relation: 'Reverse DNS (PTR)',
            source: 'DNS PTR',
          });
        }
      }
    } catch {
      // Non-fatal
    }
  }

  return { discoveries, sourceSummary, updatedDetails, warnings };
}

export async function investigateName(rawInput: string): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const name = rawInput.trim();
  const parts = name.toLowerCase().split(/\s+/).filter(Boolean);
  const guessedUser = parts.length >= 2 ? `${parts[0]}.${parts[parts.length - 1]}` : parts[0] || '';

  const discoveries: DiscoveredEntity[] = [
    {
      type: 'social',
      label: `Busca exata: "${name}"`,
      value: `https://www.google.com/search?q=${encodeURIComponent(`"${name}"`)}`,
      relation: 'Google Dork (Nome exato)',
      source: 'OSINT Pivot',
      confidence: 'media',
    },
    {
      type: 'social',
      label: `Jusbrasil / Processos: ${name}`,
      value: `https://www.jusbrasil.com.br/busca?q=${encodeURIComponent(name)}`,
      relation: 'Busca jurídica pública',
      source: 'OSINT Pivot',
      confidence: 'media',
    },
    {
      type: 'social',
      label: `TSE DivulgaCand: ${name}`,
      value: `https://divulgacandcontas.tse.jus.br/divulga/#/busca`,
      relation: 'Pivô Eleitoral (TSE)',
      subtitle: 'Candidaturas e doações eleitorais',
      source: 'TSE Pivot',
      confidence: 'media',
    },
    {
      type: 'social',
      label: `Portal da Transparência: ${name}`,
      value: `https://portaldatransparencia.gov.br/busca?termo=${encodeURIComponent(name)}`,
      relation: 'Servidores e Benefícios BR',
      source: 'Transparência Pivot',
      confidence: 'media',
    },
  ];

  if (guessedUser) {
    discoveries.push({
      type: 'username',
      label: `@${guessedUser}`,
      value: guessedUser,
      relation: 'Username provável',
      source: 'Name Heuristic',
      confidence: 'baixa',
    });
  }

  return {
    discoveries,
    sourceSummary: ['OSINT Pivots (Google / Jusbrasil / TSE / Transparência)'],
    updatedDetails: { nomeCompleto: name },
    warnings: [],
  };
}

export async function investigateCompany(rawInput: string): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const company = rawInput.trim();
  const discoveries: DiscoveredEntity[] = [
    {
      type: 'social',
      label: `Buscar CNPJ: ${company}`,
      value: `https://www.google.com/search?q=${encodeURIComponent(`"${company}" CNPJ`)}`,
      relation: 'Google Dork (Descobrir CNPJ)',
      source: 'OSINT Pivot',
      confidence: 'media',
    },
    {
      type: 'social',
      label: `Portal da Transparência: ${company}`,
      value: `https://portaldatransparencia.gov.br/busca?termo=${encodeURIComponent(company)}`,
      relation: 'Contratos & Sanções BR',
      source: 'OSINT Pivot',
      confidence: 'media',
    },
    {
      type: 'social',
      label: `PNCP Licitações: ${company}`,
      value: `https://pncp.gov.br/app/contratos?q=${encodeURIComponent(company)}`,
      relation: 'Contratações Públicas (PNCP)',
      source: 'OSINT Pivot',
      confidence: 'media',
    },
    {
      type: 'social',
      label: `Jusbrasil: ${company}`,
      value: `https://www.jusbrasil.com.br/busca?q=${encodeURIComponent(company)}`,
      relation: 'Processos Judiciais',
      source: 'OSINT Pivot',
      confidence: 'media',
    },
  ];

  return {
    discoveries,
    sourceSummary: ['OSINT Pivots Empresariais (Google / Transparência / PNCP / Jusbrasil)'],
    updatedDetails: { empresa: company },
    warnings: [],
  };
}
