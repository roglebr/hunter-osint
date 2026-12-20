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
    },
    {
      type: 'social',
      label: `Jusbrasil / Processos: ${name}`,
      value: `https://www.jusbrasil.com.br/busca?q=${encodeURIComponent(name)}`,
      relation: 'Busca jurídica pública',
      source: 'OSINT Pivot',
    },
  ];

  if (guessedUser) {
    discoveries.push({
      type: 'username',
      label: `@${guessedUser}`,
      value: guessedUser,
      relation: 'Username provável',
      source: 'Name Heuristic',
    });
  }

  return {
    discoveries,
    sourceSummary: ['OSINT Pivots (Google / Jusbrasil)'],
    updatedDetails: { nomeCompleto: name },
    warnings: [],
  };
}
