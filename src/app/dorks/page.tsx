import type { Metadata } from 'next';
import Link from 'next/link';
import { Search } from 'lucide-react';
import { AdSlot } from '@/components/AdSense';
import { Navbar } from '@/components/Navbar';
import DorksClient from './DorksClient';

export const metadata: Metadata = {
  title: 'Gerador de Google Dorks grátis — buscas avançadas em fontes públicas | HUNTER',
  description:
    'Monte consultas avançadas do Google (site:, filetype:, intitle:, inurl:, aspas, exclusão e OR) para pessoa, empresa, documento público, rede social e site. Grátis, sem cadastro, só páginas públicas e com explicação em português claro.',
};

export default function DorksPage() {
  return (
    <div className="flex min-h-screen flex-col bg-zinc-950 text-zinc-100">
      <Navbar />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
        <div className="flex items-center gap-2 text-xs font-semibold text-blue-400">
          <Search className="h-4 w-4" /> BUSCA AVANÇADA · GRATUITO
        </div>
        <h1 className="font-display mt-1 text-2xl text-white sm:text-3xl">
          GERADOR DE GOOGLE DORKS
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-zinc-400">
          &ldquo;Dork&rdquo; é só o apelido das buscas com operadores do Google: em vez de rolar
          página de resultado, você diz exatamente onde procurar. Escolha o objetivo, preencha os
          campos e o Hunter monta as consultas com <span className="font-mono text-zinc-200">site:</span>,{' '}
          <span className="font-mono text-zinc-200">filetype:</span>,{' '}
          <span className="font-mono text-zinc-200">intitle:</span>,{' '}
          <span className="font-mono text-zinc-200">inurl:</span>, aspas, exclusão e OR — cada uma
          explicada em português claro, pronta para copiar ou abrir no Google. Só fontes públicas
          indexadas, dentro da LGPD.
        </p>

        <div className="mt-8">
          <DorksClient />
        </div>

        <p className="mt-10 text-sm text-zinc-500">
          Quer ir além da busca? Veja as{' '}
          <Link href="/tools" className="text-blue-400 underline hover:text-blue-300">ferramentas de rede</Link>,{' '}
          os <Link href="/docs" className="text-blue-400 underline hover:text-blue-300">guias</Link> e o{' '}
          <Link href="/premium" className="text-amber-300 underline hover:text-amber-200">Hunter Premium</Link>{' '}
          para o caso que já ocorreu.
        </p>
      </main>
      <AdSlot slotId={process.env.NEXT_PUBLIC_ADSENSE_SLOT_DOCS || process.env.NEXT_PUBLIC_ADSENSE_SLOT_HOME} />
    </div>
  );
}
