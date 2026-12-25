import crypto from 'node:crypto';
import { DiscoveredEntity, UserApiKeys } from '../types';
import { queryIntelBaseEmail } from './intelbaseLookup';
import { fetchJson, fetchWithRetry } from './utils';
import { webSearch } from './webSearch';
import { checkEmailHolehe } from './holehe';
import { checkOpenPgp, mergeResults, SourceResult } from './debtorScam';

const FREE_PROVIDERS = new Set([
  'gmail.com',
  'hotmail.com',
  'outlook.com',
  'live.com',
  'yahoo.com',
  'yahoo.com.br',
  'icloud.com',
  'uol.com.br',
  'bol.com.br',
  'terra.com.br',
  'proton.me',
  'protonmail.com',
]);

export async function investigateEmail(
  rawInput: string,
  apiKeys?: UserApiKeys
): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const email = rawInput.trim().toLowerCase();
  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = [];
  const warnings: string[] = [];

  if (!/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/.test(email)) {
    return {
      discoveries: [],
      sourceSummary: [],
      updatedDetails: { email },
      warnings: ['E-mail inválido. Informe algo como nome@empresa.com.br'],
    };
  }

  const [localPart, domain] = email.split('@');
  const updatedDetails: Record<string, string | number | boolean | null> = {
    email,
    provedor: domain,
    corporativo: !FREE_PROVIDERS.has(domain),
  };

  // 1. Pivot to corporate domain if not free provider
  if (domain && !FREE_PROVIDERS.has(domain)) {
    discoveries.push({
      type: 'domain',
      label: domain,
      value: domain,
      relation: 'Domínio corporativo',
      source: 'Email Analysis',
    });
  }

  if (domain && !FREE_PROVIDERS.has(domain)) {
    const companyGuess = domain.replace(/\.(com\.br|com|net\.br|org\.br|io|co|br)$/i, '').replace(/[.-]/g, ' ').trim();
    discoveries.push({
      type: 'company',
      label: companyGuess,
      value: companyGuess,
      relation: 'Empresa provável (domínio corporativo)',
      subtitle: `Expandir busca CNPJ/empresa de ${domain}`,
      source: 'Email Analysis',
      confidence: 'possível',
    });
    discoveries.push({
      type: 'social',
      label: `CNPJ do domínio ${domain}`,
      value: `https://www.google.com/search?q=${encodeURIComponent(`"${domain}" CNPJ`)}`,
      relation: 'Pivô e-mail → empresa/CNPJ',
      source: 'OSINT Pivot',
      confidence: 'possível',
    });
  }

  // 2. Pivot to potential username
  if (localPart && localPart.length >= 3) {
    discoveries.push({
      type: 'username',
      label: `@${localPart}`,
      value: localPart,
      relation: 'Possível username',
      source: 'Email Prefix',
    });
  }

  // Fontes independentes em paralelo.
  const tasks: Array<Promise<void>> = [];
  tasks.push(
    (async () => {
  // 3. MX Check via Cloudflare DoH, fallback Google DoH
  const mxCloudflare = await fetchJson<{ Answer?: Array<{ data: string }> }>(
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=MX`,
    { headers: { Accept: 'application/dns-json' } },
    { timeoutMs: 4500, retries: 2 }
  );
  if (mxCloudflare.ok && mxCloudflare.data) {
    updatedDetails.mxValido = Boolean(mxCloudflare.data.Answer?.length);
    sourceSummary.push('Cloudflare DNS (MX)');
  } else {
    const mxGoogle = await fetchJson<{ Answer?: Array<{ data: string }> }>(
      `https://dns.google/resolve?name=${encodeURIComponent(domain)}&type=MX`,
      { headers: { Accept: 'application/dns-json' } },
      { timeoutMs: 4500, retries: 2 }
    );
    if (mxGoogle.ok && mxGoogle.data) {
      updatedDetails.mxValido = Boolean(mxGoogle.data.Answer?.length);
      sourceSummary.push('Google DNS (MX fallback)');
    } else {
      warnings.push(
        `Não foi possível validar MX (Cloudflare: ${mxCloudflare.error}; Google: ${mxGoogle.error}).`
      );
    }
  }
    })()
  );

  tasks.push(
    (async () => {
  // 4. Gravatar Lookup
  try {
    const hash = crypto.createHash('md5').update(email).digest('hex');
    const gravRes = await fetchWithRetry(`https://en.gravatar.com/${hash}.json`, {}, { timeoutMs: 4000, retries: 2 });
    if (gravRes.ok) {
      const grav = (await gravRes.json()) as {
        entry?: Array<{
          displayName?: string;
          preferredUsername?: string;
          thumbnailUrl?: string;
          profileUrl?: string;
        }>;
      };
      const entry = grav.entry?.[0];
      if (entry) {
        sourceSummary.push('Gravatar');
        if (entry.displayName) {
          discoveries.push({
            type: 'name',
            label: entry.displayName,
            value: entry.displayName,
            relation: 'Nome no Gravatar',
            avatarUrl: entry.thumbnailUrl,
            source: 'Gravatar',
          });
        }
        if (entry.profileUrl) {
          discoveries.push({
            type: 'social',
            label: `Gravatar (${entry.preferredUsername || localPart})`,
            value: entry.profileUrl,
            relation: 'Perfil Gravatar',
            avatarUrl: entry.thumbnailUrl,
            source: 'Gravatar',
          });
        }
      }
    }
  } catch {
    // No gravatar profile is normal
  }
    })()
  );

  tasks.push(
    (async () => {
  // 5. GitHub Public User Search by Email
  try {
    const ghRes = await fetchWithRetry(
      `https://api.github.com/search/users?q=${encodeURIComponent(email)}+in:email`,
      {},
      { timeoutMs: 4000, retries: 2 }
    );
    if (!ghRes.ok && ghRes.status !== 422) {
      warnings.push(`GitHub Email Search indisponível (HTTP ${ghRes.status}).`);
    }
    if (ghRes.ok) {
      const gh = (await ghRes.json()) as {
        items?: Array<{ login: string; html_url: string; avatar_url?: string }>;
      };
      const match = gh.items?.[0];
      if (match) {
        sourceSummary.push('GitHub Email Search');
        discoveries.push({
          type: 'social',
          label: `GitHub: @${match.login}`,
          value: match.html_url,
          relation: 'Conta GitHub vinculada',
          avatarUrl: match.avatar_url,
          source: 'GitHub API',
        });
      }
    }
  } catch {
    // Non-fatal
  }
    })()
  );

  // 6. Holehe: em quais serviços o e-mail está cadastrado.
  // Só endpoints de validação/login que NÃO notificam o alvo nem criam
  // conta (ver holehe.ts). Inspirado no Holehe (megadose).
  tasks.push(
    (async () => {
      try {
        const holehe = await checkEmailHolehe(email);
        sourceSummary.push(
          `Holehe (${holehe.checked} serviços verificados, ${holehe.found} conta(s) encontrada(s))`
        );
        updatedDetails.holeheVerificados = holehe.checked;
        updatedDetails.holeheEncontrados = holehe.found;
        updatedDetails.holeheInconclusivos = holehe.inconclusive;
        for (const r of holehe.results) {
          if (r.exists !== true) continue;
          const hints = [
            r.others,
            r.emailRecovery ? `recuperação: ${r.emailRecovery}` : null,
            r.phoneNumber ? `telefone: ${r.phoneNumber}` : null,
          ].filter(Boolean);
          discoveries.push({
            type: 'social',
            label: `${r.name}: conta cadastrada`,
            value: `https://${r.domain}`,
            relation: 'Conta cadastrada (Holehe)',
            subtitle: [`método: ${r.method}`, ...hints].join(' • '),
            source: 'Holehe Check',
            confidence: 'provável',
            details: { servico: r.name, dominio: r.domain, metodo: r.method },
          });
        }
        if (holehe.inconclusive > 0) {
          warnings.push(
            `Holehe: ${holehe.inconclusive} serviço(s) inconclusivo(s) (bloqueio/rate limit) — ausência não confirmada neles.`
          );
        }
        if (holehe.truncated) {
          warnings.push(
            `Holehe: orçamento de tempo atingido — ${holehe.checked}/${holehe.total} serviços verificados.`
          );
        }
      } catch {
        warnings.push('Holehe: verificação de cadastros indisponível no momento.');
      }
    })()
  );

  tasks.push(
    (async () => {
  // 7. Fase 2: Have I Been Pwned (se chave configurada - sem senhas, apenas nomes de vazamentos)
  if (apiKeys?.hibpKey?.trim()) {
    try {
      const hibpRes = await fetchWithRetry(
        `https://haveibeenpwned.com/api/v3/breachedaccount/${encodeURIComponent(email)}?truncateResponse=false`,
        { headers: { 'hibp-api-key': apiKeys.hibpKey.trim() } },
        { timeoutMs: 4500, retries: 2 }
      );
      if (!hibpRes.ok && hibpRes.status !== 404) {
        warnings.push(`HIBP retornou status ${hibpRes.status}.`);
      }
      if (hibpRes.ok) {
        const list = (await hibpRes.json()) as Array<{ Name: string; BreachDate?: string }>;
        sourceSummary.push('Have I Been Pwned');
        if (list.length > 0) {
          discoveries.push({
            type: 'breach',
            label: `HIBP: ${list.length} exposição(ões)`,
            value: list.slice(0, 5).map((b) => `${b.Name} (${b.BreachDate || ''})`).join(', '),
            relation: 'Vazamentos (HIBP)',
            source: 'Have I Been Pwned API',
            sourceUrl: 'https://haveibeenpwned.com/',
            confidence: 'confirmado',
          });
        }
      }
    } catch {
      warnings.push('HIBP: erro ou limite de taxa.');
    }
  } else {
    warnings.push('HIBP: configure a chave em Configurações.');
  }
    })()
  );

  tasks.push(
    (async () => {
      try {
        const hrRes = await fetchWithRetry(
          `https://cavalier.hudsonrock.com/api/json/v2/osint-tools/search-by-email?email=${encodeURIComponent(email)}`,
          {},
          { timeoutMs: 3500, retries: 0 }
        );
        if (hrRes.ok) {
          const hr = (await hrRes.json()) as {
            stealers?: Array<{ date_compromised?: string }>;
          };
          const count = hr.stealers?.length ?? 0;
          if (count > 0) {
            sourceSummary.push('Hudson Rock');
            discoveries.push({
              type: 'breach',
              label: `Hudson Rock: ${count} ocorrência(s)`,
              value: `Indicador de comprometimento (${count} registro(s))`,
              relation: 'Exposição Hudson Rock (sem senhas)',
              subtitle: hr.stealers?.[0]?.date_compromised
                ? `Data: ${hr.stealers[0].date_compromised.slice(0, 10)}`
                : undefined,
              source: 'Hudson Rock OSINT',
              sourceUrl: 'https://www.hudsonrock.com/threat-intelligence-cybercrime-tools',
              confidence: 'confirmado',
            });
          }
        }
      } catch {
        // Non-fatal
      }
    })()
  );

  tasks.push(
    (async () => {
  // 8b. Fase 2: IntelBase (se chave configurada)
  tasks.push(
    (async () => {
      if (!apiKeys?.intelbaseKey && !process.env.INTELBASE_API_KEY) return;
      const ib = await queryIntelBaseEmail(email, apiKeys?.intelbaseKey);
      if (ib.warning) warnings.push(ib.warning);
      if (ib.discoveries.length > 0) {
        sourceSummary.push('IntelBase API');
        discoveries.push(...ib.discoveries);
      }
    })()
  );

  // 8. XposedOrNot Breach Check (free public endpoint)
  try {
    const breachRes = await fetchWithRetry(
      `https://api.xposedornot.com/v1/check-email/${encodeURIComponent(email)}`,
      {},
      { timeoutMs: 4500, retries: 2 }
    );
    if (!breachRes.ok && breachRes.status !== 404) {
      warnings.push(`XposedOrNot indisponível (HTTP ${breachRes.status}).`);
    }
    if (breachRes.ok) {
      const breachJson = (await breachRes.json()) as { breaches?: string[][] };
      const breaches = breachJson.breaches?.[0] ?? [];
      sourceSummary.push('XposedOrNot');
      if (breaches.length > 0) {
        updatedDetails.vazamentos = breaches.length;
        discoveries.push({
          type: 'breach',
          label: `${breaches.length} vazamento(s) público(s)`,
          value: breaches.slice(0, 6).join(', '),
          relation: 'Exposição em vazamentos',
          subtitle: breaches.slice(0, 3).join(', '),
          source: 'XposedOrNot',
          details: { bases: breaches.join(', ') },
        });
      } else {
        updatedDetails.vazamentos = 0;
      }
    }
  } catch {
    warnings.push('XposedOrNot indisponível ou atingiu timeout.');
  }
    })()
  );

  await Promise.allSettled(tasks);

  {
    const acc: SourceResult = { discoveries, sourceSummary, updatedDetails, warnings };
    mergeResults(acc, await checkOpenPgp(email));
  }
  const web = await webSearch(`"${email}"`, apiKeys, 'Menção web ao e-mail');
  discoveries.push(...web.discoveries);
  sourceSummary.push(...web.sourceSummary);
  warnings.push(...web.warnings);

  // 7. Google Dork Pivot
  discoveries.push({
    type: 'social',
    label: `Google Dork: "${email}"`,
    value: `https://www.google.com/search?q=${encodeURIComponent(`"${email}"`)}`,
    relation: 'Busca exata na Web',
    source: 'OSINT Pivot',
  });

  return { discoveries, sourceSummary, updatedDetails, warnings };
}
