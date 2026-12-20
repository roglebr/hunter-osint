import { NextRequest, NextResponse } from 'next/server';
import {
  deriveUserId,
  SESSION_COOKIE_NAME,
  signSession,
} from '@/lib/auth';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
      name?: string;
    };

    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    const name =
      (body.name || '').trim() || email.split('@')[0] || 'Investigador';

    if (!email || !email.includes('@')) {
      return NextResponse.json(
        { error: 'Informe um e-mail válido.' },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: 'A senha deve ter pelo menos 6 caracteres.' },
        { status: 400 }
      );
    }

    const userId = deriveUserId(email);
    const token = signSession({ userId, name, email });

    const res = NextResponse.json({
      user: { userId, name, email },
    });

    res.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch {
    return NextResponse.json(
      { error: 'Erro ao autenticar usuário.' },
      { status: 500 }
    );
  }
}
