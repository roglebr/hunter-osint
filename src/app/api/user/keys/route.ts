import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth';
import {
  encryptKeys,
  getCloudKeys,
  KEYS_COOKIE_NAME,
  saveCloudKeys,
} from '@/lib/serverKeys';
import { UserApiKeys } from '@/lib/types';

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const { keys, storageMode } = await getCloudKeys(session.userId);
  return NextResponse.json({ keys, storageMode });
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as { keys?: UserApiKeys };
    const cleanKeys: UserApiKeys = {
      transparenciaKey: body.keys?.transparenciaKey?.trim() || undefined,
      datajudKey: body.keys?.datajudKey?.trim() || undefined,
      hibpKey: body.keys?.hibpKey?.trim() || undefined,
      virustotalKey: body.keys?.virustotalKey?.trim() || undefined,
      shodanKey: body.keys?.shodanKey?.trim() || undefined,
      serpApiKey: body.keys?.serpApiKey?.trim() || undefined,
      googleSearchKey: body.keys?.googleSearchKey?.trim() || undefined,
      googleSearchCx: body.keys?.googleSearchCx?.trim() || undefined,
      abuseIpdbKey: body.keys?.abuseIpdbKey?.trim() || undefined,
      abuseChKey: body.keys?.abuseChKey?.trim() || undefined,
      intelbaseKey: body.keys?.intelbaseKey?.trim() || undefined,
    };

    const storageMode = await saveCloudKeys(session.userId, cleanKeys);
    const encrypted = encryptKeys(cleanKeys);

    const res = NextResponse.json({ ok: true, storageMode });
    res.cookies.set(KEYS_COOKIE_NAME, encrypted, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch {
    return NextResponse.json(
      { error: 'Erro ao salvar chaves.' },
      { status: 500 }
    );
  }
}
