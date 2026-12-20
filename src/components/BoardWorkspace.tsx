'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  addEdge,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import exifr from 'exifr';
import {
  ArrowLeft,
  BookOpen,
  Download,
  Image as ImageIcon,
  Network,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { EntityNode } from '@/components/EntityNode';
import { upsertBoard } from '@/lib/boardsStore';
import { ENTITY_CONFIG, STARTER_TYPES } from '@/lib/entityConfig';
import {
  EntityType,
  GraphEdge,
  GraphNode,
  InvestigateResponse,
  InvestigationBoard,
  InvestigationNodeData,
} from '@/lib/types';

interface BoardWorkspaceProps {
  initialBoard: InvestigationBoard;
  userId: string;
}

export function BoardWorkspace({ initialBoard, userId }: BoardWorkspaceProps) {
  const [boardTitle, setBoardTitle] = useState(initialBoard.title);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<InvestigationNodeData>>(
    initialBoard.nodes as Node<InvestigationNodeData>[]
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(
    initialBoard.edges as Edge[]
  );

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [investigatingId, setInvestigatingId] = useState<string | null>(null);
  const [includeMockFallback, setIncludeMockFallback] = useState(false);

  const [starterType, setStarterType] = useState<EntityType>('domain');
  const [starterValue, setStarterValue] = useState('');
  const [showAddPanel, setShowAddPanel] = useState(initialBoard.nodes.length === 0);
  const [statusBanner, setStatusBanner] = useState<{
    text: string;
    tone: 'info' | 'warn';
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Persist changes to localStorage
  useEffect(() => {
    const cleanNodes: GraphNode[] = nodes.map((n) => {
      const { onInvestigate: _cb, investigatingId: _iid, ...restData } =
        n.data as InvestigationNodeData & {
          onInvestigate?: unknown;
          investigatingId?: unknown;
        };
      return {
        id: n.id,
        type: 'entity',
        position: n.position,
        data: restData as InvestigationNodeData,
      };
    });

    const cleanEdges: GraphEdge[] = edges.map((e) => ({
      id: e.id,
      source: e.source,
      target: e.target,
      label: typeof e.label === 'string' ? e.label : undefined,
      animated: e.animated,
    }));

    upsertBoard(
      {
        ...initialBoard,
        title: boardTitle,
        nodes: cleanNodes,
        edges: cleanEdges,
      },
      userId
    );
  }, [nodes, edges, boardTitle, initialBoard, userId]);

  const handleInvestigateNode = useCallback(
    async (nodeId: string) => {
      const targetNode = nodes.find((n) => n.id === nodeId);
      if (!targetNode) return;

      setInvestigatingId(nodeId);
      setStatusBanner(null);

      try {
        const res = await fetch('/api/investigate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            type: targetNode.data.type,
            value: targetNode.data.value,
            includeMockFallback,
          }),
        });

        const data = (await res.json()) as InvestigateResponse & { error?: string };
        if (!res.ok) {
          setStatusBanner({
            text: data.error || 'Falha ao consultar fontes OSINT.',
            tone: 'warn',
          });
          return;
        }

        // Mark source node as investigated & merge details
        setNodes((prev) => {
          const existingKeys = new Set(
            prev.map((n) => `${n.data.type}:${String(n.data.value).toLowerCase()}`)
          );

          const updatedPrev = prev.map((n) =>
            n.id === nodeId
              ? {
                  ...n,
                  data: {
                    ...n.data,
                    investigated: true,
                    details: {
                      ...(n.data.details ?? {}),
                      ...(data.updatedSourceDetails ?? {}),
                    },
                  },
                }
              : n
          );

          const newNodes: Node<InvestigationNodeData>[] = [];
          const newEdges: Edge[] = [];
          const totalNew = data.discoveries.length;

          data.discoveries.forEach((disc, idx) => {
            const key = `${disc.type}:${disc.value.toLowerCase()}`;
            const existing = updatedPrev.find(
              (n) => `${n.data.type}:${String(n.data.value).toLowerCase()}` === key
            );

            if (existing) {
              if (existing.id !== nodeId) {
                newEdges.push({
                  id: `e-${nodeId}-${existing.id}-${Date.now()}-${idx}`,
                  source: nodeId,
                  target: existing.id,
                  label: disc.relation,
                  style: { stroke: '#3b82f6' },
                  labelStyle: { fill: '#a1a1aa', fontSize: 10 },
                });
              }
              return;
            }

            if (existingKeys.has(key)) return;
            existingKeys.add(key);

            const newId = `node-${Date.now()}-${idx}`;
            const yOffset = (idx - (totalNew - 1) / 2) * 145;

            newNodes.push({
              id: newId,
              type: 'entity',
              position: {
                x: targetNode.position.x + 360,
                y: targetNode.position.y + yOffset,
              },
              data: {
                label: disc.label,
                value: disc.value,
                type: disc.type,
                subtitle: disc.subtitle,
                source: disc.source,
                confidence: disc.confidence,
                fetchedAt: disc.fetchedAt,
                avatarUrl: disc.avatarUrl,
                isMock: disc.isMock,
                details: disc.details,
              },
            });

            newEdges.push({
              id: `e-${nodeId}-${newId}`,
              source: nodeId,
              target: newId,
              label: disc.relation,
              animated: true,
              style: { stroke: ENTITY_CONFIG[disc.type]?.color ?? '#3b82f6' },
              labelStyle: { fill: '#d4d4d8', fontSize: 10 },
              labelBgStyle: { fill: '#09090b', fillOpacity: 0.85 },
            });
          });

          if (newEdges.length > 0) {
            setEdges((ePrev) => [...ePrev, ...newEdges]);
          }

          const msgParts = [];
          if (newNodes.length > 0) {
            msgParts.push(`${newNodes.length} nova(s) entidade(s) conectada(s)`);
          } else {
            msgParts.push('Nenhuma nova entidade encontrada');
          }
          if (data.sourceSummary.length > 0) {
            msgParts.push(`Fontes: ${data.sourceSummary.join(', ')}`);
          }
          if (data.warnings?.length) {
            msgParts.push(data.warnings[0]);
          }

          setStatusBanner({
            text: msgParts.join(' • '),
            tone: data.warnings?.length && newNodes.length === 0 ? 'warn' : 'info',
          });

          return [...updatedPrev, ...newNodes];
        });
      } catch {
        setStatusBanner({
          text: 'Erro de rede ao executar investigação.',
          tone: 'warn',
        });
      } finally {
        setInvestigatingId(null);
      }
    },
    [nodes, includeMockFallback, setNodes, setEdges]
  );

  // Inject callbacks into nodes for EntityNode
  const nodesWithCallbacks = useMemo(
    () =>
      nodes.map((n) => ({
        ...n,
        data: {
          ...n.data,
          onInvestigate: handleInvestigateNode,
          investigatingId,
        },
      })),
    [nodes, handleInvestigateNode, investigatingId]
  );

  const nodeTypes = useMemo(() => ({ entity: EntityNode }), []);

  const onConnect = useCallback(
    (connection: Connection) => {
      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            style: { stroke: '#52525b' },
          },
          eds
        )
      );
    },
    [setEdges]
  );

  function handleAddStarterNode(e: React.FormEvent) {
    e.preventDefault();
    const val = starterValue.trim();
    if (!val) return;

    const newNode: Node<InvestigationNodeData> = {
      id: `node-${Date.now()}`,
      type: 'entity',
      position: {
        x: 140 + (nodes.length % 3) * 60,
        y: 140 + (nodes.length % 4) * 90,
      },
      data: {
        label: starterType === 'username' ? `@${val.replace(/^@/, '')}` : val,
        value: val,
        type: starterType,
        subtitle: 'Clique em Investigar para expandir',
        source: 'Entrada Manual',
      },
    };

    setNodes((prev) => [...prev, newNode]);
    setStarterValue('');
    setShowAddPanel(false);
    setSelectedNodeId(newNode.id);
  }

  async function handleExifUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const buf = await file.arrayBuffer();
      const hashBuf = await crypto.subtle.digest('SHA-256', buf);
      const sha256 = Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');

      const exifData = await exifr.parse(file, { gps: true });
      const details: Record<string, string | number | boolean | null> = {
        arquivo: file.name,
        tamanhoKB: Math.round(file.size / 1024),
        tipoMime: file.type || 'desconhecido',
        sha256: sha256.slice(0, 24) + '...',
        buscaReversaGoogle: 'https://lens.google.com/',
        buscaReversaYandex: 'https://yandex.com/images/',
        buscaReversaTinEye: 'https://tineye.com/',
      };

      if (exifData) {
        if (exifData.Make) details.fabricante = String(exifData.Make);
        if (exifData.Model) details.modeloCamera = String(exifData.Model);
        if (exifData.Software) details.software = String(exifData.Software);
        if (exifData.DateTimeOriginal) {
          details.dataOriginal = String(exifData.DateTimeOriginal);
        }
        if (typeof exifData.latitude === 'number' && typeof exifData.longitude === 'number') {
          details.gps = `${exifData.latitude.toFixed(6)}, ${exifData.longitude.toFixed(6)}`;
        }
      }

      const newNode: Node<InvestigationNodeData> = {
        id: `node-exif-${Date.now()}`,
        type: 'entity',
        position: { x: 220, y: 220 },
        data: {
          label: `Imagem: ${file.name}`,
          value: file.name,
          type: 'metadata',
          subtitle: details.modeloCamera
            ? `${details.fabricante ?? ''} ${details.modeloCamera}`
            : 'EXIF + Busca Reversa disponíveis',
          source: 'exifr + SHA-256 (Local)',
          confidence: 'alta',
          fetchedAt: new Date().toISOString(),
          details,
        },
      };

      setNodes((prev) => [...prev, newNode]);
      setSelectedNodeId(newNode.id);
      setStatusBanner({
        text: exifData
          ? `Metadados EXIF extraídos de ${file.name}.`
          : `${file.name} não possui tags EXIF (comum em imagens reprocessadas pelo WhatsApp/Instagram).`,
        tone: 'info',
      });
    } catch {
      setStatusBanner({
        text: 'Não foi possível ler metadados deste arquivo.',
        tone: 'warn',
      });
    } finally {
      e.target.value = '';
    }
  }

  function handleExportJson() {
    const blob = new Blob(
      [JSON.stringify({ title: boardTitle, nodes, edges }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${boardTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleDeleteSelected() {
    if (!selectedNodeId) return;
    setNodes((prev) => prev.filter((n) => n.id !== selectedNodeId));
    setEdges((prev) =>
      prev.filter((e) => e.source !== selectedNodeId && e.target !== selectedNodeId)
    );
    setSelectedNodeId(null);
  }

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);

  return (
    <div className="flex h-screen w-screen flex-col bg-zinc-950 text-zinc-100 overflow-hidden">
      {/* Top Workspace Header */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-zinc-800 bg-zinc-950 px-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/boards"
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Voltar</span>
          </Link>

          <span className="font-display text-sm sm:text-base text-white tracking-wider">
            HUNTER
          </span>
          <span className="text-zinc-700">|</span>

          <input
            type="text"
            value={boardTitle}
            onChange={(e) => setBoardTitle(e.target.value)}
            className="min-w-0 max-w-xs truncate rounded-md bg-transparent px-2 py-1 text-sm font-medium text-zinc-200 hover:bg-zinc-900 focus:bg-zinc-900 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <label className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-[11px] text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={includeMockFallback}
              onChange={(e) => setIncludeMockFallback(e.target.checked)}
              className="accent-blue-500"
            />
            Modo Demo (CPF/Tel)
          </label>

          <button
            type="button"
            onClick={() => setShowAddPanel((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            Adicionar Nó
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:text-white transition"
            title="Extrair metadados EXIF de imagem"
          >
            <ImageIcon className="h-3.5 w-3.5 text-emerald-400" />
            EXIF
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleExifUpload}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleExportJson}
            className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:text-white transition"
            title="Exportar quadro em JSON"
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          <Link
            href="/tools"
            className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:text-white transition"
            title="Ferramentas de Rede OSINT"
          >
            <Network className="h-3.5 w-3.5 text-cyan-400" />
            <span className="hidden lg:inline">Rede</span>
          </Link>

          <Link
            href="/docs"
            className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:text-white transition"
          >
            <BookOpen className="h-3.5 w-3.5 text-blue-400" />
            <span className="hidden lg:inline">Guias</span>
          </Link>
        </div>
      </header>

      {/* Main Canvas Area */}
      <div className="relative flex-1 bg-grid-osint">
        <ReactFlow
          nodes={nodesWithCallbacks}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          onNodeClick={(_, node) => setSelectedNodeId(node.id)}
          onPaneClick={() => setSelectedNodeId(null)}
          fitView
        >
          <Background variant={BackgroundVariant.Dots} gap={24} size={1} color="#27272a" />
          <Controls />
          <MiniMap nodeStrokeWidth={3} zoomable pannable />
        </ReactFlow>

        {/* Status Toast */}
        {statusBanner && (
          <div
            className={`absolute top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 rounded-full border px-4 py-2 text-xs shadow-xl backdrop-blur ${
              statusBanner.tone === 'warn'
                ? 'border-amber-500/40 bg-amber-950/90 text-amber-200'
                : 'border-blue-500/40 bg-zinc-900/95 text-zinc-200'
            }`}
          >
            <span>{statusBanner.text}</span>
            <button
              type="button"
              onClick={() => setStatusBanner(null)}
              className="text-zinc-400 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Onboarding / Add Entity Floating Panel */}
        {showAddPanel && (
          <div className="absolute top-4 left-4 z-20 w-80 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-4 shadow-2xl backdrop-blur">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-blue-400">
                <Sparkles className="h-3.5 w-3.5" />
                TUDO PRONTO
              </div>
              <button
                type="button"
                onClick={() => setShowAddPanel(false)}
                className="text-zinc-500 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-zinc-300">
              Por onde deseja iniciar sua Investigação?
            </p>

            <form onSubmit={handleAddStarterNode} className="mt-3 space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {STARTER_TYPES.map((t) => {
                  const meta = ENTITY_CONFIG[t];
                  const active = starterType === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setStarterType(t)}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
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

              <input
                type="text"
                value={starterValue}
                onChange={(e) => setStarterValue(e.target.value)}
                placeholder={ENTITY_CONFIG[starterType].placeholder}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
              />

              <button
                type="submit"
                className="w-full rounded-xl bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition"
              >
                Adicionar ao Quadro
              </button>
            </form>
          </div>
        )}

        {/* Right Node Inspector Drawer */}
        {selectedNode && (
          <aside className="absolute top-4 right-4 z-20 w-80 rounded-2xl border border-zinc-800 bg-zinc-900/95 p-4 shadow-2xl backdrop-blur">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                  ENTITY_CONFIG[selectedNode.data.type]?.badgeClass ?? ''
                }`}
              >
                {ENTITY_CONFIG[selectedNode.data.type]?.label}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleDeleteSelected}
                  className="rounded-lg p-1 text-zinc-500 hover:bg-red-500/10 hover:text-red-400"
                  title="Remover nó"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedNodeId(null)}
                  className="rounded-lg p-1 text-zinc-500 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-3 space-y-2">
              <h3 className="font-semibold text-sm text-white break-words">
                {selectedNode.data.label}
              </h3>
              <p className="font-mono text-xs text-zinc-400 break-all">
                {selectedNode.data.value}
              </p>
              {selectedNode.data.subtitle && (
                <p className="text-xs text-zinc-400">{selectedNode.data.subtitle}</p>
              )}
              <div className="flex flex-wrap gap-2 pt-1 text-[10px] font-mono text-zinc-400">
                {selectedNode.data.source && (
                  <span className="rounded bg-zinc-800 px-2 py-0.5">
                    Fonte: {selectedNode.data.source}
                  </span>
                )}
                {selectedNode.data.confidence && (
                  <span className="rounded bg-zinc-800 px-2 py-0.5 uppercase">
                    Confiança: {selectedNode.data.confidence}
                  </span>
                )}
                {selectedNode.data.fetchedAt && (
                  <span className="rounded bg-zinc-800 px-2 py-0.5">
                    {new Date(selectedNode.data.fetchedAt).toLocaleTimeString('pt-BR')}
                  </span>
                )}
              </div>
            </div>

            {selectedNode.data.details &&
              Object.keys(selectedNode.data.details).length > 0 && (
                <div className="mt-4 space-y-1.5 border-t border-zinc-800 pt-3 max-h-56 overflow-y-auto">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Detalhes Coletados
                  </p>
                  {Object.entries(selectedNode.data.details).map(([k, v]) => {
                    if (v === null || v === undefined || v === '') return null;
                    return (
                      <div key={k} className="flex justify-between gap-2 text-xs">
                        <span className="text-zinc-500 font-mono">{k}:</span>
                        <span className="text-zinc-200 text-right break-all">
                          {String(v)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

            <div className="mt-4 pt-3 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => handleInvestigateNode(selectedNode.id)}
                disabled={investigatingId === selectedNode.id}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60 transition"
              >
                <Search className="h-3.5 w-3.5" />
                {investigatingId === selectedNode.id
                  ? 'Investigando...'
                  : 'Investigar este nó'}
              </button>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
