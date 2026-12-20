import { DiscoveredEntity } from '../types';
import { fetchJson, onlyDigits } from './utils';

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
  const sourceErrors: string[] = [];

  // BrasilAPI e ViaCEP em paralelo; ViaCEP enriquece com DDD.
  const [brasil, via] = await Promise.all([
    fetchJson<BrasilApiCepV2>(`https://brasilapi.com.br/api/cep/v2/${digits}`, {}, { timeoutMs: 5000, retries: 2 }),
    fetchJson<ViaCepResp>(`https://viacep.com.br/ws/${digits}/json/`, {}, { timeoutMs: 4500, retries: 2 }),
  ]);

  if (brasil.ok && brasil.data?.city) {
    const data = brasil.data;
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
  } else if (brasil.status !== 404) {
    sourceErrors.push(`BrasilAPI CEP (${brasil.error})`);
  }

  if (via.ok && via.data && !via.data.erro && via.data.localidade) {
    const v = via.data;
    sourceSummary.push('ViaCEP');
    if (v.ddd) updatedDetails.ddd = v.ddd;
    if (!found) {
      found = true;
      updatedDetails.logradouro = v.logradouro ?? null;
      updatedDetails.bairro = v.bairro ?? null;
      updatedDetails.cidadeUf = `${v.localidade}/${v.uf}`;
      discoveries.push({
        type: 'metadata',
        label: v.logradouro || `${v.localidade}/${v.uf}`,
        value: `${v.logradouro || ''} - ${v.bairro || ''} - ${v.localidade}/${v.uf}`,
        relation: 'Endereço (ViaCEP)',
        subtitle: `DDD ${v.ddd || '--'}`,
        source: 'ViaCEP',
      });
    }
  } else if (!via.ok) {
    sourceErrors.push(`ViaCEP (${via.error})`);
  }


  if (!found) {
    warnings.push(
      sourceErrors.length
        ? `CEP não confirmado: fontes indisponíveis (${sourceErrors.join('; ')}). Tente novamente.`
        : 'CEP não encontrado nas bases BrasilAPI/ViaCEP.'
    );
  } else if (sourceErrors.length) {
    warnings.push(`Fonte complementar indisponível: ${sourceErrors.join('; ')}.`);
  }

  return { discoveries, sourceSummary, updatedDetails, warnings };
}
