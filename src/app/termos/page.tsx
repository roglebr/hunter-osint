import Link from 'next/link';
import { ArrowLeft, FileText } from 'lucide-react';
import { Navbar } from '@/components/Navbar';

export default function TermosPage() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white mb-6"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Voltar para o início
        </Link>
        <div className="flex items-center gap-2.5">
          <FileText className="h-6 w-6 text-blue-400" />
          <h1 className="font-display text-2xl text-white">TERMOS DE USO — HUNTER</h1>
        </div>
        <div className="mt-6 space-y-4 text-sm text-zinc-300 leading-relaxed">
          <p>
            O <strong>HUNTER</strong> é uma plataforma de análise visual OSINT (Inteligência de Fontes Abertas) que agrega exclusivamente informações públicas oficiais, metadados técnicos de rede e links de referência pública.
          </p>
          <p>
            <strong>Uso lícito e responsável:</strong> O usuário é integralmente responsável pelo uso das informações consultadas, comprometendo-se a respeitar a legislação vigente, incluindo a Lei Geral de Proteção de Dados (LGPD — Lei nº 13.709/2018), o Marco Civil da Internet e os termos de cada fonte pública consultada.
          </p>
          <p>
            <strong>Sem garantia de disponibilidade:</strong> As consultas dependem de APIs públicas de terceiros (RDAP, Cloudflare DoH, BrasilAPI, ViaCEP, crt.sh, urlscan.io, Wayback Machine, Querido Diário, WhatsMyName, etc.), podendo sofrer indisponibilidades ou limites de taxa externos.
          </p>
          <p>
            <strong>Chaves de API (Fase 2):</strong> Integrações opcionais que exigem chave são configuradas diretamente pelo usuário e permanecem sob sua responsabilidade.
          </p>
        </div>
      </main>
    </div>
  );
}
