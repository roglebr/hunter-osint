'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AdSlot } from '@/components/AdSense';
import {
  ArrowRight,
  Building2,
  Globe,
  Mail,
  Phone,
  Search,
  ShieldAlert,
  Sparkles,
  User,
  UserCheck,
  AtSign,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';

const PT_WORDS = ['PESSOAS', 'CPFS', 'E-MAILS', 'SITES', 'TELEFONES', 'CNPJS'];
const EN_WORDS = ['PEOPLE', 'DOCS', 'E-MAILS', 'DOMAINS', 'PHONES', 'COMPANIES'];

export default function HomePage() {
  const [lang, setLang] = useState<'pt' | 'en'>('pt');
  const [wordIndex, setWordIndex] = useState(0);
  const [waitlistEmail, setWaitlistEmail] = useState('');
  const [waitlistSent, setWaitlistSent] = useState(false);

  const words = lang === 'pt' ? PT_WORDS : EN_WORDS;

  useEffect(() => {
    const timer = setInterval(() => {
      setWordIndex((prev) => (prev + 1) % words.length);
    }, 2200);
    return () => clearInterval(timer);
  }, [words.length]);

  const isPt = lang === 'pt';

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <Navbar lang={lang} onToggleLang={setLang} />

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-zinc-900 bg-grid-osint py-16 sm:py-24">
          <div className="pointer-events-none absolute -top-40 left-1/2 h-96 w-[44rem] -translate-x-1/2 rounded-full bg-blue-600/15 blur-3xl" />

          <div className="mx-auto grid max-w-7xl gap-12 px-4 sm:px-6 lg:grid-cols-2 lg:items-center">
            <div className="space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-medium text-blue-300">
                <Sparkles className="h-3.5 w-3.5" />
                {isPt
                  ? 'Plataforma OSINT & Grafo Investigativo em Tempo Real'
                  : 'Real-Time OSINT & Interactive Investigation Graph'}
              </div>

              <h1 className="font-display text-3xl sm:text-5xl leading-tight tracking-wide text-white">
                {isPt ? 'INVESTIGUE ' : 'INVESTIGATE '}
                <span className="text-blue-500 inline-block min-w-[180px]">
                  {words[wordIndex]}
                </span>
                <br />
                {isPt ? 'COM UM CLIQUE' : 'WITH ONE CLICK'}
              </h1>

              <p className="max-w-xl text-base sm:text-lg text-zinc-400 leading-relaxed">
                {isPt
                  ? 'Conecte os pontos e resolva casos em segundos com o mapa interativo do Hunter. Comece por um domínio, CNPJ, e-mail, telefone, IP, CEP, processo ou username e expanda conexões reais automaticamente.'
                  : "Connect the dots and solve cases in seconds with Hunter's interactive map. Start with a domain, email, phone, IP, ZIP, lawsuit, or username and expand real OSINT connections automatically."}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/boards"
                  className="inline-flex items-center gap-2 rounded-full bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-500 transition shadow-lg shadow-blue-600/25"
                >
                  {isPt ? 'CLIQUE PARA COMEÇAR' : 'CLICK TO GET STARTED'}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/docs"
                  className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/80 px-5 py-3 text-sm font-medium text-zinc-300 hover:border-zinc-700 hover:text-white transition"
                >
                  {isPt ? 'Ver Guias OSINT' : 'Read OSINT Guides'}
                </Link>
              </div>
            </div>

            {/* Interactive Graph Preview Card */}
            <div className="relative rounded-2xl border border-zinc-800 bg-zinc-900/70 p-6 shadow-2xl backdrop-blur">
              <div className="mb-4 flex items-center justify-between border-b border-zinc-800 pb-3">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-xs font-mono text-zinc-400">
                    BOARD // CASO-DEMO-01
                  </span>
                </div>
                <span className="rounded-full bg-blue-500/15 border border-blue-500/30 px-2.5 py-0.5 text-[11px] text-blue-300">
                  OSINT Live
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:gap-4">
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3">
                  <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
                    <Globe className="h-3.5 w-3.5" /> Site / Domínio
                  </div>
                  <p className="mt-1 font-mono text-sm text-white">registro.br</p>
                  <p className="text-[11px] text-zinc-400 mt-0.5">RDAP + DNS + SSL</p>
                </div>

                <div className="rounded-xl border border-indigo-500/40 bg-indigo-500/10 p-3">
                  <div className="flex items-center gap-2 text-xs text-indigo-400 font-medium">
                    <Building2 className="h-3.5 w-3.5" /> CNPJ Titular
                  </div>
                  <p className="mt-1 font-mono text-sm text-white">05.506.560/0001-36</p>
                  <p className="text-[11px] text-zinc-400 mt-0.5">BrasilAPI • QSA Sócios</p>
                </div>

                <div className="rounded-xl border border-blue-500/40 bg-blue-500/10 p-3">
                  <div className="flex items-center gap-2 text-xs text-blue-400 font-medium">
                    <Mail className="h-3.5 w-3.5" /> E-mail
                  </div>
                  <p className="mt-1 font-mono text-sm text-white truncate">contato@empresa.br</p>
                  <p className="text-[11px] text-zinc-400 mt-0.5">MX + Gravatar + Breaches</p>
                </div>

                <div className="rounded-xl border border-teal-500/40 bg-teal-500/10 p-3">
                  <div className="flex items-center gap-2 text-xs text-teal-400 font-medium">
                    <Phone className="h-3.5 w-3.5" /> Telefone
                  </div>
                  <p className="mt-1 font-mono text-sm text-white">+55 11 99999-9999</p>
                  <p className="text-[11px] text-zinc-400 mt-0.5">DDD + WhatsApp Pivot</p>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/80 px-4 py-3">
                <span className="text-xs text-zinc-400">
                  {isPt
                    ? 'Pronto para testar com dados reais?'
                    : 'Ready to test with real OSINT data?'}
                </span>
                <Link
                  href="/boards/demo-registro-br"
                  className="text-xs font-semibold text-blue-400 hover:text-blue-300 flex items-center gap-1"
                >
                  {isPt ? 'Abrir Quadro Demo' : 'Open Demo Board'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Starter Modules */}
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <h2 className="font-display text-2xl sm:text-3xl text-white">
              {isPt ? 'CHEGUE À RESPOSTA COM UM CLIQUE' : 'GET TO YOUR ANSWER WITH ONE CLICK'}
            </h2>
            <p className="mt-3 text-sm sm:text-base text-zinc-400">
              {isPt
                ? 'Escolha um identificador inicial no quadro e deixe o motor OSINT mapear conexões automaticamente.'
                : 'Pick a starter identifier on the board and let the OSINT engine map connections automatically.'}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Globe,
                title: isPt ? 'Sites e Domínios' : 'Sites & Domains',
                desc: isPt
                  ? 'RDAP Registro.br, DNS DoH, IPs, contatos e redes sociais expostas no HTML.'
                  : 'RDAP lookup, DoH DNS, IPs, and exposed contacts/social links.',
                color: 'text-emerald-400 border-emerald-500/30 bg-emerald-500/5',
              },
              {
                icon: Building2,
                title: 'CNPJ & Empresas',
                desc: isPt
                  ? 'Consulta real via BrasilAPI com razão social, endereço, telefone e quadro de sócios.'
                  : 'Real Receita Federal lookup via BrasilAPI with partners and contacts.',
                color: 'text-indigo-400 border-indigo-500/30 bg-indigo-500/5',
              },
              {
                icon: Mail,
                title: isPt ? 'E-mails & Vazamentos' : 'Emails & Breaches',
                desc: isPt
                  ? 'Validação MX, perfil Gravatar, domínio corporativo e checagem XposedOrNot.'
                  : 'MX validation, Gravatar profile, corporate domain, and breach check.',
                color: 'text-blue-400 border-blue-500/30 bg-blue-500/5',
              },
              {
                icon: AtSign,
                title: isPt ? 'Usernames & Perfis' : 'Usernames & Profiles',
                desc: isPt
                  ? 'Varredura em APIs públicas do GitHub, Reddit, Dev.to, GitLab e Linktree.'
                  : 'Scans GitHub, Reddit, Dev.to, GitLab, and Linktree public profiles.',
                color: 'text-pink-400 border-pink-500/30 bg-pink-500/5',
              },
            ].map((card) => (
              <div
                key={card.title}
                className={`rounded-2xl border p-5 transition hover:translate-y-[-2px] ${card.color}`}
              >
                <card.icon className="h-6 w-6 mb-3" />
                <h3 className="font-semibold text-white">{card.title}</h3>
                <p className="mt-2 text-xs sm:text-sm text-zinc-400 leading-relaxed">
                  {card.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Use Cases */}
        <section className="border-t border-zinc-900 bg-zinc-900/30 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <h2 className="font-display text-xl sm:text-2xl text-white text-center mb-10">
              {isPt ? 'CASOS DE USO' : 'USE CASES'}
            </h2>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {[
                {
                  icon: ShieldAlert,
                  title: isPt ? 'Investigar Golpes' : 'Investigate Scams',
                  text: isPt
                    ? 'Mapeie domínios falsos, e-mails de phishing e empresas envolvidas.'
                    : 'Map fraudulent domains, phishing emails, and linked companies.',
                },
                {
                  icon: UserCheck,
                  title: isPt ? 'Desmascarar Perfis Fakes' : 'Unmask Fake Profiles',
                  text: isPt
                    ? 'Cruze usernames e metadados EXIF de imagens para encontrar rastros.'
                    : 'Cross-reference usernames and image EXIF metadata.',
                },
                {
                  icon: Search,
                  title: isPt ? 'Due Diligence & Sócios' : 'Due Diligence',
                  text: isPt
                    ? 'Visualize sócios (QSA), telefones e domínios vinculados a um CNPJ.'
                    : 'Visualize corporate partners, phones, and domains from a CNPJ.',
                },
                {
                  icon: User,
                  title: isPt ? 'Perícia & Investigação' : 'Digital Forensics',
                  text: isPt
                    ? 'Organize evidências em um quadro visual exportável e persistente.'
                    : 'Organize evidence on a persistent visual graph board.',
                },
              ].map((u) => (
                <div
                  key={u.title}
                  className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-5"
                >
                  <u.icon className="h-5 w-5 text-blue-400 mb-3" />
                  <h3 className="font-semibold text-sm text-white">{u.title}</h3>
                  <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">{u.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* CTA */}
        <section id="cta" className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
          <h2 className="font-display text-2xl sm:text-3xl text-white">
            {isPt ? 'COMECE SUA INVESTIGAÇÃO AGORA' : 'START YOUR INVESTIGATION NOW'}
          </h2>
          <p className="mt-2 text-sm text-zinc-400">
            {isPt
              ? 'Acesse o painel imediatamente ou registre seu e-mail na lista.'
              : 'Open the workspace immediately or leave your email below.'}
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (waitlistEmail.trim()) setWaitlistSent(true);
            }}
            className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3"
          >
            <input
              type="email"
              value={waitlistEmail}
              onChange={(e) => setWaitlistEmail(e.target.value)}
              placeholder={isPt ? 'Seu melhor e-mail' : 'Your best email'}
              className="w-full sm:w-80 rounded-full border border-zinc-800 bg-zinc-900 px-5 py-3 text-sm text-white placeholder:text-zinc-500 focus:border-blue-500 focus:outline-none"
            />
            <button
              type="submit"
              className="w-full sm:w-auto rounded-full bg-blue-600 px-7 py-3 text-sm font-semibold text-white hover:bg-blue-500 transition"
            >
              {waitlistSent ? (isPt ? 'Registrado ✓' : 'Saved ✓') : isPt ? 'ENVIAR' : 'SEND'}
            </button>
          </form>
        </section>
      </main>

      <AdSlot slotId={process.env.NEXT_PUBLIC_ADSENSE_SLOT_HOME} />

      <footer className="border-t border-zinc-900 py-8 text-center text-xs text-zinc-500 space-y-2">
        <p>HUNTER • OSINT Visual Workspace (Next.js + React Flow + BrasilAPI + RDAP)</p>
        <div className="flex items-center justify-center gap-4">
          <Link href="/termos" className="hover:text-zinc-300 underline">
            {isPt ? 'Termos de Uso' : 'Terms of Use'}
          </Link>
          <Link href="/privacidade" className="hover:text-zinc-300 underline">
            {isPt ? 'Privacidade & LGPD' : 'Privacy & LGPD'}
          </Link>
          <Link href="/docs" className="hover:text-zinc-300 underline">
            {isPt ? 'Documentação' : 'Docs'}
          </Link>
          <Link href="/dorks" className="hover:text-zinc-300 underline">
            {isPt ? 'Gerador de Dorks' : 'Dork Generator'}
          </Link>
        </div>
      </footer>
    </div>
  );
}
