import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import exifr from 'exifr';
import { getServerSession } from '@/lib/auth';
import { getCloudKeys } from '@/lib/serverKeys';
import { fetchWithTimeout } from '@/lib/osint/utils';

function isPrivateHost(hostname: string): boolean {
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
  if (/^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return true;
  const m172 = h.match(/^172\.(\d+)\./);
  return Boolean(m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31);
}

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as { imageUrl?: string; serpapiKey?: string };
    const rawUrl = (body.imageUrl || '').trim();
    if (!rawUrl) {
      return NextResponse.json({ error: 'Informe a URL da imagem.' }, { status: 400 });
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        throw new Error('Protocolo inválido');
      }
      if (isPrivateHost(parsedUrl.hostname)) {
        return NextResponse.json(
          { error: 'Endereço privado/local bloqueado.' },
          { status: 400 }
        );
      }
    } catch {
      return NextResponse.json({ error: 'URL de imagem inválida.' }, { status: 400 });
    }

    const encodedUrl = encodeURIComponent(parsedUrl.toString());
    const engines = {
      googleLens: `https://lens.google.com/uploadbyurl?url=${encodedUrl}`,
      yandex: `https://yandex.com/images/search?rpt=imageview&url=${encodedUrl}`,
      bing: `https://www.bing.com/images/search?view=detailv2&iss=sbi&q=imgurl:${encodedUrl}`,
      tineye: `https://tineye.com/search?url=${encodedUrl}`,
    };

    let sha256: string | null = null;
    let md5: string | null = null;
    let contentType: string | null = null;
    let sizeKB: number | null = null;
    let exifSummary: Record<string, string | number> = {};

    try {
      const imgRes = await fetchWithTimeout(parsedUrl.toString(), {}, 6000);
      if (imgRes.ok) {
        contentType = imgRes.headers.get('content-type');
        const arr = await imgRes.arrayBuffer();
        if (arr.byteLength <= 10 * 1024 * 1024) {
          const buf = Buffer.from(arr);
          sizeKB = Math.round(buf.byteLength / 1024);
          sha256 = crypto.createHash('sha256').update(buf).digest('hex');
          md5 = crypto.createHash('md5').update(buf).digest('hex');

          try {
            const exif = await exifr.parse(buf, { gps: true });
            if (exif) {
              if (exif.Make) exifSummary.fabricante = String(exif.Make);
              if (exif.Model) exifSummary.modelo = String(exif.Model);
              if (exif.Software) exifSummary.software = String(exif.Software);
              if (exif.DateTimeOriginal) {
                exifSummary.dataOriginal = String(exif.DateTimeOriginal);
              }
              if (typeof exif.latitude === 'number' && typeof exif.longitude === 'number') {
                exifSummary.gps = `${exif.latitude.toFixed(6)}, ${exif.longitude.toFixed(6)}`;
              }
            }
          } catch {
            // No EXIF in image
          }
        }
      }
    } catch {
      // Remote host may block direct fetch; engines URLs still work
    }

    // Optional Phase 2: SerpApi Google Lens live matches
    const { keys: serverKeys } = await getCloudKeys(session.userId);
    const serpApiKey = body.serpapiKey?.trim() || serverKeys.serpApiKey;
    let visualMatches: Array<{ title?: string; link?: string; source?: string; thumbnail?: string }> = [];

    if (serpApiKey) {
      try {
        const serpRes = await fetchWithTimeout(
          `https://serpapi.com/search.json?engine=google_lens&url=${encodedUrl}&api_key=${encodeURIComponent(serpApiKey)}`,
          {},
          7000
        );
        if (serpRes.ok) {
          const serp = (await serpRes.json()) as {
            visual_matches?: Array<{
              title?: string;
              link?: string;
              source?: string;
              thumbnail?: string;
            }>;
          };
          visualMatches = (serp.visual_matches ?? []).slice(0, 8);
        }
      } catch {
        // Non-fatal
      }
    }

    return NextResponse.json({
      imageUrl: parsedUrl.toString(),
      contentType,
      sizeKB,
      sha256,
      md5,
      exif: exifSummary,
      engines,
      visualMatches,
    });
  } catch {
    return NextResponse.json(
      { error: 'Erro ao processar busca reversa de imagem.' },
      { status: 500 }
    );
  }
}
