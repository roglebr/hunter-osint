import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Navbar } from '@/components/Navbar';

export default function PrivacidadePage() {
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
          <ShieldCheck className="h-6 w-6 text-emerald-400" />
          <h1 className="font-display text-2xl text-white">
            POLÍTICA DE PRIVACIDADE & LGPD
          </h1>
        </div>
        <div className="mt-6 space-y-4 text-sm text-zinc-300 leading-relaxed">
          <p>
            Em conformidade com a <strong>LGPD (Lei nº 13.709/2018)</strong>, o <strong>HUNTER</strong> não coleta, não armazena e não comercializa dados cadastrais restritos de pessoas físicas (como endereços residenciais privados via CPF, telefones vinculados a terceiros ou senhas de vazamentos).
          </p>
          <p>
            <strong>Armazenamento local e isolamento:</strong> Seus quadros investigativos, histórico de expansões e chaves de API opcionais ficam armazenados localmente no navegador, isolados por identificador de conta (<code>userId</code>).
          </p>
          <p>
            <strong>Cookies de sessão:</strong> Utilizamos apenas um cookie técnico <code>HttpOnly</code> (<code>hunter_session</code>) estritamente necessário para manter sua autenticação e isolar seu ambiente individual.
          </p>
          <p>
            <strong>Processamento local de imagens:</strong> A extração de metadados EXIF, cálculo de hash SHA-256 e OCR (<code>tesseract.js</code>) ocorrem integralmente no navegador do usuário, sem envio de imagens para servidores externos.
          </p>
        </div>
      </main>
    </div>
  );
}
