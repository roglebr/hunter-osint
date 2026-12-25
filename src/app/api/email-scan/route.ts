import crypto from 'node:crypto';
import { NextRequest } from 'next/server';
import { getServerSession } from '@/lib/auth';
import { hasPremium } from '@/lib/premium';
import { queryIntelBaseEmail } from '@/lib/osint/intelbaseLookup';
import { getCloudKeys } from '@/lib/serverKeys';
import { fetchWithRetry } from '@/lib/osint/utils';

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

const DISPOSABLE_DOMAINS = new Set([
  'mailinator.com',
  'tempmail.com',
  '10minutemail.com',
  'guerrillamail.com',
  'yopmail.com',
  'trashmail.com',
  'sharklasers.com',
  'getnada.com',
  'mohmal.com',
  'dispostable.com',
]);

export async function GET(req: NextRequest) {
  const session = await getServerSession();
  if (!(await hasPremium())) return new Response('Premium required: ative seu código em /premium', { status: 403 });
  if (!session) {
    return new Response('Unauthorized', { status: 401 });
  }

  const email = (req.nextUrl.searchParams.get('email') || '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    return new Response('Invalid email', { status: 400 });
  }

  const [localPart, domain] = email.split('@');
  const isDisposable = DISPOSABLE_DOMAINS.has(domain);
  const isFreeProvider = FREE_PROVIDERS.has(domain);
  const { keys: serverKeys } = await getCloudKeys(session.userId);

  const hasIntelBase = Boolean(serverKeys.intelbaseKey || process.env.INTELBASE_API_KEY);

  const checks = [
    'DNS MX/SPF/DMARC',
    'Gravatar',
    'GitHub Email',
    'Duolingo',
    'Unavatar',
    'XposedOrNot',
    'Hudson Rock',
    ...(hasIntelBase ? ['IntelBase'] : []),
    ...(serverKeys.hibpKey ? ['Have I Been Pwned'] : []),
  ];

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(
          encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        );
      };

      send('init', {
        email,
        domain,
        isDisposable,
        isCorporate: !isFreeProvider && !isDisposable,
        total: checks.length,
        checks,
      });

      let mxValid = false;
      let hasSpf = false;
      let hasDmarc = false;
      let accountsFound = 0;
      const breaches: string[] = [];
      const namesFound = new Set<string>();
      const avatars = new Set<string>();

      const foundUsernames = new Set<string>([localPart]);
      const timeline: Array<{ date: string; title: string; source: string; isBreach?: boolean }> = [];

      await Promise.allSettled([
        // 1. DNS MX / SPF / DMARC
        (async () => {
          try {
            const [mx, txt, dmarc] = await Promise.all([
              fetchWithRetry(
                `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=MX`,
                { headers: { Accept: 'application/dns-json' } },
                { timeoutMs: 3000, retries: 0 }
              ),
              fetchWithRetry(
                `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=TXT`,
                { headers: { Accept: 'application/dns-json' } },
                { timeoutMs: 3000, retries: 0 }
              ),
              fetchWithRetry(
                `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(`_dmarc.${domain}`)}&type=TXT`,
                { headers: { Accept: 'application/dns-json' } },
                { timeoutMs: 3000, retries: 0 }
              ),
            ]);
            if (mx.ok) {
              const j = (await mx.json()) as { Answer?: Array<{ data: string }> };
              mxValid = Boolean(j.Answer?.length);
            }
            if (txt.ok) {
              const j = (await txt.json()) as { Answer?: Array<{ data: string }> };
              hasSpf = Boolean(j.Answer?.some((a) => a.data.toLowerCase().includes('v=spf1')));
            }
            if (dmarc.ok) {
              const j = (await dmarc.json()) as { Answer?: Array<{ data: string }> };
              hasDmarc = Boolean(j.Answer?.some((a) => a.data.toLowerCase().includes('v=dmarc1')));
            }
          } catch {
            // ignore
          }
          send('check', {
            name: 'DNS MX/SPF/DMARC',
            registered: mxValid,
            detail: `MX: ${mxValid ? 'Sim' : 'Não'} • SPF: ${hasSpf ? 'Sim' : 'Não'} • DMARC: ${hasDmarc ? 'Sim' : 'Não'}`,
          });
        })(),

        // 2. Gravatar
        (async () => {
          let found = false;
          try {
            const hash = crypto.createHash('md5').update(email).digest('hex');
            const r = await fetchWithRetry(`https://en.gravatar.com/${hash}.json`, {}, { timeoutMs: 3500, retries: 0 });
            if (r.ok) {
              const g = (await r.json()) as {
                entry?: Array<{ displayName?: string; preferredUsername?: string; thumbnailUrl?: string; profileUrl?: string }>;
              };
              const entry = g.entry?.[0];
              if (entry) {
                found = true;
                accountsFound++;
                if (entry.displayName) namesFound.add(entry.displayName);
                if (entry.thumbnailUrl) avatars.add(entry.thumbnailUrl);
                send('account', {
                  platform: 'Gravatar',
                  username: entry.preferredUsername || localPart,
                  displayName: entry.displayName,
                  url: entry.profileUrl,
                  avatarUrl: entry.thumbnailUrl,
                });
              }
            }
          } catch {
            // ignore
          }
          send('check', { name: 'Gravatar', registered: found });
        })(),

        // 3. GitHub Email Search
        (async () => {
          let found = false;
          try {
            const r = await fetchWithRetry(
              `https://api.github.com/search/users?q=${encodeURIComponent(email)}+in:email`,
              {},
              { timeoutMs: 3500, retries: 0 }
            );
            if (r.ok) {
              const gh = (await r.json()) as {
                items?: Array<{ login: string; html_url: string; avatar_url?: string }>;
              };
              const m = gh.items?.[0];
              if (m) {
                found = true;
                accountsFound++;
                if (m.avatar_url) avatars.add(m.avatar_url);
                send('account', {
                  platform: 'GitHub',
                  username: m.login,
                  url: m.html_url,
                  avatarUrl: m.avatar_url,
                });
              }
            }
          } catch {
            // ignore
          }
          send('check', { name: 'GitHub Email', registered: found });
        })(),

        // 4. Duolingo
        (async () => {
          let found = false;
          try {
            const r = await fetchWithRetry(
              `https://www.duolingo.com/2017-06-30/users?email=${encodeURIComponent(email)}`,
              {},
              { timeoutMs: 3500, retries: 0 }
            );
            if (r.ok) {
              const d = (await r.json()) as { users?: Array<{ username?: string; name?: string }> };
              const u = d.users?.[0];
              if (u?.username) {
                found = true;
                accountsFound++;
                if (u.name) namesFound.add(u.name);
                send('account', {
                  platform: 'Duolingo',
                  username: u.username,
                  displayName: u.name,
                  url: `https://www.duolingo.com/profile/${u.username}`,
                });
              }
            }
          } catch {
            // ignore
          }
          send('check', { name: 'Duolingo', registered: found });
        })(),

        // 5. Unavatar
        (async () => {
          let found = false;
          try {
            const uUrl = `https://unavatar.io/${encodeURIComponent(email)}?fallback=false`;
            const r = await fetchWithRetry(uUrl, { method: 'HEAD' }, { timeoutMs: 3000, retries: 0 });
            if (r.ok) {
              found = true;
              avatars.add(uUrl);
              send('account', {
                platform: 'Unavatar',
                username: localPart,
                url: uUrl,
                avatarUrl: uUrl,
              });
            }
          } catch {
            // ignore
          }
          send('check', { name: 'Unavatar', registered: found });
        })(),

        // 6. XposedOrNot
        (async () => {
          let found = false;
          try {
            const r = await fetchWithRetry(
              `https://api.xposedornot.com/v1/check-email/${encodeURIComponent(email)}`,
              {},
              { timeoutMs: 4000, retries: 0 }
            );
            if (r.ok) {
              const j = (await r.json()) as { breaches?: string[][] };
              const list = j.breaches?.[0] ?? [];
              if (list.length > 0) {
                found = true;
                breaches.push(...list);
              }
            }
          } catch {
            // ignore
          }
          send('check', { name: 'XposedOrNot', registered: found });
        })(),

        // 6b. Hudson Rock OSINT (apenas indicador/data, sem senhas)
        (async () => {
          let found = false;
          try {
            const r = await fetchWithRetry(
              `https://cavalier.hudsonrock.com/api/json/v2/osint-tools/search-by-email?email=${encodeURIComponent(email)}`,
              {},
              { timeoutMs: 3500, retries: 0 }
            );
            if (r.ok) {
              const j = (await r.json()) as {
                stealers?: Array<{ date_compromised?: string }>;
              };
              const count = j.stealers?.length ?? 0;
              if (count > 0) {
                found = true;
                breaches.push(`Hudson Rock (${count} registro(s))`);
              }
            }
          } catch {
            // ignore
          }
          send('check', { name: 'Hudson Rock', registered: found });
        })(),

        // 7. HIBP (if configured)
        ...(serverKeys.hibpKey
          ? [
              (async () => {
                let found = false;
                try {
                  const r = await fetchWithRetry(
                    `https://haveibeenpwned.com/api/v3/breachedaccount/${encodeURIComponent(email)}?truncateResponse=false`,
                    { headers: { 'hibp-api-key': serverKeys.hibpKey! } },
                    { timeoutMs: 4000, retries: 0 }
                  );
                  if (r.ok) {
                    const list = (await r.json()) as Array<{ Name: string; BreachDate?: string }>;
                    if (list.length > 0) {
                      found = true;
                      breaches.push(...list.map((b) => `${b.Name} (${b.BreachDate || ''})`));
                    }
                  }
                } catch {
                  // ignore
                }
                send('check', { name: 'Have I Been Pwned', registered: found });
              })(),
            ]
          : []),

        // 8. IntelBase API (if configured)
        ...(hasIntelBase
          ? [
              (async () => {
                const ib = await queryIntelBaseEmail(email, serverKeys.intelbaseKey);
                for (const acc of ib.accounts) {
                  accountsFound++;
                  if (acc.username) foundUsernames.add(acc.username);
                  if (acc.displayName) namesFound.add(acc.displayName);
                  if (acc.avatarUrl) avatars.add(acc.avatarUrl);
                  send('account', acc);
                }
                if (ib.breaches.length > 0) {
                  breaches.push(...ib.breaches);
                }
                send('check', {
                  name: 'IntelBase',
                  registered: ib.accounts.length > 0 || ib.breaches.length > 0,
                  detail: ib.warning,
                });
              })(),
            ]
          : []),
      ]);

      const uniqueBreaches = Array.from(new Set(breaches));
      for (const b of uniqueBreaches.slice(0, 10)) {
        const dateMatch = b.match(/\((\d{4}-\d{2}-\d{2})\)/);
        timeline.push({
          date: dateMatch?.[1] || 'Data pública',
          title: `Exposição: ${b}`,
          source: 'Breach Corpus',
          isBreach: true,
        });
      }
      if (accountsFound > 0) {
        timeline.push({
          date: new Date().toISOString().slice(0, 10),
          title: `${accountsFound} conta(s) pública(s) vinculada(s) verificada(s)`,
          source: 'OSINT Live',
        });
      }

      // Authenticity Score (0-100)
      let authenticityScore = 0;
      const authenticityReasons: string[] = [];
      if (mxValid) {
        authenticityScore += 25;
        authenticityReasons.push('+25 Domínio possui MX válido');
      }
      if (hasSpf || hasDmarc) {
        authenticityScore += 20;
        authenticityReasons.push('+20 Proteção SPF/DMARC ativa');
      }
      if (!isDisposable) {
        authenticityScore += 20;
        authenticityReasons.push('+20 Domínio não é descartável');
      }
      if (accountsFound > 0) {
        const pts = Math.min(35, accountsFound * 15);
        authenticityScore += pts;
        authenticityReasons.push(`+${pts} ${accountsFound} conta(s) pública(s) confirmada(s)`);
      }

      // Exposure Score (0-100)
      let exposureScore = 0;
      const exposureReasons: string[] = [];
      if (isDisposable) {
        exposureScore += 40;
        exposureReasons.push('+40 E-mail descartável/temporário');
      }
      if (uniqueBreaches.length > 0) {
        const pts = Math.min(60, uniqueBreaches.length * 20);
        exposureScore += pts;
        exposureReasons.push(`+${pts} ${uniqueBreaches.length} exposição(ões) em vazamentos`);
      }
      if (!hasSpf && !hasDmarc) {
        exposureScore = Math.min(100, exposureScore + 15);
        exposureReasons.push('+15 Domínio sem SPF e DMARC');
      }

      let riskLevel: 'Baixo' | 'Moderado' | 'Alto' = 'Baixo';
      const riskReasons: string[] = [];
      if (isDisposable) {
        riskLevel = 'Alto';
        riskReasons.push('Domínio de e-mail descartável/temporário');
      }
      if (uniqueBreaches.length >= 3) {
        riskLevel = 'Alto';
        riskReasons.push(`${uniqueBreaches.length} exposições em vazamentos públicos`);
      } else if (uniqueBreaches.length > 0 && riskLevel !== 'Alto') {
        riskLevel = 'Moderado';
        riskReasons.push(`${uniqueBreaches.length} exposição(ões) em vazamentos públicos`);
      }
      if (!mxValid) {
        if (riskLevel === 'Baixo') riskLevel = 'Moderado';
        riskReasons.push('Domínio sem registro MX válido');
      }
      if (!hasSpf || !hasDmarc) {
        riskReasons.push('Domínio sem proteção completa SPF/DMARC');
      }

      const suggestions = Array.from(foundUsernames)
        .filter((u) => u.length >= 3)
        .slice(0, 5)
        .map((u, idx) => ({
          type: 'username' as const,
          value: u,
          confidence: idx === 0 ? ('provável' as const) : ('possível' as const),
        }));

      send('summary', {
        email,
        accountsFound,
        breachCount: uniqueBreaches.length,
        breaches: uniqueBreaches.slice(0, 15),
        mxValid,
        hasSpf,
        hasDmarc,
        isDisposable,
        isCorporate: !isFreeProvider && !isDisposable,
        riskLevel,
        riskReasons,
        authenticityScore,
        authenticityReasons,
        exposureScore,
        exposureReasons,
        timeline,
        suggestions,
        namesFound: Array.from(namesFound),
        avatars: Array.from(avatars),
      });

      send('done', { ok: true });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
