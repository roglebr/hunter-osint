'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { BoardWorkspace } from '@/components/BoardWorkspace';
import { getBoardById } from '@/lib/boardsStore';
import { InvestigationBoard } from '@/lib/types';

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
  const [board, setBoard] = useState<InvestigationBoard | null | undefined>(undefined);

  useEffect(() => {
    const id = params?.id;
    if (!id) return;
    const found = getBoardById(id);
    setBoard(found ?? null);
  }, [params?.id]);

  if (board === undefined) {
    return <LoadingRadar />;
  }

  if (board === null) {
    return (
      <div className="flex h-screen w-screen flex-col items-center justify-center bg-zinc-950 text-white px-4 text-center">
        <h1 className="font-display text-2xl">QUADRO NÃO ENCONTRADO</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Este quadro não existe no armazenamento local.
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

  return <BoardWorkspace initialBoard={board} />;
}

export default function BoardDetailPage() {
  return (
    <Suspense fallback={<LoadingRadar />}>
      <BoardDetailContent />
    </Suspense>
  );
}
