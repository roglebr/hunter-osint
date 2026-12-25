import { NextRequest, NextResponse } from 'next/server';
import { getServerSession, isAdminSession } from '@/lib/auth';
import {
  ApiKeyField,
  encryptKeys,
  getAdminApiKeys,
  KEYS_COOKIE_NAME,
  maskApiKeys,
  mergeApiKeyUpdate,
  saveAdminApiKeys,
} from '@/lib/serverKeys';

const NO_STORE = { 'Cache-Control': 'no-store' };

function forbidden() {
  const res = NextResponse.json(
    { error: 'Acesso restrito ao administrador.' },
    { status: 403, headers: NO_STORE }
  );
  // Purge any legacy per-user key cookie from this browser.
  res.cookies.set(KEYS_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
  return res;
}

export async function GET() {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: 'Não autenticado.' },
      { status: 401, headers: NO_STORE }
    );
  }
  if (!isAdminSession(session)) return forbidden();

  const { keys, storageMode, globallyAvailable } = await getAdminApiKeys(session);
  // Admin sees only masked status — raw keys never return to any client.
  return NextResponse.json(
    { keys: maskApiKeys(keys), storageMode, globallyAvailable },
    { headers: NO_STORE }
  );
}

export async function PUT(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json(
      { error: 'Não autenticado.' },
      { status: 401, headers: NO_STORE }
    );
  }
  if (!isAdminSession(session)) return forbidden();

  try {
    const body = (await req.json()) as {
      keys?: Partial<Record<ApiKeyField, string | null>>;
    };
    const current = await getAdminApiKeys(session);
    const nextKeys = mergeApiKeyUpdate(current.keys, body.keys);
    const { storageMode, globallyAvailable } = await saveAdminApiKeys(nextKeys);

    const res = NextResponse.json(
      {
        ok: true,
        keys: maskApiKeys(nextKeys),
        storageMode,
        globallyAvailable,
      },
      { headers: NO_STORE }
    );
    // Backup in the admin's own browser only; global availability needs Upstash.
    res.cookies.set(KEYS_COOKIE_NAME, encryptKeys(nextKeys), {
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
      { status: 500, headers: NO_STORE }
    );
  }
}
