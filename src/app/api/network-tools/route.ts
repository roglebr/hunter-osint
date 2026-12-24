import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth';
import { fetchWithTimeout, normalizeDomain } from '@/lib/osint/utils';

function isPrivateOrLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h === '0.0.0.0' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  if (/^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) {
    return true;
  }
  const m172 = h.match(/^172\.(\d+)\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) {
    return true;
  }
  return false;
}

function validatePublicUrl(raw: string): URL | null {
  try {
    const withProto = /^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`;
    const u = new URL(withProto);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (isPrivateOrLocalHost(u.hostname)) return null;
    return u;
  } catch {
    return null;
  }
}

function parseUserAgent(ua: string) {
  const s = ua.trim();
  const isBot = /bot|crawler|spider|curl|wget|python-requests|headless/i.test(s);

  let os = 'Desconhecido';
  if (/Windows NT 10\.0/i.test(s)) os = 'Windows 10/11';
  else if (/Windows/i.test(s)) os = 'Windows';
  else if (/Mac OS X/i.test(s)) os = 'macOS';
  else if (/Android/i.test(s)) os = 'Android';
  else if (/iPhone|iPad|iOS/i.test(s)) os = 'iOS';
  else if (/Linux/i.test(s)) os = 'Linux';

  let browser = 'Desconhecido';
  if (/Edg\//i.test(s)) browser = 'Microsoft Edge';
  else if (/OPR\/|Opera/i.test(s)) browser = 'Opera';
  else if (/Chrome\//i.test(s) && !/Edg\//i.test(s)) browser = 'Google Chrome';
  else if (/Firefox\//i.test(s)) browser = 'Mozilla Firefox';
  else if (/Safari\//i.test(s) && !/Chrome\//i.test(s)) browser = 'Apple Safari';
  else if (/curl\//i.test(s)) browser = 'cURL';

  let device = 'Desktop';
  if (isBot) device = 'Bot / CLI';
  else if (/Mobile|Android|iPhone/i.test(s)) device = 'Mobile';
  else if (/iPad|Tablet/i.test(s)) device = 'Tablet';

  return { raw: s, os, browser, device, isBot };
}

function parseEmailHeaders(raw: string) {
  const unfolded = raw.replace(/\r?\n[ \t]+/g, ' ');
  const getHeader = (name: string) => {
    const m = unfolded.match(new RegExp(`^${name}:\\s*(.+)$`, 'im'));
    return m?.[1]?.trim() || null;
  };

  const authResults = getHeader('Authentication-Results') || '';
  const receivedSpf = getHeader('Received-SPF') || '';
  const spf =
    authResults.match(/spf=(pass|fail|softfail|neutral|none)/i)?.[1] ||
    receivedSpf.match(/^(pass|fail|softfail|neutral|none)/i)?.[1] ||
    null;
  const dkim = authResults.match(/dkim=(pass|fail|neutral|none)/i)?.[1] || null;
  const dmarc = authResults.match(/dmarc=(pass|fail|none)/i)?.[1] || null;

  const receivedLines = unfolded
    .split(/\r?\n/)
    .filter((l) => /^Received:/i.test(l))
    .map((l) => l.replace(/^Received:\s*/i, '').trim())
    .slice(0, 10);

  const ipCandidates = new Set<string>();
  for (const line of receivedLines) {
    const matches = line.match(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/g) ?? [];
    for (const ip of matches) {
      if (!isPrivateOrLocalHost(ip)) ipCandidates.add(ip);
    }
  }

  return {
    from: getHeader('From'),
    returnPath: getHeader('Return-Path'),
    replyTo: getHeader('Reply-To'),
    subject: getHeader('Subject'),
    spf,
    dkim,
    dmarc,
    receivedHops: receivedLines,
    publicIps: Array.from(ipCandidates),
  };
}

export async function GET(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const ua = req.headers.get('user-agent') || 'Desconhecido';
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const realIp = req.headers.get('x-real-ip');
  const clientIp = forwarded || realIp || '127.0.0.1';
  let publicIp: string | null = null;

  try {
    const res = await fetchWithTimeout('https://api.ipify.org?format=json', {}, 3500);
    if (res.ok) {
      const data = (await res.json()) as { ip?: string };
      publicIp = data.ip ?? null;
    }
  } catch {
    // Optional external IP check
  }

  return NextResponse.json({
    localRequestIp: clientIp,
    publicIp: publicIp || clientIp,
    userAgent: parseUserAgent(ua),
    acceptLanguage: req.headers.get('accept-language') || null,
  });
}

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as { action?: string; value?: string };
    const action = body.action;
    const value = (body.value || '').trim();

    if (!value) {
      return NextResponse.json({ error: 'Informe um valor para analisar.' }, { status: 400 });
    }

    if (action === 'user-agent') {
      return NextResponse.json({ parsed: parseUserAgent(value) });
    }

    if (action === 'email-headers') {
      return NextResponse.json({ analysis: parseEmailHeaders(value) });
    }

    if (action === 'bank') {
      const q = value.trim();
      const res = await fetchWithTimeout('https://brasilapi.com.br/api/banks/v1', {}, 4500);
      if (!res.ok) {
        return NextResponse.json({ error: 'BrasilAPI Bancos indisponível.' }, { status: 502 });
      }
      const banks = (await res.json()) as Array<{
        ispb?: string;
        name?: string;
        code?: number | null;
        fullName?: string;
      }>;
      const digits = q.replace(/\D/g, '');
      const qLow = q.toLowerCase();
      const matches = banks
        .filter((b) => {
          if (digits && (String(b.code ?? '') === digits || (b.ispb || '') === digits)) return true;
          return (
            (b.name || '').toLowerCase().includes(qLow) ||
            (b.fullName || '').toLowerCase().includes(qLow)
          );
        })
        .slice(0, 8);
      return NextResponse.json({ matches });
    }

    if (action === 'fipe') {
      const code = value.trim();
      const res = await fetchWithTimeout(
        `https://brasilapi.com.br/api/fipe/preco/v1/${encodeURIComponent(code)}`,
        {},
        5000
      );
      if (!res.ok) {
        return NextResponse.json(
          { error: 'Código FIPE não encontrado (use formato ex: 001004-9).' },
          { status: 404 }
        );
      }
      const items = await res.json();
      return NextResponse.json({ items });
    }

    if (action === 'hash') {
      const h = value.trim();
      const types: string[] = [];
      if (/^[a-fA-F0-9]{8}$/.test(h)) types.push('CRC32 / Adler32');
      if (/^[a-fA-F0-9]{32}$/.test(h)) types.push('MD5 / NTLM / MD4');
      if (/^[a-fA-F0-9]{40}$/.test(h)) types.push('SHA-1 / RIPEMD-160');
      if (/^[a-fA-F0-9]{56}$/.test(h)) types.push('SHA-224');
      if (/^[a-fA-F0-9]{64}$/.test(h)) types.push('SHA-256 / BLAKE2s');
      if (/^[a-fA-F0-9]{96}$/.test(h)) types.push('SHA-384');
      if (/^[a-fA-F0-9]{128}$/.test(h)) types.push('SHA-512 / Whirlpool');
      if (/^\$2[aby]\$\d{2}\$/.test(h)) types.push('bcrypt');
      if (/^\$argon2(i|d|id)\$/.test(h)) types.push('Argon2');
      if (/^[a-fA-F0-9]{32}:[a-fA-F0-9]+$/.test(h)) types.push('Salted MD5');

      return NextResponse.json({
        hash: h,
        length: h.length,
        possibleTypes: types.length ? types : ['Formato não reconhecido'],
        virusTotalUrl: /^[a-fA-F0-9]{32,64}$/.test(h)
          ? `https://www.virustotal.com/gui/file/${h}`
          : null,
      });
    }

    if (action === 'mac') {
      const cleanMac = value.replace(/[^a-fA-F0-9]/g, '').slice(0, 12);
      if (cleanMac.length < 6) {
        return NextResponse.json(
          { error: 'Informe pelo menos 6 dígitos hexadecimais do MAC (ex: D8:3A:DD).' },
          { status: 400 }
        );
      }
      const res = await fetchWithTimeout(
        `https://api.macvendors.com/${encodeURIComponent(value)}`,
        {},
        4000
      );
      if (!res.ok) {
        return NextResponse.json(
          { error: 'Fabricante não encontrado na base OUI ou limite de consulta atingido.' },
          { status: 404 }
        );
      }
      const vendor = await res.text();
      return NextResponse.json({ mac: value, prefix: cleanMac.slice(0, 6).toUpperCase(), vendor });
    }

    if (action === 'dns') {
      const domain = normalizeDomain(value);
      if (!domain || !domain.includes('.')) {
        return NextResponse.json({ error: 'Domínio inválido.' }, { status: 400 });
      }
      const types = ['A', 'AAAA', 'MX', 'NS', 'TXT'] as const;
      const results: Record<string, string[]> = {};

      await Promise.all(
        types.map(async (t) => {
          try {
            const r = await fetchWithTimeout(
              `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=${t}`,
              { headers: { Accept: 'application/dns-json' } },
              4000
            );
            if (r.ok) {
              const j = (await r.json()) as { Answer?: Array<{ data: string }> };
              results[t] = (j.Answer ?? []).map((a) => a.data);
            } else {
              results[t] = [];
            }
          } catch {
            results[t] = [];
          }
        })
      );

      // DMARC
      try {
        const dr = await fetchWithTimeout(
          `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(`_dmarc.${domain}`)}&type=TXT`,
          { headers: { Accept: 'application/dns-json' } },
          3500
        );
        if (dr.ok) {
          const dj = (await dr.json()) as { Answer?: Array<{ data: string }> };
          results.DMARC = (dj.Answer ?? []).map((a) => a.data);
        }
      } catch {
        results.DMARC = [];
      }

      return NextResponse.json({ domain, records: results });
    }

    if (action === 'unshorten') {
      const startUrl = validatePublicUrl(value);
      if (!startUrl) {
        return NextResponse.json(
          { error: 'URL inválida ou endereço privado/local bloqueado.' },
          { status: 400 }
        );
      }

      const hops: Array<{ step: number; url: string; status: number; location?: string }> = [];
      let currentUrl = startUrl.toString();

      for (let i = 1; i <= 8; i++) {
        const res = await fetchWithTimeout(
          currentUrl,
          { method: 'HEAD', redirect: 'manual' },
          4500
        );
        const location = res.headers.get('location') || undefined;
        hops.push({ step: i, url: currentUrl, status: res.status, location });

        if (res.status >= 300 && res.status < 400 && location) {
          const nextResolved = new URL(location, currentUrl);
          if (isPrivateOrLocalHost(nextResolved.hostname)) break;
          currentUrl = nextResolved.toString();
        } else {
          break;
        }
      }

      const finalUrl = new URL(currentUrl);
      return NextResponse.json({
        initialUrl: startUrl.toString(),
        finalUrl: currentUrl,
        finalDomain: finalUrl.hostname.replace(/^www\./, ''),
        hops,
      });
    }

    if (action === 'headers') {
      const target = validatePublicUrl(value);
      if (!target) {
        return NextResponse.json(
          { error: 'URL inválida ou endereço privado/local bloqueado.' },
          { status: 400 }
        );
      }

      const res = await fetchWithTimeout(target.toString(), { method: 'HEAD' }, 5000);
      const headers: Record<string, string> = {};
      res.headers.forEach((v, k) => {
        headers[k.toLowerCase()] = v;
      });

      const secChecks = [
        { header: 'strict-transport-security', label: 'HSTS (HTTPS obrigatório)' },
        { header: 'content-security-policy', label: 'CSP (Proteção XSS)' },
        { header: 'x-frame-options', label: 'X-Frame-Options (Anti-Clickjacking)' },
        { header: 'x-content-type-options', label: 'X-Content-Type-Options (nosniff)' },
        { header: 'referrer-policy', label: 'Referrer-Policy' },
      ].map((c) => ({
        ...c,
        present: Boolean(headers[c.header]),
      }));

      return NextResponse.json({
        url: res.url || target.toString(),
        domain: target.hostname.replace(/^www\./, ''),
        status: res.status,
        headers,
        securityChecks: secChecks,
      });
    }

    return NextResponse.json({ error: 'Ação desconhecida.' }, { status: 400 });
  } catch {
    return NextResponse.json(
      { error: 'Erro ao executar ferramenta de rede.' },
      { status: 500 }
    );
  }
}
