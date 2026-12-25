import { DiscoveredEntity } from '../types';
import { fetchWithRetry } from './utils';

export async function checkAbuseChUrlhaus(
  hostOrIp: string,
  authKey?: string
): Promise<DiscoveredEntity | null> {
  try {
    const body = new URLSearchParams({ host: hostOrIp });
    const res = await fetchWithRetry(
      'https://urlhaus-api.abuse.ch/v1/host/',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...((authKey?.trim() || process.env.ABUSECH_AUTH_KEY) ? { 'Auth-Key': authKey?.trim() || process.env.ABUSECH_AUTH_KEY! } : {}) },
        body: body.toString(),
      },
      { timeoutMs: 3000, retries: 0 }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      query_status?: string;
      url_count?: string | number;
      urlhaus_reference?: string;
      blacklists?: Record<string, string>;
    };
    const count = Number(data.url_count ?? 0);
    if (data.query_status === 'ok' && count > 0) {
      return {
        type: 'breach',
        label: `URLhaus: ${count} URL(s) maliciosa(s)`,
        value: data.urlhaus_reference || `https://urlhaus.abuse.ch/host/${hostOrIp}/`,
        relation: 'Alerta Threat Intel (Abuse.ch)',
        subtitle: 'Host reportado em feed público de malware/phishing',
        source: 'Abuse.ch URLhaus',
        sourceUrl: data.urlhaus_reference || `https://urlhaus.abuse.ch/host/${hostOrIp}/`,
        confidence: 'confirmado',
      };
    }
    return null;
  } catch {
    return null;
  }
}
