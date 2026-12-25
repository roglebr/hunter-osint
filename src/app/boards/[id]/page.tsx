'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { BoardWorkspace } from '@/components/BoardWorkspace';
import { getBoardById, PUBLIC_DEMO_BOARD, syncBoardsFromCloud } from '@/lib/boardsStore';
import { InvestigationBoard } from '@/lib/types';
import { useAuth } from '@/lib/useAuth';

function LoadingRadar() {
  return (
    <div className="flex h-screen w-screen flex-col items-center justify-center bg-zinc-950 text-white">
      <div className="relative flex h-28 w-28 items-center justify-center">
        <span className="absolute h-28 w-28 rounded-full border border-blue-500/20 animate-ping" />
        <span className="absolute h-20 w-20 rounded-full border border-blue-500/40 animate-pulse" />
        <span className="font-display text-sm tracking-widest text-blue-400">
          HUNTER
        </span>
      </div>
      <p className="mt-4 text-xs font-mono text-zinc-500">
        Carregando quadro investigativo...
      </p>
    </div>
  );
}

function BoardDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const isDemoRoute = params?.id === 'demo-registro-br';
  const { user, loading } = useAuth({ requireAuth: false });
  const [board, setBoard] = useState<InvestigationBoard | null | undefined>(undefined);

  useEffect(() => {
    if (loading) return;
    const id = params?.id;
    if (!id) return;

    if (!user) {
      if (isDemoRoute) {
        setBoard(PUBLIC_DEMO_BOARD);
      } else {
        router.replace('/login');
      }
      return;
    }

    const found = getBoardById(id, user.userId);
    if (found) {
      setBoard(found);
    } else {
      syncBoardsFromCloud(user.userId).then(({ boards }) => {
        setBoard(boards.find((b) => b.id === id) ?? null);
      });
    }
  }, [params?.id, user, loading, isDemoRoute, router]);

  if (loading || board === undefined) {
    return <LoadingRadar />;
  }

  if (board === null) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-zinc-950 text-white px-4 text-center">
        <h1 className="font-display text-2xl">QUADRO NÃO ENCONTRADO</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Este quadro não pertence à sua conta ou foi removido.
        </p>
        <Link
          href="/boards"
          className="mt-6 rounded-full bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-500"
        >
          Voltar para Minhas Investigações
        </Link>
      </div>
    );
  }

  return <BoardWorkspace initialBoard={board} userId={user?.userId} isAdmin={Boolean(user?.isAdmin)} />;
}

export default function BoardDetailPage() {
  return (
    <Suspense fallback={<LoadingRadar />}>
      <BoardDetailContent />
    </Suspense>
  );
}
