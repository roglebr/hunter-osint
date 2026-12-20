import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth';
import { fetchWithTimeout } from '@/lib/osint/utils';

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

export async function GET(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const ua = req.headers.get('user-agent') || 'Desconhecido';
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  const realIp = req.headers.get('x-real-ip');
  let clientIp = forwarded || realIp || '127.0.0.1';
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
          if (isPrivateOrLocalHost(nextResolved.hostname)) {
            break;
          }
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
        headers[k] = v;
      });

      return NextResponse.json({
        url: res.url || target.toString(),
        status: res.status,
        headers,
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
