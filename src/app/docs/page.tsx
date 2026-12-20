'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpen, CheckCircle2, KeyRound, ShieldAlert } from 'lucide-react';
import { Navbar } from '@/components/Navbar';

const GUIDES = [
  {
    titlePt:
      'Sites & Domínios (RDAP + DNS + crt.sh + urlscan + Wayback + Photon Crawler + Abuse.ch)',
    titleEn:
      'Websites & Domains (RDAP + DNS + crt.sh + urlscan + Wayback + Photon Crawler + Abuse.ch)',
    statusPt: 'Fase 1 — Sem chave',
    statusEn: 'Phase 1 — No key',
    descPt:
      'Consulta RDAP (Registro.br/RDAP.org), DNS completo (A, AAAA, CNAME, MX, NS, TXT/SPF, _dmarc), crt.sh, urlscan.io, Wayback CDX, Abuse.ch URLhaus e Photon Crawler (rotas internas, sitemap.xml, scripts .js, PDFs/CSVs expostos, domínios externos, tecnologias, Tracker IDs GA/GTM, robots.txt e security.txt). Suporta VirusTotal na Fase 2.',
    descEn:
      'Queries RDAP, full DNS, crt.sh, urlscan.io, Wayback CDX, Abuse.ch URLhaus, and Photon Crawler (internal routes, sitemap.xml, .js scripts, exposed docs, outbound domains, tech stack, GA/GTM tracker IDs, robots.txt, and security.txt). Supports VirusTotal in Phase 2.',
  },
  {
    titlePt: 'IP & Rede (ip-api.com + Reverse DNS PTR + RIPEstat BGP + Abuse.ch + Shodan)',
    titleEn: 'IP & Network (ip-api.com + Reverse DNS PTR + RIPEstat BGP + Abuse.ch + Shodan)',
    statusPt: 'Fase 1 + Fase 2 (Shodan)',
    statusEn: 'Phase 1 + Phase 2 (Shodan)',
    descPt:
      'Retorna país, cidade, ASN, provedor e coordenadas (ip-api.com), Reverse DNS (PTR), prefixo BGP via RIPEstat e checagem de ameaças no Abuse.ch URLhaus. Com chave Shodan, lista portas e serviços abertos.',
    descEn:
      'Returns country, city, ASN, ISP, coordinates (ip-api.com), Reverse DNS (PTR), BGP prefix via RIPEstat, and Abuse.ch URLhaus threat check. Lists open ports/services with Shodan key.',
  },
  {
    titlePt: 'Carteiras Cripto — BTC & ETH (Blockstream + Blockscout)',
    titleEn: 'Crypto Wallets — BTC & ETH (Blockstream + Blockscout)',
    statusPt: 'Fase 1 — Sem chave',
    statusEn: 'Phase 1 — No key',
    descPt:
      'Consulta endereços Bitcoin (1..., 3..., bc1...) via Blockstream.info e Ethereum (0x...) via Blockscout, retornando saldo, volume recebido, contagem de transações e link para o explorador público.',
    descEn:
      'Queries Bitcoin addresses via Blockstream.info and Ethereum via Blockscout, returning balance, total received, transaction count, and public explorer links.',
  },
  {
    titlePt:
      'Username & E-mail (GitHub Commits + npm + WhatsMyName + Extrator de Bio + Holehe + XposedOrNot)',
    titleEn:
      'Username & Email (GitHub Commits + npm + WhatsMyName + Bio Extractor + Holehe + XposedOrNot)',
    statusPt: 'Fase 1 + Fase 2 (HIBP)',
    statusEn: 'Phase 1 + Phase 2 (HIBP)',
    descPt:
      'Localiza redes no WhatsMyName e APIs públicas (GitHub, GitLab, Reddit, Keybase, HN, Bluesky, Dev.to), extrai e-mails vinculados em commits públicos do GitHub, pacotes npm e bios, gera pivôs públicos de Instagram (Wayback + Dork) e verifica exposições no XposedOrNot / HIBP (sem senhas).',
    descEn:
      'Checks WhatsMyName and public APIs, extracts linked emails from GitHub public commits, npm registry, and bios, generates public Instagram pivots (Wayback + Dork), and checks breaches via XposedOrNot / HIBP (no passwords).',
  },
  {
    titlePt: 'CNPJ, Empresas, CEP & Diários Oficiais (BrasilAPI + ViaCEP + Compras.gov + Querido Diário)',
    titleEn: 'CNPJ, Companies, ZIP & Official Gazettes (BrasilAPI + ViaCEP + Compras.gov + Querido Diário)',
    statusPt: 'Fase 1 + Fase 2 (Transparência)',
    statusEn: 'Phase 1 + Phase 2 (Transparency)',
    descPt:
      'Consulta Receita Federal (QSA, contatos e CEP) via BrasilAPI, endereços via ViaCEP/BrasilAPI v2, contratos públicos no Compras.gov.br, diários municipais no Querido Diário (OKBR) e sanções CEIS com chave do Portal da Transparência.',
    descEn:
      'Queries corporate registry (QSA, contacts, ZIP) via BrasilAPI, addresses via ViaCEP, public contracts on Compras.gov.br, municipal gazettes via Querido Diário, and CEIS sanctions with Transparency Portal key.',
  },
  {
    titlePt: 'Processos Judiciais CNJ (DataJud + Jusbrasil)',
    titleEn: 'Brazilian Lawsuits CNJ (DataJud + Jusbrasil)',
    statusPt: 'Fase 2 (Chave DataJud)',
    statusEn: 'Phase 2 (DataJud Key)',
    descPt:
      'Valida os 20 dígitos do padrão CNJ, identifica o tribunal (TJ, TRF, TRT) e consulta a API pública DataJud quando a chave está configurada em Configurações.',
    descEn:
      'Validates 20-digit CNJ numbers, identifies the court, and queries DataJud public API when configured in Settings.',
  },
  {
    titlePt: 'Recursos Avançados do Quadro (Auto-Scan, Correlações, Smart Input, Lote & OCR)',
    titleEn: 'Advanced Board Tools (Auto-Scan, Correlations, Smart Input, Batch & OCR)',
    statusPt: 'Nativo no Quadro',
    statusEn: 'Built into Board',
    descPt:
      'Auto-Scan recursivo em 2 níveis, motor de Correlações & Alertas (SPF/DMARC, vazamentos, pivôs centrais), visão em Tabela filtrável, Smart Input com detecção automática de tipo, Modo Lote (até 25 alvos), upload de imagem com EXIF + OCR local (Tesseract.js) + Busca Reversa, cache de 24h e exportação JSON/CSV/PNG.',
    descEn:
      '2-level recursive Auto-Scan, Correlations & Alerts engine, filterable Table view, Smart Input auto-detection, Batch mode (up to 25 targets), image EXIF + local OCR + Reverse Search, 24h cache, and JSON/CSV/PNG export.',
  },
];

export default function DocsPage() {
  const [lang, setLang] = useState<'pt' | 'en'>('pt');
  const isPt = lang === 'pt';

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <Navbar lang={lang} onToggleLang={setLang} />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <Link
            href="/boards"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />{' '}
            {isPt ? 'Voltar para Meus Quadros' : 'Back to My Boards'}
          </Link>
          <Link
            href="/configuracoes"
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs text-zinc-300 hover:text-white"
          >
            <KeyRound className="h-3.5 w-3.5 text-amber-400" />
            {isPt ? 'Configurar Chaves (Fase 2)' : 'Configure API Keys (Phase 2)'}
          </Link>
        </div>

        <div className="flex items-center gap-3">
          <BookOpen className="h-6 w-6 text-blue-400" />
          <h1 className="font-display text-2xl sm:text-3xl text-white">
            {isPt ? 'GUIAS INVESTIGATIVOS OSINT' : 'OSINT INVESTIGATION GUIDES'}
          </h1>
        </div>
        <p className="mt-2 text-sm text-zinc-400">
          {isPt
            ? 'Todas as fontes OSINT integradas (Fase 1, Fase 2, SpiderFoot, Cybertrace e Photon Crawler), cache de 24h e limites.'
            : 'All integrated OSINT sources (Phase 1, Phase 2, SpiderFoot, Cybertrace & Photon Crawler), 24h cache, and limits.'}
        </p>

        <div className="mt-8 space-y-4">
          {GUIDES.map((g) => (
            <div
              key={g.titlePt}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold text-white">
                  {isPt ? g.titlePt : g.titleEn}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" /> {isPt ? g.statusPt : g.statusEn}
                </span>
              </div>
              <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                {isPt ? g.descPt : g.descEn}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-8 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 flex gap-3">
          <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-zinc-300 leading-relaxed">
            <strong className="text-amber-300">
              {isPt ? 'Aviso LGPD e Limites:' : 'LGPD & Rate-Limit Notice:'}
            </strong>{' '}
            {isPt
              ? 'O Hunter utiliza exclusivamente fontes públicas oficiais e nunca retorna dados cadastrais restritos de CPF/telefone de terceiros nem senhas de vazamentos. Consultas repetidas usam cache de 24h para respeitar limites das APIs.'
              : 'Hunter uses only official public sources and never returns restricted private CPF/phone records or leaked passwords. Repeated queries use a 24h cache to respect API rate limits.'}
          </div>
        </div>
      </main>
    </div>
  );
}
