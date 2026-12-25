import { NextResponse } from 'next/server';
import { getServerSession, isAdminSession } from '@/lib/auth';

export async function GET() {
  const user = await getServerSession();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }
  return NextResponse.json({
    user: {
      userId: user.userId,
      name: user.name,
      email: user.email,
      isAdmin: isAdminSession(user),
    },
  });
}
