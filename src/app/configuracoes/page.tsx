'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  ExternalLink,
  KeyRound,
  ShieldAlert,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { loadUserApiKeys, saveUserApiKeys } from '@/lib/apiKeysStore';
import { UserApiKeys } from '@/lib/types';
import { useAuth } from '@/lib/useAuth';

export default function ConfiguracoesPage() {
  const { user, loading } = useAuth({ requireAuth: true });
  const [keys, setKeys] = useState<UserApiKeys>({});
  const [saveOnServer, setSaveOnServer] = useState(true);
  const [storageMode, setStorageMode] = useState<'upstash' | 'encrypted-cookie' | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!user?.userId) return;
    const local = loadUserApiKeys(user.userId);
    setKeys(local);

    fetch('/api/user/keys')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { keys?: UserApiKeys; storageMode?: 'upstash' | 'encrypted-cookie' } | null) => {
        if (data?.storageMode) setStorageMode(data.storageMode);
        if (data?.keys && Object.values(data.keys).some(Boolean)) {
          setKeys(data.keys);
          saveUserApiKeys(user.userId, data.keys);
        }
      })
      .catch(() => {});
  }, [user?.userId]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!user?.userId) return;
    saveUserApiKeys(user.userId, keys);

    if (saveOnServer) {
      try {
        const res = await fetch('/api/user/keys', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ keys }),
        });
        if (res.ok) {
          const data = (await res.json()) as { storageMode?: 'upstash' | 'encrypted-cookie' };
          if (data.storageMode) setStorageMode(data.storageMode);
        }
      } catch {
        // Fallback kept in localStorage
      }
    }

    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  }

  if (loading || !user) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-400 flex items-center justify-center text-xs font-mono">
        Carregando configurações...
      </div>
    );
  }

  const fields: Array<{
    key: keyof UserApiKeys;
    label: string;
    cost: string;
    url: string;
    urlLabel: string;
    steps: string[];
    placeholder: string;
  }> = [
    {
      key: 'transparenciaKey',
      label: 'Portal da Transparência (CEIS / CNEP / Contratos)',
      cost: 'Gratuita',
      url: 'https://portaldatransparencia.gov.br/api-de-dados/cadastrar-email',
      urlLabel: 'Cadastrar e-mail no Portal da Transparência',
      steps: [
        'Acesse o link acima, informe seu e-mail e confirme o cadastro.',
        'Copie a chave (chave-api-dados) recebida por e-mail e cole abaixo.',
      ],
      placeholder: 'chave-api-dados',
    },
    {
      key: 'datajudKey',
      label: 'DataJud / CNJ (Processos Públicos)',
      cost: 'Gratuita (Chave Pública Oficial)',
      url: 'https://datajud-wiki.cnj.jus.br/api-publica/acesso/',
      urlLabel: 'Abrir Wiki oficial do DataJud CNJ',
      steps: [
        'Acesse a página oficial do DataJud acima.',
        'Copie apenas o token listado após "APIKey " (sem a palavra APIKey) e cole abaixo.',
      ],
      placeholder: 'Token DataJud (sem o prefixo APIKey)',
    },
    {
      key: 'virustotalKey',
      label: 'VirusTotal (Reputação de Domínios e IPs)',
      cost: 'Plano Gratuito',
      url: 'https://www.virustotal.com/gui/join-us',
      urlLabel: 'Criar conta gratuita no VirusTotal',
      steps: [
        'Crie sua conta ou faça login no VirusTotal.',
        'Clique no seu avatar (canto superior direito) → "API Key" e copie a chave.',
      ],
      placeholder: 'x-apikey',
    },
    {
      key: 'shodanKey',
      label: 'Shodan (Portas e Serviços de IPs)',
      cost: 'Plano Gratuito',
      url: 'https://account.shodan.io/',
      urlLabel: 'Acessar conta Shodan',
      steps: [
        'Crie sua conta gratuita ou faça login no Shodan.',
        'Copie a "API Key" exibida no topo do painel da conta e cole abaixo.',
      ],
      placeholder: 'shodan-key',
    },
    {
      key: 'serpApiKey',
      label: 'SerpApi (Busca Web Real e Google Lens)',
      cost: 'Plano Gratuito',
      url: 'https://serpapi.com/manage-api-key',
      urlLabel: 'Abrir painel oficial da SerpApi',
      steps: [
        'Crie a conta gratuita ou faça login na SerpApi.',
        'No painel, abra "Manage API key", copie sua chave e cole abaixo.',
      ],
      placeholder: 'serpapi-key',
    },
    {
      key: 'googleSearchKey',
      label: 'Google Custom Search — API Key (Busca Web)',
      cost: 'Cota Gratuita (clientes existentes)',
      url: 'https://developers.google.com/custom-search/v1/introduction',
      urlLabel: 'Abrir documentação oficial do Google',
      steps: [
        'Siga a documentação oficial para criar/configurar o Programmable Search Engine e obter a API key.',
        'Cole somente a API key abaixo; o Search Engine ID (cx) vai no campo seguinte.',
        'Atenção: o Google informa que a Custom Search JSON API não está disponível para novos clientes e será descontinuada em 01/01/2027; se sua conta não tiver acesso, use a SerpApi.',
      ],
      placeholder: 'google-api-key',
    },
    {
      key: 'googleSearchCx',
      label: 'Google Custom Search — Search Engine ID (cx)',
      cost: 'Cota Gratuita (clientes existentes)',
      url: 'https://developers.google.com/custom-search/v1/introduction',
      urlLabel: 'Ver onde encontrar o cx na documentação oficial',
      steps: [
        'No Programmable Search Engine, abra Overview → Basic.',
        'Copie o Search Engine ID (parâmetro cx) e cole abaixo. Ele só funciona junto da API key acima.',
      ],
      placeholder: 'cx (Search Engine ID)',
    },
    {
      key: 'abuseIpdbKey',
      label: 'AbuseIPDB (Reputação e Abuso de IP)',
      cost: 'Plano Gratuito',
      url: 'https://www.abuseipdb.com/register',
      urlLabel: 'Criar conta gratuita no AbuseIPDB',
      steps: [
        'Registre a conta gratuita e confirme o e-mail.',
        'Nas configurações da conta/API, crie uma API key v2 e cole abaixo.',
      ],
      placeholder: 'abuseipdb-key',
    },
    {
      key: 'abuseChKey',
      label: 'Abuse.ch URLhaus — Auth-Key (Malware/Phishing)',
      cost: 'Gratuita (Opcional)',
      url: 'https://urlhaus-api.abuse.ch/',
      urlLabel: 'Abrir documentação oficial da URLhaus API',
      steps: [
        'Na documentação oficial, use o link do abuse.ch Authentication Portal para obter sua Auth-Key gratuita.',
        'Cole a Auth-Key abaixo; ela é enviada somente pelo servidor no cabeçalho Auth-Key.',
      ],
      placeholder: 'Auth-Key',
    },
    {
      key: 'intelbaseKey',
      label: 'Lookup de e-mail/username (chave própria — plano pago)',
      cost: 'Paga (Plano Max+)',
      url: '/premium/tools',
      urlLabel: 'Ver ferramentas Premium',
      steps: [
        'Obtenha sua API key no painel do provedor (plano pago compatível).',
        'Atenção: o provedor exige IP Whitelisting nas configurações da conta.',
      ],
      placeholder: 'in_...',
    },
    {
      key: 'hibpKey',
      label: 'Have I Been Pwned (Vazamentos por E-mail — sem senhas)',
      cost: 'Paga (Opcional — XposedOrNot já roda grátis)',
      url: 'https://haveibeenpwned.com/API/Key',
      urlLabel: 'Obter chave no Have I Been Pwned',
      steps: [
        'Acesse a página oficial do HIBP e gere sua hibp-api-key.',
        'Cole abaixo para ativar a checagem adicional no HIBP.',
      ],
      placeholder: 'hibp-api-key',
    },
  ];

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <Link
          href="/boards"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white mb-6"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Voltar para Meus Quadros
        </Link>

        <div className="flex items-center gap-3">
          <KeyRound className="h-6 w-6 text-blue-400" />
          <h1 className="font-display text-2xl sm:text-3xl text-white">
            CONFIGURAÇÕES DE API (FASE 2)
          </h1>
        </div>
        <p className="mt-2 text-sm text-zinc-400">
          Siga as orientações abaixo para obter cada chave e ativar as integrações avançadas no seu ambiente.
        </p>

        {/* Cloud / Server Sync Status Card */}
        <div className="mt-6 rounded-2xl border border-blue-500/30 bg-blue-500/5 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-blue-300">
              <Cloud className="h-4 w-4" />
              {storageMode === 'upstash'
                ? 'Sincronização em Nuvem ATIVA (Acesso em qualquer computador)'
                : 'Armazenamento no Servidor (Cookie HttpOnly AES-256)'}
            </span>
            <span className="rounded-full bg-zinc-900 border border-zinc-700 px-2.5 py-0.5 text-[10px] font-mono text-zinc-300">
              {storageMode === 'upstash' ? 'CLOUD DB' : 'COOKIE CRIPTOGRAFADO'}
            </span>
          </div>

          {storageMode !== 'upstash' && (
            <p className="text-xs text-zinc-300 leading-relaxed">
              As chaves já são gravadas criptografadas no servidor para este navegador. Para acessar suas chaves automaticamente de <strong>qualquer computador</strong>, adicione um banco gratuito <strong>Upstash Redis</strong> no painel da Vercel (<em>Storage → Create Database → Upstash Redis</em>) e reimplante — o Hunter detecta as variáveis <code>KV_REST_API_URL</code> / <code>UPSTASH_REDIS_REST_URL</code> automaticamente.
            </p>
          )}
        </div>

        <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 flex gap-3 text-xs text-zinc-300">
          <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            Todas as buscas da Fase 1 (RDAP, DNS, crt.sh, urlscan, Wayback, Photon Crawler, BrasilAPI, ViaCEP, Querido Diário, WhatsMyName, Cripto BTC/ETH, ip-api, Gravatar, XposedOrNot, MTE Cadastro de Empregadores, CVM Dados Abertos, OpenPhish, OpenPGP, Câmara/Senado Dados Abertos e Team Cymru ASN) funcionam sem nenhuma chave. A Abuse.ch URLhaus é opcional e usa a Auth-Key gratuita abaixo.
          </span>
        </div>

        <form onSubmit={handleSave} className="mt-6 space-y-4">
          {fields.map((f) => (
            <div
              key={f.key}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-sm font-semibold text-white">{f.label}</label>
                <span className="rounded-full border border-zinc-700 bg-zinc-950 px-2.5 py-0.5 text-[10px] font-mono text-zinc-300">
                  {f.cost}
                </span>
              </div>

              <ol className="list-decimal list-inside space-y-1 text-xs text-zinc-400">
                {f.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>

              <a
                href={f.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-400 hover:text-blue-300 hover:underline"
              >
                {f.urlLabel} <ExternalLink className="h-3 w-3" />
              </a>

              <input
                type="password"
                value={String(keys[f.key] ?? '')}
                onChange={(e) =>
                  setKeys((prev) => ({ ...prev, [f.key]: e.target.value }))
                }
                placeholder={f.placeholder}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
              />
            </div>
          ))}

          <label className="flex items-center gap-2.5 rounded-xl border border-zinc-800 bg-zinc-900/40 p-3.5 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              checked={saveOnServer}
              onChange={(e) => setSaveOnServer(e.target.checked)}
              className="accent-blue-500 h-4 w-4"
            />
            <span>
              <strong>Gravar no servidor</strong> (criptografia AES-256-GCM vinculada à conta <code>{user.email}</code>) para uso direto nas APIs e sincronização em nuvem quando ativa.
            </span>
          </label>

          <div className="flex items-center justify-end gap-3 pt-2">
            {saved && (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                <CheckCircle2 className="h-4 w-4" /> Configurações salvas!
              </span>
            )}
            <button
              type="submit"
              className="rounded-full bg-blue-600 px-6 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 transition"
            >
              Salvar Configurações
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
