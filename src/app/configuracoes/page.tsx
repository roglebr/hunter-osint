'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, KeyRound, ShieldAlert } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { loadUserApiKeys, saveUserApiKeys } from '@/lib/apiKeysStore';
import { UserApiKeys } from '@/lib/types';
import { useAuth } from '@/lib/useAuth';

export default function ConfiguracoesPage() {
  const { user, loading } = useAuth({ requireAuth: true });
  const [keys, setKeys] = useState<UserApiKeys>({});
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
    hint: string;
    placeholder: string;
  }> = [
    {
      key: 'transparenciaKey',
      label: 'Portal da Transparência (CEIS / CNEP / Contratos)',
      hint: 'Solicite gratuitamente em portaldatransparencia.gov.br/api-de-dados',
      placeholder: 'chave-api-dados',
    },
    {
      key: 'datajudKey',
      label: 'DataJud / CNJ (Processos Públicos)',
      hint: 'Chave pública oficial documentada no Wiki do DataJud CNJ',
      placeholder: 'APIKey ...',
    },
    {
      key: 'hibpKey',
      label: 'Have I Been Pwned (Vazamentos por E-mail — sem senhas)',
      hint: 'Obtenha em haveibeenpwned.com/API/Key',
      placeholder: 'hibp-api-key',
    },
    {
      key: 'virustotalKey',
      label: 'VirusTotal (Reputação de Domínios/IPs)',
      hint: 'Chave gratuita em virustotal.com',
      placeholder: 'x-apikey',
    },
    {
      key: 'serpApiKey',
      label: 'SerpApi (Busca web real no quadro — CPF, telefone, nome, empresa)',
      hint: 'Plano gratuito em serpapi.com (crie a conta e copie a API key do painel)',
      placeholder: 'serpapi-key',
    },
    {
      key: 'googleSearchKey',
      label: 'Google Custom Search — API Key (alternativa grátis à SerpApi)',
      hint: '100 consultas/dia grátis: console.cloud.google.com → ative Custom Search API → Credenciais',
      placeholder: 'AIza...',
    },
    {
      key: 'googleSearchCx',
      label: 'Google Custom Search — CX (ID do mecanismo de busca)',
      hint: 'Crie em programmablesearchengine.google.com (buscar em toda a web) e copie o Search engine ID',
      placeholder: 'cx / search engine id',
    },
    {
      key: 'abuseIpdbKey',
      label: 'AbuseIPDB (Reputação de IP — score de abuso)',
      hint: 'Chave gratuita em abuseipdb.com → Account → API (plano free)',
      placeholder: 'abuseipdb-key',
    },
    {
      key: 'shodanKey',
      label: 'Shodan (Portas e Serviços de IPs)',
      hint: 'Chave em account.shodan.io',
      placeholder: 'shodan-key',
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
          Suas chaves são criptografadas (AES-256-GCM) no servidor e nunca são gravadas no código-fonte.
          {storageMode === 'upstash'
            ? ' Modo ativo: Nuvem Upstash Redis (sincronizado entre dispositivos).'
            : ' Modo ativo: Cookie HttpOnly criptografado (para sincronizar entre dispositivos diferentes, adicione UPSTASH_REDIS_REST_URL e UPSTASH_REDIS_REST_TOKEN na Vercel).'}
        </p>

        <div className="mt-6 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 flex gap-3 text-xs text-zinc-300">
          <ShieldAlert className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
          <span>
            As buscas gratuitas (RDAP, DNS DoH, crt.sh, urlscan, Wayback CDX, BrasilAPI, ViaCEP, Querido Diário, WhatsMyName, ip-api, Gravatar e XposedOrNot) funcionam sem nenhuma chave.
          </span>
        </div>

        <form onSubmit={handleSave} className="mt-6 space-y-4">
          {fields.map((f) => (
            <div
              key={f.key}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4"
            >
              <label className="block text-sm font-semibold text-white">
                {f.label}
              </label>
              <p className="text-xs text-zinc-400 mt-0.5 mb-2.5">{f.hint}</p>
              <input
                type="password"
                value={String(keys[f.key] ?? '')}
                onChange={(e) =>
                  setKeys((prev) => ({ ...prev, [f.key]: e.target.value }))
                }
                placeholder={f.placeholder}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2 text-xs font-mono text-white placeholder:text-zinc-600 focus:border-blue-500 focus:outline-none"
              />
            </div>
          ))}

          <div className="flex items-center justify-end gap-3 pt-2">
            {saved && (
              <span className="inline-flex items-center gap-1 text-xs text-emerald-400">
                <CheckCircle2 className="h-4 w-4" /> Chaves salvas no seu ambiente!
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
