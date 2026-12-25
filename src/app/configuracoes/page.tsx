import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getServerSession, isAdminSession } from '@/lib/auth';
import { ConfiguracoesClient } from './ConfiguracoesClient';

async function AdminGate() {
  const session = await getServerSession();
  if (!session) redirect('/login');
  if (!isAdminSession(session)) redirect('/boards');
  return <ConfiguracoesClient adminEmail={session.email} />;
}

export default function ConfiguracoesPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-zinc-950 text-zinc-400 flex items-center justify-center text-xs font-mono">
          Verificando acesso…
        </div>
      }
    >
      <AdminGate />
    </Suspense>
  );
}
