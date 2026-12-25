import crypto from 'node:crypto';
import { cookies } from 'next/headers';

export const SESSION_COOKIE_NAME = 'hunter_session';

export interface SessionUser {
  userId: string;
  name: string;
  email: string;
  exp: number;
}

function getSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    'hunter-osint-session-secret-configure-AUTH_SECRET-in-vercel'
  );
}

export function deriveUserId(email: string): string {
  const normalized = email.trim().toLowerCase();
  return (
    'usr_' +
    crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 16)
  );
}

export function signSession(user: Omit<SessionUser, 'exp'>): string {
  const payload: SessionUser = {
    ...user,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSecret())
    .update(data)
    .digest('base64url');
  return `${data}.${sig}`;
}

export function verifySession(token: string | undefined): SessionUser | null {
  if (!token || !token.includes('.')) return null;
  const [data, sig] = token.split('.');
  if (!data || !sig) return null;

  const expected = crypto
    .createHmac('sha256', getSecret())
    .update(data)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(data, 'base64url').toString('utf8')
    ) as SessionUser;
    if (!parsed.userId || !parsed.email || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getServerSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySession(token);
}


export const DEFAULT_ADMIN_EMAIL = 'faleconoscorbs@gmail.com';

export function getAdminEmail(): string {
  return (process.env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim().toLowerCase();
}

export function isAdminEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.trim().toLowerCase() === getAdminEmail());
}

export function isAdminSession(
  session: Pick<SessionUser, 'email'> | null | undefined
): boolean {
  return isAdminEmail(session?.email);
}
