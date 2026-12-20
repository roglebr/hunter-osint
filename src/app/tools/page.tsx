'use client';

import { AdSlot } from '@/components/AdSense';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  Cpu,
  Globe,
  Link2,
  Loader2,
  Network,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { upsertBoard } from '@/lib/boardsStore';
import { EntityType, InvestigateResponse, InvestigationBoard } from '@/lib/types';
import { useAuth } from '@/lib/useAuth';

type ToolTab = 'unshorten' | 'ip' | 'ua-headers' | 'myip';

interface UnshortenResult {
  initialUrl: string;
  finalUrl: string;
  finalDomain: string;
  hops: Array<{ step: number; url: string; status: number; location?: string }>;
}

interface HeadersResult {
  url: string;
  status: number;
  headers: Record<string, string>;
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

  // URL Unshortener
  const [urlInput, setUrlInput] = useState('');
  const [unshortenRes, setUnshortenRes] = useState<UnshortenResult | null>(null);

  // IP & ASN Lookup
  const [ipInput, setIpInput] = useState('');
  const [ipRes, setIpRes] = useState<InvestigateResponse | null>(null);

  // UA & Headers
  const [uaInput, setUaInput] = useState('');
  const [uaRes, setUaRes] = useState<UaParsed | null>(null);
  const [headerUrlInput, setHeaderUrlInput] = useState('');
  const [headersRes, setHeadersRes] = useState<HeadersResult | null>(null);

  // My IP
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
          },
        },
      ],
      edges: [],
    };
    upsertBoard(board, user.userId);
    router.push(`/boards/${id}`);
  }

  if (authLoading || !user) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-400 flex items-center justify-center text-xs font-mono">
        Verificando sessão...
      </div>
    );
  }

  async function handleUnshorten(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setUnshortenRes(null);
    try {
      const res = await fetch('/api/network-tools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unshorten', value: urlInput }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || 'Falha ao expandir URL.');
      else setUnshortenRes(data);
    } catch {
      setError('Erro de conexão ao verificar URL.');
    } finally {
      setLoading(false);
    }
  }

  async function handleIpLookup(e: React.FormEvent) {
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
  }

  async function handleUaParse(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch('/api/network-tools', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'user-agent', value: uaInput }),
    });
    const data = await res.json();
    if (res.ok) setUaRes(data.parsed);
  }

  async function handleHeadersCheck(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setHeadersRes(null);
    try {
      const res = await fetch('/api/network-tools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'headers', value: headerUrlInput }),
      });
      const data = await res.json();
      if (!res.ok) setError(data.error || 'Falha ao inspecionar cabeçalhos.');
      else setHeadersRes(data);
    } catch {
      setError('Erro ao inspecionar URL.');
    } finally {
      setLoading(false);
    }
  }

  const tabs: Array<{ id: ToolTab; label: string; icon: typeof Link2 }> = [
    { id: 'unshorten', label: 'Expansor de URL', icon: Link2 },
    { id: 'ip', label: 'Analisador IP & ASN', icon: Network },
    { id: 'ua-headers', label: 'User-Agent & Headers', icon: Terminal },
    { id: 'myip', label: 'Meu IP', icon: Activity },
  ];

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
            Inspecione links encurtados antes de clicar, analise IPs/ASN, decodifique User-Agents e cabeçalhos HTTP.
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
                className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition ${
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

        {/* TAB 1: URL Unshortener */}
        {tab === 'unshorten' && (
          <section className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
            <h2 className="font-semibold text-white">
              Verificador de URL / Expansor de Redirecionamentos (Anti-Phishing)
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              O servidor segue os redirecionamentos (`301`/`302`) com segurança para revelar o destino final sem expor seu navegador.
            </p>

            <form onSubmit={handleUnshorten} className="mt-4 flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="Ex: bit.ly/3xYz... ou https://exemplo.com"
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-sm font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
              />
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
                  <p className="text-xs font-semibold text-zinc-400">
                    Cadeia de Redirecionamentos ({unshortenRes.hops.length} salto(s)):
                  </p>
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

        {/* TAB 2: IP & ASN */}
        {tab === 'ip' && (
          <section className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
            <h2 className="font-semibold text-white">Analisador Completo de IP, ASN & Rede</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Consulta país, região, cidade, fuso horário, coordenadas aproximadas, ISP e ASN.
            </p>

            <form onSubmit={handleIpLookup} className="mt-4 flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={ipInput}
                onChange={(e) => setIpInput(e.target.value)}
                placeholder="Ex: 200.160.2.3 ou 8.8.8.8"
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-4 py-2.5 text-sm font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
              />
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
                        className="rounded-xl border border-zinc-800 bg-zinc-950/70 px-4 py-2.5 flex justify-between text-xs"
                      >
                        <span className="font-mono text-zinc-500">{k}</span>
                        <span className="font-mono text-white">{String(v)}</span>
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

        {/* TAB 3: User-Agent & HTTP Headers */}
        {tab === 'ua-headers' && (
          <div className="mt-6 grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
              <div className="flex items-center gap-2">
                <Cpu className="h-4 w-4 text-blue-400" />
                <h2 className="font-semibold text-white">Decodificador de User-Agent</h2>
              </div>
              <form onSubmit={handleUaParse} className="mt-4 space-y-3">
                <textarea
                  rows={3}
                  value={uaInput}
                  onChange={(e) => setUaInput(e.target.value)}
                  placeholder="Cole uma string User-Agent aqui..."
                  className="w-full rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  Decodificar
                </button>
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

            <section className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-emerald-400" />
                <h2 className="font-semibold text-white">Inspetor de Cabeçalhos HTTP</h2>
              </div>
              <form onSubmit={handleHeadersCheck} className="mt-4 flex gap-2">
                <input
                  type="text"
                  value={headerUrlInput}
                  onChange={(e) => setHeaderUrlInput(e.target.value)}
                  placeholder="https://registro.br"
                  className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
                >
                  Inspecionar
                </button>
              </form>

              {headersRes && (
                <div className="mt-4 max-h-64 overflow-y-auto space-y-1.5 rounded-xl border border-zinc-800 bg-zinc-950/70 p-3 text-[11px] font-mono">
                  <p className="text-emerald-400 font-semibold">HTTP {headersRes.status}</p>
                  {Object.entries(headersRes.headers).map(([k, v]) => (
                    <div key={k} className="border-b border-zinc-900 pb-1">
                      <span className="text-zinc-500">{k}:</span>{' '}
                      <span className="text-zinc-200 break-all">{v}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 4: My IP */}
        {tab === 'myip' && (
          <section className="mt-6 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-6">
            <h2 className="font-semibold text-white">Diagnóstico da Sua Sessão (Meu IP)</h2>
            <p className="mt-1 text-xs text-zinc-400">
              Exibe o IP público de saída e o User-Agent detectado na sua sessão atual.
            </p>

            {myIp ? (
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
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
        <AdSlot slotId={process.env.NEXT_PUBLIC_ADSENSE_SLOT_TOOLS} />
      </main>
    </div>
  );
}
