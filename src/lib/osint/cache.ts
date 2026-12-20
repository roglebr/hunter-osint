import { EntityType, InvestigateResponse } from '../types';
import { normalizeDomain, onlyDigits } from './utils';

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

interface CacheEntry {
  expiresAt: number;
  data: InvestigateResponse;
}

const globalCache = globalThis as unknown as {
  __hunterOsintCache?: Map<string, CacheEntry>;
};

const cacheMap: Map<string, CacheEntry> =
  globalCache.__hunterOsintCache ?? new Map<string, CacheEntry>();
globalCache.__hunterOsintCache = cacheMap;

export function normalizeEntityValue(type: EntityType, rawValue: string): string {
  const v = rawValue.trim();
  switch (type) {
    case 'domain':
      return normalizeDomain(v);
    case 'email':
      return v.toLowerCase();
    case 'username':
      return v.replace(/^@/, '').toLowerCase();
    case 'cpf':
    case 'cnpj':
    case 'cep':
    case 'processo':
      return onlyDigits(v) || v.toLowerCase();
    case 'phone':
      return onlyDigits(v) || v.toLowerCase();
    default:
      return v.toLowerCase();
  }
}

export function getCachedInvestigation(key: string): InvestigateResponse | null {
  const entry = cacheMap.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cacheMap.delete(key);
    return null;
  }
  return { ...entry.data, cached: true };
}

export function setCachedInvestigation(
  key: string,
  data: InvestigateResponse,
  ttlMs: number = CACHE_TTL_MS
): void {
  if (cacheMap.size > 500) {
    const firstKey = cacheMap.keys().next().value;
    if (firstKey) cacheMap.delete(firstKey);
  }
  cacheMap.set(key, {
    expiresAt: Date.now() + ttlMs,
    data,
  });
}
