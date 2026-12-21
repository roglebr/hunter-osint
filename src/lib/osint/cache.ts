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
    case 'placa':
    case 'chassi':
      return v.toUpperCase().replace(/[^A-Z0-9]/g, '');
    case 'pix':
      return v.toLowerCase().replace(/[\s()-]/g, '');
    case 'texto':
      return v.toLowerCase().replace(/\s+/g, ' ').slice(0, 2000);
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

/**
 * Cache persistente opcional via Upstash Redis REST (mesmas envs das
 * chaves de usuário). Sem env, tudo cai para o cache em memória acima.
 * Nunca lança: falha de rede/Redis vira miss silencioso.
 */
function upstashConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ''), token } : null;
}

export async function getCachedInvestigationPersistent(
  key: string
): Promise<InvestigateResponse | null> {
  const mem = getCachedInvestigation(key);
  if (mem) return mem;
  const cfg = upstashConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(`${cfg.url}/get/${encodeURIComponent(`hunter_cache_${key}`)}`, {
      headers: { Authorization: `Bearer ${cfg.token}` },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: string | null };
    if (!json.result) return null;
    const data = JSON.parse(json.result) as InvestigateResponse;
    setCachedInvestigation(key, data);
    return { ...data, cached: true };
  } catch {
    return null;
  }
}

export async function setCachedInvestigationPersistent(
  key: string,
  data: InvestigateResponse,
  ttlMs: number = CACHE_TTL_MS
): Promise<void> {
  setCachedInvestigation(key, data, ttlMs);
  const cfg = upstashConfig();
  if (!cfg) return;
  try {
    const ttlSec = Math.max(60, Math.floor(ttlMs / 1000));
    await fetch(`${cfg.url}/set/${encodeURIComponent(`hunter_cache_${key}`)}/EX/${ttlSec}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(JSON.stringify(data)),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // cache persistente é best-effort
  }
}

/**
 * KV genérico persistente (memória + Upstash quando configurado), para
 * estado pequeno entre expansões — ex.: posição da fila do Maigret por
 * username. Best-effort: falha vira miss silencioso.
 */
const kvMap: Map<string, { expiresAt: number; value: string }> =
  (globalThis as unknown as { __hunterKv?: Map<string, { expiresAt: number; value: string }> })
    .__hunterKv ?? new Map();
(globalThis as unknown as { __hunterKv?: typeof kvMap }).__hunterKv = kvMap;

export async function getPersistentValue(key: string): Promise<string | null> {
  const mem = kvMap.get(key);
  if (mem && Date.now() < mem.expiresAt) return mem.value;
  const cfg = upstashConfig();
  if (!cfg) return null;
  try {
    const res = await fetch(`${cfg.url}/get/${encodeURIComponent(`hunter_kv_${key}`)}`, {
      headers: { Authorization: `Bearer ${cfg.token}` },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: string | null };
    if (!json.result) return null;
    kvMap.set(key, { expiresAt: Date.now() + CACHE_TTL_MS, value: json.result });
    return json.result;
  } catch {
    return null;
  }
}

export async function setPersistentValue(
  key: string,
  value: string,
  ttlMs: number = CACHE_TTL_MS
): Promise<void> {
  kvMap.set(key, { expiresAt: Date.now() + ttlMs, value });
  const cfg = upstashConfig();
  if (!cfg) return;
  try {
    const ttlSec = Math.max(60, Math.floor(ttlMs / 1000));
    await fetch(`${cfg.url}/set/${encodeURIComponent(`hunter_kv_${key}`)}/EX/${ttlSec}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(value),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // best-effort
  }
}
