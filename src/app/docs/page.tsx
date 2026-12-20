import Link from 'next/link';
import { ArrowLeft, BookOpen, CheckCircle2, ShieldAlert } from 'lucide-react';
import { Navbar } from '@/components/Navbar';

const GUIDES = [
  {
    title: 'Sites & Domínios (RDAP + DNS + HTML)',
    status: 'Ativo ao vivo',
    desc: 'Consulta RDAP oficial no Registro.br (domínios .br) e RDAP.org, resolve registros DNS A/MX via Cloudflare DoH e extrai e-mails e links sociais expostos no HTML.',
  },
  {
    title: 'CNPJ & Empresas (BrasilAPI / Receita Federal)',
    status: 'Ativo ao vivo',
    desc: 'Retorna razão social, situação cadastral, CNAE, endereço, telefone, e-mail e todo o Quadro de Sócios e Administradores (QSA) diretamente da BrasilAPI.',
  },
  {
    title: 'E-mail (MX + Gravatar + Vazamentos)',
    status: 'Ativo ao vivo',
    desc: 'Valida servidores MX, identifica domínio corporativo, busca avatar/nome no Gravatar e consulta exposições públicas via XposedOrNot.',
  },
  {
    title: 'Usernames & Redes Sociais',
    status: 'Ativo ao vivo',
    desc: 'Consulta APIs públicas do GitHub e Reddit e testa presença em plataformas como Dev.to, GitLab e Linktree.',
  },
  {
    title: 'Telefones (DDD + WhatsApp Pivot)',
    status: 'Local + Pivot',
    desc: 'Valida formato internacional/nacional com libphonenumber-js, mapeia estado/região pelo DDD e gera link direto para verificação no WhatsApp.',
  },
  {
    title: 'Metadados EXIF de Imagens',
    status: '100% Local no Quadro',
    desc: 'Permite subir uma foto ou evidência diretamente no quadro para extrair câmera, data/hora, software e coordenadas GPS com exifr.',
  },
  {
    title: 'CPF (Validação + Região Fiscal + Modo Demo)',
    status: 'Validação + Pivot LGPD',
    desc: 'Valida dígitos verificadores, identifica a UF de emissão pelo 9º dígito, gera link para o Portal da Transparência e suporta Modo Demo para testes visuais.',
  },
];

export default function DocsPage() {
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <Navbar />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
        <Link
          href="/boards"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white mb-6"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Voltar para Meus Quadros
        </Link>

        <div className="flex items-center gap-3">
          <BookOpen className="h-6 w-6 text-blue-400" />
          <h1 className="font-display text-2xl sm:text-3xl text-white">
            GUIAS INVESTIGATIVOS OSINT
          </h1>
        </div>
        <p className="mt-2 text-sm text-zinc-400">
          Referência das fontes externas ativas neste clone e como encadear investigações no quadro.
        </p>

        <div className="mt-8 space-y-4">
          {GUIDES.map((g) => (
            <div
              key={g.title}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold text-white">{g.title}</h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" /> {g.status}
                </span>
              </div>
              <p className="mt-2 text-sm text-zinc-400 leading-relaxed">{g.desc}</p>
            </div>
          ))}
        </div>

        <div className="mt-8 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 flex gap-3">
          <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-zinc-300 leading-relaxed">
            <strong className="text-amber-300">Aviso sobre LGPD e dados restritos:</strong>{' '}
            Consultas cadastrais completas de pessoa física (CPF/telefone) não possuem API pública gratuita no Brasil. Use o botão <strong>Modo Demo</strong> dentro do quadro se quiser simular expansões completas de CPF/Telefone.
          </div>
        </div>
      </main>
    </div>
  );
}
