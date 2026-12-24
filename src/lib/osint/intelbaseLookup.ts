import { DiscoveredEntity } from '../types';
import { fetchWithRetry } from './utils';

interface IntelBaseAccount {
  platform?: string;
  name?: string;
  username?: string;
  url?: string;
  avatar?: string;
  bio?: string;
  followers?: number;
}

interface IntelBaseResp {
  identifier?: { accounts?: IntelBaseAccount[] };
  validator?: { registered?: string[] };
  data_breaches?: Array<{ name?: string; date?: string }>;
  error?: string;
  message?: string;
}

export async function queryIntelBaseEmail(
  email: string,
  apiKey?: string
): Promise<{
  discoveries: DiscoveredEntity[];
  accounts: Array<{ platform: string; username?: string; displayName?: string; url?: string; avatarUrl?: string }>;
  breaches: string[];
  warning?: string;
}> {
  const key = apiKey?.trim() || process.env.INTELBASE_API_KEY?.trim();
  if (!key) return { discoveries: [], accounts: [], breaches: [] };

  try {
    const res = await fetchWithRetry(
      'https://api.intelbase.is/lookup/email',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': key,
        },
        body: JSON.stringify({
          email,
          timeout_ms: 8000,
          include_data_breaches: true,
          include_stealer_logs: false,
          include_ai: false,
        }),
      },
      { timeoutMs: 9500, retries: 0 }
    );

    const data = (await res.json()) as IntelBaseResp;
    if (!res.ok) {
      return {
        discoveries: [],
        accounts: [],
        breaches: [],
        warning: `IntelBase (${res.status}): ${data.message || data.error || 'verifique plano/IP whitelist'}.`,
      };
    }

    const discoveries: DiscoveredEntity[] = [];
    const accounts: Array<{ platform: string; username?: string; displayName?: string; url?: string; avatarUrl?: string }> = [];

    for (const acc of (data.identifier?.accounts ?? []).slice(0, 8)) {
      const plat = acc.platform || 'Plataforma';
      accounts.push({
        platform: plat,
        username: acc.username,
        displayName: acc.name,
        url: acc.url,
        avatarUrl: acc.avatar,
      });
      if (acc.url) {
        discoveries.push({
          type: 'social',
          label: `${plat}: ${acc.username || acc.name || email}`,
          value: acc.url,
          relation: `Conta IntelBase (${plat})`,
          avatarUrl: acc.avatar,
          source: 'IntelBase API',
          sourceUrl: acc.url,
          confidence: 'confirmado',
        });
      }
    }

    const breaches = (data.data_breaches ?? [])
      .map((b) => (b.name ? `${b.name}${b.date ? ` (${b.date})` : ''}` : ''))
      .filter(Boolean);

    if (breaches.length > 0) {
      discoveries.push({
        type: 'breach',
        label: `IntelBase: ${breaches.length} vazamento(s)`,
        value: breaches.slice(0, 6).join(', '),
        relation: 'Exposição IntelBase (sem senhas)',
        source: 'IntelBase API',
        confidence: 'confirmado',
      });
    }

    return { discoveries, accounts, breaches };
  } catch {
    return {
      discoveries: [],
      accounts: [],
      breaches: [],
      warning: 'IntelBase: falha de conexão ou timeout.',
    };
  }
}

export async function queryIntelBaseUsername(
  username: string,
  apiKey?: string
): Promise<{
  discoveries: DiscoveredEntity[];
  warning?: string;
}> {
  const key = apiKey?.trim() || process.env.INTELBASE_API_KEY?.trim();
  if (!key) return { discoveries: [] };

  try {
    const res = await fetchWithRetry(
      'https://api.intelbase.is/lookup/username',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': key,
        },
        body: JSON.stringify({
          username: username.replace(/^@/, ''),
          timeout_ms: 9000,
          include_ai: false,
          include_data_breaches: false,
          include_stealer_logs: false,
        }),
      },
      { timeoutMs: 10000, retries: 0 }
    );

    const data = (await res.json()) as IntelBaseResp;
    if (!res.ok) {
      return {
        discoveries: [],
        warning: `IntelBase (${res.status}): ${data.message || data.error || 'verifique plano/IP whitelist'}.`,
      };
    }

    const discoveries: DiscoveredEntity[] = [];
    for (const acc of (data.identifier?.accounts ?? []).slice(0, 10)) {
      if (!acc.url) continue;
      discoveries.push({
        type: 'social',
        label: `${acc.platform || 'Perfil'}: @${acc.username || username}`,
        value: acc.url,
        relation: `Conta IntelBase (${acc.platform || 'Web'})`,
        subtitle: acc.bio?.slice(0, 80),
        avatarUrl: acc.avatar,
        source: 'IntelBase API',
        sourceUrl: acc.url,
        confidence: 'confirmado',
      });
    }
    return { discoveries };
  } catch {
    return { discoveries: [], warning: 'IntelBase: falha de conexão ou timeout.' };
  }
}
