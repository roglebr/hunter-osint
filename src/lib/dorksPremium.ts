// Conjuntos avançados de dorks por caso — SOMENTE servidor, renderizados
// dentro de /premium/mapa após hasPremium(). Nunca importar em componente
// público/client: os modelos não podem ir no bundle gratuito.
// Fontes públicas indexadas apenas; placeholders são trocados no /dorks.

export interface AdvancedDorkSet {
  id: string;
  title: string;
  when: string;
  steps: { query: string; why: string }[];
  stop: string;
}

export const ADVANCED_DORK_SETS: AdvancedDorkSet[] = [
  {
    id: 'recebedor-empresa',
    title: 'Empresa recebedora do golpe / da dívida',
    when: 'Você tem nome ou CNPJ público da empresa que recebeu o Pix e precisa saber se ela existe de verdade, quem responde por ela e se há outras vítimas.',
    steps: [
      { query: '"[EMPRESA]" "[CIDADE]"', why: 'Existência e homônimos: empresa real deixa rastro local (endereço comercial, notícia, vaga).' },
      { query: '"[EMPRESA]" (site:reclameaqui.com.br OR site:consumidor.gov.br)', why: 'Outras vítimas e padrão de reclamação — relato é pista, leia a resposta e a nota.' },
      { query: '"[EMPRESA]" (licitação OR contrato OR edital) site:gov.br', why: 'Contrato público indica empresa operante e dá documento primário para o relatório.' },
      { query: '"[EMPRESA]" filetype:pdf', why: 'Atas, catálogos e documentos oficiais indexados com razão social e endereço comercial.' },
      { query: '"[EMPRESA]" -site:[DOMÍNIO] -site:instagram.com -site:facebook.com', why: 'O que terceiros dizem, sem o marketing da própria empresa.' },
    ],
    stop: 'Pare se o resultado for dado pessoal de sócio (endereço residencial, telefone particular): registre só o que é público e comercial, e confirme sócio em fonte oficial antes de citar no relatório.',
  },
  {
    id: 'devedor-bens',
    title: 'Devedor: menções públicas e bens anunciados',
    when: 'Devedor identificado por nome público e você procura atividade econômica visível (empresa, anúncio de bem, processo público) para cobrar ou judicializar.',
    steps: [
      { query: '"[NOME]" "[CIDADE]"', why: 'Base sem homônimo: tudo que vier depois é conferido contra esta lista.' },
      { query: '"[NOME]" (site:gov.br OR site:jus.br)', why: 'Nomeação, diário e processo público — fonte primária, não agregador.' },
      { query: '"[NOME]" (empresa OR sócio OR proprietário OR vende) "[CIDADE]"', why: 'Atividade econômica pública ligada ao nome; cada achado vira hipótese até confirmar.' },
      { query: '"[NOME]" (site:olx.com.br OR site:webmotors.com.br OR site:zapimoveis.com.br)', why: 'Bem anunciado publicamente pelo próprio devedor é pista de patrimônio — guarde data e link, sem abordar o anúncio.' },
      { query: '"[NOME]" filetype:pdf', why: 'Listas e documentos oficiais indexados que citam o nome.' },
    ],
    stop: 'Anúncio e menção não provam propriedade nem que é a mesma pessoa. Sem confirmação em fonte primária, entra no relatório como pista com confiança baixa — nunca como bem localizado.',
  },
  {
    id: 'golpe-padrao',
    title: 'Padrão do golpe: outras vítimas e páginas clones',
    when: 'Loja, perfil ou site falso aplicou o golpe e você quer saber se há outras vítimas e páginas irmãs do mesmo esquema.',
    steps: [
      { query: '"[EMPRESA]" (golpe OR fraude OR "não entregou" OR reclamação)', why: 'Relatos públicos de outras vítimas com o mesmo nome usado no golpe.' },
      { query: 'site:[DOMÍNIO]', why: 'Mapa do que o Google indexou do site falso: páginas, produtos e textos reutilizados.' },
      { query: '"[TRECHO DO TEXTO DO SITE]" -site:[DOMÍNIO]', why: 'Frase exata do site clone acha cópias do mesmo esquema em outros domínios.' },
      { query: '"[EMPRESA]" (site:instagram.com OR site:facebook.com OR site:tiktok.com)', why: 'Perfis que usam a marca — oficial e falso lado a lado para comparar data e seguidores.' },
    ],
    stop: 'Não interaja com página clone nem teste compra. Preserve print com data e URL, denuncie na plataforma e junte ao boletim de ocorrência.',
  },
  {
    id: 'pessoa-desaparecida-publica',
    title: 'Pessoa: presença pública recente',
    when: 'Busca legítima por pessoa (familiar, devedor citado em processo, testemunha) usando só presença pública que ela mesma expôs.',
    steps: [
      { query: '"[NOME]" "[CIDADE]"', why: 'Menções recentes com contexto local, sem homônimo.' },
      { query: '"[NOME]" (site:instagram.com OR site:facebook.com OR site:linkedin.com OR site:x.com)', why: 'Perfis públicos; atividade recente é pista de localização geral, não endereço.' },
      { query: '"[NOME]" (site:gov.br OR site:jus.br)', why: 'Registro oficial público: nomeação, convocação, processo.' },
      { query: '"[NOME]" -site:instagram.com -site:facebook.com -site:x.com', why: 'Notícia e página institucional fora das redes.' },
    ],
    stop: 'Endereço residencial, rotina e telefone particular são doxxing mesmo se estiverem indexados: não colete, não repasse. Risco à pessoa = pare e acione a autoridade.',
  },
];
