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
import { UserApiKeys } from '@/lib/types';

type Masked = Partial<Record<keyof UserApiKeys, { configured: boolean; masked: string | null }>>;

export function ConfiguracoesClient({ adminEmail }: { adminEmail: string }) {
  const [drafts, setDrafts] = useState<UserApiKeys>({});
  const [masked, setMasked] = useState<Masked>({});
  const [clearFields, setClearFields] = useState<Set<keyof UserApiKeys>>(new Set());
  const [storageMode, setStorageMode] = useState<'upstash' | 'encrypted-cookie' | 'env' | null>(null);
  const [globallyAvailable, setGloballyAvailable] = useState<boolean | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/user/keys', { cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw new Error('forbidden');
        return r.json();
      })
      .then((data: { keys?: Masked; storageMode?: 'upstash' | 'encrypted-cookie' | 'env'; globallyAvailable?: boolean }) => {
        setMasked(data.keys ?? {});
        setStorageMode(data.storageMode ?? null);
        setGloballyAvailable(data.globallyAvailable ?? null);
      })
      .catch(() => setError('Não foi possível carregar as configurações do administrador.'));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const keys: Partial<Record<keyof UserApiKeys, string | null>> = {};
    for (const [field, value] of Object.entries(drafts)) {
      if (typeof value === 'string' && value.trim()) {
        keys[field as keyof UserApiKeys] = value.trim();
      }
    }
    for (const field of clearFields) keys[field] = null;
    try {
      const res = await fetch('/api/user/keys', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keys }),
      });
      if (!res.ok) throw new Error('save_failed');
      const data = (await res.json()) as { keys?: Masked; storageMode?: 'upstash' | 'encrypted-cookie' | 'env'; globallyAvailable?: boolean };
      setMasked(data.keys ?? {});
      setStorageMode(data.storageMode ?? null);
      setGloballyAvailable(data.globallyAvailable ?? null);
      setDrafts({});
      setClearFields(new Set());
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch {
      setError('Erro ao salvar. Nenhuma chave foi exibida ou enviada para outro usuário.');
    }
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
      label: 'Lookup de e-mail/username (chave do administrador — plano pago)',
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
            CONFIGURAÇÕES DE API — ADMINISTRADOR
          </h1>
        </div>
        <p className="mt-2 text-sm text-zinc-400">
          Somente o administrador visualiza (mascarado) e altera estas chaves. Elas são resolvidas no servidor e usadas nas investigações de todos os usuários, sem nunca serem enviadas ao navegador deles.
        </p>

        {/* Cloud / Server Sync Status Card */}
        <div className="mt-6 rounded-2xl border border-blue-500/30 bg-blue-500/5 p-4 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-blue-300">
              <Cloud className="h-4 w-4" />
              {globallyAvailable
                ? 'Chaves globais ativas para todos os usuários (servidor)'
                : 'Atenção: fallback local do administrador — ainda não global'}
            </span>
            <span className="rounded-full bg-zinc-900 border border-zinc-700 px-2.5 py-0.5 text-[10px] font-mono text-zinc-300">
              {storageMode === 'upstash' ? 'UPSTASH GLOBAL' : storageMode === 'env' ? 'ENV SERVIDOR' : 'COOKIE ADMIN'}
            </span>
          </div>

          {globallyAvailable === false && (
            <p className="text-xs text-zinc-300 leading-relaxed">
              Sem Upstash Redis, o cookie criptografado existe só neste navegador do administrador e <strong>não</strong> atende os outros usuários. Para disponibilidade global, adicione <strong>Upstash Redis</strong> na Vercel (<em>Storage → Create Database → Upstash Redis</em>) e reimplante; o Hunter passa a ler o registro global automaticamente.
            </p>
          )}
          <p className="text-xs text-zinc-300 leading-relaxed">
            <strong>Custo e rate limit:</strong> como as chaves são compartilhadas, o consumo e os limites de todos os usuários caem na conta do administrador. Monitore a cota de cada provedor, prefira planos gratuitos e rotacione a chave se houver abuso. O cache de investigações reduz chamadas repetidas.
          </p>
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

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className={masked[f.key]?.configured ? 'text-emerald-400' : 'text-zinc-500'}>
                  {clearFields.has(f.key)
                    ? 'Será removida ao salvar'
                    : masked[f.key]?.configured
                      ? `Configurada: ${masked[f.key]?.masked} — deixe em branco para manter`
                      : 'Não configurada'}
                </span>
                {masked[f.key]?.configured && (
                  <button
                    type="button"
                    onClick={() =>
                      setClearFields((prev) => {
                        const next = new Set(prev);
                        if (next.has(f.key)) next.delete(f.key);
                        else next.add(f.key);
                        return next;
                      })
                    }
                    className="text-red-300 hover:text-red-200 underline"
                  >
                    {clearFields.has(f.key) ? 'Cancelar remoção' : 'Remover chave'}
                  </button>
                )}
              </div>
              <input
                type="password"
                autoComplete="off"
                value={String(drafts[f.key] ?? '')}
                onChange={(e) =>
                  setDrafts((prev) => ({ ...prev, [f.key]: e.target.value }))
                }
                placeholder={masked[f.key]?.configured ? 'Nova chave (opcional)' : f.placeholder}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-xs font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
              />
            </div>
          ))}

          <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3.5 text-xs text-zinc-300">
            Salvamento sempre no servidor, vinculado ao administrador <code>{adminEmail}</code>. Campos em branco mantêm a chave atual; a remoção só acontece pelo botão “Remover chave”.
          </div>
          {error && <p className="text-xs text-red-300">{error}</p>}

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
