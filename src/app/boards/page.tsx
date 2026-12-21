'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Cloud,
  FolderKanban,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import {
  deleteBoard,
  deleteBoardFromCloud,
  loadBoards,
  pushBoardToCloud,
  syncBoardsFromCloud,
  upsertBoard,
} from '@/lib/boardsStore';
import { ENTITY_CONFIG, STARTER_TYPES } from '@/lib/entityConfig';
import { EntityType, InvestigationBoard } from '@/lib/types';
import { useAuth } from '@/lib/useAuth';

export default function BoardsPage() {
  const router = useRouter();
  const { user, loading } = useAuth({ requireAuth: true });
  const [boards, setBoards] = useState<InvestigationBoard[]>([]);
  const [storageMode, setStorageMode] = useState<'upstash' | 'local-only' | null>(null);
  const [search, setSearch] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [starterType, setStarterType] = useState<EntityType>('domain');
  const [starterValue, setStarterValue] = useState('');

  useEffect(() => {
    if (user?.userId) {
      setBoards(loadBoards(user.userId));
      syncBoardsFromCloud(user.userId).then(({ boards: synced, storageMode: mode }) => {
        setBoards(synced);
        setStorageMode(mode);
      });
    }
  }, [user?.userId]);

  const filtered = boards.filter((b) =>
    b.title.toLowerCase().includes(search.toLowerCase())
  );

  async function handleCreateBoard(e: React.FormEvent) {
    e.preventDefault();
    if (!user?.userId) return;
    const id = `board-${Date.now()}`;
    const trimmedVal = starterValue.trim();
    const title =
      newTitle.trim() ||
      (trimmedVal ? `Investigação: ${trimmedVal}` : `Nova Investigação`);

    const initialNodes = trimmedVal
      ? [
          {
            id: `node-${Date.now()}`,
            type: 'entity' as const,
            position: { x: 180, y: 180 },
            data: {
              label: starterType === 'username' ? `@${trimmedVal.replace(/^@/, '')}` : starterType === 'texto' ? `Texto/IOC (${trimmedVal.length} caracteres)` : trimmedVal,
              value: trimmedVal,
              type: starterType,
              subtitle: 'Clique em Investigar para expandir',
              source: 'Entrada Inicial',
            },
          },
        ]
      : [];

    const board: InvestigationBoard = {
      id,
      title,
      description: trimmedVal
        ? `Iniciado via ${ENTITY_CONFIG[starterType].label}`
        : 'Quadro em branco',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      nodes: initialNodes,
      edges: [],
    };

    upsertBoard(board, user.userId);
    await pushBoardToCloud(board);
    router.push(`/boards/${id}`);
  }

  function handleDelete(id: string) {
    if (!user?.userId) return;
    setBoards(deleteBoard(id, user.userId));
    deleteBoardFromCloud(id);
  }

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-400 flex items-center justify-center text-xs font-mono">
        Verificando sessão...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <Navbar showBoardLink={false} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        {/* Top bar */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl text-white">
              MINHAS INVESTIGAÇÕES
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              Gerencie seus quadros OSINT ou inicie uma nova investigação por identificador.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowNewModal(true)}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 transition shadow-lg shadow-blue-600/20"
          >
            <Plus className="h-4 w-4" />
            Nova investigação
          </button>
        </div>

        {storageMode && (
          <div className="mt-5 rounded-xl border border-zinc-800 bg-zinc-900/50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-2 text-zinc-300">
              <Cloud
                className={`h-4 w-4 ${
                  storageMode === 'upstash' ? 'text-emerald-400' : 'text-amber-400'
                }`}
              />
              {storageMode === 'upstash'
                ? 'Sincronização em nuvem ativa — seus quadros acompanham sua conta em qualquer navegador ou computador.'
                : 'Modo local (este navegador) — para sincronizar entre navegadores/máquinas diferentes na Vercel, conecte o Upstash Redis gratuito em Storage → Upstash Redis.'}
            </span>
            <span className="rounded-full border border-zinc-700 bg-zinc-950 px-2.5 py-0.5 text-[10px] font-mono text-zinc-300">
              {storageMode === 'upstash' ? 'CLOUD SYNC' : 'LOCAL ONLY'}
            </span>
          </div>
        )}

        {/* Search */}
        <div className="mt-6 relative max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar quadros..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-900/70 py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
          />
        </div>

        {/* Boards Grid */}
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((board) => (
            <div
              key={board.id}
              className="group flex flex-col justify-between rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 hover:border-blue-500/40 transition"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600/15 border border-blue-500/30 text-blue-400">
                    <FolderKanban className="h-4 w-4" />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(board.id)}
                    title="Excluir quadro"
                    className="rounded-lg p-1.5 text-zinc-500 hover:bg-red-500/10 hover:text-red-400 transition"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <h2 className="mt-4 font-semibold text-white line-clamp-1">
                  {board.title}
                </h2>
                <p className="mt-1 text-xs text-zinc-400 line-clamp-2">
                  {board.description || 'Quadro investigativo'}
                </p>
              </div>

              <div className="mt-5 flex items-center justify-between border-t border-zinc-800/80 pt-3">
                <span className="text-xs font-mono text-zinc-500">
                  {board.nodes.length} nós • {board.edges.length} conexões
                </span>
                <Link
                  href={`/boards/${board.id}`}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-400 hover:text-blue-300"
                >
                  Abrir <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </main>

      {/* New Investigation Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-blue-400" />
                <h2 className="font-display text-lg text-white">
                  NOVA INVESTIGAÇÃO
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="text-xs text-zinc-400 hover:text-white"
              >
                Fechar
              </button>
            </div>

            <form onSubmit={handleCreateBoard} className="mt-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Nome do board (opcional)
                </label>
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Ex: Análise Domínio Suspeito"
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-2">
                  Por onde deseja iniciar sua investigação?
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {STARTER_TYPES.map((t) => {
                    const meta = ENTITY_CONFIG[t];
                    const active = starterType === t;
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setStarterType(t)}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                          active
                            ? meta.badgeClass
                            : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white'
                        }`}
                      >
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  Valor inicial ({ENTITY_CONFIG[starterType].label})
                </label>
                {starterType === 'texto' ? (
                  <textarea
                    value={starterValue}
                    onChange={(e) => setStarterValue(e.target.value)}
                    placeholder={ENTITY_CONFIG[starterType].placeholder}
                    rows={6}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                ) : (
                  <input
                    type="text"
                    value={starterValue}
                    onChange={(e) => setStarterValue(e.target.value)}
                    placeholder={ENTITY_CONFIG[starterType].placeholder}
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                  />
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="rounded-full border border-zinc-800 px-4 py-2 text-xs font-medium text-zinc-300 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-full bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition"
                >
                  Criar Quadro
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
