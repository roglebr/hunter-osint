export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 5500
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      headers: {
        'User-Agent': 'HunterOSINT/1.0 (+https://hunter-osint.vercel.app)',
        ...options.headers,
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

export interface FetchRetryOptions {
  /** Timeout por tentativa (ms). */
  timeoutMs?: number;
  /** Número máximo de tentativas (inclui a primeira). */
  retries?: number;
  /** Espera base entre tentativas (ms); cresce exponencialmente com jitter. */
  baseDelayMs?: number;
  /** Teto para a espera entre tentativas (ms), inclusive Retry-After. */
  maxDelayMs?: number;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function retryAfterMs(res: Response): number | null {
  const header = res.headers.get('retry-after');
  if (!header) return null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const dateMs = Date.parse(header);
  if (!Number.isNaN(dateMs)) return Math.max(0, dateMs - Date.now());
  return null;
}

/**
 * fetch com retry em erro de rede/timeout, HTTP 429 e 5xx.
 * Backoff curto exponencial com jitter, respeitando Retry-After (com teto).
 * Respostas 4xx (exceto 429) retornam imediatamente, sem retry.
 * Lança apenas se todas as tentativas falharem por erro de rede/timeout.
 */
export async function fetchWithRetry(
  url: string,
  options: RequestInit = {},
  retryOptions: FetchRetryOptions = {}
): Promise<Response> {
  const timeoutMs = retryOptions.timeoutMs ?? 5500;
  const retries = Math.max(1, retryOptions.retries ?? 3);
  const baseDelayMs = retryOptions.baseDelayMs ?? 300;
  const maxDelayMs = retryOptions.maxDelayMs ?? 4000;

  let lastError: unknown;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const res = await fetchWithTimeout(url, options, timeoutMs);
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt === retries) return res;
      const wait = Math.min(
        maxDelayMs,
        retryAfterMs(res) ?? baseDelayMs * 2 ** (attempt - 1) + Math.random() * 200
      );
      await sleep(wait);
    } catch (err) {
      lastError = err;
      if (attempt === retries) throw err;
      await sleep(
        Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1) + Math.random() * 200)
      );
    }
  }
  throw lastError instanceof Error ? lastError : new Error('fetchWithRetry: falha de rede');
}

export interface FetchJsonResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
}

/** Como fetchWithRetry, mas nunca lança: retorna { ok, status, data, error }. */
export async function fetchJson<T>(
  url: string,
  options: RequestInit = {},
  retryOptions: FetchRetryOptions = {}
): Promise<FetchJsonResult<T>> {
  try {
    const res = await fetchWithRetry(url, options, retryOptions);
    if (!res.ok) {
      return { ok: false, status: res.status, data: null, error: `HTTP ${res.status}` };
    }
    try {
      const data = (await res.json()) as T;
      return { ok: true, status: res.status, data, error: null };
    } catch {
      return { ok: false, status: res.status, data: null, error: 'Resposta não é JSON válido' };
    }
  } catch (err) {
    const message =
      err instanceof Error
        ? err.name === 'AbortError'
          ? 'Timeout'
          : err.message
        : 'Erro de rede';
    return { ok: false, status: 0, data: null, error: message };
  }
}

export function onlyDigits(val: string): string {
  return val.replace(/\D/g, '');
}

export function normalizeDomain(input: string): string {
  let clean = input.trim().toLowerCase();
  clean = clean.replace(/^https?:\/\//, '');
  clean = clean.split('/')[0].split('?')[0].split('#')[0];
  clean = clean.replace(/:\d+$/, '');
  return clean.replace(/^www\./, '');
}

export function formatCNPJ(cnpj: string): string {
  const d = onlyDigits(cnpj).padStart(14, '0').slice(0, 14);
  return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
}

export function formatCPF(cpf: string): string {
  const d = onlyDigits(cpf).padStart(11, '0').slice(0, 11);
  return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
}

export function isValidCPF(cpf: string): boolean {
  const d = onlyDigits(cpf);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(d[i]) * (10 - i);
  let rev = 11 - (sum % 11);
  if (rev >= 10) rev = 0;
  if (rev !== Number(d[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) sum += Number(d[i]) * (11 - i);
  rev = 11 - (sum % 11);
  if (rev >= 10) rev = 0;
  return rev === Number(d[10]);
}

export function isValidCNPJ(cnpj: string): boolean {
  const d = onlyDigits(cnpj);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const calc = (len: number) => {
    let sum = 0;
    let pos = len - 7;
    for (let i = len; i >= 1; i--) {
      sum += Number(d[len - i]) * pos--;
      if (pos < 2) pos = 9;
    }
    const res = sum % 11;
    return res < 2 ? 0 : 11 - res;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}
