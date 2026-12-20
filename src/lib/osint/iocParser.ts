import { DiscoveredEntity, EntityType } from '../types';
import { formatCNPJ, formatCPF, isValidCNPJ, isValidCPF, normalizeDomain, onlyDigits } from './utils';
import { parsePlaca } from './placaLookup';
import { parseChassi } from './chassiLookup';
import { classifyPixKey } from './pixLookup';

/**
 * IOC Parser — extrai entidades de texto bruto (notícia, boletim, conversa).
 * Inspirado no módulo IOCparser do maltego-ltc (MaltegoTech, MIT),
 * reimplementado em TypeScript com validação brasileira (CPF/CNPJ/CNJ).
 */

export interface ExtractedIoc {
  type: EntityType;
  value: string;
  label: string;
  subtitle?: string;
  ambiguous?: boolean;
}

function isValidCnj(digits: string): boolean {
  if (digits.length !== 20) return false;
  const base = digits.slice(0, 7) + digits.slice(9);
  const expected = String(98 - Number(BigInt(`${base}00`) % BigInt(97))).padStart(2, '0');
  return digits.slice(7, 9) === expected;
}

function formatCnj(digits: string): string {
  return digits.replace(/^(\d{7})(\d{2})(\d{4})(\d{1})(\d{2})(\d{4})$/, '$1-$2.$3.$4.$5.$6');
}

const VALID_DDDS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38,
  41, 42, 43, 44, 45, 46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69,
  71, 73, 74, 75, 77, 79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

function looksLikeBrPhone(digits: string): boolean {
  const d = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
  if (d.length !== 10 && d.length !== 11) return false;
  if (!VALID_DDDS.has(Number(d.slice(0, 2)))) return false;
  if (d.length === 11) return d[2] === '9';
  return /^[2-5]/.test(d[2]);
}

export function extractIocs(rawText: string): ExtractedIoc[] {
  const text = rawText.slice(0, 50000);
  const found: ExtractedIoc[] = [];
  const seen = new Set<string>();
  const consumed: Array<[number, number]> = [];

  const overlaps = (start: number, end: number) =>
    consumed.some(([s, e]) => start < e && end > s);
  const push = (ioc: ExtractedIoc, start: number, end: number) => {
    const key = `${ioc.type}:${ioc.value.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    found.push(ioc);
    consumed.push([start, end]);
  };
  const scan = (regex: RegExp, handler: (m: RegExpExecArray) => ExtractedIoc | null) => {
    let m: RegExpExecArray | null;
    const re = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : `${regex.flags}g`);
    while ((m = re.exec(text)) !== null) {
      if (overlaps(m.index, m.index + m[0].length)) continue;
      const ioc = handler(m);
      if (ioc) push(ioc, m.index, m.index + m[0].length);
      if (found.length >= 80) return;
    }
  };

  // 1. Processo CNJ formatado ou 20 dígitos com DD válido
  scan(/\b\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}\b|\b\d{20}\b/, (m) => {
    const digits = onlyDigits(m[0]);
    return isValidCnj(digits)
      ? { type: 'processo', value: formatCnj(digits), label: formatCnj(digits), subtitle: 'CNJ válido (dígito verificador)' }
      : null;
  });

  // 2. CNPJ formatado ou 14 dígitos válido
  scan(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b|\b\d{14}\b/, (m) => {
    const digits = onlyDigits(m[0]);
    return isValidCNPJ(digits)
      ? { type: 'cnpj', value: formatCNPJ(digits), label: formatCNPJ(digits), subtitle: 'CNPJ válido' }
      : null;
  });

  // 3. Chave Pix aleatória (UUID) — antes de e-mail/telefone
  scan(/\b[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\b/, (m) => {
    const info = classifyPixKey(m[0]);
    return info.kind === 'aleatoria'
      ? { type: 'pix', value: m[0].toLowerCase(), label: m[0].toLowerCase(), subtitle: 'Chave Pix aleatória (UUID)' }
      : null;
  });

  // 4. E-mail (também pode ser chave Pix — nó de e-mail expande igual)
  scan(/\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/, (m) => ({
    type: 'email',
    value: m[0].toLowerCase(),
    label: m[0].toLowerCase(),
  }));

  // 5. URL → domínio
  scan(/https?:\/\/[^\s<>"')\]]+/i, (m) => {
    const domain = normalizeDomain(m[0]);
    return domain.includes('.')
      ? { type: 'domain', value: domain, label: domain, subtitle: `URL citada: ${m[0].slice(0, 80)}` }
      : null;
  });

  // 6. CPF formatado (inequívoco) e 11 dígitos (CPF x celular)
  scan(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/, (m) => {
    const digits = onlyDigits(m[0]);
    return isValidCPF(digits)
      ? { type: 'cpf', value: formatCPF(digits), label: formatCPF(digits), subtitle: 'CPF válido' }
      : null;
  });

  // 7. Telefone BR formatado: +55 (DD) 9XXXX-XXXX, (DD) XXXX-XXXX, wa.me
  scan(/(?:\+?55[\s.-]?)?\(?\d{2}\)?[\s.-]?9?\d{4}[-. ]\d{4}\b|wa\.me\/\d{10,15}/, (m) => {
    const digits = onlyDigits(m[0]);
    if (!looksLikeBrPhone(digits)) return null;
    const full = digits.startsWith('55') ? digits : `55${digits}`;
    return { type: 'phone', value: `+${full}`, label: `+${full}`, subtitle: 'Telefone BR' };
  });

  // 8. Sequências de 11 dígitos sem formatação: CPF válido x celular
  scan(/\b\d{11}\b/, (m) => {
    const digits = m[0];
    const cpfOk = isValidCPF(digits);
    const phoneOk = looksLikeBrPhone(digits);
    const context = text.slice(Math.max(0, m.index - 40), m.index).toLowerCase();
    if (cpfOk && /cpf|documento|titular/.test(context)) {
      return { type: 'cpf', value: formatCPF(digits), label: formatCPF(digits), subtitle: 'CPF válido (contexto)' };
    }
    if (phoneOk && /tel|celular|whatsapp|contato|ligar|fone/.test(context)) {
      return { type: 'phone', value: `+55${digits}`, label: `+55${digits}`, subtitle: 'Telefone BR (contexto)' };
    }
    if (cpfOk && phoneOk) {
      return {
        type: 'cpf',
        value: formatCPF(digits),
        label: formatCPF(digits),
        subtitle: `Ambíguo: CPF válido e também formato de celular +55${digits} — verifique`,
        ambiguous: true,
      };
    }
    if (cpfOk) return { type: 'cpf', value: formatCPF(digits), label: formatCPF(digits), subtitle: 'CPF válido' };
    if (phoneOk) return { type: 'phone', value: `+55${digits}`, label: `+55${digits}`, subtitle: 'Telefone BR' };
    return null;
  });

  // 9. Placa antiga/Mercosul (com contexto ou formato forte)
  scan(/\b[A-Za-z]{3}-?\d[A-Za-z0-9]\d{2}\b/, (m) => {
    const info = parsePlaca(m[0]);
    if (info.format === 'invalido') return null;
    const context = text.slice(Math.max(0, m.index - 40), m.index).toLowerCase();
    const strong = /[A-Za-z]{3}-?\d[A-Za-z]\d{2}/.test(m[0]); // Mercosul
    if (!strong && !/placa|ve[ií]culo|carro|moto|caminh/.test(context)) return null;
    return { type: 'placa', value: info.normalized, label: info.normalized, subtitle: `Placa ${info.format}` };
  });

  // 9b. Chassi/VIN (17 caracteres, sem I/O/Q, misturando letras e dígitos)
  scan(/\b[A-HJ-NPR-Z0-9]{17}\b/i, (m) => {
    if (!/[A-Za-z]/.test(m[0]) || !/\d/.test(m[0])) return null;
    const info = parseChassi(m[0]);
    return info.valid
      ? { type: 'chassi', value: info.normalized, label: info.normalized, subtitle: `Chassi/VIN${info.fabricante ? ` ${info.fabricante}` : ''}${info.anoModelo ? ` ${info.anoModelo}` : ''}` }
      : null;
  });

  // 10. IP válido
  scan(/\b(?:\d{1,3}\.){3}\d{1,3}\b/, (m) => {
    const parts = m[0].split('.').map(Number);
    return parts.every((p) => p >= 0 && p <= 255)
      ? { type: 'ip', value: m[0], label: m[0], subtitle: 'Endereço IP' }
      : null;
  });

  // 11. CEP formatado
  scan(/\b\d{5}-\d{3}\b/, (m) => ({ type: 'cep', value: m[0], label: m[0], subtitle: 'CEP' }));

  // 12. Domínio solto (sem esquema)
  scan(/\b(?:[a-z0-9-]+\.)+(?:com\.br|net\.br|org\.br|gov\.br|com|net|org|info|site|online|app|io|co|br)\b/i, (m) => {
    const domain = normalizeDomain(m[0]);
    return domain.includes('.') && !/^\d+\.\d+$/.test(domain)
      ? { type: 'domain', value: domain, label: domain, subtitle: 'Domínio citado' }
      : null;
  });

  // 13. Username @handle (evita e-mail já consumido)
  scan(/@[a-zA-Z0-9._]{3,30}\b/, (m) => ({
    type: 'username',
    value: m[0].slice(1),
    label: m[0],
    subtitle: 'Username citado',
  }));

  return found;
}

export async function investigateTexto(rawText: string): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const iocs = extractIocs(rawText ?? '');
  const counts = new Map<string, number>();
  for (const ioc of iocs) counts.set(ioc.type, (counts.get(ioc.type) ?? 0) + 1);

  const discoveries: DiscoveredEntity[] = iocs.map((ioc) => ({
    type: ioc.type,
    label: ioc.label,
    value: ioc.value,
    relation: 'Extraído do texto (IOC)',
    subtitle: ioc.subtitle,
    source: 'IOC Parser',
    confidence: ioc.ambiguous ? 'possível' : 'provável',
    details: ioc.ambiguous ? { ambiguo: true } : undefined,
  }));

  const summary = Array.from(counts.entries())
    .map(([t, n]) => `${t}: ${n}`)
    .join(', ');
  return {
    discoveries,
    sourceSummary: ['IOC Parser'],
    updatedDetails: {
      entidadesExtraidas: iocs.length,
      porTipo: summary || null,
      caracteresAnalisados: Math.min((rawText ?? '').length, 50000),
    },
    warnings: iocs.length
      ? [`IOC Parser: ${iocs.length} entidade(s) extraída(s) (${summary}). Validações de dígito aplicadas; confira ambiguidades marcadas.`]
      : ['IOC Parser: nenhuma entidade reconhecida no texto (CPF/CNPJ/CNJ precisam de dígito verificador válido).'],
  };
}
