'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import exifr from 'exifr';
import Tesseract from 'tesseract.js';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Info,
  Link2,
  Loader2,
  Mail,
  Network,
  Router,
  Server,
  ShieldCheck,
  Terminal,
  Upload,
  XCircle,
} from 'lucide-react';
import { AdSlot } from '@/components/AdSense';
import { Navbar } from '@/components/Navbar';
import { pushBoardToCloud, upsertBoard } from '@/lib/boardsStore';
import { EntityType, InvestigateResponse, InvestigationBoard } from '@/lib/types';
import { useAuth } from '@/lib/useAuth';

type ToolTab =
  | 'scanner'
  | 'email-osint'
  | 'unshorten'
  | 'reverse-image'
  | 'ip'
  | 'dns'
  | 'ua-headers'
  | 'email-headers'
  | 'mac'
  | 'br-utils'
  | 'myip';

interface ScanMatrixItem {
  name: string;
  category: string;
  status: 'waiting' | 'found' | 'not_found' | 'invalid_format';
  profileUrl?: string;
  subtitle?: string;
  avatarUrl?: string;
  score?: number;
}

interface ReverseImageApiResult {
  imageUrl: string;
  contentType: string | null;
  sizeKB: number | null;
  sha256: string | null;
  md5: string | null;
  exif: Record<string, string | number>;
  engines: {
    googleLens: string;
    yandex: string;
    bing: string;
    tineye: string;
  };
  visualMatches: Array<{
    title?: string;
    link?: string;
    source?: string;
    thumbnail?: string;
  }>;
}

interface LocalImageResult {
  fileName: string;
  previewUrl: string;
  sizeKB: number;
  sha256: string;
  dHash: string;
  exif: Record<string, string | number>;
  ocrText: string;
}

async function computeDHash(file: File): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 9;
        canvas.height = 8;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          return resolve('');
        }
        ctx.drawImage(img, 0, 0, 9, 8);
        const { data } = ctx.getImageData(0, 0, 9, 8);
        let bits = '';
        for (let y = 0; y < 8; y++) {
          for (let x = 0; x < 8; x++) {
            const idxL = (y * 9 + x) * 4;
            const idxR = (y * 9 + x + 1) * 4;
            const l = 0.299 * data[idxL] + 0.587 * data[idxL + 1] + 0.114 * data[idxL + 2];
            const r = 0.299 * data[idxR] + 0.587 * data[idxR + 1] + 0.114 * data[idxR + 2];
            bits += l > r ? '1' : '0';
          }
        }
        let hex = '';
        for (let i = 0; i < 64; i += 4) {
          hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
        }
        URL.revokeObjectURL(url);
        resolve(hex);
      } catch {
        URL.revokeObjectURL(url);
        resolve('');
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve('');
    };
    img.src = url;
  });
}

interface UnshortenResult {
  initialUrl: string;
  finalUrl: string;
  finalDomain: string;
  hops: Array<{ step: number; url: string; status: number; location?: string }>;
}

interface HeadersResult {
  url: string;
  domain: string;
  status: number;
  headers: Record<string, string>;
  securityChecks: Array<{ header: string; label: string; present: boolean }>;
}

interface DnsResult {
  domain: string;
  records: Record<string, string[]>;
}

interface EmailHeaderAnalysis {
  from: string | null;
  returnPath: string | null;
  replyTo: string | null;
  subject: string | null;
  spf: string | null;
  dkim: string | null;
  dmarc: string | null;
  receivedHops: string[];
  publicIps: string[];
}

interface MacResult {
  mac: string;
  prefix: string;
  vendor: string;
}

interface UaParsed {
  raw: string;
  os: string;
  browser: string;
  device: string;
  isBot: boolean;
}

interface MyIpInfo {
  localRequestIp: string;
  publicIp: string;
  userAgent: UaParsed;
  acceptLanguage: string | null;
}

export default function NetworkToolsPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth({ requireAuth: true });
  const [tab, setTab] = useState<ToolTab>('unshorten');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [urlInput, setUrlInput] = useState('');
  const [unshortenRes, setUnshortenRes] = useState<UnshortenResult | null>(null);

  const [ipInput, setIpInput] = useState('');
  const [ipRes, setIpRes] = useState<InvestigateResponse | null>(null);

  const [dnsInput, setDnsInput] = useState('');
  const [dnsRes, setDnsRes] = useState<DnsResult | null>(null);

  const [uaInput, setUaInput] = useState('');
  const [uaRes, setUaRes] = useState<UaParsed | null>(null);
  const [headerUrlInput, setHeaderUrlInput] = useState('');
  const [headersRes, setHeadersRes] = useState<HeadersResult | null>(null);

  const [emailHeaderInput, setEmailHeaderInput] = useState('');
  const [emailHeaderRes, setEmailHeaderRes] = useState<EmailHeaderAnalysis | null>(null);

  const [macInput, setMacInput] = useState('');
  const [macRes, setMacRes] = useState<MacResult | null>(null);

  const [bankInput, setBankInput] = useState('');
  const [bankRes, setBankRes] = useState<
    Array<{ ispb?: string; name?: string; code?: number | null; fullName?: string }>
  >([]);
  const [fipeInput, setFipeInput] = useState('');
  const [fipeRes, setFipeRes] = useState<
    Array<{ valor?: string; marca?: string; modelo?: string; anoModelo?: number; combustivel?: string }>
  >([]);
  const [hashInput, setHashInput] = useState('');
  const [hashRes, setHashRes] = useState<{
    hash: string;
    length: number;
    possibleTypes: string[];
    virusTotalUrl: string | null;
  } | null>(null);

  const [imgUrlInput, setImgUrlInput] = useState('');
  const [reverseUrlRes, setReverseUrlRes] = useState<ReverseImageApiResult | null>(null);
  const [localImgRes, setLocalImgRes] = useState<LocalImageResult | null>(null);
  const imgFileRef = useRef<HTMLInputElement>(null);

  const [scanInput, setScanInput] = useState('');
  const [scanCategory, setScanCategory] = useState<string>('All');
  const [scanVariations, setScanVariations] = useState<string[]>([]);
  const [scanRunning, setScanRunning] = useState(false);
  const [scanItems, setScanItems] = useState<ScanMatrixItem[]>([]);
  const [scanElapsed, setScanElapsed] = useState(0);
  const [scanUsername, setScanUsername] = useState('');

  const [emailScanInput, setEmailScanInput] = useState('');
  const [emailScanRunning, setEmailScanRunning] = useState(false);
  const [emailChecks, setEmailChecks] = useState<
    Array<{ name: string; status: 'waiting' | 'registered' | 'not_found'; detail?: string }>
  >([]);
  const [emailAccounts, setEmailAccounts] = useState<
    Array<{ platform: string; username?: string; displayName?: string; url?: string; avatarUrl?: string }>
  >([]);
  const [hideTimelineBreaches, setHideTimelineBreaches] = useState(false);
  const [emailSummary, setEmailSummary] = useState<{
    email: string;
    accountsFound: number;
    breachCount: number;
    breaches: string[];
    mxValid: boolean;
    hasSpf: boolean;
    hasDmarc: boolean;
    isDisposable: boolean;
    isCorporate: boolean;
    riskLevel: 'Baixo' | 'Moderado' | 'Alto';
    riskReasons: string[];
    authenticityScore?: number;
    authenticityReasons?: string[];
    exposureScore?: number;
    exposureReasons?: string[];
    timeline?: Array<{ date: string; title: string; source: string; isBreach?: boolean }>;
    suggestions?: Array<{ type: 'username' | 'email'; value: string; confidence: string }>;
    namesFound: string[];
  } | null>(null);

  const [myIp, setMyIp] = useState<MyIpInfo | null>(null);

  useEffect(() => {
    if (tab === 'myip' && !myIp) {
      fetch('/api/network-tools')
        .then((r) => r.json())
        .then((d: MyIpInfo) => setMyIp(d))
        .catch(() => {});
    }
  }, [tab, myIp]);

  function openInBoard(type: EntityType, value: string) {
    if (!user?.userId) return;
    const id = `board-${Date.now()}`;
    const board: InvestigationBoard = {
      id,
      title: `Rede: ${value}`,
      description: `Iniciado via Ferramentas de Rede (${type.toUpperCase()})`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      nodes: [
        {
          id: `node-${Date.now()}`,
          type: 'entity',
          position: { x: 180, y: 180 },
          data: {
            label: value,
            value,
            type,
            subtitle: 'Clique em Investigar para expandir',
            source: 'Ferramentas de Rede',
            confidence: 'confirmado',
            fetchedAt: new Date().toISOString(),
          },
        },
      ],
      edges: [],
    };
    upsertBoard(board, user.userId);
    pushBoardToCloud(board);
    router.push(`/boards/${id}`);
  }

  if (authLoading || !user) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-400 flex items-center justify-center text-xs font-mono">
        Verificando sessão...
      </div>
    );
  }

  async function postTool<T>(action: string, value: string): Promise<T | null> {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/network-tools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, value }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Falha ao executar consulta.');
        return null;
      }
      return data as T;
    } catch {
      setError('Erro de conexão com o servidor.');
      return null;
    } finally {
      setLoading(false);
    }
  }

  const tabs: Array<{ id: ToolTab; label: string; icon: typeof Link2 }> = [
    { id: 'scanner', label: 'Scanner ao Vivo', icon: Terminal },
    { id: 'email-osint', label: 'EmailOSINT', icon: Mail },
    { id: 'unshorten', label: 'Expansor de URL', icon: Link2 },
    { id: 'reverse-image', label: 'Busca Reversa', icon: ImageIcon },
    { id: 'ip', label: 'IP & ASN', icon: Network },
    { id: 'dns', label: 'Consulta DNS', icon: Server },
    { id: 'ua-headers', label: 'Headers & UA', icon: Terminal },
    { id: 'email-headers', label: 'Cabeçalhos E-mail', icon: Mail },
    { id: 'mac', label: 'Fabricante MAC', icon: Router },
    { id: 'br-utils', label: 'Bancos, FIPE & Hash', icon: Cpu },
    { id: 'myip', label: 'Meu IP', icon: Activity },
  ];

  const GuideBox = ({ title, text }: { title: string; text: string }) => (
    <div className="mb-4 rounded-xl border border-blue-500/20 bg-blue-500/5 p-3.5 flex gap-2.5 text-xs text-zinc-300">
      <Info className="h-4 w-4 text-blue-400 shrink-0 mt-0.5" />
      <div>
        <strong className="text-blue-300">{title}:</strong> {text}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <Navbar />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
        <div className="flex flex-col gap-2">
          <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Utilitários OSINT & Análise Defensiva de Rede
          </div>
          <h1 className="font-display text-2xl sm:text-3xl text-white mt-1">
            FERRAMENTAS DE REDE
          </h1>
          <p className="text-sm text-zinc-400">
            Caixa de ferramentas rápidas para inspecionar links suspeitos, DNS, headers de segurança, cabeçalhos de e-mail, IPs e endereços MAC.
          </p>
        </div>

        {/* Tabs */}
        <div className="mt-7 flex flex-wrap gap-2 border-b border-zinc-800 pb-4">
          {tabs.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setError(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? 'border-blue-500/50 bg-blue-600/20 text-blue-300'
                    : 'border-zinc-800 bg-zinc-900/60 text-zinc-400 hover:text-white'
                }`}
              >
                <t.icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mt-5 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
            {error}
          </div>
        )}

        {/* TAB 0: Scanner ao Vivo (OSINTsearch style SSE) */}
        {tab === 'scanner' && (
          <section className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6 space-y-5">
            <GuideBox
              title="Scanner ao Vivo de Username"
              text="Cole um apelido (@usuario), nome ou URL de perfil (ex: https://github.com/torvalds). Filtre por categoria, gere variações/permutações e acompanhe em tempo real (# encontrado, : não encontrado, ~ formato inválido, . aguardando)."
            />

            <div className="flex flex-wrap gap-1.5">
              {['All', 'Social', 'Dev & Tech', 'Criadores', 'Games', 'Links'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setScanCategory(cat)}
                  className={`rounded-full border px-3 py-1 text-[11px] font-medium transition ${
                    scanCategory === cat
                      ? 'border-blue-500/50 bg-blue-600/20 text-blue-300'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-white'
                  }`}
                >
                  {cat === 'All' ? 'Todas Categorias' : cat}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!scanInput.trim() || scanRunning) return;
                setScanRunning(true);
                setError(null);
                setScanItems([]);
                setScanElapsed(0);
                const startedAt = Date.now();
                const timer = setInterval(() => {
                  setScanElapsed(Number(((Date.now() - startedAt) / 1000).toFixed(1)));
                }, 100);

                const es = new EventSource(
                  `/api/username-scan?q=${encodeURIComponent(scanInput.trim())}&category=${encodeURIComponent(scanCategory)}`
                );
                es.addEventListener('init', (ev) => {
                  const data = JSON.parse((ev as MessageEvent).data) as {
                    username: string;
                    targets: Array<{ name: string; category: string }>;
                  };
                  setScanUsername(data.username);
                  setScanItems(
                    data.targets.map((t) => ({
                      name: t.name,
                      category: t.category,
                      status: 'waiting',
                    }))
                  );
                });
                es.addEventListener('result', (ev) => {
                  const r = JSON.parse((ev as MessageEvent).data) as {
                    name: string;
                    category: string;
                    found: boolean;
                    invalidFormat?: boolean;
                    profileUrl?: string;
                    subtitle?: string;
                    avatarUrl?: string;
                    score?: number;
                  };
                  setScanItems((prev) =>
                    prev.map((item) =>
                      item.name === r.name
                        ? {
                            ...item,
                            status: r.invalidFormat
                              ? 'invalid_format'
                              : r.found
                              ? 'found'
                              : 'not_found',
                            profileUrl: r.profileUrl,
                            subtitle: r.subtitle,
                            avatarUrl: r.avatarUrl,
                            score: r.score,
                          }
                        : item
                    )
                  );
                });
                es.addEventListener('done', () => {
                  clearInterval(timer);
                  setScanRunning(false);
                  es.close();
                });
                es.onerror = () => {
                  clearInterval(timer);
                  setScanRunning(false);
                  es.close();
                };
              }}
              className="flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder="Ex: torvalds ou https://github.com/torvalds"
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-sm font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const base = scanInput.trim().replace(/^@/, '') || 'torvalds';
                  setScanInput(base);
                  setScanVariations([
                    `${base}_`,
                    `_${base}`,
                    `${base}.br`,
                    `${base}_br`,
                    `${base}_dev`,
                    `${base}01`,
                    `real${base}`,
                  ]);
                }}
                className="rounded-xl border border-purple-500/40 bg-purple-600/15 px-3.5 py-2.5 text-xs text-purple-200 hover:bg-purple-600/25"
              >
                Gerar Variações
              </button>
              <button
                type="button"
                onClick={() => setScanInput('torvalds')}
                className="rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2.5 text-xs text-zinc-200"
              >
                Exemplo
              </button>
              <button
                type="submit"
                disabled={scanRunning}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
              >
                {scanRunning && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {scanRunning ? 'Escaneando...' : 'Iniciar Scan'}
              </button>
            </form>

            {scanVariations.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-zinc-400">Permutações:</span>
                {scanVariations.map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setScanInput(v)}
                    className="rounded-full border border-zinc-700 bg-zinc-950 px-2.5 py-0.5 font-mono text-zinc-300 hover:border-blue-500/40 hover:text-white"
                  >
                    @{v}
                  </button>
                ))}
              </div>
            )}

            {scanItems.length > 0 && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-xs font-mono">
                  <span>
                    Alvo: <strong className="text-blue-400">@{scanUsername}</strong> •{' '}
                    {scanItems.filter((i) => i.status !== 'waiting').length}/{scanItems.length}
                  </span>
                  <span>
                    Encontrados:{' '}
                    <strong className="text-emerald-400">
                      {scanItems.filter((i) => i.status === 'found').length}
                    </strong>{' '}
                    • {scanElapsed}s
                  </span>
                </div>

                {/* Status Matrix */}
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-3 font-mono text-xs flex flex-wrap gap-1.5">
                  {scanItems.map((i) => (
                    <span
                      key={i.name}
                      title={`${i.name} (${i.category})`}
                      className={`px-2 py-0.5 rounded border ${
                        i.status === 'found'
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : i.status === 'invalid_format'
                          ? 'border-amber-500/30 bg-amber-500/10 text-amber-300/80'
                          : i.status === 'not_found'
                          ? 'border-zinc-800 bg-zinc-900 text-zinc-500'
                          : 'border-blue-500/30 bg-blue-500/10 text-blue-300 animate-pulse'
                      }`}
                    >
                      {i.status === 'found'
                        ? '#'
                        : i.status === 'invalid_format'
                        ? '~'
                        : i.status === 'not_found'
                        ? ':'
                        : '.'}{' '}
                      {i.name}
                    </span>
                  ))}
                </div>

                {/* Ranked Found Results */}
                {scanItems.some((i) => i.status === 'found') && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-zinc-300">
                        Perfis Ranqueados por Relevância:
                      </p>
                      <button
                        type="button"
                        onClick={() => openInBoard('username', scanUsername)}
                        className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-3.5 py-1 text-xs font-semibold text-white hover:bg-blue-500"
                      >
                        Abrir no Grafo <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {scanItems
                        .filter((i) => i.status === 'found')
                        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))
                        .map((i) => (
                          <a
                            key={i.name}
                            href={i.profileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 hover:border-emerald-500/40 transition"
                          >
                            {i.avatarUrl && (
                              <img
                                src={i.avatarUrl}
                                alt={i.name}
                                className="h-9 w-9 rounded-full border border-zinc-700 object-cover"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-white">{i.name}</span>
                                <span className="text-[10px] font-mono text-zinc-400">
                                  {i.category}
                                </span>
                              </div>
                              {i.subtitle && (
                                <p className="text-[11px] text-zinc-400 truncate">{i.subtitle}</p>
                              )}
                            </div>
                          </a>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* TAB 0B: EmailOSINT Reverse Lookup */}
        {tab === 'email-osint' && (
          <section className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6 space-y-5">
            <GuideBox
              title="EmailOSINT (Lookup Reverso em Tempo Real)"
              text="Consulta em paralelo DNS (MX/SPF/DMARC), detecção de e-mail descartável, Gravatar, GitHub, Duolingo, Unavatar e vazamentos públicos (XposedOrNot + HIBP opcional, sem senhas), calculando o nível de risco automaticamente."
            />

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!emailScanInput.trim() || emailScanRunning) return;
                setEmailScanRunning(true);
                setError(null);
                setEmailChecks([]);
                setEmailAccounts([]);
                setEmailSummary(null);

                const es = new EventSource(
                  `/api/email-scan?email=${encodeURIComponent(emailScanInput.trim())}`
                );
                es.addEventListener('init', (ev) => {
                  const data = JSON.parse((ev as MessageEvent).data) as { checks: string[] };
                  setEmailChecks(
                    data.checks.map((name) => ({ name, status: 'waiting' }))
                  );
                });
                es.addEventListener('check', (ev) => {
                  const c = JSON.parse((ev as MessageEvent).data) as {
                    name: string;
                    registered: boolean;
                    detail?: string;
                  };
                  setEmailChecks((prev) =>
                    prev.map((item) =>
                      item.name === c.name
                        ? {
                            ...item,
                            status: c.registered ? 'registered' : 'not_found',
                            detail: c.detail,
                          }
                        : item
                    )
                  );
                });
                es.addEventListener('account', (ev) => {
                  const acc = JSON.parse((ev as MessageEvent).data);
                  setEmailAccounts((prev) => [...prev, acc]);
                });
                es.addEventListener('summary', (ev) => {
                  setEmailSummary(JSON.parse((ev as MessageEvent).data));
                });
                es.addEventListener('done', () => {
                  setEmailScanRunning(false);
                  es.close();
                });
                es.onerror = () => {
                  setEmailScanRunning(false);
                  es.close();
                };
              }}
              className="space-y-3"
            >
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="email"
                  value={emailScanInput}
                  onChange={(e) => setEmailScanInput(e.target.value)}
                  placeholder="Ex: contato@registro.br"
                  className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-sm font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={emailScanRunning}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
                >
                  {emailScanRunning && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {emailScanRunning ? 'Analisando...' : 'Investigar E-mail'}
                </button>
              </div>
              <div className="flex flex-wrap gap-2 text-[11px]">
                <span className="text-zinc-500">Exemplos:</span>
                {[
                  'torvalds@linux-foundation.org',
                  'contato@registro.br',
                  'teste@mailinator.com',
                ].map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => setEmailScanInput(ex)}
                    className="rounded-full border border-zinc-700 bg-zinc-800 px-2.5 py-0.5 font-mono text-zinc-300 hover:text-white"
                  >
                    {ex}
                  </button>
                ))}
              </div>
            </form>

            {emailSummary && (
              <div className="space-y-4">
                {/* Risk Summary Card */}
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-zinc-400">
                      Resumo de Risco — <span className="font-mono text-white">{emailSummary.email}</span>
                    </p>
                    <p className="text-xs text-zinc-400 mt-1">
                      {emailSummary.riskReasons.length > 0
                        ? emailSummary.riskReasons.join(' • ')
                        : 'Nenhum indicador de risco elevado detectado.'}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
                      emailSummary.riskLevel === 'Alto'
                        ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                        : emailSummary.riskLevel === 'Moderado'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    }`}
                  >
                    Risco {emailSummary.riskLevel}
                  </span>
                </div>

                {/* 3 KPIs */}
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                    <p className="text-[11px] text-zinc-500 uppercase">Contas Encontradas</p>
                    <p className="mt-1 font-mono text-2xl text-blue-400">
                      {emailSummary.accountsFound}
                    </p>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                    <p className="text-[11px] text-zinc-500 uppercase">Vazamentos Públicos</p>
                    <p className="mt-1 font-mono text-2xl text-amber-400">
                      {emailSummary.breachCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                    <p className="text-[11px] text-zinc-500 uppercase">Tipo & MX</p>
                    <p className="mt-1 text-sm font-semibold text-white">
                      {emailSummary.isDisposable
                        ? 'Descartável'
                        : emailSummary.isCorporate
                        ? 'Corporativo'
                        : 'Provedor Gratuito'}{' '}
                      • MX {emailSummary.mxValid ? 'OK' : 'Ausente'}
                    </p>
                  </div>
                </div>

                {/* IntelBase-style Scorecards (Autenticidade & Exposição) */}
                {typeof emailSummary.authenticityScore === 'number' &&
                  typeof emailSummary.exposureScore === 'number' && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <details className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                        <summary className="cursor-pointer list-none">
                          <div className="flex items-center justify-between text-xs mb-2">
                            <span className="font-semibold text-emerald-300">
                              Autenticidade ({emailSummary.authenticityScore}/100)
                            </span>
                            <span className="text-[10px] text-zinc-400">Por que esta pontuação? ▾</span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-zinc-800 overflow-hidden">
                            <div
                              className="h-full bg-emerald-500"
                              style={{ width: `${emailSummary.authenticityScore}%` }}
                            />
                          </div>
                        </summary>
                        <ul className="mt-3 space-y-1 text-[11px] font-mono text-zinc-400">
                          {(emailSummary.authenticityReasons ?? []).map((r, i) => (
                            <li key={i}>{r}</li>
                          ))}
                        </ul>
                      </details>

                      <details className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                        <summary className="cursor-pointer list-none">
                          <div className="flex items-center justify-between text-xs mb-2">
                            <span className="font-semibold text-amber-300">
                              Exposição ({emailSummary.exposureScore}/100)
                            </span>
                            <span className="text-[10px] text-zinc-400">Por que esta pontuação? ▾</span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-zinc-800 overflow-hidden">
                            <div
                              className="h-full bg-amber-500"
                              style={{ width: `${emailSummary.exposureScore}%` }}
                            />
                          </div>
                        </summary>
                        <ul className="mt-3 space-y-1 text-[11px] font-mono text-zinc-400">
                          {(emailSummary.exposureReasons ?? []).length > 0 ? (
                            emailSummary.exposureReasons!.map((r, i) => <li key={i}>{r}</li>)
                          ) : (
                            <li>Nenhum fator de exposição detectado</li>
                          )}
                        </ul>
                      </details>
                    </div>
                  )}

                {/* Suggested Next Pivots */}
                {emailSummary.suggestions && emailSummary.suggestions.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-zinc-400">Sugestões de Pivô:</span>
                    {emailSummary.suggestions.map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        onClick={() => {
                          setScanInput(s.value);
                          setTab('scanner');
                        }}
                        className="rounded-full border border-blue-500/30 bg-blue-600/15 px-3 py-1 font-mono text-[11px] text-blue-300 hover:bg-blue-600/25"
                      >
                        @{s.value} ({s.confidence})
                      </button>
                    ))}
                  </div>
                )}

                {/* Activity Timeline */}
                {emailSummary.timeline && emailSummary.timeline.length > 0 && (
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold text-white">
                        Linha do Tempo (Activity Timeline)
                      </p>
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={hideTimelineBreaches}
                          onChange={(e) => setHideTimelineBreaches(e.target.checked)}
                          className="accent-blue-500"
                        />
                        Ocultar vazamentos
                      </label>
                    </div>
                    <div className="space-y-1.5 border-l border-zinc-800 pl-3">
                      {emailSummary.timeline
                        .filter((t) => !(hideTimelineBreaches && t.isBreach))
                        .map((t, idx) => (
                          <div key={idx} className="text-xs">
                            <span className="font-mono text-[11px] text-zinc-500 mr-2">
                              {t.date}
                            </span>
                            <span className="text-zinc-200">{t.title}</span>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {emailChecks.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {emailChecks.map((c) => (
                  <span
                    key={c.name}
                    title={c.detail}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-mono ${
                      c.status === 'registered'
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                        : c.status === 'not_found'
                        ? 'border-zinc-800 bg-zinc-950 text-zinc-500'
                        : 'border-blue-500/30 bg-blue-500/10 text-blue-300 animate-pulse'
                    }`}
                  >
                    {c.status === 'registered' ? '#' : c.status === 'not_found' ? ':' : '.'} {c.name}
                  </span>
                ))}
              </div>
            )}

            {emailAccounts.length > 0 && (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {emailAccounts.map((acc, i) => (
                  <a
                    key={i}
                    href={acc.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 hover:border-blue-500/40"
                  >
                    {acc.avatarUrl && (
                      <img
                        src={acc.avatarUrl}
                        alt={acc.platform}
                        className="h-9 w-9 rounded-full border border-zinc-700 object-cover"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white">{acc.platform}</p>
                      <p className="text-[11px] font-mono text-zinc-400 truncate">
                        {acc.displayName || acc.username}
                      </p>
                    </div>
                  </a>
                ))}
              </div>
            )}

            {emailSummary && emailSummary.breaches.length > 0 && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-xs">
                <p className="font-semibold text-red-300 mb-1.5">
                  Exposições Públicas Detectadas (sem senhas):
                </p>
                <p className="font-mono text-zinc-300">{emailSummary.breaches.join(', ')}</p>
              </div>
            )}

            {emailSummary && (
              <button
                type="button"
                onClick={() => openInBoard('email', emailSummary.email)}
                className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Abrir E-mail no Grafo do Hunter <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </section>
        )}

        {/* TAB 1: URL Unshortener */}
        {tab === 'unshorten' && (
          <section className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
            <GuideBox
              title="Para que serve"
              text="Links encurtados (bit.ly, tinyurl) escondem o destino real. O servidor segue até 8 saltos (301/302) sem expor seu navegador. Observe se o domínio final diverge do esperado (sinal de phishing)."
            />
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setUnshortenRes(null);
                const d = await postTool<UnshortenResult>('unshorten', urlInput);
                if (d) setUnshortenRes(d);
              }}
              className="flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Ex: http://registro.br ou bit.ly/..."
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-sm font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setUrlInput('http://registro.br')}
                className="rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2.5 text-xs text-zinc-200 hover:bg-zinc-700"
              >
                Exemplo
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
              >
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Rastrear Destino
              </button>
            </form>

            {unshortenRes && (
              <div className="mt-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                  <div className="min-w-0">
                    <p className="text-[11px] uppercase tracking-wider text-emerald-300 font-semibold">
                      Destino Final
                    </p>
                    <p className="mt-1 font-mono text-sm text-white break-all">
                      {unshortenRes.finalUrl}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openInBoard('domain', unshortenRes.finalDomain)}
                    className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                  >
                    Investigar Domínio no Grafo <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="space-y-2">
                  {unshortenRes.hops.map((h) => (
                    <div
                      key={h.step}
                      className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-mono text-zinc-300 break-all">
                        #{h.step} • {h.url}
                      </span>
                      <span className="shrink-0 rounded bg-zinc-800 px-2 py-0.5 font-mono text-zinc-300">
                        HTTP {h.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* TAB 2: Busca Reversa de Imagem */}
        {tab === 'reverse-image' && (
          <section className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6 space-y-6">
            <GuideBox
              title="Busca Reversa Robusta"
              text="Por URL: gera busca automática direta no Google Lens, Yandex, Bing e TinEye + extrai EXIF/GPS/SHA-256 (e resultados ao vivo se SerpApi estiver configurada). Por Arquivo Local: calcula SHA-256, dHash perceptual 64-bit, EXIF/GPS e OCR local sem enviar sua imagem."
            />

            {/* By URL */}
            <div>
              <h2 className="text-sm font-semibold text-white mb-2">
                1. Buscar por URL Pública da Imagem
              </h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setLoading(true);
                  setError(null);
                  setReverseUrlRes(null);
                  try {
                    const res = await fetch('/api/reverse-image', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ imageUrl: imgUrlInput }),
                    });
                    const data = await res.json();
                    if (!res.ok) setError(data.error || 'Falha ao analisar URL.');
                    else setReverseUrlRes(data);
                  } catch {
                    setError('Erro de conexão.');
                  } finally {
                    setLoading(false);
                  }
                }}
                className="flex flex-col sm:flex-row gap-3"
              >
                <input
                  type="text"
                  value={imgUrlInput}
                  onChange={(e) => setImgUrlInput(e.target.value)}
                  placeholder="https://exemplo.com/foto.jpg"
                  className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-sm font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() =>
                    setImgUrlInput('https://avatars.githubusercontent.com/u/1024025?v=4')
                  }
                  className="rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2.5 text-xs text-zinc-200"
                >
                  Exemplo
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
                >
                  {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Analisar & Buscar
                </button>
              </form>

              {reverseUrlRes && (
                <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-4">
                  <div className="flex flex-wrap items-start gap-4">
                    <img
                      src={reverseUrlRes.imageUrl}
                      alt="Preview"
                      className="h-24 w-24 rounded-xl border border-zinc-700 object-cover"
                    />
                    <div className="flex-1 min-w-0 space-y-1 text-xs">
                      <p className="font-mono text-zinc-400">
                        Tipo: <span className="text-white">{reverseUrlRes.contentType || '--'}</span>{' '}
                        • Tamanho: <span className="text-white">{reverseUrlRes.sizeKB ?? '--'} KB</span>
                      </p>
                      {reverseUrlRes.sha256 && (
                        <p className="font-mono text-[11px] text-zinc-400 break-all">
                          SHA-256: <span className="text-zinc-200">{reverseUrlRes.sha256}</span>
                        </p>
                      )}
                      {reverseUrlRes.md5 && (
                        <p className="font-mono text-[11px] text-zinc-400">
                          MD5: <span className="text-zinc-200">{reverseUrlRes.md5}</span>
                        </p>
                      )}
                      {Object.keys(reverseUrlRes.exif).length > 0 && (
                        <p className="font-mono text-[11px] text-emerald-300">
                          EXIF: {JSON.stringify(reverseUrlRes.exif)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {[
                      { name: 'Google Lens (Auto)', href: reverseUrlRes.engines.googleLens },
                      { name: 'Yandex Images (Auto)', href: reverseUrlRes.engines.yandex },
                      { name: 'Bing Visual (Auto)', href: reverseUrlRes.engines.bing },
                      { name: 'TinEye (Auto)', href: reverseUrlRes.engines.tineye },
                    ].map((eng) => (
                      <a
                        key={eng.name}
                        href={eng.href}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/40 bg-blue-600/20 px-3.5 py-1.5 text-xs font-semibold text-blue-200 hover:bg-blue-600/30"
                      >
                        {eng.name} <ExternalLink className="h-3 w-3" />
                      </a>
                    ))}
                  </div>

                  {reverseUrlRes.visualMatches.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-zinc-800">
                      <p className="text-xs font-semibold text-emerald-400">
                        Correspondências Visuais (Google Lens / SerpApi):
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {reverseUrlRes.visualMatches.map((m, idx) => (
                          <a
                            key={idx}
                            href={m.link}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-xl border border-zinc-800 bg-zinc-900 p-2.5 text-xs hover:border-blue-500/40 block"
                          >
                            <p className="font-semibold text-white truncate">{m.title || m.source}</p>
                            <p className="text-[11px] text-zinc-400 truncate">{m.link}</p>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* By Local File */}
            <div className="border-t border-zinc-800 pt-5">
              <h2 className="text-sm font-semibold text-white mb-2">
                2. Analisar Arquivo Local (EXIF + dHash Perceptual + OCR)
              </h2>
              <input
                ref={imgFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setLoading(true);
                  setError(null);
                  try {
                    const buf = await file.arrayBuffer();
                    const hashBuf = await crypto.subtle.digest('SHA-256', buf);
                    const sha256 = Array.from(new Uint8Array(hashBuf))
                      .map((b) => b.toString(16).padStart(2, '0'))
                      .join('');
                    const dHash = await computeDHash(file);
                    const exifData = await exifr.parse(file, { gps: true }).catch(() => null);
                    const exif: Record<string, string | number> = {};
                    if (exifData) {
                      if (exifData.Make) exif.fabricante = String(exifData.Make);
                      if (exifData.Model) exif.modelo = String(exifData.Model);
                      if (typeof exifData.latitude === 'number' && typeof exifData.longitude === 'number') {
                        exif.gps = `${exifData.latitude.toFixed(6)}, ${exifData.longitude.toFixed(6)}`;
                      }
                    }
                    let ocrText = '';
                    try {
                      const ocr = await Tesseract.recognize(file, 'por+eng');
                      ocrText = ocr.data?.text?.trim().slice(0, 300) || '';
                    } catch {
                      // optional
                    }
                    setLocalImgRes({
                      fileName: file.name,
                      previewUrl: URL.createObjectURL(file),
                      sizeKB: Math.round(file.size / 1024),
                      sha256,
                      dHash,
                      exif,
                      ocrText,
                    });
                  } catch {
                    setError('Falha ao processar imagem local.');
                  } finally {
                    setLoading(false);
                    e.target.value = '';
                  }
                }}
              />
              <button
                type="button"
                disabled={loading}
                onClick={() => imgFileRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-2.5 text-xs font-semibold text-zinc-200 hover:border-blue-500/50"
              >
                <Upload className="h-4 w-4 text-emerald-400" />
                Selecionar Imagem do Computador
              </button>

              {localImgRes && (
                <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-start gap-4">
                    <img
                      src={localImgRes.previewUrl}
                      alt={localImgRes.fileName}
                      className="h-24 w-24 rounded-xl border border-zinc-700 object-cover"
                    />
                    <div className="flex-1 min-w-0 space-y-1 text-xs">
                      <p className="font-semibold text-white">
                        {localImgRes.fileName} ({localImgRes.sizeKB} KB)
                      </p>
                      <p className="font-mono text-[11px] text-zinc-400 break-all">
                        SHA-256: <span className="text-zinc-200">{localImgRes.sha256}</span>
                      </p>
                      {localImgRes.dHash && (
                        <p className="font-mono text-[11px] text-zinc-400">
                          dHash (64-bit Perceptual):{' '}
                          <span className="text-cyan-300">{localImgRes.dHash}</span>
                        </p>
                      )}
                      {localImgRes.exif.gps && (
                        <a
                          href={`https://www.google.com/maps?q=${localImgRes.exif.gps}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-emerald-400 hover:underline font-mono text-[11px]"
                        >
                          GPS EXIF: {localImgRes.exif.gps} (Abrir Maps) <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>

                  {localImgRes.ocrText && (
                    <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-3 text-xs">
                      <p className="text-[11px] font-semibold text-zinc-400 mb-1">
                        Texto extraído por OCR:
                      </p>
                      <p className="font-mono text-zinc-200 whitespace-pre-wrap">
                        {localImgRes.ocrText}
                      </p>
                      <a
                        href={`https://www.google.com/search?q=${encodeURIComponent(`"${localImgRes.ocrText.slice(0, 80)}"`)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex items-center gap-1 text-blue-400 hover:underline"
                      >
                        Buscar texto OCR no Google <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {[
                      { name: 'Abrir Google Lens', href: 'https://lens.google.com/' },
                      { name: 'Abrir Yandex Images', href: 'https://yandex.com/images/' },
                      { name: 'Abrir Bing Visual', href: 'https://www.bing.com/visualsearch' },
                      { name: 'Abrir TinEye', href: 'https://tineye.com/' },
                    ].map((eng) => (
                      <a
                        key={eng.name}
                        href={eng.href}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-800 px-3 py-1 text-xs text-zinc-200 hover:text-white"
                      >
                        {eng.name} <ExternalLink className="h-3 w-3" />
                      </a>
                    ))}
                    <button
                      type="button"
                      onClick={() => openInBoard('metadata', `Imagem: ${localImgRes.fileName}`)}
                      className="inline-flex items-center gap-1 rounded-full bg-blue-600 px-3.5 py-1 text-xs font-semibold text-white hover:bg-blue-500"
                    >
                      Enviar para o Grafo <ArrowRight className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* TAB 2: IP & ASN */}
        {tab === 'ip' && (
          <section className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
            <GuideBox
              title="Como interpretar"
              text="Mostra país, cidade aproximada, provedor (ISP), ASN, prefixo BGP (RIPEstat) e Reverse DNS (PTR). Útil para saber se um IP pertence a datacenter/VPN ou operadora residencial."
            />
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setLoading(true);
                setError(null);
                setIpRes(null);
                try {
                  const res = await fetch('/api/investigate', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ type: 'ip', value: ipInput }),
                  });
                  const data = await res.json();
                  if (!res.ok) setError(data.error || 'Falha ao consultar IP.');
                  else setIpRes(data);
                } catch {
                  setError('Erro ao consultar IP.');
                } finally {
                  setLoading(false);
                }
              }}
              className="flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                value={ipInput}
                onChange={(e) => setIpInput(e.target.value)}
                placeholder="Ex: 200.160.2.3 ou 8.8.8.8"
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-sm font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setIpInput('200.160.2.3')}
                className="rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2.5 text-xs text-zinc-200 hover:bg-zinc-700"
              >
                Exemplo
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
              >
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Analisar IP
              </button>
            </form>

            {ipRes && (
              <div className="mt-6 space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  {Object.entries(ipRes.updatedSourceDetails || {}).map(([k, v]) => {
                    if (v === null || v === undefined) return null;
                    return (
                      <div
                        key={k}
                        className="rounded-xl border border-zinc-800 bg-zinc-950/70 px-4 py-2.5 flex justify-between gap-2 text-xs"
                      >
                        <span className="font-mono text-zinc-500">{k}</span>
                        <span className="font-mono text-white text-right break-all">
                          {String(v)}
                        </span>
                      </div>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => openInBoard('ip', ipRes.query.value)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  Abrir IP no Grafo do Hunter <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </section>
        )}

        {/* TAB 3: Consulta DNS Rápida */}
        {tab === 'dns' && (
          <section className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
            <GuideBox
              title="Para que serve"
              text="Consulta registros A (IPv4), AAAA (IPv6), MX (provedor de e-mail), NS (servidores DNS), TXT/SPF e _dmarc via Cloudflare DoH. Ajuda a descobrir onde o site está hospedado e se aceita/protege e-mails."
            />
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setDnsRes(null);
                const d = await postTool<DnsResult>('dns', dnsInput);
                if (d) setDnsRes(d);
              }}
              className="flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                value={dnsInput}
                onChange={(e) => setDnsInput(e.target.value)}
                placeholder="Ex: registro.br"
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-sm font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setDnsInput('registro.br')}
                className="rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2.5 text-xs text-zinc-200 hover:bg-zinc-700"
              >
                Exemplo
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-60"
              >
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Consultar DNS
              </button>
            </form>

            {dnsRes && (
              <div className="mt-6 space-y-3">
                {Object.entries(dnsRes.records).map(([type, vals]) => (
                  <div
                    key={type}
                    className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5 text-xs"
                  >
                    <span className="font-mono font-bold text-blue-400">{type}</span>
                    {vals.length === 0 ? (
                      <p className="text-zinc-500 mt-1">Sem registros</p>
                    ) : (
                      <ul className="mt-1 space-y-1 font-mono text-zinc-200">
                        {vals.map((v, i) => (
                          <li key={i} className="break-all">
                            {v}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => openInBoard('domain', dnsRes.domain)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  Abrir Domínio no Grafo <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </section>
        )}

        {/* TAB 4: Headers & User-Agent */}
        {tab === 'ua-headers' && (
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
              <div className="flex items-center gap-2 mb-3">
                <Globe className="h-4 w-4 text-emerald-400" />
                <h2 className="font-semibold text-white">Auditor de Segurança & Headers HTTP</h2>
              </div>
              <GuideBox
                title="O que observar"
                text="Verifica o semáforo de cabeçalhos defensivos (HSTS, CSP, X-Frame-Options) e revela tecnologias no header Server / X-Powered-By."
              />
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setHeadersRes(null);
                  const d = await postTool<HeadersResult>('headers', headerUrlInput);
                  if (d) setHeadersRes(d);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={headerUrlInput}
                  onChange={(e) => setHeaderUrlInput(e.target.value)}
                  placeholder="https://registro.br"
                  className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setHeaderUrlInput('https://registro.br')}
                  className="rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs text-zinc-200"
                >
                  Ex.
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  Auditar
                </button>
              </form>

              {headersRes && (
                <div className="mt-4 space-y-3">
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 space-y-1.5">
                    <p className="text-[11px] font-semibold text-zinc-400 uppercase">
                      Semáforo de Segurança (HTTP {headersRes.status})
                    </p>
                    {headersRes.securityChecks.map((c) => (
                      <div key={c.header} className="flex items-center justify-between text-xs">
                        <span className="text-zinc-300">{c.label}</span>
                        {c.present ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <XCircle className="h-4 w-4 text-red-400" />
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="max-h-48 overflow-y-auto space-y-1 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-[11px] font-mono">
                    {Object.entries(headersRes.headers).map(([k, v]) => (
                      <div key={k} className="border-b border-zinc-900 pb-1">
                        <span className="text-zinc-500">{k}:</span>{' '}
                        <span className="text-zinc-200 break-all">{v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
              <div className="flex items-center gap-2 mb-3">
                <Cpu className="h-4 w-4 text-blue-400" />
                <h2 className="font-semibold text-white">Decodificador de User-Agent</h2>
              </div>
              <GuideBox
                title="Para que serve"
                text="Identifica sistema operacional, navegador, tipo de dispositivo ou se a requisição veio de um bot/crawler."
              />
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const d = await postTool<{ parsed: UaParsed }>('user-agent', uaInput);
                  if (d) setUaRes(d.parsed);
                }}
                className="space-y-3"
              >
                <textarea
                  rows={3}
                  value={uaInput}
                  onChange={(e) => setUaInput(e.target.value)}
                  placeholder="Cole uma string User-Agent aqui..."
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setUaInput(
                        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
                      )
                    }
                    className="rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-2 text-xs text-zinc-200"
                  >
                    Exemplo
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                  >
                    Decodificar
                  </button>
                </div>
              </form>

              {uaRes && (
                <div className="mt-4 space-y-1.5 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 text-xs">
                  <p>
                    <span className="text-zinc-500">Sistema:</span>{' '}
                    <span className="text-white font-semibold">{uaRes.os}</span>
                  </p>
                  <p>
                    <span className="text-zinc-500">Navegador:</span>{' '}
                    <span className="text-white font-semibold">{uaRes.browser}</span>
                  </p>
                  <p>
                    <span className="text-zinc-500">Dispositivo:</span>{' '}
                    <span className="text-white font-semibold">{uaRes.device}</span>
                  </p>
                  <p>
                    <span className="text-zinc-500">Bot/Crawler:</span>{' '}
                    <span className="text-white font-semibold">
                      {uaRes.isBot ? 'Sim' : 'Não'}
                    </span>
                  </p>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 5: Analisador de Cabeçalhos de E-mail */}
        {tab === 'email-headers' && (
          <section className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
            <GuideBox
              title="Como usar (Anti-Phishing)"
              text='No Gmail ou Outlook, abra o e-mail suspeito → "Mostrar original" → copie os cabeçalhos e cole aqui. Verifique se SPF/DKIM/DMARC falharam ou se Return-Path difere de From (indício de spoofing).'
            />
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setEmailHeaderRes(null);
                const d = await postTool<{ analysis: EmailHeaderAnalysis }>(
                  'email-headers',
                  emailHeaderInput
                );
                if (d) setEmailHeaderRes(d.analysis);
              }}
              className="space-y-3"
            >
              <textarea
                rows={6}
                value={emailHeaderInput}
                onChange={(e) => setEmailHeaderInput(e.target.value)}
                placeholder="Cole aqui os cabeçalhos brutos (From:, Return-Path:, Authentication-Results:, Received:)..."
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setEmailHeaderInput(
                      'From: Suporte <suporte@banco-exemplo.com>\nReturn-Path: <bounce@servidor-desconhecido.net>\nAuthentication-Results: mx.google.com; spf=fail; dkim=none; dmarc=fail\nReceived: from mail.servidor-desconhecido.net ([200.160.2.3]) by mx.google.com'
                    )
                  }
                  className="rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2 text-xs text-zinc-200"
                >
                  Exemplo Phishing
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  Analisar Cabeçalhos
                </button>
              </div>
            </form>

            {emailHeaderRes && (
              <div className="mt-6 space-y-4">
                <div className="grid gap-3 sm:grid-cols-3 text-xs">
                  {[
                    { k: 'SPF', v: emailHeaderRes.spf },
                    { k: 'DKIM', v: emailHeaderRes.dkim },
                    { k: 'DMARC', v: emailHeaderRes.dmarc },
                  ].map((item) => (
                    <div
                      key={item.k}
                      className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 flex justify-between"
                    >
                      <span className="font-mono text-zinc-400">{item.k}</span>
                      <span
                        className={`font-mono font-bold uppercase ${
                          item.v === 'pass'
                            ? 'text-emerald-400'
                            : item.v
                            ? 'text-red-400'
                            : 'text-zinc-500'
                        }`}
                      >
                        {item.v || 'N/A'}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-1.5 text-xs">
                  <p>
                    <span className="text-zinc-500">From:</span>{' '}
                    <span className="text-white font-mono">{emailHeaderRes.from || '--'}</span>
                  </p>
                  <p>
                    <span className="text-zinc-500">Return-Path:</span>{' '}
                    <span className="text-white font-mono">
                      {emailHeaderRes.returnPath || '--'}
                    </span>
                  </p>
                  <p>
                    <span className="text-zinc-500">Reply-To:</span>{' '}
                    <span className="text-white font-mono">{emailHeaderRes.replyTo || '--'}</span>
                  </p>
                </div>

                {emailHeaderRes.publicIps.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-zinc-400">IPs públicos na rota:</span>
                    {emailHeaderRes.publicIps.map((ip) => (
                      <button
                        key={ip}
                        type="button"
                        onClick={() => openInBoard('ip', ip)}
                        className="inline-flex items-center gap-1 rounded-full bg-blue-600/20 border border-blue-500/40 px-3 py-1 text-xs font-mono text-blue-300 hover:bg-blue-600/30"
                      >
                        Investigar {ip} <ArrowRight className="h-3 w-3" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* TAB 6: Fabricante MAC */}
        {tab === 'mac' && (
          <section className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
            <GuideBox
              title="Para que serve"
              text="Os primeiros 6 dígitos hexadecimais (OUI) de um endereço MAC identificam o fabricante da placa de rede, roteador, câmera IP ou smartphone."
            />
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setMacRes(null);
                const d = await postTool<MacResult>('mac', macInput);
                if (d) setMacRes(d);
              }}
              className="flex flex-col sm:flex-row gap-3"
            >
              <input
                type="text"
                value={macInput}
                onChange={(e) => setMacInput(e.target.value)}
                placeholder="Ex: D8:3A:DD:11:22:33"
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-sm font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setMacInput('D8:3A:DD:00:00:00')}
                className="rounded-xl border border-zinc-700 bg-zinc-800 px-3.5 py-2.5 text-xs text-zinc-200"
              >
                Exemplo
              </button>
              <button
                type="submit"
                disabled={loading}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Identificar Fabricante
              </button>
            </form>

            {macRes && (
              <div className="mt-5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs">
                <p className="text-zinc-400">
                  Prefixo OUI: <span className="font-mono text-white">{macRes.prefix}</span>
                </p>
                <p className="mt-1 text-base font-semibold text-emerald-300">{macRes.vendor}</p>
              </div>
            )}
          </section>
        )}

        {/* TAB 6B: Bancos BR, FIPE & Hash */}
        {tab === 'br-utils' && (
          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            {/* Bancos / ISPB */}
            <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-3">
              <h2 className="font-semibold text-white text-sm">Bancos BR (Código / ISPB)</h2>
              <p className="text-xs text-zinc-400">
                Identifique instituições por código COMPE, ISPB ou nome via BrasilAPI.
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBankRes([]);
                  const d = await postTool<{
                    matches: Array<{ ispb?: string; name?: string; code?: number | null; fullName?: string }>;
                  }>('bank', bankInput);
                  if (d) setBankRes(d.matches);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={bankInput}
                  onChange={(e) => setBankInput(e.target.value)}
                  placeholder="Ex: 260 ou Nubank"
                  className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-mono text-white"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white"
                >
                  Buscar
                </button>
              </form>
              {bankRes.length > 0 && (
                <div className="space-y-1.5 text-xs">
                  {bankRes.map((b, i) => (
                    <div key={i} className="rounded-lg border border-zinc-800 bg-zinc-950 p-2.5">
                      <p className="font-semibold text-white">
                        {b.code ?? '--'} • {b.name}
                      </p>
                      <p className="text-[11px] text-zinc-400">{b.fullName}</p>
                      <p className="font-mono text-[10px] text-zinc-500">ISPB: {b.ispb}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Tabela FIPE */}
            <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-3">
              <h2 className="font-semibold text-white text-sm">Tabela FIPE (BrasilAPI)</h2>
              <p className="text-xs text-zinc-400">
                Consulte valor médio e especificações pelo código FIPE (ex: 001004-9).
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setFipeRes([]);
                  const d = await postTool<{
                    items: Array<{
                      valor?: string;
                      marca?: string;
                      modelo?: string;
                      anoModelo?: number;
                      combustivel?: string;
                    }>;
                  }>('fipe', fipeInput);
                  if (d) setFipeRes(d.items);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={fipeInput}
                  onChange={(e) => setFipeInput(e.target.value)}
                  placeholder="Ex: 001004-9"
                  className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-mono text-white"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white"
                >
                  Consultar
                </button>
              </form>
              {fipeRes.length > 0 && (
                <div className="space-y-1.5 text-xs max-h-56 overflow-y-auto">
                  {fipeRes.slice(0, 5).map((f, i) => (
                    <div key={i} className="rounded-lg border border-zinc-800 bg-zinc-950 p-2.5">
                      <p className="font-semibold text-white">
                        {f.marca} {f.modelo} ({f.anoModelo})
                      </p>
                      <p className="text-emerald-400 font-mono">{f.valor}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Detector de Hash */}
            <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-3">
              <h2 className="font-semibold text-white text-sm">Detector de Tipo de Hash</h2>
              <p className="text-xs text-zinc-400">
                Identifica MD5, SHA-1, SHA-256, SHA-512, bcrypt, Argon2 e gera link no VirusTotal.
              </p>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const d = await postTool<{
                    hash: string;
                    length: number;
                    possibleTypes: string[];
                    virusTotalUrl: string | null;
                  }>('hash', hashInput);
                  if (d) setHashRes(d);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={hashInput}
                  onChange={(e) => setHashInput(e.target.value)}
                  placeholder="Cole o hash aqui..."
                  className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-mono text-white"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white"
                >
                  Detectar
                </button>
              </form>
              {hashRes && (
                <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-3 text-xs space-y-1">
                  <p className="text-zinc-400">Tamanho: {hashRes.length} chars</p>
                  <p className="text-emerald-300 font-semibold">
                    {hashRes.possibleTypes.join(' / ')}
                  </p>
                  {hashRes.virusTotalUrl && (
                    <a
                      href={hashRes.virusTotalUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-blue-400 hover:underline pt-1"
                    >
                      Verificar no VirusTotal <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 7: My IP */}
        {tab === 'myip' && (
          <section className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
            <GuideBox
              title="Diagnóstico de sessão"
              text="Confirme se a sua VPN ou proxy está ativa antes de iniciar uma investigação sensível."
            />
            {myIp ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                  <p className="text-[11px] text-zinc-500 uppercase">IP Público</p>
                  <p className="mt-1 font-mono text-xl text-blue-400">{myIp.publicIp}</p>
                </div>
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                  <p className="text-[11px] text-zinc-500 uppercase">Sistema & Navegador</p>
                  <p className="mt-1 text-sm text-white font-semibold">
                    {myIp.userAgent.os} • {myIp.userAgent.browser} ({myIp.userAgent.device})
                  </p>
                </div>
                <div className="sm:col-span-2 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
                  <p className="text-[11px] text-zinc-500 uppercase">User-Agent Completo</p>
                  <p className="mt-1 font-mono text-xs text-zinc-300 break-all">
                    {myIp.userAgent.raw}
                  </p>
                </div>
              </div>
            ) : (
              <p className="mt-4 text-xs text-zinc-500">Carregando diagnóstico...</p>
            )}
          </section>
        )}
      </main>
      <AdSlot slotId={process.env.NEXT_PUBLIC_ADSENSE_SLOT_DOCS || process.env.NEXT_PUBLIC_ADSENSE_SLOT_HOME} />
    </div>
  );
}
