'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Globe,
  Info,
  Link2,
  Loader2,
  Mail,
  Network,
  Router,
  Server,
  ShieldCheck,
  Terminal,
  XCircle,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { upsertBoard } from '@/lib/boardsStore';
import { EntityType, InvestigateResponse, InvestigationBoard } from '@/lib/types';
import { useAuth } from '@/lib/useAuth';

type ToolTab = 'unshorten' | 'ip' | 'dns' | 'ua-headers' | 'email-headers' | 'mac' | 'myip';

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
    { id: 'unshorten', label: 'Expansor de URL', icon: Link2 },
    { id: 'ip', label: 'IP & ASN', icon: Network },
    { id: 'dns', label: 'Consulta DNS', icon: Server },
    { id: 'ua-headers', label: 'Headers & UA', icon: Terminal },
    { id: 'email-headers', label: 'Cabeçalhos E-mail', icon: Mail },
    { id: 'mac', label: 'Fabricante MAC', icon: Router },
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
    </div>
  );
}
