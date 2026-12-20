import { DiscoveredEntity, UserApiKeys } from '../types';
import { fetchWithTimeout, onlyDigits } from './utils';

const TRIBUNAL_MAP: Record<string, string> = {
  '8.26': 'tjsp',
  '8.19': 'tjrj',
  '8.13': 'tjmg',
  '8.21': 'tjrs',
  '8.16': 'tjpr',
  '8.24': 'tjsc',
  '8.05': 'tjba',
  '8.06': 'tjce',
  '8.07': 'tjdft',
  '8.09': 'tjgo',
  '8.17': 'tjpe',
  '8.11': 'tjmt',
  '8.12': 'tjms',
  '8.14': 'tjpa',
  '8.04': 'tjam',
  '8.08': 'tjes',
  '4.01': 'trf1',
  '4.02': 'trf2',
  '4.03': 'trf3',
  '4.04': 'trf4',
  '4.05': 'trf5',
  '4.06': 'trf6',
  '5.01': 'trt1',
  '5.02': 'trt2',
  '5.03': 'trt3',
  '5.04': 'trt4',
  '5.09': 'trt9',
  '5.15': 'trt15',
};

export async function investigateProcessoCNJ(
  rawInput: string,
  apiKeys?: UserApiKeys
): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const digits = onlyDigits(rawInput);
  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = [];
  const warnings: string[] = [];

  if (digits.length !== 20) {
    return {
      discoveries: [],
      sourceSummary: [],
      updatedDetails: { numero: rawInput.trim() },
      warnings: ['Número CNJ inválido. Informe os 20 dígitos (ex: 0000000-00.2024.8.26.0100).'],
    };
  }

  const formatted = digits.replace(
    /^(\d{7})(\d{2})(\d{4})(\d{1})(\d{2})(\d{4})$/,
    '$1-$2.$3.$4.$5.$6'
  );
  const ano = digits.slice(9, 13);
  const j = digits[13];
  const tr = digits.slice(14, 16);
  const tribunalKey = `${j}.${tr}`;
  const tribunalAlias = TRIBUNAL_MAP[tribunalKey];

  const updatedDetails: Record<string, string | number | boolean | null> = {
    cnj: formatted,
    ano,
    tribunal: tribunalAlias ? tribunalAlias.toUpperCase() : `Ramo ${j} / TR ${tr}`,
  };

  const apiKey = apiKeys?.datajudKey?.trim() || process.env.DATAJUD_API_KEY;

  if (!apiKey) {
    warnings.push('DataJud/CNJ: configure a chave em Configurações.');
  } else if (tribunalAlias) {
    try {
      const res = await fetchWithTimeout(
        `https://api-publica.datajud.cnj.jus.br/api_publica_${tribunalAlias}/_search`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `APIKey ${apiKey}`,
          },
          body: JSON.stringify({
            query: { match: { numeroProcesso: digits } },
            size: 1,
          }),
        },
        6000
      );

      if (res.ok) {
        const json = (await res.json()) as {
          hits?: {
            hits?: Array<{
              _source?: {
                classe?: { nome?: string };
                orgaoJulgador?: { nome?: string };
                dataAjuizamento?: string;
                grau?: string;
                assuntos?: Array<{ nome?: string }>;
              };
            }>;
          };
        };
        const hit = json.hits?.hits?.[0]?._source;
        sourceSummary.push(`DataJud CNJ (${tribunalAlias.toUpperCase()})`);
        if (hit) {
          updatedDetails.classe = hit.classe?.nome ?? null;
          updatedDetails.orgaoJulgador = hit.orgaoJulgador?.nome ?? null;
          updatedDetails.ajuizamento = hit.dataAjuizamento?.slice(0, 10) ?? null;
          updatedDetails.grau = hit.grau ?? null;

          discoveries.push({
            type: 'metadata',
            label: hit.classe?.nome || 'Processo Encontrado (DataJud)',
            value: `${formatted} • ${hit.orgaoJulgador?.nome || tribunalAlias.toUpperCase()}`,
            relation: 'Dados Oficiais CNJ',
            subtitle: hit.assuntos?.map((a) => a.nome).filter(Boolean).slice(0, 2).join(', ') || hit.grau,
            source: 'DataJud CNJ',
            confidence: 'confirmado',
            details: updatedDetails,
          });
        } else {
          warnings.push('Processo não retornado na base pública DataJud (pode estar em segredo de justiça ou ainda não indexado).');
        }
      }
    } catch {
      warnings.push('DataJud CNJ indisponível ou atingiu timeout.');
    }
  } else {
    warnings.push(`Tribunal (${tribunalKey}) fora do mapeamento automático; gerando pivô público.`);
  }

  discoveries.push({
    type: 'social',
    label: `Jusbrasil: ${formatted}`,
    value: `https://www.jusbrasil.com.br/busca?q=${encodeURIComponent(formatted)}`,
    relation: 'Consulta Jurídica Pública',
    source: 'OSINT Pivot',
    confidence: 'provável',
  });

  return { discoveries, sourceSummary, updatedDetails, warnings };
}
