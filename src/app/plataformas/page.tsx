'use client';

import Link from 'next/link';
import { ArrowRight, Globe, Layers } from 'lucide-react';
import { AdSlot } from '@/components/AdSense';
import { Navbar } from '@/components/Navbar';

const PLATFORMS = [
  { name: 'GitHub', family: 'Dev & Tech', fields: ['Avatar', 'Bio', 'Nome', 'E-mail (Perfil + Commits)', 'Site', 'Repositórios'] },
  { name: 'GitLab', family: 'Dev & Tech', fields: ['Avatar', 'Bio', 'Nome', 'Perfil'] },
  { name: 'Dev.to', family: 'Dev & Tech', fields: ['Avatar', 'Bio', 'Nome', 'Links'] },
  { name: 'HackerNews', family: 'Dev & Tech', fields: ['Karma', 'Bio', 'ID'] },
  { name: 'npm Registry', family: 'Dev & Tech', fields: ['Pacotes', 'E-mail Maintainer'] },
  { name: 'Bluesky', family: 'Social', fields: ['Avatar', 'Bio', 'Display Name', 'Seguidores', 'Menções'] },
  { name: 'Reddit', family: 'Social', fields: ['Karma', 'Histórico Público'] },
  { name: 'Keybase', family: 'Social', fields: ['Provas Verificadas', 'Nome', 'Localização'] },
  { name: 'Instagram (Pivôs)', family: 'Social', fields: ['Google Dork', 'Histórico Wayback Machine'] },
  { name: 'Telegram', family: 'Social', fields: ['Presença t.me/@usuario'] },
  { name: 'Medium / Behance / Dribbble', family: 'Criadores', fields: ['Presença de Perfil', 'Portfólio'] },
  { name: 'Chess.com / Lichess / Steam', family: 'Games', fields: ['Presença de Perfil Público'] },
  { name: 'WhatsMyName (500+ sites)', family: 'Cauda Longa', fields: ['Status HTTP', 'Match de String'] },
];

export default function PlataformasPage() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
        <div className="flex items-center gap-2 text-xs text-blue-400 font-semibold">
          <Layers className="h-4 w-4" /> CATÁLOGO DE PLATAFORMAS
        </div>
        <h1 className="font-display text-2xl sm:text-3xl text-white mt-1">
          PLATAFORMAS SUPORTADAS (OSINT)
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          Veja quais campos públicos cada plataforma expõe no HUNTER e teste imediatamente no Scanner ao Vivo.
        </p>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PLATFORMS.map((p) => (
            <div
              key={p.name}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-white flex items-center gap-2">
                    <Globe className="h-4 w-4 text-blue-400" />
                    {p.name}
                  </h2>
                  <span className="rounded-full bg-zinc-800 px-2.5 py-0.5 text-[10px] font-mono text-zinc-300">
                    {p.family}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {p.fields.map((f) => (
                    <span
                      key={f}
                      className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-300"
                    >
                      {f}
                    </span>
                  ))}
                </div>
              </div>

              <Link
                href="/tools?tab=scanner"
                className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-blue-400 hover:text-blue-300"
              >
                Testar no Scanner ao Vivo <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ))}
        </div>
      </main>
      <AdSlot slotId={process.env.NEXT_PUBLIC_ADSENSE_SLOT_DOCS || process.env.NEXT_PUBLIC_ADSENSE_SLOT_HOME} />
    </div>
  );
}
