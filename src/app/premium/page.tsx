'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

const COURSE_URL = process.env.NEXT_PUBLIC_COURSE_URL || '';
const SUPPORT_EMAIL = 'faleconoscorbs@gmail.com';
const BUY_HREF = COURSE_URL || `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Quero Investigador Digital Profissional')}`;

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
    title: 'Pack de 43 ferramentas de levantamento',
    text: 'Bônus do Completo: 43 ferramentas além do Hunter, apresentadas dentro da área Premium com função, custo e limite legal de cada uma. Fora dela, nenhum nome é exposto.',
  },
];

const COMPARISON: Array<[string, string, string]> = [
  ['Consultas essenciais (CNPJ, domínio, Pix, placa, sanções)', 'Grátis', 'Grátis'],
  ['Profundidade da investigação do caso ocorrido', 'Primeiros itens', 'Profunda, com cruzamento'],
  ['Mapa e playbooks pós-golpe / devedor (MED, BO, recebedor, bens)', '—', 'Incluídos'],
  ['Scans completos de username e e-mail', '—', 'Incluídos'],
  ['Relatório / dossiê exportável do caso', '—', 'Incluído'],
  ['Pack de 43 ferramentas de levantamento', '—', 'Incluído no Completo'],
  ['24 aulas em 8 módulos, guia técnico, checklist e modelos', '—', 'Incluídos no Completo'],
  ['Estudo dirigido e exercícios', 'Consultas essenciais', '12h declaradas no total'],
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
      <div className="mx-auto max-w-5xl px-5 pt-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900/80 px-4 py-2 text-xs font-medium text-zinc-300 hover:border-zinc-700 hover:text-white transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Voltar para a página inicial
        </Link>
      </div>
      {/* Hero */}
      <section className="mx-auto max-w-5xl px-5 pb-14 pt-10 text-center sm:pt-14">
        <p className="mb-4 inline-block rounded-full border border-amber-400/40 bg-amber-400/10 px-4 py-1 text-xs font-bold uppercase tracking-widest text-amber-300">
          Curso + Hunter Premium
        </p>
        <h1 className="font-display text-4xl leading-tight sm:text-6xl">
          Investigador Digital Profissional
          <span className="mt-3 block text-2xl leading-snug text-amber-400 sm:text-4xl">
            Inteligência em fontes abertas para localizar bens, devedores, pessoas e empresas
          </span>
        </h1>
        <p className="mt-5 text-xl font-bold text-white sm:text-2xl">
          Método técnico de investigação digital, do fundamento ao relatório patrimonial.
        </p>
        <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-zinc-300 sm:text-lg">
          Formação técnica em fontes abertas: fundamentos e ciclo de inteligência, ambiente
          seguro, buscadores e operadores, domínios e e-mail, redes sociais, imagem e mapas,
          pessoas e empresas e investigação patrimonial para localizar bens e devedores —
          com preservação de evidências, limites legais e relatório. São 24 aulas em 8 módulos,
          cerca de 1h15 em vídeo, mais guia e exercícios em estudo dirigido, total declarado
          de 12 horas. O Hunter básico continua grátis; o Premium, com investigação profunda
          e cruzamento, vem junto do curso{' '}
          <strong className="text-white">Investigador Digital Profissional</strong>.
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
        <h2 className="font-display text-center text-2xl sm:text-3xl">Da coleta técnica ao relatório: o que o Premium libera</h2>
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
            <h3 className="text-lg font-extrabold text-white">Curso Investigador Digital Profissional</h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-300">
              24 aulas narradas em 8 módulos técnicos — fundamentos, ambiente seguro, buscadores, domínios/e-mail, Redes sociais/imagem/mapas, pessoas/empresas, bens/devedores e blockchain/deep web com limites —, guia técnico, checklist, modelos, planilha, prova e certificado de curso livre. Cerca de 1h15 em vídeo + estudo dirigido, total declarado de 12 horas.
            </p>
          </article>
        </div>
      </section>

      {/* Fase 2 — vitrine das aulas novas */}
      <section className="mx-auto max-w-5xl px-5 pb-14">
        <p className="text-center text-xs font-bold uppercase tracking-widest text-amber-300">
          Grade técnica
        </p>
        <h2 className="font-display mt-2 text-center text-2xl sm:text-3xl">
          8 módulos, 24 aulas: técnica de investigação digital aplicada a bens e devedores
        </h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-sm leading-relaxed text-zinc-400">
          Cada módulo combina conceito, procedimento mão na massa no Hunter e no pack de 43 ferramentas, exercício com caso fictício, fonte primária e limite legal. O foco prático é localizar bens e devedores, sem abandonar pessoas, empresas e casos pós-golpe.
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {[
            ['Módulo 1 — Fundamentos da investigação digital','Fontes abertas, ciclo de inteligência, pergunta investigativa, confiabilidade, ética, LGPD e registro de fontes.'],
            ['Módulo 2 — Ambiente seguro','Separação de identidades de pesquisa, navegador, contas, senhas/MFA, privacidade operacional e limites de perfil fictício/Tor.'],
            ['Módulo 3 — Buscadores e descoberta','Operadores, dorks em fontes públicas, busca por imagem, alertas, arquivos/cache e uso crítico de IA.'],
            ['Módulo 4 — Domínios e e-mail','RDAP/WHOIS, DNS, certificados, infraestrutura, cabeçalhos de e-mail e autenticação SPF/DKIM/DMARC.'],
            ['Módulo 5 — Redes sociais, imagem e mapas','Username e perfis públicos, metadados, verificação de imagem/vídeo, telefone como pista e geolocalização responsável.'],
            ['Módulo 6 — Pessoas e empresas','Nome, CPF/CNPJ e telefone como pivôs lícitos, sócios, vínculos, homônimos e matriz de identidade.'],
            ['Módulo 7 — Bens e devedores','Investigação patrimonial, transparência, certidões, processos, leilões e registros oficiais — cadastro não é matrícula.'],
            ['Módulo 8 — Blockchain, deep web e relatório','Rastreio público em blockchain, limites da deep web, preservação, cadeia de custódia e relatório circunstanciado.'],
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
          O Hunter Premium é benefício de quem compra o Completo do Investigador Digital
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
              <li>Guia Investigador Digital Profissional completo</li>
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
              <li>24 aulas em 8 módulos técnicos (cerca de 1h15 em vídeo + estudo dirigido; 12h declaradas no total)</li>
              <li>Mapa de decisão, playbooks e dossiê do caso</li>
              <li>
                <strong className="text-amber-300">Hunter Premium</strong> com código por e-mail
              </li>
              <li>Pack de 43 ferramentas, planilha do caso e modelos de relatório</li>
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
                Comprou o Completo do Investigador Digital Profissional? O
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
