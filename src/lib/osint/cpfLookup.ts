import { DiscoveredEntity } from '../types';
import { formatCPF, isValidCPF, onlyDigits } from './utils';

const CPF_REGION_BY_9TH_DIGIT: Record<string, string> = {
  '0': 'RS',
  '1': 'DF, GO, MS, MT, TO',
  '2': 'AC, AM, AP, PA, RO, RR',
  '3': 'CE, MA, PI',
  '4': 'AL, PB, PE, RN',
  '5': 'BA, SE',
  '6': 'MG',
  '7': 'ES, RJ',
  '8': 'SP',
  '9': 'PR, SC',
};

export async function investigateCPF(
  rawInput: string,
  includeMockFallback = false
): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const digits = onlyDigits(rawInput);
  const formatted = formatCPF(digits);
  const valid = isValidCPF(digits);
  const fiscalRegion = digits.length === 11 ? CPF_REGION_BY_9TH_DIGIT[digits[8]] ?? 'Desconhecida' : 'Desconhecida';

  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = ['Validador Receita / Região Fiscal'];
  const warnings: string[] = [];

  const updatedDetails: Record<string, string | number | boolean | null> = {
    cpf: formatted,
    valido: valid,
    regiaoFiscalEmissao: fiscalRegion,
  };

  if (digits.length !== 11 || !valid) {
    return {
      discoveries: [],
      sourceSummary,
      updatedDetails,
      warnings: ['CPF inválido (dígito verificador não confere).'],
    };
  }

  discoveries.push({
    type: 'metadata',
    label: `Região Fiscal: ${fiscalRegion}`,
    value: `CPF emitido na UF: ${fiscalRegion}`,
    relation: 'Origem fiscal (9º dígito)',
    source: 'Algoritmo Receita Federal',
  });

  discoveries.push({
    type: 'social',
    label: 'Consultar Portal da Transparência',
    value: `https://portaldatransparencia.gov.br/busca?termo=${digits}`,
    relation: 'Pivô OSINT Público',
    subtitle: 'Servidores, auxílios e contratos públicos',
    source: 'OSINT Pivot',
  });

  if (includeMockFallback) {
    discoveries.push(
      {
        type: 'name',
        label: 'Mariana Costa Almeida (Demo)',
        value: 'Mariana Costa Almeida',
        relation: 'Titular (Simulado)',
        subtitle: 'Modo Demo — conecte Serpro/BigDataCorp para real',
        source: 'Mock Demo',
        isMock: true,
      },
      {
        type: 'email',
        label: 'mariana.almeida.demo@example.com',
        value: 'mariana.almeida.demo@example.com',
        relation: 'E-mail vinculado (Simulado)',
        source: 'Mock Demo',
        isMock: true,
      },
      {
        type: 'phone',
        label: '+55 11 98765-4321',
        value: '+55 11 98765-4321',
        relation: 'Telefone vinculado (Simulado)',
        source: 'Mock Demo',
        isMock: true,
      }
    );
  } else {
    warnings.push(
      'Dados cadastrais completos de CPF são protegidos pela LGPD e exigem API comercial (Serpro/BigDataCorp). Ative o "Modo Demo" se quiser simular a expansão.'
    );
  }

  return { discoveries, sourceSummary, updatedDetails, warnings };
}
