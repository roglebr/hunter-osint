import { DiscoveredEntity, UserApiKeys } from '../types';
import { fetchJson } from './utils';
import { webSearch } from './webSearch';

/**
 * Placa veicular: validação de formato, conversão antigo↔Mercosul,
 * UF provável pela faixa de letras (tabela CONTRAN resumida) e pivôs
 * oficiais públicos. NÃO retorna proprietário/condutor (dado restrito).
 */

export interface PlacaInfo {
  normalized: string; // sem hífen, maiúscula
  format: 'antigo' | 'mercosul' | 'invalido';
  mercosul?: string;
  antigo?: string;
  ufProvavel?: string;
}

const OLD_RE = /^[A-Z]{3}[0-9]{4}$/;
const MERCOSUL_RE = /^[A-Z]{3}[0-9][A-Z][0-9]{2}$/;

/** Faixas de letras CONTRAN mais conhecidas (resumo; UF é provável, pois
 *  veículos podem circular/ser transferidos entre estados). */
const UF_RANGES: Array<[string, string, string]> = [
  // [inicio, fim, UF]
  ['AAA', 'BEZ', 'PR'],
  ['BFA', 'GKI', 'SP'],
  ['GKJ', 'HOK', 'MG'],
  ['IAQ', 'JDO', 'RS'],
  ['JDP', 'JKR', 'DF'],
  ['JKS', 'JSN', 'BA'],
  ['JSO', 'JWE', 'PA'],
  ['JWF', 'JXY', 'AM'],
  ['JXZ', 'KAU', 'MT'],
  ['KAV', 'KFC', 'GO'],
  ['KFD', 'KME', 'PE'],
  ['KMF', 'LVE', 'RJ'],
  ['LVF', 'LWQ', 'PI'],
  ['LWR', 'MMO', 'SC'],
  ['MMP', 'MOW', 'PB'],
  ['MOX', 'MTZ', 'ES'],
  ['MUA', 'MVK', 'AL'],
  ['MVL', 'MWD', 'MA'],
  ['MWE', 'MXG', 'CE'],
  ['MXH', 'MZM', 'SE'],
  ['MZN', 'NEW', 'AC'],
  ['NGA', 'NGZ', 'GO'],
  ['NHA', 'NHW', 'MA'],
  ['NHX', 'NIX', 'PE'],
  ['NIY', 'NJW', 'PI'],
  ['NJX', 'NLO', 'RO'],
  ['NLP', 'NMV', 'RN'],
  ['NMW', 'NNI', 'TO'],
  ['NNJ', 'NOH', 'MS'],
  ['NOI', 'NPB', 'AM'],
  ['NPC', 'NPQ', 'RR'],
  ['NPR', 'NRE', 'AP'],
  ['NRF', 'NSD', 'PA'],
  ['NSE', 'NTC', 'CE'],
  ['NTD', 'NTW', 'BA'],
  ['NTX', 'NUG', 'ES'],
  ['NUH', 'NUL', 'PB'],
  ['NUM', 'NVF', 'GO'],
  ['NVG', 'NVN', 'MG'],
  ['NVO', 'NWR', 'SC'],
  ['NWS', 'NXQ', 'PR'],
  ['NXR', 'NYG', 'MG'],
  ['NYH', 'NZZ', 'BA'],
  ['OAA', 'OAO', 'AM'],
  ['OAP', 'OCD', 'MT'],
  ['OCE', 'OEF', 'BA'],
  ['OEG', 'OFH', 'PA'],
  ['OFI', 'OGG', 'GO'],
  ['OGH', 'OHK', 'MG'],
  ['OHL', 'OIQ', 'RJ'],
  ['OIR', 'OKC', 'SP'],
  ['OKD', 'OKH', 'MG'],
  ['OKI', 'OKM', 'ES'],
  ['OKN', 'OKV', 'PE'],
  ['OKW', 'OLN', 'DF'],
  ['OLO', 'OLZ', 'SC'],
  ['OMA', 'OOZ', 'RS'],
  ['OPA', 'OQZ', 'MG'],
  ['ORA', 'OTZ', 'MG'],
  ['OUA', 'OZZ', 'BA'],
];

const DETRAN_URL: Record<string, string> = {
  SP: 'https://www.detran.sp.gov.br',
  RJ: 'https://www.detran.rj.gov.br',
  MG: 'https://www.detran.mg.gov.br',
  PR: 'https://www.detran.pr.gov.br',
  RS: 'https://www.detran.rs.gov.br',
  SC: 'https://www.detran.sc.gov.br',
  BA: 'https://www.detran.ba.gov.br',
  DF: 'https://www.detran.df.gov.br',
  GO: 'https://www.detran.go.gov.br',
  PE: 'https://www.detran.pe.gov.br',
  CE: 'https://www.detran.ce.gov.br',
  SE: 'https://www.detran.se.gov.br',
};

export function parsePlaca(raw: string): PlacaInfo {
  const normalized = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (OLD_RE.test(normalized)) {
    // Conversão p/ Mercosul: 2º dígito vira letra (0=A ... 9=J)
    const letter = String.fromCharCode(65 + Number(normalized[4]));
    const mercosul = `${normalized.slice(0, 4)}${letter}${normalized.slice(5)}`;
    return { normalized, format: 'antigo', mercosul, antigo: normalized, ufProvavel: ufFromLetters(normalized.slice(0, 3)) };
  }
  if (MERCOSUL_RE.test(normalized)) {
    const fifth = normalized.charCodeAt(4) - 65;
    const antigo = fifth >= 0 && fifth <= 9
      ? `${normalized.slice(0, 4)}${fifth}${normalized.slice(5)}`
      : undefined;
    return { normalized, format: 'mercosul', mercosul: normalized, antigo, ufProvavel: ufFromLetters(normalized.slice(0, 3)) };
  }
  return { normalized, format: 'invalido' };
}

function ufFromLetters(letters: string): string | undefined {
  for (const [ini, fim, uf] of UF_RANGES) {
    if (letters >= ini && letters <= fim) return uf;
  }
  return undefined;
}

export async function investigatePlaca(
  rawInput: string,
  apiKeys?: UserApiKeys
): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const info = parsePlaca(rawInput);
  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = ['Validador de placa (CONTRAN)'];
  const warnings: string[] = [];
  const updatedDetails: Record<string, string | number | boolean | null> = {
    placa: info.normalized,
    formato: info.format,
    placaMercosul: info.mercosul ?? null,
    placaAntiga: info.antigo ?? null,
    ufProvavel: info.ufProvavel ?? null,
    tipoRelacionado: 'chassi',
  };

  if (info.format === 'invalido') {
    return {
      discoveries: [],
      sourceSummary,
      updatedDetails,
      warnings: ['Placa inválida. Use formato antigo (ABC-1234) ou Mercosul (ABC1D23).'],
    };
  }

  const display = info.format === 'antigo'
    ? `${info.normalized.slice(0, 3)}-${info.normalized.slice(3)}`
    : info.normalized;

  discoveries.push({
    type: 'metadata',
    label: `Placa ${display} (${info.format === 'antigo' ? 'formato antigo' : 'Mercosul'})`,
    value: info.mercosul && info.antigo
      ? `Antiga: ${info.antigo.slice(0, 3)}-${info.antigo.slice(3)} • Mercosul: ${info.mercosul}`
      : display,
    relation: 'Formato e conversão',
    subtitle: info.ufProvavel
      ? `UF provável pela faixa de letras: ${info.ufProvavel} (pode ter sido transferido)`
      : 'UF não determinada pela faixa resumida',
    source: 'Tabela CONTRAN (resumo)',
    confidence: 'provável',
    details: updatedDetails,
  });

  const pivots: Array<[string, string, string]> = [
    ['Sinesp Cidadão (restrição/roubo)', 'https://www.gov.br/pf/pt-br/assuntos/sinesp', 'Consulta oficial de restrição — pode pedir login gov.br'],
    ['Senatran / CDT (multas e CRLV)', 'https://www.gov.br/transportes/pt-br/assuntos/transito/conteudo-Senatran', 'Carteira Digital de Trânsito e serviços oficiais'],
    ['Recall (Senatran)', 'https://www.gov.br/transportes/pt-br/assuntos/transito/conteudo-Senatran/recall', 'Campanhas de recall por placa/chassi'],
  ];
  if (info.ufProvavel && DETRAN_URL[info.ufProvavel]) {
    pivots.push([`Detran-${info.ufProvavel}`, DETRAN_URL[info.ufProvavel], 'Débitos, multas e licenciamento na UF provável']);
  }
  for (const [label, url, subtitle] of pivots) {
    discoveries.push({
      type: 'social',
      label: `Consultar ${label}`,
      value: url,
      relation: 'Pivô oficial público',
      subtitle,
      source: 'OSINT Pivot',
      confidence: 'possível',
    });
  }
  sourceSummary.push('Pivôs oficiais (Sinesp/Senatran/Detran)');

  // Querido Diário: menções à placa (editais, apreensões, leilões municipais)
  const qd = await fetchJson<{ gazettes?: Array<{ territory_name?: string; date?: string; url?: string; excerpts?: string[] }> }>(
    `https://api.queridodiario.ok.org.br/gazettes?querystring=${encodeURIComponent(`"${display}" OR "${info.normalized}"`)}&size=5&excerpt_size=200`,
    {},
    { timeoutMs: 9000, retries: 2 }
  );
  if (qd.ok && qd.data?.gazettes?.length) {
    sourceSummary.push('Querido Diário (OKBR)');
    for (const g of qd.data.gazettes.slice(0, 5)) {
      discoveries.push({
        type: 'metadata',
        label: `Diário oficial: ${g.territory_name ?? 'município'} ${g.date ?? ''}`.trim(),
        value: g.url ?? 'https://queridodiario.ok.org.br',
        relation: 'Menção à placa',
        subtitle: (g.excerpts?.[0] ?? '').replace(/<[^>]+>/g, '').slice(0, 180) || undefined,
        source: 'Querido Diário',
        confidence: 'provável',
      });
    }
  } else if (!qd.ok) {
    warnings.push('Querido Diário indisponível no momento.');
  }

  const variants = Array.from(new Set([display, info.normalized, info.mercosul, info.antigo].filter(Boolean)));
  const ws = await webSearch(
    variants.map((v) => `"${v}"`).join(' OR ') + ' placa veículo',
    apiKeys,
    'Menção à placa na web'
  );
  discoveries.push(...ws.discoveries);
  sourceSummary.push(...ws.sourceSummary);
  warnings.push(...ws.warnings);

  warnings.push('Proprietário/condutor do veículo é dado restrito (LGPD) e não é consultado; use os canais oficiais com legitimidade. Se tiver o chassi/VIN, adicione um nó Chassi e ligue os dois no quadro.');
  return { discoveries, sourceSummary, updatedDetails, warnings };
}
