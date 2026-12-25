'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Check, Copy, ExternalLink, Search, ShieldCheck, Sparkles } from 'lucide-react';
import {
  FILETYPES,
  OBJECTIVES,
  OPERATOR_GUIDE,
  PRESETS,
  blockedReason,
  buildDorks,
  googleUrl,
  type DorkFields,
} from '@/lib/dorks';

const inputCls =
  'w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-600 outline-none focus:border-blue-500/60';
const labelCls = 'mb-1.5 block text-xs font-semibold uppercase tracking-wide text-zinc-400';

export default function DorksClient() {
  const [objective, setObjective] = useState('pessoa');
  const [fields, setFields] = useState<DorkFields>({ nome: '', empresa: '', dominio: '', cidade: '', termos: '', excluir: '' });
  const [exact, setExact] = useState(true);
  const [filetype, setFiletype] = useState('');
  const [copied, setCopied] = useState('');

  const blocked = useMemo(() => blockedReason(fields), [fields]);
  const dorks = useMemo(
    () => (blocked ? [] : buildDorks(objective, fields, { exact, filetype })),
    [blocked, objective, fields, exact, filetype],
  );
  const active = OBJECTIVES.find((o) => o.id === objective);

  const set = (key: keyof DorkFields) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setFields((f) => ({ ...f, [key]: e.target.value }));

  async function copy(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(id);
    setTimeout(() => setCopied(''), 2000);
  }

  function applyPreset(presetId: string) {
    const preset = PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setObjective(preset.objective);
    setExact(preset.options.exact !== false);
    setFiletype(preset.options.filetype ?? '');
  }

  return (
    <div>
      {/* Presets seguros */}
      <div className="flex flex-wrap gap-2" aria-label="Modelos prontos">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            title={p.hint}
            onClick={() => applyPreset(p.id)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
              objective === p.objective
                ? 'border-blue-500/60 bg-blue-600/15 text-blue-200'
                : 'border-zinc-800 bg-zinc-900/60 text-zinc-300 hover:border-zinc-700 hover:text-white'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Objetivo */}
      <div className="mt-6 grid gap-2 sm:grid-cols-5" role="tablist" aria-label="Objetivo da busca">
        {OBJECTIVES.map((o) => (
          <button
            key={o.id}
            type="button"
            role="tab"
            aria-selected={objective === o.id}
            onClick={() => setObjective(o.id)}
            className={`rounded-2xl border px-3 py-3 text-left transition ${
              objective === o.id
                ? 'border-blue-500/60 bg-blue-600/10'
                : 'border-zinc-800 bg-zinc-900/50 hover:border-zinc-700'
            }`}
          >
            <span className="block text-sm font-semibold text-white">{o.label}</span>
          </button>
        ))}
      </div>
      {active && <p className="mt-2 text-sm text-zinc-400">{active.hint}</p>}

      {/* Campos */}
      <div className="mt-6 grid gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor="dork-nome" className={labelCls}>Nome da pessoa ou @usuário</label>
          <input id="dork-nome" className={inputCls} value={fields.nome} onChange={set('nome')} placeholder="Ex.: Maria Silva ou @mariasilva" autoComplete="off" />
        </div>
        <div>
          <label htmlFor="dork-empresa" className={labelCls}>Empresa / órgão</label>
          <input id="dork-empresa" className={inputCls} value={fields.empresa} onChange={set('empresa')} placeholder="Ex.: Loja Exemplo LTDA" autoComplete="off" />
        </div>
        <div>
          <label htmlFor="dork-dominio" className={labelCls}>Domínio do site</label>
          <input id="dork-dominio" className={inputCls} value={fields.dominio} onChange={set('dominio')} placeholder="Ex.: exemplo.com.br" autoComplete="off" inputMode="url" />
        </div>
        <div>
          <label htmlFor="dork-cidade" className={labelCls}>Cidade / UF</label>
          <input id="dork-cidade" className={inputCls} value={fields.cidade} onChange={set('cidade')} placeholder="Ex.: Aracaju SE" autoComplete="off" />
        </div>
        <div>
          <label htmlFor="dork-termos" className={labelCls}>Termos de contexto (separados por vírgula)</label>
          <input id="dork-termos" className={inputCls} value={fields.termos} onChange={set('termos')} placeholder="Ex.: edital 2026, professor, licitação" autoComplete="off" />
        </div>
        <div>
          <label htmlFor="dork-excluir" className={labelCls}>Excluir termos</label>
          <input id="dork-excluir" className={inputCls} value={fields.excluir} onChange={set('excluir')} placeholder="Ex.: vaga, curso, futebol" autoComplete="off" />
        </div>
        <div className="flex flex-wrap items-end gap-4 sm:col-span-2 lg:col-span-3">
          <label className="flex cursor-pointer items-center gap-2 text-sm text-zinc-300">
            <input type="checkbox" checked={exact} onChange={(e) => setExact(e.target.checked)} className="h-4 w-4 accent-blue-600" />
            Aspas de frase exata <span className="font-mono text-xs text-zinc-500">&quot;nome completo&quot;</span>
          </label>
          <div>
            <label htmlFor="dork-filetype" className={labelCls}>Forçar tipo de arquivo</label>
            <select
              id="dork-filetype"
              value={filetype}
              onChange={(e) => setFiletype(e.target.value)}
              className="rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-white outline-none focus:border-blue-500/60"
            >
              {FILETYPES.map((f) => (
                <option key={f || 'qualquer'} value={f}>{f ? `filetype:${f}` : 'Qualquer arquivo'}</option>
              ))}
            </select>
          </div>
          <p className="text-xs text-zinc-500">Nada é enviado ao Hunter: as consultas são montadas no seu navegador e abrem direto no Google.</p>
        </div>
      </div>

      {/* Bloqueio de segurança */}
      {blocked && (
        <div role="alert" className="mt-5 flex gap-3 rounded-2xl border border-red-500/40 bg-red-950/30 p-4 text-sm text-red-200">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-400" />
          <p>{blocked}</p>
        </div>
      )}

      {/* Resultados */}
      {!blocked && dorks.length === 0 && (
        <p className="mt-6 rounded-2xl border border-dashed border-zinc-800 p-5 text-sm text-zinc-400">
          Preencha o campo principal do objetivo escolhido
          {objective === 'pessoa' && ' (nome da pessoa)'}
          {objective === 'empresa' && ' (empresa)'}
          {objective === 'documento' && ' (termos do assunto, ex.: edital concurso)'}
          {objective === 'rede-social' && ' (nome ou @usuário)'}
          {objective === 'site' && ' (domínio, ex.: exemplo.com.br)'}
          {' '}e as consultas aparecem aqui, prontas para copiar ou abrir no Google.
        </p>
      )}

      {dorks.length > 0 && (
        <div className="mt-6 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold text-white">
            <Search className="h-4 w-4 text-blue-400" /> {dorks.length} consultas prontas
          </h2>
          <button
            type="button"
            onClick={() => copy(dorks.map((d) => d.query).join('\n'), 'todas')}
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-700 hover:text-white transition"
          >
            {copied === 'todas' ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            Copiar todas
          </button>
        </div>
      )}

      <div className="mt-4 grid gap-4">
        {dorks.map((d) => (
          <article key={d.id} className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-white">{d.title}</h3>
              <div className="flex gap-1.5">
                {d.operators.map((op) => (
                  <span key={op} className="rounded-md border border-zinc-800 bg-zinc-950 px-2 py-0.5 font-mono text-[11px] text-cyan-300">{op}</span>
                ))}
              </div>
            </div>
            <p className="mt-3 break-all rounded-xl bg-zinc-950 px-3.5 py-2.5 font-mono text-sm text-zinc-100">{d.query}</p>
            <p className="mt-3 text-sm leading-relaxed text-zinc-400">{d.explanation}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => copy(d.query, d.id)}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-100 hover:border-zinc-500 transition"
              >
                {copied === d.id ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {copied === d.id ? 'Copiada!' : 'Copiar consulta'}
              </button>
              <a
                href={googleUrl(d.query)}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition"
              >
                Abrir no Google <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </article>
        ))}
      </div>

      {/* Limites */}
      <section className="mt-10 rounded-2xl border border-amber-500/30 bg-amber-950/20 p-5">
        <h2 className="flex items-center gap-2 font-semibold text-amber-200">
          <ShieldCheck className="h-5 w-5 text-amber-400" /> Limites: só página pública, com finalidade legítima
        </h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-zinc-300">
          <li>Dork não invade nada: ela só filtra o que o Google já indexou de páginas públicas. Área restrita, login alheio e sistema interno ficam fora — e tentar entrar é crime.</li>
          <li>Nada de vazamento, senha, CPF, endereço residencial ou telefone particular (doxxing). Se um resultado expuser dado pessoal sensível, não baixe, não copie e não repasse: avise o dono do site.</li>
          <li>LGPD: use o mínimo necessário, para uma finalidade legítima que você saiba explicar em uma frase (cobrar uma dívida, conferir uma empresa, achar um edital). Dado público também tem dono.</li>
          <li>Resultado de busca é pista, não prova: nome igual não é a mesma pessoa, reclamação é um lado da história e trecho de busca pode estar velho. Confirme na fonte primária antes de concluir ou publicar.</li>
        </ul>
      </section>

      {/* Operadores */}
      <section className="mt-10">
        <h2 className="text-lg font-semibold text-white">Os operadores, em português claro</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {OPERATOR_GUIDE.map((g) => (
            <div key={g.op} className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
              <p className="font-mono text-sm font-semibold text-cyan-300">{g.op}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">{g.plain}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Premium */}
      <section className="mt-10 rounded-2xl border border-amber-500/40 bg-gradient-to-br from-amber-500/10 to-zinc-900/50 p-6">
        <h2 className="flex items-center gap-2 font-semibold text-white">
          <Sparkles className="h-5 w-5 text-amber-400" /> Caso já ocorrido? Os conjuntos avançados ficam no Premium
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-300">
          Este gerador é gratuito e completo para buscas do dia a dia. Quem ativa o Hunter Premium
          (código do Completo do Investigador Digital Profissional) ganha, dentro do mapa do caso,
          sequências prontas de dorks por situação — empresa recebedora do golpe, devedor e bens
          anunciados, padrão de golpe e presença pública — na ordem de uso, com o porquê de cada
          consulta e o ponto de parada.
        </p>
        <Link
          href="/premium"
          className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-amber-500 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-400 transition"
        >
          Conhecer o Hunter Premium
        </Link>
      </section>
    </div>
  );
}
