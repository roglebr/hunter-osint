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
import { toPng } from 'html-to-image';
import Tesseract from 'tesseract.js';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Download,
  FileSpreadsheet,
  History,
  Image as ImageIcon,
  KeyRound,
  Network,
  Plus,
  Upload,
  Workflow,
  Printer,
  Search,
  Sparkles,
  Table2,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { EntityNode } from '@/components/EntityNode';
import { loadUserApiKeys } from '@/lib/apiKeysStore';
import { upsertBoard } from '@/lib/boardsStore';
import { ENTITY_CONFIG, STARTER_TYPES } from '@/lib/entityConfig';
import { computeCorrelations } from '@/lib/osint/correlations';
import { detectEntityType } from '@/lib/osint/detectType';
import {
  EntityType,
  ExpansionHistoryEntry,
  GraphEdge,
  GraphNode,
  InvestigateResponse,
  InvestigationBoard,
  InvestigationNodeData,
} from '@/lib/types';

interface BoardWorkspaceProps {
  initialBoard: InvestigationBoard;
  userId?: string;
}

function normalizeClientValue(type: EntityType, val: string): string {
  const v = val.trim();
  if (type === 'domain') {
    return v.toLowerCase().replace(/^https?:\/\//, '').split('/')[0].replace(/^www\./, '');
  }
  if (type === 'username') return v.replace(/^@/, '').toLowerCase();
  if (['cpf', 'cnpj', 'cep', 'processo', 'phone'].includes(type)) {
    return v.replace(/\D/g, '') || v.toLowerCase();
  }
  if (type === 'placa') return v.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (type === 'pix') return v.toLowerCase().replace(/[\s()-]/g, '');
  return v.toLowerCase();
}

export function BoardWorkspace({ initialBoard, userId }: BoardWorkspaceProps) {
  const isDemoGuest = Boolean(initialBoard.isPublicDemo && !userId);
  const [boardTitle, setBoardTitle] = useState(initialBoard.title);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<InvestigationNodeData>>(
    initialBoard.nodes as Node<InvestigationNodeData>[]
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(
    initialBoard.edges as Edge[]
  );
  const [history, setHistory] = useState<ExpansionHistoryEntry[]>(
    initialBoard.history ?? []
  );

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [investigatingId, setInvestigatingId] = useState<string | null>(null);
  const [includeMockFallback, setIncludeMockFallback] = useState(false);

  const [starterType, setStarterType] = useState<EntityType>('domain');
  const [starterValue, setStarterValue] = useState('');
  const [batchMode, setBatchMode] = useState(false);
  const [batchText, setBatchText] = useState('');
  const [showAddPanel, setShowAddPanel] = useState(initialBoard.nodes.length === 0);
  const [showHistoryPanel, setShowHistoryPanel] = useState(false);
  const [showCorrelations, setShowCorrelations] = useState(false);
  const [viewMode, setViewMode] = useState<'graph' | 'table'>('graph');
  const [tableFilter, setTableFilter] = useState('');
  const [autoScanning, setAutoScanning] = useState(false);
  const [ocrLoading, setOcrLoading] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    text: string;
    tone: 'info' | 'warn';
  } | null>(null);

  const [chainProgress, setChainProgress] = useState<string | null>(null);
  const chainCancelRef = useRef(false);
  const nodesRef = useRef(nodes);
  useEffect(() => {
    nodesRef.current = nodes;
  }, [nodes]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  // Persist changes to user's isolated localStorage (skip for guest demo)
  useEffect(() => {
    if (!userId) return;
    const cleanNodes: GraphNode[] = nodes.map((n) => {
      const { onInvestigate: _cb, investigatingId: _iid, connectionCount: _cc, ...restData } =
        n.data as InvestigationNodeData & {
          onInvestigate?: unknown;
          investigatingId?: unknown;
          connectionCount?: unknown;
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
        history,
      },
      userId
    );
  }, [nodes, edges, history, boardTitle, initialBoard, userId]);

  const handleInvestigateNode = useCallback(
    async (nodeId: string) => {
      const targetNode = nodes.find((n) => n.id === nodeId);
      if (!targetNode) return;

      setInvestigatingId(nodeId);
      setStatusBanner(null);

      try {
        let data: InvestigateResponse;

        if (isDemoGuest) {
          // Public demo without login: deterministic example data marked as DEMONSTRAÇÃO
          const now = new Date().toISOString();
          data = {
            query: {
              type: targetNode.data.type,
              value: targetNode.data.value,
              normalizedValue: normalizeClientValue(
                targetNode.data.type,
                targetNode.data.value
              ),
            },
            sourceSummary: ['Modo Demonstração Pública'],
            discoveries: [
              {
                type: 'ip',
                label: '200.160.2.3 (Demo)',
                value: '200.160.2.3',
                normalizedValue: '200.160.2.3',
                relation: 'Registro A (Demo)',
                source: 'Demonstração',
                confidence: 'possível',
                fetchedAt: now,
                isMock: true,
              },
              {
                type: 'email',
                label: 'contato.demo@registro.br',
                value: 'contato.demo@registro.br',
                normalizedValue: 'contato.demo@registro.br',
                relation: 'Contato RDAP (Demo)',
                source: 'Demonstração',
                confidence: 'possível',
                fetchedAt: now,
                isMock: true,
              },
            ],
            warnings: ['Demonstração pública: faça login para consultas reais ao vivo.'],
            fetchedAt: now,
          };
        } else {
          const apiKeys = userId ? loadUserApiKeys(userId) : {};
          const res = await fetch('/api/investigate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              type: targetNode.data.type,
              value: targetNode.data.value,
              includeMockFallback,
              apiKeys,
            }),
          });

          const json = (await res.json()) as InvestigateResponse & { error?: string };
          if (!res.ok) {
            setStatusBanner({
              text: json.error || 'sem resultado/fonte indisponível',
              tone: 'warn',
            });
            return;
          }
          data = json;
        }

        let addedCount = 0;

        setNodes((prev) => {
          const existingMap = new Map<string, Node<InvestigationNodeData>>();
          for (const n of prev) {
            const norm =
              n.data.normalizedValue ||
              normalizeClientValue(n.data.type, String(n.data.value));
            existingMap.set(`${n.data.type}:${norm}`, n);
          }

          const noResults = data.discoveries.length === 0;
          const updatedPrev = prev.map((n) =>
            n.id === nodeId
              ? {
                  ...n,
                  data: {
                    ...n.data,
                    investigated: true,
                    normalizedValue:
                      n.data.normalizedValue ||
                      normalizeClientValue(n.data.type, String(n.data.value)),
                    subtitle: noResults
                      ? 'sem resultado/fonte indisponível'
                      : n.data.subtitle,
                    fetchedAt: data.fetchedAt || new Date().toISOString(),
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
            const norm =
              disc.normalizedValue || normalizeClientValue(disc.type, disc.value);
            const key = `${disc.type}:${norm}`;
            const existing = existingMap.get(key);

            if (existing) {
              // Deduplication: do not duplicate node or edge if edge already exists
              setEdges((ePrev) => {
                const hasEdge = ePrev.some(
                  (e) => e.source === nodeId && e.target === existing.id
                );
                if (hasEdge || existing.id === nodeId) return ePrev;
                return [
                  ...ePrev,
                  {
                    id: `e-${nodeId}-${existing.id}`,
                    source: nodeId,
                    target: existing.id,
                    label: disc.relation,
                    style: { stroke: '#3b82f6' },
                    labelStyle: { fill: '#a1a1aa', fontSize: 10 },
                  },
                ];
              });
              return;
            }

            const newId = `node-${Date.now()}-${idx}`;
            const yOffset = (idx - (totalNew - 1) / 2) * 145;

            const createdNode: Node<InvestigationNodeData> = {
              id: newId,
              type: 'entity',
              position: {
                x: targetNode.position.x + 360,
                y: targetNode.position.y + yOffset,
              },
              data: {
                label: disc.label,
                value: disc.value,
                normalizedValue: norm,
                type: disc.type,
                subtitle: disc.subtitle,
                source: disc.source,
                sourceUrl: disc.sourceUrl,
                confidence: disc.confidence ?? 'confirmado',
                fetchedAt: disc.fetchedAt || new Date().toISOString(),
                avatarUrl: disc.avatarUrl,
                isMock: disc.isMock,
                details: disc.details,
              },
            };

            existingMap.set(key, createdNode);
            newNodes.push(createdNode);
            addedCount++;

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

          setHistory((hPrev) => [
            {
              id: `hist-${Date.now()}`,
              timestamp: new Date().toISOString(),
              nodeId,
              nodeLabel: targetNode.data.label,
              nodeType: targetNode.data.type,
              sources: data.sourceSummary,
              addedCount: newNodes.length,
              cached: data.cached,
              warnings: data.warnings,
            },
            ...hPrev.slice(0, 49),
          ]);

          const msgParts = [];
          if (newNodes.length > 0) {
            msgParts.push(`${newNodes.length} nova(s) entidade(s) conectada(s)`);
          } else {
            msgParts.push('sem resultado/fonte indisponível (ou já conectado)');
          }
          if (data.cached) msgParts.push('Cache 24h');
          if (data.sourceSummary.length > 0) {
            msgParts.push(`Fontes: ${data.sourceSummary.join(', ')}`);
          }
          if (data.warnings?.length) {
            msgParts.push(data.warnings[0]);
          }

          setStatusBanner({
            text: msgParts.join(' • '),
            tone: newNodes.length === 0 ? 'warn' : 'info',
          });

          return [...updatedPrev, ...newNodes];
        });
      } catch {
        setStatusBanner({
          text: 'sem resultado/fonte indisponível (erro de rede).',
          tone: 'warn',
        });
      } finally {
        setInvestigatingId(null);
      }
    },
    [nodes, includeMockFallback, isDemoGuest, userId, setNodes, setEdges]
  );

  const nodesWithCallbacks = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of edges) {
      counts.set(e.source, (counts.get(e.source) ?? 0) + 1);
      counts.set(e.target, (counts.get(e.target) ?? 0) + 1);
    }
    return nodes.map((n) => ({
      ...n,
      data: {
        ...n.data,
        connectionCount: counts.get(n.id) ?? 0,
        onInvestigate: handleInvestigateNode,
        investigatingId,
      },
    }));
  }, [nodes, edges, handleInvestigateNode, investigatingId]);

  const nodeTypes = useMemo(() => ({ entity: EntityNode }), []);

  const onConnect = useCallback(
    (connection: Connection) => {
      setEdges((eds) =>
        addEdge({ ...connection, style: { stroke: '#52525b' } }, eds)
      );
    },
    [setEdges]
  );

  function handleAddStarterNode(e: React.FormEvent) {
    e.preventDefault();
    const val = starterValue.trim();
    if (!val) return;
    const norm = normalizeClientValue(starterType, val);
    const dup = nodes.find(
      (n) =>
        n.data.type === starterType &&
        (n.data.normalizedValue || normalizeClientValue(n.data.type, n.data.value)) === norm
    );
    if (dup) {
      setSelectedNodeId(dup.id);
      setStatusBanner({ text: 'Entidade já existe no quadro (deduplicada).', tone: 'info' });
      setShowAddPanel(false);
      return;
    }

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
        normalizedValue: norm,
        type: starterType,
        subtitle: 'Clique em Investigar para expandir',
        source: 'Entrada Manual',
        confidence: 'confirmado',
        fetchedAt: new Date().toISOString(),
      },
    };

    setNodes((prev) => [...prev, newNode]);
    setStarterValue('');
    setShowAddPanel(false);
    setSelectedNodeId(newNode.id);
  }

  function handleAddBatchNodes(e: React.FormEvent) {
    e.preventDefault();
    const lines = batchText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 25);
    if (lines.length === 0) return;

    const existingKeys = new Set(
      nodes.map(
        (n) =>
          `${n.data.type}:${n.data.normalizedValue || normalizeClientValue(n.data.type, n.data.value)}`
      )
    );
    const created: Node<InvestigationNodeData>[] = [];

    lines.forEach((val, idx) => {
      const detected = detectEntityType(val);
      const norm = normalizeClientValue(detected, val);
      const key = `${detected}:${norm}`;
      if (existingKeys.has(key)) return;
      existingKeys.add(key);

      created.push({
        id: `node-batch-${Date.now()}-${idx}`,
        type: 'entity',
        position: {
          x: 120 + (idx % 3) * 300,
          y: 120 + Math.floor(idx / 3) * 160,
        },
        data: {
          label: detected === 'username' ? `@${val.replace(/^@/, '')}` : val,
          value: val,
          normalizedValue: norm,
          type: detected,
          subtitle: 'Adicionado em lote (Smart Detect)',
          source: 'Entrada em Lote',
          confidence: 'confirmado',
          fetchedAt: new Date().toISOString(),
        },
      });
    });

    if (created.length > 0) {
      setNodes((prev) => [...prev, ...created]);
      setStatusBanner({
        text: `${created.length} nó(s) adicionado(s) em lote com detecção automática.`,
        tone: 'info',
      });
    } else {
      setStatusBanner({
        text: 'Todos os alvos informados já existem no quadro.',
        tone: 'warn',
      });
    }
    setBatchText('');
    setShowAddPanel(false);
  }

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setOcrLoading(true);
    setStatusBanner({ text: `Analisando EXIF e OCR local de ${file.name}...`, tone: 'info' });

    try {
      const buf = await file.arrayBuffer();
      const hashBuf = await crypto.subtle.digest('SHA-256', buf);
      const sha256 = Array.from(new Uint8Array(hashBuf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');

      const exifData = await exifr.parse(file, { gps: true }).catch(() => null);
      let ocrText = '';
      try {
        const ocrRes = await Tesseract.recognize(file, 'por+eng');
        ocrText = ocrRes.data?.text?.trim().slice(0, 300) || '';
      } catch {
        // OCR optional fallback
      }

      const details: Record<string, string | number | boolean | null> = {
        arquivo: file.name,
        tamanhoKB: Math.round(file.size / 1024),
        tipoMime: file.type || 'desconhecido',
        sha256: sha256.slice(0, 24) + '...',
        ocrTexto: ocrText || 'Nenhum texto legível detectado',
        buscaGoogleLens: 'https://lens.google.com/',
        buscaYandex: 'https://yandex.com/images/',
        buscaBing: 'https://www.bing.com/visualsearch',
      };

      if (exifData) {
        if (exifData.Make) details.fabricante = String(exifData.Make);
        if (exifData.Model) details.modeloCamera = String(exifData.Model);
        if (exifData.Software) details.software = String(exifData.Software);
        if (exifData.DateTimeOriginal) details.dataOriginal = String(exifData.DateTimeOriginal);
        if (typeof exifData.latitude === 'number' && typeof exifData.longitude === 'number') {
          details.gps = `${exifData.latitude.toFixed(6)}, ${exifData.longitude.toFixed(6)}`;
        }
      }

      const newNode: Node<InvestigationNodeData> = {
        id: `node-img-${Date.now()}`,
        type: 'entity',
        position: { x: 220, y: 220 },
        data: {
          label: `Imagem: ${file.name}`,
          value: file.name,
          normalizedValue: sha256,
          type: 'metadata',
          subtitle: details.modeloCamera
            ? `${details.fabricante ?? ''} ${details.modeloCamera}`
            : 'EXIF + OCR + Busca Reversa',
          source: 'exifr + Tesseract OCR',
          confidence: 'confirmado',
          fetchedAt: new Date().toISOString(),
          details,
        },
      };

      setNodes((prev) => [...prev, newNode]);
      setSelectedNodeId(newNode.id);
      setStatusBanner({
        text: `Imagem analisada (EXIF + OCR local concluído).`,
        tone: 'info',
      });
    } catch {
      setStatusBanner({
        text: 'Não foi possível processar esta imagem.',
        tone: 'warn',
      });
    } finally {
      setOcrLoading(false);
      e.target.value = '';
    }
  }


  const EXPANDABLE = new Set<EntityType>([
    'domain', 'cnpj', 'cep', 'company', 'processo', 'email', 'username',
    'phone', 'cpf', 'ip', 'name', 'placa', 'pix',
  ]);

  async function handleChainExpand() {
    if (chainProgress) {
      chainCancelRef.current = true;
      return;
    }
    chainCancelRef.current = false;
    const MAX = 12;
    let done = 0;
    const seen = new Set<string>();
    // Profundidade 1: nós atuais não investigados; profundidade 2: os que surgirem.
    let queue: Array<{ id: string; depth: number }> = nodesRef.current
      .filter((n) => !n.data.investigated && EXPANDABLE.has(n.data.type))
      .map((n) => ({ id: n.id, depth: 1 }));
    if (queue.length === 0) {
      setStatusBanner({ text: 'Nenhum nó expansível pendente para a cadeia.', tone: 'info' });
      return;
    }
    while (queue.length > 0 && done < MAX && !chainCancelRef.current) {
      const item = queue.shift()!;
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      const beforeIds = new Set(nodesRef.current.map((n) => n.id));
      setChainProgress(`Expandindo em cadeia: ${done + 1}/${MAX} (profundidade ${item.depth}) — clique para cancelar`);
      await handleInvestigateNode(item.id);
      done++;
      // Aguarda o estado assentar para enxergar os nós novos.
      await new Promise((r) => setTimeout(r, 350));
      if (item.depth < 2) {
        for (const n of nodesRef.current) {
          if (!beforeIds.has(n.id) && !n.data.investigated && EXPANDABLE.has(n.data.type)) {
            queue.push({ id: n.id, depth: item.depth + 1 });
          }
        }
      }
    }
    setChainProgress(null);
    setStatusBanner({
      text: chainCancelRef.current
        ? `Expansão em cadeia cancelada após ${done} nó(s).`
        : `Expansão em cadeia concluída: ${done} nó(s) expandido(s)${done >= MAX ? ' (limite de 12)' : ''}.`,
      tone: 'info',
    });
  }

  async function handleImportJson(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as {
        title?: string;
        nodes?: GraphNode[];
        edges?: GraphEdge[];
        history?: ExpansionHistoryEntry[];
      };
      if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
        throw new Error('formato');
      }
      const cleanNodes = parsed.nodes
        .filter(
          (n) =>
            n && typeof n.id === 'string' && n.data &&
            typeof n.data.label === 'string' && typeof n.data.value === 'string' &&
            ENTITY_CONFIG[n.data.type as EntityType]
        )
        .map((n) => ({
          id: n.id,
          type: 'entity' as const,
          position: {
            x: Number(n.position?.x) || 140,
            y: Number(n.position?.y) || 140,
          },
          data: { ...n.data },
        }));
      const ids = new Set(cleanNodes.map((n) => n.id));
      const cleanEdges = parsed.edges
        .filter((ed) => ed && ids.has(ed.source) && ids.has(ed.target))
        .map((ed) => ({
          id: typeof ed.id === 'string' ? ed.id : `e-${ed.source}-${ed.target}`,
          source: ed.source,
          target: ed.target,
          label: typeof ed.label === 'string' ? ed.label : undefined,
          animated: Boolean(ed.animated),
          style: { stroke: '#3b82f6' },
          labelStyle: { fill: '#a1a1aa', fontSize: 10 },
        }));
      if (cleanNodes.length === 0) throw new Error('vazio');
      setNodes(cleanNodes as Node<InvestigationNodeData>[]);
      setEdges(cleanEdges as Edge[]);
      setHistory(Array.isArray(parsed.history) ? parsed.history : []);
      if (parsed.title) setBoardTitle(String(parsed.title));
      setSelectedNodeId(null);
      setStatusBanner({
        text: `Investigação importada: ${cleanNodes.length} nó(s), ${cleanEdges.length} relação(ões).`,
        tone: 'info',
      });
    } catch {
      setStatusBanner({
        text: 'Arquivo JSON inválido para importação (esperado: exportação do Hunter).',
        tone: 'warn',
      });
    }
  }

  function handleExportJson() {
    const blob = new Blob(
      [JSON.stringify({ app: 'hunter-osint', version: 1, exportedAt: new Date().toISOString(), title: boardTitle, nodes, edges, history }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${boardTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportCsv() {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['registro', 'id', 'tipo', 'rotulo', 'valor_normalizado', 'fonte', 'url_fonte', 'confianca', 'data_hora'].join(','),
      ...nodes.map((n) =>
        [
          'NO',
          n.id,
          n.data.type,
          n.data.label,
          n.data.normalizedValue || n.data.value,
          n.data.source || '',
          n.data.sourceUrl || '',
          n.data.confidence || '',
          n.data.fetchedAt || '',
        ]
          .map(esc)
          .join(',')
      ),
      ...edges.map((e) =>
        ['ARESTA', e.id, 'relacao', e.label || '', `${e.source} -> ${e.target}`, '', '', '', '']
          .map(esc)
          .join(',')
      ),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${boardTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportReport() {
    // Relatório imprimível (Salvar como PDF no navegador): sem dependência
    // pesada de PDF; HTML autônomo com @media print.
    const esc = (v: unknown) =>
      String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const labelById = new Map(nodes.map((n) => [n.id, n.data.label]));
    const nodeRows = nodes
      .map(
        (n) => `<tr><td>${esc(n.data.type)}</td><td><strong>${esc(n.data.label)}</strong><br><small>${esc(n.data.value)}</small></td><td>${esc(n.data.source || '-')}</td><td>${esc(n.data.confidence || '-')}</td><td>${esc(n.data.fetchedAt ? new Date(n.data.fetchedAt).toLocaleString('pt-BR') : '-')}</td></tr>`
      )
      .join('');
    const edgeRows = edges
      .map(
        (e) => `<tr><td>${esc(labelById.get(e.source) || e.source)}</td><td>${esc(e.label || 'relacionado')}</td><td>${esc(labelById.get(e.target) || e.target)}</td></tr>`
      )
      .join('');

    const extractDate = (n: (typeof nodes)[number]): string | null => {
      const texts = [
        n.data.label,
        n.data.subtitle ?? '',
        ...Object.values(n.data.details ?? {}).map((v) => String(v ?? '')),
      ].join(' ');
      const iso = texts.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
      if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
      const br = texts.match(/\b(\d{2})\/(\d{2})\/(20\d{2})\b/);
      if (br) return `${br[3]}-${br[2]}-${br[1]}`;
      return null;
    };
    const timelineRows = nodes
      .map((n) => ({ n, date: extractDate(n) }))
      .filter((x): x is { n: (typeof nodes)[number]; date: string } => Boolean(x.date))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(
        ({ n, date }) =>
          `<tr><td>${esc(date.split('-').reverse().join('/'))}</td><td><strong>${esc(n.data.label)}</strong><br><small>${esc(n.data.subtitle || n.data.value)}</small></td><td>${esc(n.data.source || '-')}</td></tr>`
      )
      .join('');
    const historyRows = history
      .map(
        (h) => `<tr><td>${esc(new Date(h.timestamp).toLocaleString('pt-BR'))}</td><td>${esc(h.nodeLabel)} (${esc(h.nodeType)})</td><td>${esc(h.sources.join(', '))}</td><td>${h.addedCount}</td></tr>`
      )
      .join('');
    const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Relatório Hunter — ${esc(boardTitle)}</title>
<style>body{font-family:system-ui,Arial,sans-serif;color:#111;margin:32px}h1{font-size:20px}h2{font-size:15px;margin-top:28px}table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #ccc;padding:6px;text-align:left;vertical-align:top}th{background:#f3f4f6}small{color:#555;word-break:break-all}@media print{body{margin:12px}button{display:none}}</style></head>
<body><h1>Relatório de Investigação — ${esc(boardTitle)}</h1>
<p>Gerado em ${esc(new Date().toLocaleString('pt-BR'))} • ${nodes.length} nó(s) • ${edges.length} relação(ões) • Fontes públicas (OSINT); confira a confiança de cada item.</p>
<button onclick="window.print()">Imprimir / Salvar como PDF</button>
<h2>Nós</h2><table><thead><tr><th>Tipo</th><th>Rótulo / Valor</th><th>Fonte</th><th>Confiança</th><th>Data</th></tr></thead><tbody>${nodeRows || '<tr><td colspan="5">Sem nós.</td></tr>'}</tbody></table>
<h2>Relações</h2><table><thead><tr><th>De</th><th>Relação</th><th>Para</th></tr></thead><tbody>${edgeRows || '<tr><td colspan="3">Sem relações.</td></tr>'}</tbody></table>
<h2>Linha do tempo (nós com data)</h2><table><thead><tr><th>Data</th><th>Evento / Nó</th><th>Fonte</th></tr></thead><tbody>${timelineRows || '<tr><td colspan="3">Sem nós com data detectável.</td></tr>'}</tbody></table>\n<h2>Histórico de expansões</h2><table><thead><tr><th>Data</th><th>Nó expandido</th><th>Fontes</th><th>Adicionados</th></tr></thead><tbody>${historyRows || '<tr><td colspan="4">Sem expansões.</td></tr>'}</tbody></table>
</body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, '_blank');
    if (!win) {
      const a = document.createElement('a');
      a.href = url;
      a.download = `${boardTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-relatorio.html`;
      a.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  async function handleExportPng() {
    if (!canvasRef.current) return;
    try {
      const dataUrl = await toPng(canvasRef.current, { backgroundColor: '#09090b' });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${boardTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`;
      a.click();
    } catch {
      window.print();
    }
  }

  function handleDeleteSelected() {
    if (!selectedNodeId) return;
    setNodes((prev) => prev.filter((n) => n.id !== selectedNodeId));
    setEdges((prev) =>
      prev.filter((e) => e.source !== selectedNodeId && e.target !== selectedNodeId)
    );
    setSelectedNodeId(null);
  }

  const correlations = useMemo(
    () => computeCorrelations(nodes, edges),
    [nodes, edges]
  );

  const handleAutoScan = useCallback(async () => {
    const startNode = nodes.find((n) => n.id === selectedNodeId) ?? nodes[0];
    if (!startNode || autoScanning) return;

    setAutoScanning(true);
    setStatusBanner({
      text: `Auto-Scan (SpiderFoot) iniciado em "${startNode.data.label}"...`,
      tone: 'info',
    });

    const beforeIds = new Set(nodes.map((n) => n.id));
    await handleInvestigateNode(startNode.id);

    // Level 2 recursive expansion on newly discovered core OSINT nodes (capped at 4)
    setTimeout(async () => {
      try {
        const autoTypes = new Set<EntityType>(['domain', 'cnpj', 'ip', 'email', 'cep']);
        let targets: Node<InvestigationNodeData>[] = [];
        setNodes((current) => {
          targets = current
            .filter(
              (n) =>
                !beforeIds.has(n.id) &&
                !n.data.investigated &&
                autoTypes.has(n.data.type)
            )
            .slice(0, 4);
          return current;
        });

        for (const t of targets) {
          await handleInvestigateNode(t.id);
        }
        setStatusBanner({
          text: `Auto-Scan concluído (${1 + targets.length} nó(s) expandido(s) em 2 níveis).`,
          tone: 'info',
        });
      } finally {
        setAutoScanning(false);
      }
    }, 350);
  }, [nodes, selectedNodeId, autoScanning, handleInvestigateNode, setNodes]);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);

  return (
    <div className="flex h-screen w-screen flex-col bg-zinc-950 text-zinc-100 overflow-hidden">
      {/* Top Workspace Header */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-zinc-800 bg-zinc-950 px-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            href={isDemoGuest ? '/' : '/boards'}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Voltar</span>
          </Link>

          <span className="font-display text-sm sm:text-base text-white tracking-wider">
            HUNTER
          </span>
          {isDemoGuest && (
            <span className="rounded-full bg-amber-500/20 border border-amber-500/40 px-2 py-0.5 text-[10px] font-mono text-amber-300">
              DEMO PÚBLICA
            </span>
          )}
          <span className="text-zinc-700">|</span>

          <input
            type="text"
            value={boardTitle}
            onChange={(e) => setBoardTitle(e.target.value)}
            className="min-w-0 max-w-[180px] sm:max-w-xs truncate rounded-md bg-transparent px-2 py-1 text-sm font-medium text-zinc-200 hover:bg-zinc-900 focus:bg-zinc-900 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5">
          {!isDemoGuest && (
            <label className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-[11px] text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeMockFallback}
                onChange={(e) => setIncludeMockFallback(e.target.checked)}
                className="accent-blue-500"
              />
              Demo CPF/Tel
            </label>
          )}

          <button
            type="button"
            onClick={() => setShowAddPanel((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 transition"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Nó</span>
          </button>

          <button
            type="button"
            disabled={ocrLoading}
            onClick={() => fileInputRef.current?.click()}
            className="hidden sm:inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs text-zinc-300 hover:text-white transition"
            title="EXIF + OCR + Busca Reversa de Imagem"
          >
            <ImageIcon className="h-3.5 w-3.5 text-emerald-400" />
            {ocrLoading ? 'OCR...' : 'Imagem'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageUpload}
            className="hidden"
          />

          <button
            type="button"
            disabled={autoScanning || nodes.length === 0}
            onClick={handleAutoScan}
            className="inline-flex items-center gap-1 rounded-full border border-purple-500/40 bg-purple-600/20 px-3 py-1.5 text-xs font-semibold text-purple-200 hover:bg-purple-600/30 disabled:opacity-50 transition"
            title="Auto-Scan recursivo (2 níveis estilo SpiderFoot)"
          >
            <Zap className={`h-3.5 w-3.5 ${autoScanning ? 'animate-pulse' : ''}`} />
            <span className="hidden md:inline">
              {autoScanning ? 'Escaneando...' : 'Auto-Scan'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'graph' ? 'table' : 'graph'))}
            className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white transition"
            title="Alternar entre Grafo e Tabela de Entidades"
          >
            <Table2 className="h-3.5 w-3.5 text-blue-400" />
            <span className="hidden lg:inline">
              {viewMode === 'graph' ? 'Tabela' : 'Grafo'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowCorrelations((v) => !v)}
            className="relative inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white transition"
            title="Correlações & Alertas de Risco"
          >
            <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
            {correlations.length > 0 && (
              <span className="rounded-full bg-amber-500/20 px-1.5 text-[10px] font-mono text-amber-300">
                {correlations.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowHistoryPanel((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white transition"
            title="Histórico de expansões"
          >
            <History className="h-3.5 w-3.5 text-purple-400" />
          </button>

          <button
            type="button"
            onClick={handleChainExpand}
            className="hidden sm:inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white transition"
            title="Expandir em cadeia: nós pendentes até profundidade 2 (máx. 12)"
          >
            <Workflow className="h-3.5 w-3.5 text-violet-400" />
            <span className="hidden xl:inline">{chainProgress ? 'Cancelar cadeia' : 'Expandir em cadeia'}</span>
          </button>

          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            className="hidden md:inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white transition"
            title="Importar investigação (JSON exportado do Hunter)"
          >
            <Upload className="h-3.5 w-3.5 text-emerald-400" />
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportJson}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleExportJson}
            className="hidden md:inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white transition"
            title="Exportar JSON"
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            className="hidden md:inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white transition"
            title="Exportar CSV"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-lime-400" />
          </button>

          <button
            type="button"
            onClick={handleExportReport}
            className="hidden md:inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white transition"
            title="Relatório imprimível / PDF (nós, fontes, confiança, data)"
          >
            <Printer className="h-3.5 w-3.5 text-sky-400" />
            <span className="hidden xl:inline">Relatório PDF</span>
          </button>

          <button
            type="button"
            onClick={handleExportPng}
            className="hidden lg:inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white transition"
            title="Exportar Imagem PNG / PDF"
          >
            <Printer className="h-3.5 w-3.5 text-amber-400" />
          </button>

          {!isDemoGuest && (
            <>
              <Link
                href="/configuracoes"
                className="hidden sm:inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white transition"
                title="Configurações de API (Fase 2)"
              >
                <KeyRound className="h-3.5 w-3.5 text-amber-400" />
              </Link>
              <Link
                href="/tools"
                className="hidden sm:inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white transition"
                title="Ferramentas de Rede"
              >
                <Network className="h-3.5 w-3.5 text-cyan-400" />
              </Link>
            </>
          )}

          <Link
            href="/docs"
            className="inline-flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white transition"
            title="Guias OSINT"
          >
            <BookOpen className="h-3.5 w-3.5 text-blue-400" />
          </Link>
        </div>
      </header>

      {/* Main Canvas / Table Area */}
      <div ref={canvasRef} className="relative flex-1 bg-grid-osint overflow-hidden">
        {viewMode === 'graph' ? (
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
        ) : (
          <div className="h-full overflow-auto p-6">
            <div className="mx-auto max-w-6xl space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-lg text-white">
                  TABELA DE ENTIDADES ({nodes.length})
                </h2>
                <input
                  type="text"
                  value={tableFilter}
                  onChange={(e) => setTableFilter(e.target.value)}
                  placeholder="Filtrar por tipo, valor ou fonte..."
                  className="w-72 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-2 text-xs text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-900/60">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-zinc-800 text-[11px] uppercase text-zinc-400">
                    <tr>
                      <th className="px-4 py-3">Tipo</th>
                      <th className="px-4 py-3">Entidade</th>
                      <th className="px-4 py-3">Valor Normalizado</th>
                      <th className="px-4 py-3">Fonte</th>
                      <th className="px-4 py-3">Confiança</th>
                      <th className="px-4 py-3 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {nodes
                      .filter((n) => {
                        const q = tableFilter.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          n.data.type.toLowerCase().includes(q) ||
                          n.data.label.toLowerCase().includes(q) ||
                          (n.data.source || '').toLowerCase().includes(q)
                        );
                      })
                      .map((n) => (
                        <tr key={n.id} className="hover:bg-zinc-900/80">
                          <td className="px-4 py-2.5 font-mono text-zinc-300">
                            {ENTITY_CONFIG[n.data.type]?.label || n.data.type}
                          </td>
                          <td className="px-4 py-2.5 text-white font-medium max-w-xs truncate">
                            {n.data.label}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-zinc-400 max-w-xs truncate">
                            {n.data.normalizedValue || n.data.value}
                          </td>
                          <td className="px-4 py-2.5 text-zinc-400">
                            {n.data.source || '--'}
                          </td>
                          <td className="px-4 py-2.5 font-mono uppercase text-zinc-300">
                            {n.data.confidence || '--'}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedNodeId(n.id);
                                handleInvestigateNode(n.id);
                              }}
                              className="rounded-lg bg-blue-600/20 border border-blue-500/30 px-2.5 py-1 text-[11px] text-blue-300 hover:bg-blue-600/30"
                            >
                              Investigar
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {chainProgress && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 rounded-full border border-violet-500/40 bg-zinc-900/95 px-4 py-2 text-xs text-violet-200 shadow-xl">
            {chainProgress}
          </div>
        )}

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
            <div className="mt-2 flex items-center justify-between text-[11px]">
              <span className="text-zinc-300">
                {batchMode ? 'Cole 1 alvo por linha (até 25):' : 'Smart Input (detecta o tipo):'}
              </span>
              <button
                type="button"
                onClick={() => setBatchMode((b) => !b)}
                className="text-blue-400 hover:underline font-medium"
              >
                {batchMode ? 'Modo Único' : 'Modo Lote'}
              </button>
            </div>

            {batchMode ? (
              <form onSubmit={handleAddBatchNodes} className="mt-3 space-y-3">
                <textarea
                  rows={5}
                  value={batchText}
                  onChange={(e) => setBatchText(e.target.value)}
                  placeholder={'registro.br\n200.160.2.3\n05.506.560/0001-36\nbc1q...'}
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition"
                >
                  Adicionar Todos ao Quadro
                </button>
              </form>
            ) : (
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
                  onChange={(e) => {
                    const val = e.target.value;
                    setStarterValue(val);
                    if (val.trim().length >= 3) {
                      setStarterType(detectEntityType(val));
                    }
                  }}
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
            )}
          </div>
        )}

        {showCorrelations && (
          <aside className="absolute bottom-4 right-4 z-20 w-80 max-h-72 overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900/95 p-4 shadow-2xl backdrop-blur">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                Correlações & Alertas ({correlations.length})
              </span>
              <button
                type="button"
                onClick={() => setShowCorrelations(false)}
                className="text-zinc-500 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-2 space-y-2">
              {correlations.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  Nenhuma correlação ou alerta de risco detectado ainda.
                </p>
              ) : (
                correlations.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedNodeId(c.nodeId);
                      setViewMode('graph');
                    }}
                    className="w-full text-left rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5 text-[11px] hover:border-amber-500/40 transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white truncate">{c.title}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-mono uppercase ${
                          c.severity === 'alta'
                            ? 'bg-red-500/20 text-red-300'
                            : c.severity === 'media'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-blue-500/20 text-blue-300'
                        }`}
                      >
                        {c.severity}
                      </span>
                    </div>
                    <p className="text-zinc-400 mt-1">{c.description}</p>
                  </button>
                ))
              )}
            </div>
          </aside>
        )}

        {showHistoryPanel && (
          <aside className="absolute bottom-4 left-4 z-20 w-80 max-h-72 overflow-y-auto rounded-2xl border border-zinc-800 bg-zinc-900/95 p-4 shadow-2xl backdrop-blur">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-2">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <History className="h-3.5 w-3.5 text-purple-400" />
                Histórico de Expansões ({history.length})
              </span>
              <button
                type="button"
                onClick={() => setShowHistoryPanel(false)}
                className="text-zinc-500 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-2 space-y-2">
              {history.length === 0 ? (
                <p className="text-xs text-zinc-500">Nenhuma expansão registrada ainda.</p>
              ) : (
                history.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-2.5 text-[11px]"
                  >
                    <div className="flex justify-between text-zinc-400 font-mono">
                      <span>{h.nodeLabel}</span>
                      <span>+{h.addedCount}</span>
                    </div>
                    <p className="text-zinc-500 mt-0.5">
                      {new Date(h.timestamp).toLocaleTimeString('pt-BR')} •{' '}
                      {h.sources.join(', ') || 'sem fonte'}
                    </p>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}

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
              <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] font-mono text-zinc-400">
                {selectedNode.data.source && (
                  <span className="rounded bg-zinc-800 px-2 py-0.5">
                    Fonte: {selectedNode.data.source}
                  </span>
                )}
                {selectedNode.data.confidence && (
                  <span className="rounded bg-zinc-800 px-2 py-0.5 uppercase">
                    {selectedNode.data.confidence}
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
                    const strVal = String(v);
                    const isLink = /^https?:\/\//i.test(strVal);
                    return (
                      <div key={k} className="flex justify-between gap-2 text-xs">
                        <span className="text-zinc-500 font-mono">{k}:</span>
                        {isLink ? (
                          <a
                            href={strVal}
                            target="_blank"
                            rel="noreferrer"
                            className="text-blue-400 hover:underline text-right"
                          >
                            Abrir ↗
                          </a>
                        ) : (
                          <span className="text-zinc-200 text-right break-all">{strVal}</span>
                        )}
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
