'use client';
import { useEffect, useState } from 'react';

const COURSE_URL = process.env.NEXT_PUBLIC_COURSE_URL || '';
const SUPPORT_EMAIL = 'faleconoscorbs@gmail.com';
const BUY_HREF = COURSE_URL || `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Quero Hunter Premium')}`;

const BENEFITS = [
  {
    title: 'Investigação profunda e cruzamento',
    text: 'O básico para nos primeiros itens. O Premium vai fundo e cruza sócio, empresas, endereço, telefone e e-mail compartilhados, com hipótese marcada como hipótese.',
  },
  {
    title: 'Busca profunda de username',
    text: 'Varredura ampliada em milhares de sites, em fila, para mapear onde um nome de usuário aparece em fontes públicas.',
  },
  {
    title: 'Scans completos de username e e-mail',
    text: 'Scan completo de contas públicas ligadas ao username e ao e-mail, sem notificar o alvo e sem acessar conta de ninguém.',
  },
  {
    title: 'Relatório e exportação',
    text: 'Exporte o quadro de investigação em relatório para organizar fontes, datas e conclusões — material que advogado e polícia entendem.',
  },
  {
    title: 'Pack de ferramentas de levantamento',
    text: 'Bônus do Completo: pack com 29 ferramentas de levantamento além do Hunter, com função, custo e limite legal de cada uma.',
  },
];

const COMPARISON: Array<[string, string, string]> = [
  ['Consultas essenciais (CNPJ, domínio, Pix, placa, sanções)', 'Grátis', 'Grátis'],
  ['Profundidade da investigação', 'Primeiros itens', 'Profunda, com cruzamento'],
  ['Busca profunda de username (milhares de sites)', '—', 'Incluída'],
  ['Scans completos de username e e-mail', '—', 'Incluídos'],
  ['Relatório / exportação do quadro', '—', 'Incluído'],
  ['Pack de ferramentas de levantamento', '—', 'Incluído no Completo'],
  ['Aulas, guia, checklist e modelos do curso', '—', 'Incluídos no Completo'],
];

export default function PremiumPage() {
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [premium, setPremium] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/premium/status')
      .then((r) => r.json())
      .then((d) => setPremium(!!d.premium))
      .catch(() => {});
  }, []);

  async function activate() {
    setBusy(true);
    setMsg('Validando...');
    try {
      const r = await fetch('/api/premium/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok) {
        setPremium(true);
        setMsg('Hunter Premium ativado neste navegador por 180 dias.');
      } else {
        setMsg(d.error || 'Erro ao ativar.');
      }
    } catch {
      setMsg('Erro ao ativar. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="bg-grid-osint min-h-screen text-zinc-100">
      {/* Hero */}
      <section className="mx-auto max-w-5xl px-5 pb-14 pt-16 text-center sm:pt-24">
        <p className="mb-4 inline-block rounded-full border border-amber-400/40 bg-amber-400/10 px-4 py-1 text-xs font-bold uppercase tracking-widest text-amber-300">
          Hunter Premium
        </p>
        <h1 className="font-display text-4xl leading-tight sm:text-6xl">
          Cheque antes de perder.
          <span className="block text-amber-400">Investigue com profundidade.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-zinc-300 sm:text-lg">
          O Hunter básico continua grátis. O Premium libera investigação profunda com cruzamento,
          scans completos e relatório — e vem junto do curso{' '}
          <strong className="text-white">Antes de Perder</strong>, que ensina você a checar devedor,
          cliente e golpe usando só fontes públicas.
        </p>
        <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <a
            href={BUY_HREF}
            className="w-full rounded-xl bg-amber-400 px-8 py-4 text-base font-extrabold uppercase tracking-wide text-zinc-950 shadow-lg shadow-amber-400/20 transition hover:bg-amber-300 sm:w-auto"
          >
            Quero o Completo + Premium
          </a>
          <a
            href="#ativar"
            className="w-full rounded-xl border border-zinc-700 bg-zinc-900/80 px-8 py-4 text-base font-bold text-zinc-100 transition hover:border-zinc-500 sm:w-auto"
          >
            Já comprei — ativar código
          </a>
        </div>
        {!COURSE_URL && (
          <p className="mt-4 text-sm text-zinc-400">
            Página de vendas em breve. Por enquanto, o botão abre um e-mail para a gente te atender.
          </p>
        )}
      </section>

      {/* Benefícios */}
      <section className="mx-auto max-w-5xl px-5 pb-14">
        <h2 className="font-display text-center text-2xl sm:text-3xl">O que o Premium libera</h2>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {BENEFITS.map((b) => (
            <article
              key={b.title}
              className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-6 shadow-lg"
            >
              <h3 className="text-lg font-extrabold text-amber-300">{b.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">{b.text}</p>
            </article>
          ))}
          <article className="rounded-2xl border border-amber-400/40 bg-amber-400/5 p-6 shadow-lg">
            <h3 className="text-lg font-extrabold text-white">Curso Antes de Perder</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-300">
              Aulas narradas na tela do Hunter, guia completo, checklist de checagem, modelos de
              mensagem e relatório, planilha de risco, prova e certificado de curso livre. Você
              aprende a fazer a análise você mesmo, com casos fictícios e limite legal claro.
            </p>
          </article>
        </div>
      </section>

      {/* Comparativo */}
      <section className="mx-auto max-w-5xl px-5 pb-14">
        <h2 className="font-display text-center text-2xl sm:text-3xl">Básico grátis × Premium</h2>
        <div className="mt-8 overflow-x-auto rounded-2xl border border-zinc-800 bg-zinc-950/80">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-zinc-800 text-zinc-400">
                <th className="px-5 py-4 font-bold">Recurso</th>
                <th className="px-5 py-4 font-bold">Básico</th>
                <th className="px-5 py-4 font-bold text-amber-300">Premium</th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON.map(([feature, basic, prem]) => (
                <tr key={feature} className="border-b border-zinc-900 last:border-0">
                  <td className="px-5 py-3.5 text-zinc-200">{feature}</td>
                  <td className="px-5 py-3.5 text-zinc-400">{basic}</td>
                  <td className="px-5 py-3.5 font-semibold text-zinc-100">{prem}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Preços do curso */}
      <section className="mx-auto max-w-5xl px-5 pb-14">
        <h2 className="font-display text-center text-2xl sm:text-3xl">Como ter acesso</h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-sm leading-relaxed text-zinc-400">
          O Hunter Premium é benefício de quem compra o curso Completo. Pagamento aprovado, o código
          de acesso chega automaticamente no e-mail da compra.
        </p>
        <div className="mx-auto mt-8 grid max-w-3xl gap-4 sm:grid-cols-2">
          <article className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-7">
            <h3 className="text-sm font-bold uppercase tracking-widest text-zinc-400">Essencial</h3>
            <p className="mt-3 text-4xl font-extrabold text-white">
              R$ 47
              <span className="text-sm font-semibold text-zinc-400"> pagamento único</span>
            </p>
            <ul className="mt-5 space-y-2 text-sm leading-relaxed text-zinc-300">
              <li>Guia Antes de Perder completo</li>
              <li>Checklist de checagem e modelos de mensagem</li>
              <li>Exercícios práticos no Hunter básico</li>
              <li className="text-zinc-500">Sem Hunter Premium</li>
            </ul>
          </article>
          <article className="relative rounded-2xl border-2 border-amber-400 bg-zinc-950 p-7 shadow-xl shadow-amber-400/10">
            <p className="absolute -top-3 left-6 rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold uppercase tracking-wide text-zinc-950">
              Com Premium
            </p>
            <h3 className="text-sm font-bold uppercase tracking-widest text-amber-300">Completo</h3>
            <p className="mt-3 text-4xl font-extrabold text-white">
              R$ 97
              <span className="text-sm font-semibold text-zinc-400"> pagamento único</span>
            </p>
            <ul className="mt-5 space-y-2 text-sm leading-relaxed text-zinc-200">
              <li>Tudo do Essencial</li>
              <li>8 aulas narradas na tela do Hunter</li>
              <li>
                <strong className="text-amber-300">Hunter Premium</strong> com código por e-mail
              </li>
              <li>Pack de ferramentas, planilha de risco e modelos</li>
              <li>Prova e certificado de curso livre</li>
            </ul>
            <a
              href={BUY_HREF}
              className="mt-7 block rounded-xl bg-amber-400 px-6 py-3.5 text-center text-sm font-extrabold uppercase tracking-wide text-zinc-950 transition hover:bg-amber-300"
            >
              Comprar o Completo
            </a>
            {!COURSE_URL && (
              <p className="mt-3 text-center text-xs text-zinc-500">
                Página de vendas em breve — chama no e-mail que a gente te atende.
              </p>
            )}
          </article>
        </div>
      </section>

      {/* Ativação */}
      <section id="ativar" className="mx-auto max-w-2xl scroll-mt-10 px-5 pb-16">
        <div className="rounded-2xl border border-zinc-800 bg-zinc-950/90 p-7 shadow-lg">
          <h2 className="font-display text-xl sm:text-2xl">Ativar seu código</h2>
          {premium ? (
            <>
              <p className="mt-4 font-bold text-emerald-400">
                Premium ativo neste navegador por 180 dias.
              </p>
              <p className="mt-4">
                <a
                  href="/premium/tools"
                  className="inline-block rounded-xl bg-amber-400 px-6 py-3 text-sm font-extrabold uppercase tracking-wide text-zinc-950 transition hover:bg-amber-300"
                >
                  Abrir ferramentas Premium
                </a>{' '}
                <a
                  href="/premium/mapa"
                  className="inline-block rounded-xl border border-amber-400 px-6 py-3 text-sm font-extrabold uppercase tracking-wide text-amber-300 transition hover:bg-amber-400/10"
                >
                  Mapa + playbooks + dossiê
                </a>
              </p>
            </>
          ) : (
            <>
              <p className="mt-3 text-sm leading-relaxed text-zinc-400">
                Comprou o Completo? O código chega automaticamente no e-mail da compra aprovada.
                Cole aqui para liberar o Premium neste navegador.
              </p>
              <label className="mt-5 block text-sm font-bold text-zinc-200">
                Código de acesso
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && code.trim() && !busy) activate();
                  }}
                  placeholder="Cole o código recebido no e-mail"
                  className="mt-2 block w-full rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3.5 text-base text-white placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
                />
              </label>
              <button
                onClick={activate}
                disabled={busy || !code.trim()}
                className="mt-4 w-full rounded-xl bg-amber-400 px-6 py-3.5 text-sm font-extrabold uppercase tracking-wide text-zinc-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                {busy ? 'Validando...' : 'Ativar Premium'}
              </button>
            </>
          )}
          {msg && <p className="mt-4 text-sm font-semibold text-zinc-200">{msg}</p>}
          <p className="mt-5 text-sm leading-relaxed text-zinc-400">
            Não achou o e-mail? Confira spam/lixo eletrônico e fale com{' '}
            <a className="font-semibold text-amber-300 underline" href={`mailto:${SUPPORT_EMAIL}`}>
              {SUPPORT_EMAIL}
            </a>
            .
          </p>
        </div>

        <p className="mt-8 text-center text-xs leading-relaxed text-zinc-500">
          Só fontes públicas e meios permitidos. O Premium não promete localizar qualquer pessoa,
          recuperar dinheiro ou entregar dado comercial de titular de CPF, telefone ou placa.
          Resultado de ferramenta é pista, não prova — confirme na fonte primária. Consultas
          essenciais continuam gratuitas no Hunter básico.
        </p>
      </section>
    </main>
  );
}
