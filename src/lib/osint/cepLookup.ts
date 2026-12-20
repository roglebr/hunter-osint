import { DiscoveredEntity } from '../types';
import { fetchWithTimeout, onlyDigits } from './utils';

interface BrasilApiCepV2 {
  cep: string;
  state: string;
  city: string;
  neighborhood?: string;
  street?: string;
  location?: {
    coordinates?: {
      longitude?: string;
      latitude?: string;
    };
  };
}

interface ViaCepResp {
  cep?: string;
  logradouro?: string;
  bairro?: string;
  localidade?: string;
  uf?: string;
  ddd?: string;
  erro?: boolean;
}

export async function investigateCEP(rawInput: string): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const digits = onlyDigits(rawInput);
  const formatted =
    digits.length === 8 ? digits.replace(/^(\d{5})(\d{3})$/, '$1-$2') : rawInput.trim();
  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = [];
  const warnings: string[] = [];
  const updatedDetails: Record<string, string | number | boolean | null> = {
    cep: formatted,
  };

  if (digits.length !== 8) {
    return {
      discoveries: [],
      sourceSummary: [],
      updatedDetails,
      warnings: ['CEP inválido. Informe 8 dígitos (ex: 01310-100).'],
    };
  }

  let found = false;

  // 1. BrasilAPI CEP v2 (includes coordinates when available)
  try {
    const res = await fetchWithTimeout(
      `https://brasilapi.com.br/api/cep/v2/${digits}`,
      {},
      5000
    );
    if (res.ok) {
      const data = (await res.json()) as BrasilApiCepV2;
      found = true;
      sourceSummary.push('BrasilAPI CEP v2');
      updatedDetails.logradouro = data.street ?? null;
      updatedDetails.bairro = data.neighborhood ?? null;
      updatedDetails.cidadeUf = `${data.city}/${data.state}`;
      const lat = data.location?.coordinates?.latitude;
      const lng = data.location?.coordinates?.longitude;
      if (lat && lng) updatedDetails.coordenadas = `${lat}, ${lng}`;

      discoveries.push({
        type: 'metadata',
        label: data.street
          ? `${data.street}, ${data.neighborhood || ''}`.replace(/,\s*$/, '')
          : `${data.city}/${data.state}`,
        value: `${data.street || 'Centro'} - ${data.neighborhood || ''} - ${data.city}/${data.state}`,
        relation: 'Endereço Completo',
        subtitle: `CEP ${formatted}${lat && lng ? ` • GPS ${lat}, ${lng}` : ''}`,
        source: 'BrasilAPI CEP v2',
        details: updatedDetails,
      });

      if (lat && lng) {
        discoveries.push({
          type: 'social',
          label: `Ver no Mapa (${data.city}/${data.state})`,
          value: `https://www.google.com/maps?q=${lat},${lng}`,
          relation: 'Localização no Google Maps',
          source: 'BrasilAPI CEP v2',
        });
      }
    }
  } catch {
    // Fallback to ViaCEP
  }

  // 2. ViaCEP fallback / DDD enrichment
  try {
    const viaRes = await fetchWithTimeout(
      `https://viacep.com.br/ws/${digits}/json/`,
      {},
      4500
    );
    if (viaRes.ok) {
      const via = (await viaRes.json()) as ViaCepResp;
      if (!via.erro && via.localidade) {
        sourceSummary.push('ViaCEP');
        if (via.ddd) updatedDetails.ddd = via.ddd;
        if (!found) {
          found = true;
          updatedDetails.logradouro = via.logradouro ?? null;
          updatedDetails.bairro = via.bairro ?? null;
          updatedDetails.cidadeUf = `${via.localidade}/${via.uf}`;
          discoveries.push({
            type: 'metadata',
            label: via.logradouro || `${via.localidade}/${via.uf}`,
            value: `${via.logradouro || ''} - ${via.bairro || ''} - ${via.localidade}/${via.uf}`,
            relation: 'Endereço (ViaCEP)',
            subtitle: `DDD ${via.ddd || '--'}`,
            source: 'ViaCEP',
          });
        }
      }
    }
  } catch {
    // Non-fatal
  }

  if (!found) {
    warnings.push('CEP não encontrado nas bases BrasilAPI/ViaCEP.');
  }

  return { discoveries, sourceSummary, updatedDetails, warnings };
}
