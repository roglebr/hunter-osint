import { DiscoveredEntity, UserApiKeys } from '../types';
import { fetchWithTimeout } from './utils';

export async function investigateIP(
  rawInput: string,
  apiKeys?: UserApiKeys
): Promise<{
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

  // 1. ip-api.com (país, cidade, ASN, provedor) with fallback to ipwho.is
  let geoFound = false;
  try {
    const res = await fetchWithTimeout(
      `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,message,country,regionName,city,lat,lon,isp,org,as,timezone,query`,
      {},
      4500
    );
    if (res.ok) {
      const data = (await res.json()) as {
        status?: string;
        country?: string;
        regionName?: string;
        city?: string;
        lat?: number;
        lon?: number;
        isp?: string;
        org?: string;
        as?: string;
        timezone?: string;
      };
      if (data.status === 'success') {
        geoFound = true;
        sourceSummary.push('ip-api.com');
        updatedDetails.pais = data.country ?? null;
        updatedDetails.regiao = data.regionName ?? null;
        updatedDetails.cidade = data.city ?? null;
        updatedDetails.isp = data.isp ?? null;
        updatedDetails.asn = data.as ?? null;
        updatedDetails.fusoHorario = data.timezone ?? null;
        if (typeof data.lat === 'number' && typeof data.lon === 'number') {
          updatedDetails.coordenadas = `${data.lat.toFixed(4)}, ${data.lon.toFixed(4)}`;
        }

        if (data.org || data.isp) {
          discoveries.push({
            type: 'company',
            label: data.org || data.isp || 'Provedor ASN',
            value: data.org || data.isp || '',
            relation: data.as || 'Provedor / ASN',
            subtitle: `${data.city ?? ''}, ${data.country ?? ''}`,
            source: 'ip-api.com',
            sourceUrl: `http://ip-api.com/json/${encodeURIComponent(ip)}`,
            confidence: 'confirmado',
          });
        }
      }
    }
  } catch {
    // Fallback below
  }

  if (!geoFound) {
    try {
      const res = await fetchWithTimeout(`https://ipwho.is/${encodeURIComponent(ip)}`, {}, 4500);
      if (res.ok) {
        const data = (await res.json()) as {
          success?: boolean;
          country?: string;
          region?: string;
          city?: string;
          connection?: { asn?: number; org?: string; isp?: string };
        };
        if (data.success !== false) {
          sourceSummary.push('ipwho.is');
          updatedDetails.pais = data.country ?? null;
          updatedDetails.cidade = data.city ?? null;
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
              sourceUrl: `https://ipwho.is/${encodeURIComponent(ip)}`,
              confidence: 'confirmado',
            });
          }
        }
      }
    } catch {
      warnings.push('Falha ao consultar geolocalização de IP.');
    }
  }

  // 2. Reverse DNS (PTR) via Cloudflare DoH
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
            source: 'Cloudflare DoH PTR',
            confidence: 'confirmado',
          });
        }
      }
    } catch {
      // Non-fatal
    }
  }

  // 3. Fase 2: Shodan (se chave configurada)
  if (apiKeys?.shodanKey) {
    try {
      const shRes = await fetchWithTimeout(
        `https://api.shodan.io/shodan/host/${encodeURIComponent(ip)}?key=${encodeURIComponent(apiKeys.shodanKey)}`,
        {},
        5000
      );
      if (shRes.ok) {
        const sh = (await shRes.json()) as {
          ports?: number[];
          os?: string;
          vulns?: string[];
        };
        sourceSummary.push('Shodan');
        updatedDetails.shodanPortas = sh.ports?.join(', ') ?? null;
        discoveries.push({
          type: 'metadata',
          label: `Shodan: ${sh.ports?.length ?? 0} porta(s) aberta(s)`,
          value: `Portas: ${sh.ports?.slice(0, 10).join(', ') || 'nenhuma'}`,
          relation: 'Portas & Serviços (Shodan)',
          subtitle: sh.os ? `OS: ${sh.os}` : undefined,
          source: 'Shodan API',
          sourceUrl: `https://www.shodan.io/host/${ip}`,
          confidence: 'confirmado',
        });
      }
    } catch {
      warnings.push('Shodan: erro ou chave inválida.');
    }
  }

  return { discoveries, sourceSummary, updatedDetails, warnings };
}

async function queryQueridoDiario(term: string): Promise<DiscoveredEntity[]> {
  try {
    const res = await fetchWithTimeout(
      `https://queridodiario.ok.org.br/api/gazettes?q=${encodeURIComponent(term)}&size=3`,
      {},
      4500
    );
    if (!res.ok) return [];
    const data = (await res.json()) as {
      gazettes?: Array<{
        territory_name?: string;
        state_code?: string;
        date?: string;
        url?: string;
      }>;
    };
    return (data.gazettes ?? []).slice(0, 3).map((g) => ({
      type: 'social' as const,
      label: `Diário Oficial: ${g.territory_name || 'Município'}/${g.state_code || ''}`,
      value: g.url || `https://queridodiario.ok.org.br/pesquisa?q=${encodeURIComponent(term)}`,
      relation: `Publicado em ${g.date || ''}`,
      source: 'Querido Diário (OKBR)',
      sourceUrl: g.url || 'https://queridodiario.ok.org.br/',
      confidence: 'provável' as const,
    }));
  } catch {
    return [];
  }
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

  const gazettes = await queryQueridoDiario(name);
  const sourceSummary = [
    ...(gazettes.length ? ['Querido Diário (OKBR)'] : []),
    'OSINT Pivots',
  ];

  const discoveries: DiscoveredEntity[] = [
    ...gazettes,
    {
      type: 'social',
      label: `Busca exata: "${name}"`,
      value: `https://www.google.com/search?q=${encodeURIComponent(`"${name}"`)}`,
      relation: 'Google Dork (Nome exato)',
      source: 'OSINT Pivot',
      confidence: 'possível',
    },
    {
      type: 'social',
      label: `Jusbrasil / Processos: ${name}`,
      value: `https://www.jusbrasil.com.br/busca?q=${encodeURIComponent(name)}`,
      relation: 'Busca jurídica pública',
      source: 'OSINT Pivot',
      confidence: 'possível',
    },
    {
      type: 'social',
      label: `TSE DivulgaCand: ${name}`,
      value: `https://divulgacandcontas.tse.jus.br/divulga/#/busca`,
      relation: 'Pivô Eleitoral (TSE)',
      source: 'TSE Pivot',
      confidence: 'possível',
    },
  ];

  if (guessedUser) {
    discoveries.push({
      type: 'username',
      label: `@${guessedUser}`,
      value: guessedUser,
      relation: 'Username provável',
      source: 'Name Heuristic',
      confidence: 'possível',
    });
  }

  return {
    discoveries,
    sourceSummary,
    updatedDetails: { nomeCompleto: name },
    warnings: gazettes.length === 0 ? ['Querido Diário: sem menções diretas encontradas.'] : [],
  };
}

export async function investigateCompany(rawInput: string): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const company = rawInput.trim();
  const gazettes = await queryQueridoDiario(company);
  const sourceSummary = [
    ...(gazettes.length ? ['Querido Diário (OKBR)'] : []),
    'OSINT Pivots Empresariais',
  ];

  const discoveries: DiscoveredEntity[] = [
    ...gazettes,
    {
      type: 'social',
      label: `Buscar CNPJ: ${company}`,
      value: `https://www.google.com/search?q=${encodeURIComponent(`"${company}" CNPJ`)}`,
      relation: 'Google Dork (Descobrir CNPJ)',
      source: 'OSINT Pivot',
      confidence: 'possível',
    },
    {
      type: 'social',
      label: `Portal da Transparência: ${company}`,
      value: `https://portaldatransparencia.gov.br/busca?termo=${encodeURIComponent(company)}`,
      relation: 'Contratos & Sanções BR',
      source: 'OSINT Pivot',
      confidence: 'possível',
    },
    {
      type: 'social',
      label: `PNCP Licitações: ${company}`,
      value: `https://pncp.gov.br/app/contratos?q=${encodeURIComponent(company)}`,
      relation: 'Contratações Públicas (PNCP)',
      source: 'OSINT Pivot',
      confidence: 'possível',
    },
  ];

  return {
    discoveries,
    sourceSummary,
    updatedDetails: { empresa: company },
    warnings: gazettes.length === 0 ? ['Querido Diário: sem resultado direto para esta empresa.'] : [],
  };
}
