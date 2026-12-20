import { DiscoveredEntity, UserApiKeys } from '../types';
import { webSearch } from './webSearch';

/**
 * Chassi/VIN: validação (17 caracteres, sem I/O/Q), dígito verificador
 * (posição 9, padrão norte-americano), decodificação WMI (fabricante/país),
 * ano-modelo (posição 10) e planta (posição 11). Inspirado na função VIN do
 * X-osint (GPL-3.0), reimplementado do zero. Não consulta proprietário.
 */

export interface ChassiInfo {
  normalized: string;
  valid: boolean;
  reason?: string;
  checkDigit?: string;
  checkDigitOk?: boolean;
  wmi?: string;
  fabricante?: string;
  pais?: string;
  anoModelo?: number;
  anoModeloAlternativo?: number;
  planta?: string;
  serie?: string;
}

/** WMI (3 primeiros caracteres) dos fabricantes mais comuns no Brasil/mundo. */
const WMI_TABLE: Record<string, [string, string]> = {
  // Brasil (9B*, 93*, 94*, 98*)
  '9BD': ['Fiat', 'Brasil'], '9BF': ['Ford', 'Brasil'], '9BG': ['Chevrolet (GM)', 'Brasil'],
  '9BH': ['Hyundai', 'Brasil'], '9BM': ['Mercedes-Benz', 'Brasil'], '9BR': ['Toyota', 'Brasil'],
  '9BS': ['Scania', 'Brasil'], '9BV': ['Volvo', 'Brasil'], '9BW': ['Volkswagen', 'Brasil'],
  '93H': ['Honda', 'Brasil'], '93R': ['Toyota', 'Brasil'], '93Y': ['Renault', 'Brasil'],
  '935': ['Citroën', 'Brasil'], '936': ['Peugeot', 'Brasil'], '94D': ['Nissan', 'Brasil'],
  '9C2': ['Honda (motos)', 'Brasil'], '9C6': ['Yamaha (motos)', 'Brasil'],
  '98M': ['BMW', 'Brasil'], '98R': ['Chery', 'Brasil'],
  // Importados frequentes
  '1HG': ['Honda', 'EUA'], '1FA': ['Ford', 'EUA'], '1G1': ['Chevrolet (GM)', 'EUA'],
  '1GC': ['Chevrolet (GM)', 'EUA'], '1J4': ['Jeep', 'EUA'], '1N4': ['Nissan', 'EUA'],
  '2HG': ['Honda', 'Canadá'], '2T1': ['Toyota', 'Canadá'], '3VW': ['Volkswagen', 'México'],
  '3N1': ['Nissan', 'México'], '8AD': ['Peugeot', 'Argentina'], '8AF': ['Ford', 'Argentina'],
  '8AG': ['Chevrolet (GM)', 'Argentina'], '8AJ': ['Toyota', 'Argentina'],
  'JHM': ['Honda', 'Japão'], 'JTD': ['Toyota', 'Japão'], 'JN1': ['Nissan', 'Japão'],
  'JM1': ['Mazda', 'Japão'], 'KMH': ['Hyundai', 'Coreia do Sul'], 'KNA': ['Kia', 'Coreia do Sul'],
  'WBA': ['BMW', 'Alemanha'], 'WDB': ['Mercedes-Benz', 'Alemanha'], 'WVW': ['Volkswagen', 'Alemanha'],
  'WAU': ['Audi', 'Alemanha'], 'WP0': ['Porsche', 'Alemanha'],
  'VF1': ['Renault', 'França'], 'VF3': ['Peugeot', 'França'], 'VF7': ['Citroën', 'França'],
  'ZFA': ['Fiat', 'Itália'], 'ZAR': ['Alfa Romeo', 'Itália'],
  'SAL': ['Land Rover', 'Reino Unido'], 'SAJ': ['Jaguar', 'Reino Unido'],
  'YV1': ['Volvo', 'Suécia'], 'LSG': ['Chevrolet (GM)', 'China'], 'LVH': ['Honda', 'China'],
};

/** País provável pelo primeiro caractere/região do WMI (ISO 3780). */
function countryFromWmi(wmi: string): string | undefined {
  if (/^(9B|93|94|98)/.test(wmi)) return 'Brasil';
  const first = wmi[0];
  const map: Record<string, string> = {
    '1': 'EUA', '4': 'EUA', '5': 'EUA', '2': 'Canadá', '3': 'México',
    '6': 'Austrália', '7': 'Nova Zelândia', '8': 'América do Sul', '9': 'América do Sul',
    J: 'Japão', K: 'Coreia do Sul', L: 'China', S: 'Reino Unido',
    V: 'França/Espanha', W: 'Alemanha', X: 'Rússia', Y: 'Suécia/Finlândia', Z: 'Itália',
  };
  return map[first];
}

const TRANSLITERATION: Record<string, number> = {
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8,
  J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9,
  S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9,
};
const CHECK_WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

export function vinCheckDigit(vin: string): string {
  let sum = 0;
  for (let i = 0; i < 17; i++) {
    const c = vin[i];
    const value = /\d/.test(c) ? Number(c) : (TRANSLITERATION[c] ?? 0);
    sum += value * CHECK_WEIGHTS[i];
  }
  const rest = sum % 11;
  return rest === 10 ? 'X' : String(rest);
}

/** Ano-modelo pela posição 10; o ciclo é decidido pela posição 7
 *  (letra = ciclo 2010+, dígito = ciclo 1980/2000) — heurística padrão. */
export function vinModelYear(vin: string): number | undefined {
  const code = vin[9];
  const letters = 'ABCDEFGHJKLMNPRSTVWXY'; // 2010..2030 (sem I,O,Q,U,Z)
  const recentCycle = /[A-Z]/.test(vin[6]);
  if (/[1-9]/.test(code)) return 2000 + Number(code); // 2001–2009
  const idx = letters.indexOf(code);
  if (idx === -1) return undefined;
  return (recentCycle ? 2010 : 1980) + idx;
}

export function parseChassi(raw: string): ChassiInfo {
  const normalized = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (normalized.length !== 17) {
    return { normalized, valid: false, reason: `Chassi/VIN deve ter 17 caracteres (recebido: ${normalized.length}).` };
  }
  if (/[IOQ]/.test(normalized)) {
    return { normalized, valid: false, reason: 'Chassi/VIN não usa as letras I, O e Q (confundíveis com 1 e 0).' };
  }
  const wmi = normalized.slice(0, 3);
  const [fabricante, paisTabela] = WMI_TABLE[wmi] ?? [undefined, undefined];
  const checkDigit = vinCheckDigit(normalized);
  return {
    normalized,
    valid: true,
    checkDigit,
    checkDigitOk: normalized[8] === checkDigit,
    wmi,
    fabricante,
    pais: paisTabela ?? countryFromWmi(wmi),
    anoModelo: vinModelYear(normalized),
    anoModeloAlternativo: (() => {
      const y = vinModelYear(normalized);
      if (!y || /[1-9]/.test(normalized[9])) return undefined;
      return y >= 2010 ? y - 30 : y + 30;
    })(),
    planta: normalized[10],
    serie: normalized.slice(11),
  };
}

export async function investigateChassi(
  rawInput: string,
  apiKeys?: UserApiKeys
): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const info = parseChassi(rawInput);
  const discoveries: DiscoveredEntity[] = [];
  const warnings: string[] = [];
  const updatedDetails: Record<string, string | number | boolean | null> = {
    chassi: info.normalized,
    valido: info.valid,
    wmi: info.wmi ?? null,
    fabricante: info.fabricante ?? null,
    paisOrigem: info.pais ?? null,
    anoModelo: info.anoModelo ?? null,
    anoModeloAlternativo: info.anoModeloAlternativo ?? null,
    planta: info.planta ?? null,
    serie: info.serie ?? null,
    digitoVerificadorEsperado: info.checkDigit ?? null,
    digitoVerificadorConfere: info.checkDigitOk ?? null,
    tipoRelacionado: 'placa',
  };

  if (!info.valid) {
    return {
      discoveries: [],
      sourceSummary: ['Validador de chassi/VIN (ISO 3779)'],
      updatedDetails,
      warnings: [info.reason ?? 'Chassi inválido.'],
    };
  }

  discoveries.push({
    type: 'metadata',
    label: [info.fabricante, info.anoModelo, info.pais].filter(Boolean).join(' • ') || `WMI ${info.wmi}`,
    value: info.normalized,
    relation: 'Decodificação do chassi (WMI/ano/planta)',
    subtitle: [
      info.fabricante ? `Fabricante: ${info.fabricante}` : `WMI ${info.wmi} fora da tabela resumida`,
      info.pais ? `Origem: ${info.pais}` : null,
      info.anoModelo ? `Ano-modelo provável: ${info.anoModelo}` : null,
      `Planta: ${info.planta} • Série: ${info.serie}`,
    ]
      .filter(Boolean)
      .join(' • '),
    source: 'Tabela WMI (ISO 3780, resumo)',
    confidence: info.fabricante ? 'provável' : 'possível',
    details: updatedDetails,
  });

  if (!info.checkDigitOk) {
    warnings.push(
      `Dígito verificador (posição 9 = "${info.normalized[8]}") difere do calculado ("${info.checkDigit}"). ` +
        'O padrão norte-americano exige esse dígito; no Brasil/Europa a posição pode ser preenchimento do fabricante — não prova adulteração, mas confira a gravação do chassi.'
    );
  } else {
    warnings.push('Dígito verificador da posição 9 confere com o cálculo padrão (ISO 3779).');
  }
  warnings.push(
    `Ano-modelo é provável: o código da posição 10 repete a cada 30 anos (${info.anoModelo ?? '?'}${info.anoModeloAlternativo ? ` ou ${info.anoModeloAlternativo}` : ''}); ciclo estimado pela posição 7, confirme no documento do veículo.`
  );

  const pivots: Array<[string, string, string]> = [
    ['Recall por chassi (Senatran)', 'https://www.gov.br/transportes/pt-br/assuntos/transito/conteudo-Senatran/recall', 'Campanhas de recall do fabricante'],
    ['Senatran / CDT (veículo e CRLV)', 'https://www.gov.br/transportes/pt-br/assuntos/transito/conteudo-Senatran', 'Serviços oficiais — pode pedir login gov.br'],
    ['Sinesp Cidadão (restrição/roubo)', 'https://www.gov.br/pf/pt-br/assuntos/sinesp', 'Consulta oficial de restrição'],
  ];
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

  const ws = await webSearch(`"${info.normalized}" chassi veículo`, apiKeys, 'Menção ao chassi na web');
  discoveries.push(...ws.discoveries);
  warnings.push(...ws.warnings);
  warnings.push('Proprietário do veículo é dado restrito (LGPD) e não é consultado. Se tiver a placa, adicione um nó Placa e ligue os dois no quadro.');

  return {
    discoveries,
    sourceSummary: ['Validador de chassi/VIN (ISO 3779)', 'Pivôs oficiais (Senatran/Sinesp)', ...ws.sourceSummary],
    updatedDetails,
    warnings,
  };
}
