'use client';
import { useEffect, useState } from 'react';

const COURSE_URL = process.env.NEXT_PUBLIC_COURSE_URL || '';
const SUPPORT_EMAIL = 'faleconoscorbs@gmail.com';
const BUY_HREF = COURSE_URL || `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Quero Investigador OSINT Profissional')}`;

const BENEFITS = [
  {
    title: 'O erro que apaga a prova — e como não cometê-lo',
    text: 'O caso já aconteceu: roteiro profissional para escutar, organizar o relato e preservar comprovantes, conversas, links e horários sem editar o original — antes que a prova se perca.',
  },
  {
    title: 'MED, boletim de ocorrência e protocolos',
    text: 'O que pedir ao banco na contestação/MED do Pix, o que levar ao BO e quais protocolos anotar, em ordem de urgência. Sem promessa de devolução: quem decide é o banco e a autoridade.',
  },
  {
    title: 'O nome do recebedor não fecha? Cruze até fechar',
    text: 'Investigação profunda em fontes públicas: recebedor, CNPJ, sócios, empresas e contatos compartilhados, com hipótese marcada como hipótese e homônimo nunca tratado como identidade.',
  },
  {
    title: 'Documento público escondido, cache e número sem titular',
    text: 'Busca avançada só em fonte pública/oficial pelo documento da empresa que decide a cobrança, cache que preserva o anúncio apagado como pista datada e a regra de ouro: número de telefone não prova quem é o titular.',
  },
  {
    title: 'Entrega profissional: relatório que o próximo entende',
    text: 'Linha do tempo, fontes, datas e limites de cada achado em relatório exportável — material organizado para banco, polícia, advogado ou para o seu cliente acompanhar o caso.',
  },
  {
    title: 'Pack de 29 ferramentas de levantamento',
    text: 'Bônus do Completo: 29 ferramentas além do Hunter, apresentadas dentro da área Premium com função, custo e limite legal de cada uma. Fora dela, nenhum nome é exposto.',
  },
];

const COMPARISON: Array<[string, string, string]> = [
  ['Consultas essenciais (CNPJ, domínio, Pix, placa, sanções)', 'Grátis', 'Grátis'],
  ['Profundidade da investigação do caso ocorrido', 'Primeiros itens', 'Profunda, com cruzamento'],
  ['Mapa e playbooks pós-golpe / devedor (MED, BO, recebedor, bens)', '—', 'Incluídos'],
  ['Scans completos de username e e-mail', '—', 'Incluídos'],
  ['Relatório / dossiê exportável do caso', '—', 'Incluído'],
  ['Pack de 29 ferramentas de levantamento', '—', 'Incluído no Completo'],
  ['14 aulas (incl. Fase 2, aulas 09–14), guia, checklist e modelos', '—', 'Incluídos no Completo'],
  ['Prevenção de um próximo golpe', 'Consultas essenciais', 'Módulo final, secundário'],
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
          Curso + Hunter Premium
        </p>
        <h1 className="font-display text-4xl leading-tight sm:text-6xl">
          Investigador OSINT Profissional
          <span className="mt-3 block text-2xl leading-snug text-amber-400 sm:text-4xl">
            Pós-golpe: localizar pessoas, bens e registros públicos, preservar evidências e
            montar relatório
          </span>
        </h1>
        <p className="mt-5 text-xl font-bold text-white sm:text-2xl">
          O golpe ou a dívida já aconteceu. Agora, investigue com método.
        </p>
        <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-zinc-300 sm:text-lg">
          O cliente chega com o comprovante na mão e a pergunta que dói: &ldquo;perdi tudo?&rdquo;
          O nome do recebedor não fecha, o número não prova quem é o titular e um erro nas
          primeiras horas apaga a prova. Sua missão profissional é outra: acolher sem culpar,
          preservar a evidência, acionar MED e boletim de ocorrência, investigar recebedor,
          empresa e bens em fontes públicas e fechar com uma entrega que banco, polícia e
          advogado entendem.
          O Hunter básico continua grátis; o Premium, com investigação profunda e cruzamento, vem
          junto do curso{' '}
          <strong className="text-white">Investigador OSINT Profissional</strong>
          . Prevenção entra no fim, como etapa secundária — o centro é o caso que já ocorreu.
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

      {/* Dor, missão e entrega profissional */}
      <section className="mx-auto max-w-5xl px-5 pb-14">
        <div className="grid gap-4 md:grid-cols-3">
          <article className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-6 shadow-lg">
            <p className="text-xs font-bold uppercase tracking-widest text-red-300">A dor</p>
            <h2 className="mt-2 text-lg font-extrabold text-white">
              &ldquo;Quem recebeu meu dinheiro — e ainda dá para fazer alguma coisa?&rdquo;
            </h2>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-zinc-300">
              <li>O nome do recebedor não fecha com a empresa que vendeu.</li>
              <li>O CNPJ leva a um sócio, mas a história continua sem fechar.</li>
              <li>O número de telefone não prova quem é o titular.</li>
              <li>Há conta aberta em seu nome — ou no nome da vítima — sem ela saber.</li>
              <li>O documento que decide a cobrança está público, mas escondido — e o anúncio foi apagado.</li>
              <li>Erros depois do Pix: conversa apagada, taxa de recuperação paga, prazo perdido.</li>
            </ul>
          </article>
          <article className="rounded-2xl border border-amber-400/40 bg-amber-400/5 p-6 shadow-lg">
            <p className="text-xs font-bold uppercase tracking-widest text-amber-300">Sua missão</p>
            <h2 className="mt-2 text-lg font-extrabold text-white">
              Não apagar a prova. Não prometer o que não depende de você.
            </h2>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-zinc-300">
              <li>Acolher, organizar o relato e preservar originais com custódia simples.</li>
              <li>Acionar MED e boletim de ocorrência com protocolo anotado.</li>
              <li>Orientar a vítima a conferir contas em seu nome no Registrato, serviço oficial e gratuito do Banco Central.</li>
              <li>Cruzar recebedor, CNPJ, sócios, outras empresas e bens só em fontes públicas, com limite legal e LGPD em cada passo.</li>
              <li>Preservar em cache o conteúdo apagado e tratar número de telefone como pista, nunca como titular provado.</li>
            </ul>
          </article>
          <article className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-6 shadow-lg">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-300">
              Sua entrega profissional
            </p>
            <h2 className="mt-2 text-lg font-extrabold text-white">
              Um dossiê que sustenta a próxima decisão.
            </h2>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-zinc-300">
              <li>Cronologia, fontes, datas e limite de cada achado — hipótese marcada como hipótese.</li>
              <li>Relatório pronto para banco, polícia, advogado ou para o cliente acompanhar.</li>
              <li>Decisão fundamentada: negociar, protestar ou judicializar a cobrança.</li>
              <li>Serviço precificado por escopo e horas, sem vender recuperação nem localização.</li>
            </ul>
          </article>
        </div>
      </section>

      {/* Benefícios */}
      <section className="mx-auto max-w-5xl px-5 pb-14">
        <h2 className="font-display text-center text-2xl sm:text-3xl">Do acolhimento à cobrança: o que o Premium libera</h2>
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
          <article className="rounded-2xl border border-amber-400/40 bg-amber-400/5 p-6 shadow-lg sm:col-span-2">
            <h3 className="text-lg font-extrabold text-white">Curso Investigador OSINT Profissional</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-300">
              14 aulas narradas na tela do Hunter sobre casos já ocorridos — pós-golpe e devedor
              que não pagou —, guia completo, checklist de preservação, modelos de acolhimento, de
              cobrança e de relatório, planilha do caso, prova e certificado de curso livre. Casos
              fictícios, limite legal claro e prevenção só como etapa secundária.
            </p>
          </article>
        </div>
      </section>

      {/* Fase 2 — vitrine das aulas novas */}
      <section className="mx-auto max-w-5xl px-5 pb-14">
        <p className="text-center text-xs font-bold uppercase tracking-widest text-amber-300">
          Fase 2 do curso
        </p>
        <h2 className="font-display mt-2 text-center text-2xl sm:text-3xl">
          14 aulas: as novas 09 a 14 são o atendimento profissional do caso ocorrido
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-sm leading-relaxed text-zinc-400">
          Às 8 aulas de base somam-se seis aulas novas, centradas em quem já perdeu ou já não
          recebeu — do primeiro acolhimento ao relatório e ao preço do seu serviço, incluindo
          localizar pessoa, endereço e telefone e consultar registros públicos e bens, sempre
          com limite legal e sem promessa de recuperar dinheiro ou localizar qualquer pessoa.
          Cada aula segue o mesmo formato: dor e caso fictício, missão do atendimento, tela do
          Hunter, cruzamento de fontes, limite legal e exercício de entrega profissional.
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {[
            [
              'Aula 09 — Acolhimento pós-golpe',
              'Escuta sem culpa, triagem da urgência e os erros depois do Pix que custam o caso: conversa apagada, negociação com o golpista e taxa de recuperação. Expectativa honesta sobre o que depende de banco e polícia.',
            ],
            [
              'Aula 10 — Evidências, MED e boletim de ocorrência',
              'Preservar originais sem editar, capturar em cache o anúncio apagado, montar a cronologia e registrar protocolos: contestação/MED, BO e orientação para a vítima conferir contas no nome dela no Registrato oficial do Banco Central.',
            ],
            [
              'Aula 11 — Recebedor e cruzamento',
              'O CNPJ leva ao sócio e a outras empresas: investigar recebedor do Pix em fontes públicas, documento público escondido por busca avançada em fonte oficial e mapa de conexões — número não prova titular e homônimo é hipótese, nunca identidade.',
            ],
            [
              'Aula 12 — Bens, relatório e precificação do serviço',
              'Mapear processos e bens em registros públicos, fechar o relatório para cobrar, negociar ou judicializar com advogado — e precificar o atendimento por escopo e horas, sem vender resultado.',
            ],
            [
              'Aula 13 — Localizar pessoa, endereço e telefone, com limites',
              'Só fontes públicas e finalidade legítima registrada: endereço público, telefone divulgado e vínculos verificáveis, com homônimo como hipótese. Sem dado comercial de titular, sem localização em tempo real, sem perseguição ou exposição — e sem promessa de localizar qualquer pessoa.',
            ],
            [
              'Aula 14 — Registros públicos e bens, com limites',
              'Certidões e registros oficiais de imóveis, veículos e direitos: matrícula não é cadastro, ônus se confere na fonte primária e base vazia não prova ausência de bem. Bem de família e impenhorabilidade são análise do advogado — sem promessa de encontrar bem ou garantir penhora.',
            ],
          ].map(([title, text]) => (
            <article
              key={title}
              className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-6 shadow-lg"
            >
              <h3 className="text-lg font-extrabold text-amber-300">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">{text}</p>
            </article>
          ))}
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
          O Hunter Premium é benefício de quem compra o Completo do Investigador OSINT
          Profissional. Pagamento aprovado, o código de acesso chega automaticamente no
          e-mail da compra. É formação e ferramenta de investigação: não é serviço de recuperação
          de dinheiro nem de localização de pessoas.
        </p>
        <div className="mx-auto mt-8 grid max-w-3xl gap-4 sm:grid-cols-2">
          <article className="rounded-2xl border border-zinc-800 bg-zinc-950/80 p-7">
            <h3 className="text-sm font-bold uppercase tracking-widest text-zinc-400">Essencial</h3>
            <p className="mt-3 text-4xl font-extrabold text-white">
              R$ 47
              <span className="text-sm font-semibold text-zinc-400"> pagamento único</span>
            </p>
            <ul className="mt-5 space-y-2 text-sm leading-relaxed text-zinc-300">
              <li>Guia Investigador OSINT Profissional completo</li>
              <li>Checklist de acolhimento e preservação, roteiro MED/BO e modelos de cobrança</li>
              <li>Exercícios práticos de caso ocorrido no Hunter básico</li>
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
              <li>14 aulas narradas na tela do Hunter, incl. Fase 2 (aulas 09–14: acolhimento, evidências, recebedor, bens/relatório/precificação, localizar com limites, registros públicos/bens)</li>
              <li>Mapa de decisão, playbooks e dossiê do caso</li>
              <li>
                <strong className="text-amber-300">Hunter Premium</strong> com código por e-mail
              </li>
              <li>Pack de 29 ferramentas, planilha do caso e modelos de relatório</li>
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
                  Mapa pós-golpe + playbooks + dossiê
                </a>
              </p>
            </>
          ) : (
            <>
              <p className="mt-3 text-sm leading-relaxed text-zinc-400">
                Comprou o Completo do Investigador OSINT Profissional? O
                código chega automaticamente no e-mail da compra aprovada. Cole aqui para liberar
                o Premium neste navegador e abrir mapa, playbooks, dossiê e ferramentas.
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
          Só fontes públicas e meios permitidos. Nem o curso nem o Premium prometem recuperar
          dinheiro, localizar qualquer pessoa, garantir penhora ou entregar dado comercial de
          titular de CPF, telefone ou placa: devolução, bloqueio e execução dependem de banco,
          polícia, advogado e juiz. Resultado de ferramenta é pista, não prova — confirme na fonte
          primária. Consultas essenciais continuam gratuitas no Hunter básico.
        </p>
      </section>
    </main>
  );
}
