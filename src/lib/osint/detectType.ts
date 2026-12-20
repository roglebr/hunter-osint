import { EntityType } from '../types';

export function detectEntityType(raw: string): EntityType {
  const v = raw.trim();
  if (!v) return 'domain';

  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return 'email';
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v)) return 'ip';
  if (/^0x[a-fA-F0-9]{40}$/.test(v) || /^(1|3|bc1)[a-zA-HJ-NP-Z0-9]{25,62}$/.test(v)) {
    return 'crypto';
  }
  if (/^\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}$/.test(v)) return 'processo';

  const digits = v.replace(/\D/g, '');
  if (digits.length === 20 && /^\d+$/.test(digits)) return 'processo';
  if (digits.length === 14 && /^\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}$/.test(v)) {
    return 'cnpj';
  }
  if (digits.length === 11 && /^\d{3}\.?\d{3}\.?\d{3}-?\d{2}$/.test(v)) {
    return 'cpf';
  }
  if (digits.length === 8 && /^\d{5}-?\d{3}$/.test(v)) return 'cep';
  if (/^\+?[\d\s()-]{10,18}$/.test(v) && digits.length >= 10 && digits.length <= 13) {
    return 'phone';
  }
  if (v.startsWith('@')) return 'username';
  if (/^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+/i.test(v) && !v.includes(' ')) {
    return 'domain';
  }
  return 'name';
}
