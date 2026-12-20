import { DiscoveredEntity, EntityType, UserApiKeys } from '../types';
import { formatCNPJ, formatCPF, isValidCNPJ, isValidCPF, onlyDigits } from './utils';
import { webSearch } from './webSearch';

/**
 * Chave Pix: classificação e validação de formato + nó ligável do tipo
 * correspondente. NÃO consulta o DICT/Banco Central (acesso restrito a
 * instituições) e NÃO identifica titular.
 */

export type PixKeyKind = 'cpf' | 'cnpj' | 'email' | 'phone' | 'aleatoria' | 'desconhecida';

export interface PixInfo {
  kind: PixKeyKind;
  valid: boolean;
  normalized: string;
  linkedType?: EntityType;
  linkedValue?: string;
  detail: string;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function classifyPixKey(raw: string): PixInfo {
  const v = raw.trim();
  const digits = onlyDigits(v);

  if (UUID_RE.test(v)) {
    return {
      kind: 'aleatoria',
      valid: true,
      normalized: v.toLowerCase(),
      detail: 'Chave aleatória (UUID) — não revela CPF/e-mail/telefone do titular.',
    };
  }
  if (EMAIL_RE.test(v)) {
    return {
      kind: 'email',
      valid: true,
      normalized: v.toLowerCase(),
      linkedType: 'email',
      linkedValue: v.toLowerCase(),
      detail: 'Chave Pix do tipo e-mail.',
    };
  }
  // Telefone Pix: +55 + DDD + número (formato E.164)
  if (/^\+55\d{10,11}$/.test(v.replace(/[\s()-]/g, ''))) {
    const e164 = `+${digits}`;
    return {
      kind: 'phone',
      valid: digits.length === 12 || digits.length === 13,
      normalized: e164,
      linkedType: 'phone',
      linkedValue: e164,
      detail: 'Chave Pix do tipo telefone (E.164 com +55).',
    };
  }
  if (digits.length === 11 && !v.includes('@')) {
    const valid = isValidCPF(digits);
    // 11 dígitos também pode ser celular sem +55; CPF válido tem prioridade,
    // mas sinalizamos a ambiguidade.
    return {
      kind: 'cpf',
      valid,
      normalized: formatCPF(digits),
      linkedType: valid ? 'cpf' : undefined,
      linkedValue: valid ? formatCPF(digits) : undefined,
      detail: valid
        ? 'Chave Pix do tipo CPF (dígito verificador confere). Se for celular sem +55, investigue como Telefone.'
        : '11 dígitos, mas o dígito verificador de CPF não confere — pode ser celular sem +55 (formato Pix exige +55DDDnúmero).',
    };
  }
  if (digits.length === 14) {
    const valid = isValidCNPJ(digits);
    return {
      kind: 'cnpj',
      valid,
      normalized: formatCNPJ(digits),
      linkedType: valid ? 'cnpj' : undefined,
      linkedValue: valid ? formatCNPJ(digits) : undefined,
      detail: valid
        ? 'Chave Pix do tipo CNPJ (dígito verificador confere).'
        : '14 dígitos, mas o dígito verificador de CNPJ não confere.',
    };
  }
  return {
    kind: 'desconhecida',
    valid: false,
    normalized: v,
    detail: 'Não corresponde a CPF, CNPJ, e-mail, telefone (+55…) nem chave aleatória (UUID).',
  };
}

export async function investigatePix(
  rawInput: string,
  apiKeys?: UserApiKeys
): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const info = classifyPixKey(rawInput);
  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = ['Classificador de chave Pix (formato BCB)'];
  const warnings: string[] = [
    'Não faça pagamento de teste para identificar o titular: além de expor seus dados, pode caracterizar abuso. Titular da chave só aparece no app do seu banco ao iniciar um Pix legítimo.',
  ];
  const updatedDetails: Record<string, string | number | boolean | null> = {
    tipoChave: info.kind,
    formatoValido: info.valid,
    chaveNormalizada: info.normalized,
  };

  discoveries.push({
    type: 'metadata',
    label: `Chave Pix: ${info.kind}${info.valid ? '' : ' (formato inválido)'}`,
    value: info.normalized,
    relation: 'Classificação da chave',
    subtitle: info.detail,
    source: 'Formato Pix (BCB)',
    confidence: 'confirmado',
    details: updatedDetails,
  });

  if (info.linkedType && info.linkedValue) {
    discoveries.push({
      type: info.linkedType,
      label: info.linkedValue,
      value: info.linkedValue,
      relation: 'Identificador da chave Pix (expandir)',
      subtitle: 'Clique em Investigar neste nó para expandir nas fontes públicas',
      source: 'Chave Pix',
      confidence: 'confirmado',
    });
  }

  const ws = await webSearch(
    `"${rawInput.trim()}" pix golpe OR fraude OR alerta`,
    apiKeys,
    'Alerta de golpe citando a chave'
  );
  discoveries.push(...ws.discoveries);
  sourceSummary.push(...ws.sourceSummary);
  warnings.push(...ws.warnings);

  discoveries.push({
    type: 'social',
    label: 'Consultar Banco Central — Pix (segurança)',
    value: 'https://www.bcb.gov.br/estabilidadefinanceira/pix',
    relation: 'Pivô oficial',
    subtitle: 'Regras, limites e canais de denúncia do Pix',
    source: 'OSINT Pivot',
    confidence: 'possível',
  });

  return { discoveries, sourceSummary, updatedDetails, warnings };
}
