// Gerador de Google dorks seguros (fontes públicas indexadas).
// Módulo compartilhado entre a UI pública (/dorks) e os testes em scripts/.
// Regra da casa: nada de área restrita, vazamento, senha ou dado pessoal
// sensível — a entrada é barrada antes de gerar qualquer consulta.

export const OBJECTIVES = [
  { id: 'pessoa', label: 'Pessoa', hint: 'Menções públicas a um nome: notícias, redes, diários e documentos indexados.' },
  { id: 'empresa', label: 'Empresa', hint: 'Reputação, reclamações, contratos públicos e presença da empresa na web.' },
  { id: 'documento', label: 'Documento público', hint: 'Editais, diários oficiais e arquivos públicos (PDF, planilhas) sobre um assunto.' },
  { id: 'rede-social', label: 'Rede social', hint: 'Perfis e menções públicas de um nome ou @usuário nas principais redes.' },
  { id: 'site', label: 'Site / domínio', hint: 'O que o Google já indexou de um site e quem menciona a marca fora dele.' },
];

export const FILETYPES = ['', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'txt', 'csv'];

// Termos que transformam a busca em caça a vazamento/área restrita/doxxing.
// Se aparecerem em qualquer campo, nenhuma dork é gerada.
const BLOCKED = [
  /\bsenha(s)?\b/i, /\bpassword(s)?\b/i, /\bpasswd\b/i, /\bcredential(s)?\b/i,
  /\bvazament/i, /\bleak(ed|s)?\b/i, /\bdump(s)?\b/i, /\bcombo ?list\b/i,
  /index of/i, /\binurl\s*:\s*(admin|login|backup|config|private|senha)/i,
  /\bintitle\s*:\s*(index of|login|admin)/i, /\bfiletype\s*:\s*(sql|env|bak|log|key|pem)\b/i,
  /\bcpf\b/i, /\brg\b\s*\d/i, /\bcnh\b/i, /\bendere[çc]o (pessoal|residencial|particular)\b/i,
  /\btelefone (pessoal|particular|privado)\b/i, /\bwhatsapp (pessoal|particular|privado)\b/i,
  /\bdoxx/i, /\bdados? (vazados|roubados|hackeados)\b/i, /\bbanco de dados vazado\b/i,
];
const CPF_PATTERN = /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/;

export function clean(value, max = 80) {
  return String(value ?? '')
    .replace(/["“”'`]/g, ' ')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\b(site|filetype|intitle|inurl|intext|cache|related)\s*:/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

export function cleanDomain(value) {
  const d = clean(value, 100).toLowerCase()
    .replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#\s]/)[0];
  return /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(d) ? d : '';
}

function termsList(value) {
  return clean(value, 160).split(/[,;]/).map((t) => t.trim()).filter(Boolean).slice(0, 6);
}

/** Retorna o motivo do bloqueio (texto leigo) ou null se a entrada é segura. */
export function blockedReason(fields) {
  const all = Object.values(fields ?? {}).join(' ');
  if (CPF_PATTERN.test(all)) {
    return 'Parece haver um CPF nos campos. O gerador não monta buscas por CPF ou documento pessoal: isso expõe dado sensível de terceiros e fere a LGPD. Busque pelo nome público e confirme identidade em fonte oficial.';
  }
  if (BLOCKED.some((re) => re.test(all))) {
    return 'Um dos termos pede vazamento, senha, área restrita ou dado pessoal privado. O Hunter só monta buscas em páginas públicas indexadas — reformule com nome, empresa, cidade ou assunto público.';
  }
  return null;
}

const q = (v, exact) => (exact && v.includes(' ') ? `"${v}"` : exact ? `"${v}"` : v);
const orGroup = (items) => `(${items.join(' OR ')})`;

/**
 * fields: { nome, empresa, dominio, cidade, termos, excluir }
 * options: { exact=true, filetype='' }
 * Retorna [{ id, title, query, explanation, operators[] }]
 */
export function buildDorks(objective, fields = {}, options = {}) {
  const exact = options.exact !== false;
  const filetype = FILETYPES.includes(options.filetype) ? options.filetype : '';
  const nome = clean(fields.nome);
  const empresa = clean(fields.empresa);
  const cidade = clean(fields.cidade, 60);
  const dominio = cleanDomain(fields.dominio);
  const termos = termsList(fields.termos);
  const excluir = termsList(fields.excluir);
  const tail = [
    ...(filetype ? [`filetype:${filetype}`] : []),
    ...excluir.map((t) => `-${q(t, exact)}`),
  ].join(' ');
  const withTail = (base) => [base, tail].filter(Boolean).join(' ');
  const out = [];
  const add = (id, title, query, explanation, operators) => {
    if (query && query.trim()) out.push({ id, title, query: query.trim(), explanation, operators });
  };
  const subject = nome || empresa;
  const termsOr = termos.length ? orGroup(termos.map((t) => q(t, exact))) : '';

  if (objective === 'pessoa' && nome) {
    add('pessoa-exata', 'Nome exato' + (cidade ? ' + cidade' : ''),
      withTail([q(nome, exact), cidade && q(cidade, exact)].filter(Boolean).join(' ')),
      'Aspas obrigam o Google a achar o nome escrito exatamente assim' + (cidade ? ', junto da cidade — isso corta quase todos os homônimos (pessoas diferentes com o mesmo nome).' : '. Se vier muito homônimo, preencha a cidade.'),
      ['aspas', ...(cidade ? ['cidade'] : [])]);
    if (termos.length) add('pessoa-termos', 'Nome + contexto (OR)',
      withTail(`${q(nome, exact)} ${termsOr}`),
      'O OR aceita qualquer um dos termos de contexto (profissão, empresa, bairro). Bom para confirmar se a menção é da pessoa certa.',
      ['aspas', 'OR']);
    add('pessoa-redes', 'Perfis nas redes sociais',
      withTail(`${q(nome, exact)} ${orGroup(['site:instagram.com', 'site:facebook.com', 'site:linkedin.com', 'site:x.com', 'site:tiktok.com'])}`),
      'site: limita a busca àqueles endereços. Só aparece perfil público indexado — perfil fechado não entra, e nome igual não prova que é a mesma pessoa.',
      ['site:', 'OR']);
    add('pessoa-fora-redes', 'Menções fora das redes sociais',
      withTail(`${q(nome, exact)}${cidade ? ' ' + q(cidade, exact) : ''} -site:instagram.com -site:facebook.com -site:x.com -site:tiktok.com`),
      'O sinal de menos exclui as redes e sobra notícia, site de empresa, diário e página institucional — onde a menção costuma ter mais peso.',
      ['exclusão (-)']);
    add('pessoa-oficial', 'Fontes oficiais (.gov.br e tribunais .jus.br)',
      withTail(`${q(nome, exact)} ${orGroup(['site:gov.br', 'site:jus.br'])}`),
      'Procura o nome só em páginas do governo e do Judiciário: nomeações, diários, processos públicos. É pista forte, mas confirme sempre no documento original.',
      ['site:', 'OR']);
    add('pessoa-pdf', 'Documentos públicos em PDF',
      withTail(`${q(nome, exact)}${filetype ? '' : ' filetype:pdf'}`),
      'filetype:pdf acha só arquivos PDF indexados (listas, atas, editais, relatórios). Documento pessoal não deveria estar público — se achar um, não baixe nem repasse.',
      ['filetype:']);
  }

  if (objective === 'empresa' && empresa) {
    add('empresa-exata', 'Empresa exata' + (cidade ? ' + cidade' : ''),
      withTail([q(empresa, exact), cidade && q(cidade, exact)].filter(Boolean).join(' ')),
      'Nome exato entre aspas' + (cidade ? ' com a cidade separa filiais e empresas de nome parecido.' : '. Preencha a cidade se houver empresas homônimas.'),
      ['aspas', ...(cidade ? ['cidade'] : [])]);
    add('empresa-reclamacoes', 'Reclamações e avaliações',
      withTail(`${q(empresa, exact)} ${orGroup(['site:reclameaqui.com.br', 'site:consumidor.gov.br'])}`),
      'Só nos dois canais públicos de reclamação mais usados no Brasil. Reclamação é relato de um lado só: leia a resposta da empresa e a nota antes de concluir.',
      ['site:', 'OR']);
    add('empresa-gov', 'Contratos, licitações e editais (.gov.br)',
      withTail(`${q(empresa, exact)} ${orGroup(['licitação', 'contrato', 'edital', 'pregão'])} site:gov.br`),
      'Mostra onde a empresa aparece em páginas do governo: quem vende para o poder público deixa rastro em edital e contrato. Confira o documento, não só o trecho da busca.',
      ['site:', 'OR']);
    add('empresa-noticias', 'Notícias e menções na imprensa',
      withTail(`${q(empresa, exact)}${cidade ? ' ' + q(cidade, exact) : ''} -site:instagram.com -site:facebook.com${dominio ? ` -site:${dominio}` : ''}`),
      'Tira as redes e o site da própria empresa: sobra o que terceiros publicaram sobre ela. É o termômetro de reputação mais honesto.',
      ['exclusão (-)']);
    add('empresa-redes', 'Perfis oficiais nas redes',
      withTail(`${q(empresa, exact)} ${orGroup(['site:instagram.com', 'site:facebook.com', 'site:linkedin.com', 'site:youtube.com'])}`),
      'Ajuda a achar o perfil oficial e a desconfiar de perfil falso com nome parecido. Confira seguidores, data de criação e link na bio.',
      ['site:', 'OR']);
    add('empresa-pdf', 'Documentos públicos em PDF',
      withTail(`${q(empresa, exact)}${filetype ? '' : ' filetype:pdf'}`),
      'Catálogos, relatórios, atas e editais em PDF que o Google indexou. Útil para achar CNPJ público, endereço comercial e sócios citados em documento oficial.',
      ['filetype:']);
  }

  if (objective === 'documento' && (termos.length || subject)) {
    const assunto = termos.length ? termos.map((t) => q(t, exact)).join(' ') : q(subject, exact);
    add('doc-edital', 'Edital no título, em PDF',
      withTail(`intitle:edital ${assunto}${filetype ? '' : ' filetype:pdf'}`),
      'intitle: exige a palavra no título da página. Combinado com PDF, vai direto ao arquivo do edital em vez de notícia sobre ele.',
      ['intitle:', 'filetype:']);
    add('doc-gov', 'Só em sites do governo (.gov.br)',
      withTail(`${assunto} site:gov.br${cidade ? ' ' + q(cidade, exact) : ''}`),
      'Fonte primária: o que o órgão publicou, sem intermediário. Se não achar aqui, desconfie de resumo de terceiros.',
      ['site:']);
    add('doc-diario', 'Diários oficiais',
      withTail(`${assunto} ${orGroup(['"diário oficial"', 'DOU', 'site:in.gov.br'])}`),
      'Nomeação, contrato e ato oficial saem no diário. A busca junta a expressão e o site da Imprensa Nacional.',
      ['OR', 'site:']);
    add('doc-url', 'Assunto no endereço da página (inurl:)',
      withTail(`inurl:${clean(termos[0] || subject, 40).split(' ')[0].toLowerCase()} ${assunto}`),
      'inurl: procura a palavra no próprio link. Página de edital costuma ter "edital" ou o assunto no endereço — sinal de que é a página certa.',
      ['inurl:']);
    add('doc-arquivos', 'Qualquer arquivo público (PDF, Word, planilha)',
      withTail(`${assunto} ${orGroup(['filetype:pdf', 'filetype:doc', 'filetype:xls', 'filetype:csv'])}`),
      'O OR entre tipos de arquivo acha lista, planilha e documento de uma vez. Planilha pública com dado pessoal é problema de quem publicou: não repasse.',
      ['filetype:', 'OR']);
    if (subject) add('doc-orgao', 'Assunto + órgão/empresa responsável',
      withTail(`${assunto} ${q(subject, exact)}`),
      'Juntar quem publicou separa o documento certo dos parecidos de outros órgãos e cidades.',
      ['aspas']);
  }

  if (objective === 'rede-social' && subject) {
    const usuario = clean(fields.nome || fields.empresa, 40).replace(/^@/, '').replace(/\s+/g, '');
    add('rede-perfis', 'Perfis com esse nome nas redes',
      withTail(`${q(subject, exact)} ${orGroup(['site:instagram.com', 'site:facebook.com', 'site:linkedin.com', 'site:x.com', 'site:tiktok.com', 'site:youtube.com'])}`),
      'Uma busca só varre as seis redes. Perfil público indexado aparece; perfil fechado ou recém-criado pode não aparecer — ausência aqui não prova que não existe.',
      ['site:', 'OR']);
    if (usuario) add('rede-usuario', '@usuário no endereço do perfil (inurl:)',
      withTail(`${orGroup(['site:instagram.com', 'site:tiktok.com', 'site:x.com', 'site:youtube.com', 'site:github.com'])} inurl:${usuario.toLowerCase()}`),
      'inurl: acha o @ dentro do link do perfil, mesmo quando o nome de exibição é outro. Mesmo @ em redes diferentes pode ser de pessoas diferentes — confirme foto e contexto.',
      ['inurl:', 'site:', 'OR']);
    add('rede-titulo', 'Nome no título do perfil (intitle:)',
      withTail(`intitle:${q(subject, exact)} ${orGroup(['site:linkedin.com', 'site:facebook.com', 'site:instagram.com'])}`),
      'O título da página de perfil costuma ser o nome da pessoa. Exigir o nome no título corta post que só menciona a pessoa.',
      ['intitle:', 'site:']);
    add('rede-mencoes', 'Menções fora das redes',
      withTail(`${q(subject, exact)} -site:instagram.com -site:facebook.com -site:x.com -site:tiktok.com -site:youtube.com`),
      'O que sites, notícias e blogs falaram desse nome, sem o ruído das próprias redes.',
      ['exclusão (-)']);
  }

  if (objective === 'site' && dominio) {
    add('site-tudo', 'Tudo que o Google indexou do site',
      withTail(`site:${dominio}`),
      'site: sozinho lista as páginas do domínio que estão no índice. É o mapa público do site — página fora daqui ou não existe ou está escondida do Google.',
      ['site:']);
    if (termos.length) add('site-assunto', 'Assunto dentro do site (intitle: + inurl:)',
      withTail(`site:${dominio} ${orGroup([`intitle:${q(termos[0], exact)}`, `inurl:${clean(termos[0], 40).split(' ')[0].toLowerCase()}`])} ${termos.slice(1).map((t) => q(t, exact)).join(' ')}`.trim()),
      'Dentro do domínio, exige o assunto no título ou no endereço: acha a página certa sem rolar o site inteiro.',
      ['site:', 'intitle:', 'inurl:', 'OR']);
    add('site-arquivos', 'Arquivos públicos do site (PDF e planilhas)',
      withTail(`site:${dominio} ${orGroup(['filetype:pdf', 'filetype:xls', 'filetype:csv', 'filetype:doc'])}`),
      'Relatórios, tabelas e documentos que o próprio site publicou e o Google indexou. Se houver dado pessoal aí, avise o dono — não baixe nem compartilhe.',
      ['site:', 'filetype:', 'OR']);
    add('site-institucional', 'Páginas institucionais (sobre, contato, equipe)',
      withTail(`site:${dominio} ${orGroup(['sobre', 'contato', 'equipe', 'quem-somos'])}`),
      'Quem está por trás do site, segundo o próprio site: razão social, endereço comercial e canais oficiais para conferir se a loja/empresa é real.',
      ['site:', 'OR']);
    if (subject) add('site-mencoes', 'Quem menciona a marca fora do site',
      withTail(`${q(subject, exact)} -site:${dominio}`),
      'Exclui o domínio oficial e mostra o que o resto da web diz da marca: notícia, reclamação, concorrente e perfil falso.',
      ['exclusão (-)']);
  }

  return out;
}

export function googleUrl(query) {
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

export const PRESETS = [
  { id: 'preset-pessoa-cidade', label: 'Pessoa na cidade', objective: 'pessoa', fields: { cidade: '' }, options: { exact: true, filetype: '' }, hint: 'Nome exato + cidade para separar homônimos.' },
  { id: 'preset-empresa-gov', label: 'Empresa em contrato público', objective: 'empresa', fields: {}, options: { exact: true, filetype: '' }, hint: 'Licitações, contratos e reclamações da empresa.' },
  { id: 'preset-edital', label: 'Edital / documento oficial', objective: 'documento', fields: {}, options: { exact: true, filetype: 'pdf' }, hint: 'Edital e diário oficial em PDF, na fonte.' },
  { id: 'preset-perfil', label: 'Achar perfil público', objective: 'rede-social', fields: {}, options: { exact: true, filetype: '' }, hint: 'Nome e @usuário nas principais redes.' },
  { id: 'preset-site', label: 'Mapa público de um site', objective: 'site', fields: {}, options: { exact: true, filetype: '' }, hint: 'Páginas, arquivos e menções de um domínio.' },
];

export const OPERATOR_GUIDE = [
  { op: '"aspas"', plain: 'Frase exata: o Google só traz páginas com as palavras juntas, na mesma ordem. É o operador que mais corta homônimo.' },
  { op: 'site:', plain: 'Limita a um endereço: site:gov.br só traz páginas do governo; site:instagram.com, só perfis e posts públicos daquela rede.' },
  { op: 'filetype:', plain: 'Só um tipo de arquivo: filetype:pdf acha o documento em si, não a notícia sobre ele.' },
  { op: 'intitle:', plain: 'A palavra precisa estar no título da página — bom para edital e perfil, cujo título é o nome.' },
  { op: 'inurl:', plain: 'A palavra precisa estar no endereço (link). Perfil tem o @ no link; página de edital costuma ter "edital" no link.' },
  { op: '-menos', plain: 'Exclui: -site:facebook.com tira aquela rede do resultado; -vaga tira anúncio de emprego.' },
  { op: 'OR', plain: 'Aceita qualquer uma das opções entre parênteses: (licitação OR contrato OR edital) acha qualquer um dos três.' },
];
