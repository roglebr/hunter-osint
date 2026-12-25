import 'server-only';
import type { DiscoveredEntity, EntityType } from './types';

// Pack Premium do curso Completo. Server-only: nomes/links nunca vão para
// bundle público, docs ou README. Nenhuma ferramenta aqui é automatizada pelo
// Hunter (sem API pública legítima sem login/captcha/chave, ou restrita):
// são pivôs guiados — o aluno abre, decide e digita só no site oficial.
export interface PremiumTool {
  id: string;
  name: string;
  url: string;
  category: string;
  restricted?: boolean;
  when: string;
  input: string;
  limit: string;
  cost: string;
  types: EntityType[];
}

export const PREMIUM_PACK: PremiumTool[] = [
  {
    id: 'e-notariado', name: 'e-Notariado — Central de Cartões de Assinatura',
    url: 'https://www.e-notariado.org.br/customer/signature-card-center',
    category: 'Oficial / Cartório',
    when: 'Validar em quais cartórios a pessoa tem cartão de firma e orientar reconhecimento de assinatura.',
    input: 'CPF ou nome completo + UF/cidade, digitado só no site oficial.',
    limit: 'Localiza cartão de firma — não é consulta geral de identidade nem de bens. Finalidade legítima, sem expor CPF de terceiro.',
    cost: 'Gratuito para localizar; ato no cartório pode ter emolumento.',
    types: ['cpf', 'name'],
  },
  {
    id: 'registro-imoveis', name: 'Registro de Imóveis do Brasil',
    url: 'https://www.registrodeimoveis.org.br/',
    category: 'Oficial / Bens urbanos',
    when: 'Certidão digital, pesquisa qualificada, Pesquisa Nacional de Bens, matrícula e calculadora de emolumentos.',
    input: 'Dados do imóvel/pessoa conforme o serviço escolhido no portal.',
    limit: 'Certidão mostra o registro, não garante bem livre/penhorável. Confirme ônus, homônimo e atualidade; execução é com advogado/juiz.',
    cost: 'Pesquisa pode ser gratuita; certidão/emolumento varia por UF/serviço.',
    types: ['cpf', 'cnpj', 'name', 'company'],
  },
  {
    id: 'registro-rural', name: 'Registro Rural',
    url: 'https://www.registrorural.com.br/',
    category: 'Bens rurais / Pago',
    when: 'Terra/garantia rural: CAR/SICAR, INCRA/SNCR, SIGEF, CAFIR/NIRF, embargos e mapa.',
    input: 'Nome, CPF/CNPJ, município/UF ou código do imóvel.',
    limit: 'Plataforma privada paga; cadastro rural não substitui matrícula do cartório e vínculo pode ser inferência — valide na fonte primária.',
    cost: 'Pago; referência anterior a partir de R$ 49,90/mês — conferir plano atual.',
    types: ['cpf', 'cnpj', 'name', 'company'],
  },
  {
    id: 'spu', name: 'Patrimônio de Todos — SPU (requerimento 38)',
    url: 'https://sistema.patrimoniodetodos.gov.br/requerimento/38',
    category: 'Oficial / Imóvel da União',
    when: 'Só imóvel da União: terreno de marinha, beira-mar/rio/ferrovia, ilha, loteamento da União, ocupação/aforamento.',
    input: 'Conta gov.br + CPF/CNPJ do responsável ou RIP, só no portal oficial. Salve print/protocolo com data.',
    limit: 'É “Consultar Dados Cadastrais de Imóvel da União”: não é certidão patrimonial do devedor, não cobre imóvel privado/cartório e vazio não prova ausência de bem/direito.',
    cost: 'Consulta oficial gratuita; pode exigir conta gov.br.',
    types: ['cpf', 'cnpj', 'name', 'company'],
  },
  {
    id: 'startme', name: 'Painel de atalhos OSINT (Start.me)',
    url: 'https://start.me/p/wMdQMQ/tools',
    category: 'Diretório curado',
    when: 'Descobrir ferramenta para uma tarefa específica e montar seu próprio painel testado.',
    input: 'Navegação por categorias — conteúdo de terceiros, não verificado link a link.',
    limit: 'Confira cada destino antes de usar: pode mudar, cobrar ou pedir dado sensível. Nunca digite senha/dado de caso em site desconhecido.',
    cost: 'Diretório gratuito; destinos podem cobrar.',
    types: [],
  },
  {
    id: 'emailosint', name: 'EmailOSINT', url: 'https://emailosint.org/',
    category: 'Restrito / E-mail', restricted: true,
    when: 'Medir exposição de e-mail próprio, consentido ou de caso legítimo documentado, e orientar troca de senha/2FA.',
    input: 'E-mail — o Hunter não envia nada; você decide e digita lá.',
    limit: 'RESTRITO: contas/vazamentos/infostealer são pista, resumo de IA pode errar. Nunca acesse conta com credencial vazada. LGPD: finalidade e mínimo necessário.',
    cost: 'Plano gratuito limitado; Pro referência US$ 29/mês — conferir atual.',
    types: ['email'],
  },
  {
    id: 'surfface', name: 'Surfface', url: 'https://surfface.com/',
    category: 'Restrito / Foto', restricted: true,
    when: 'Foto reutilizada em golpe/catfishing ou checar a própria exposição, com finalidade legítima.',
    input: 'Foto de adulto obtida licitamente — o Hunter não envia imagem.',
    limit: 'RESTRITO: menor de idade proibido. Foco EUA, semelhante/homônimo é pista. Não perseguir, expor nem decidir crédito/emprego.',
    cost: 'Gratuito limitado/pago conforme uso — conferir atual.',
    types: ['name'],
  },
  {
    id: 'lookups', name: 'Lookups.io', url: 'https://lookups.io/',
    category: 'Restrito / Pessoas', restricted: true,
    when: 'Pivotar identificador já conhecido em caso legítimo, comparando fontes lado a lado.',
    input: 'Nome, telefone, e-mail ou endereço — digitado só lá, nunca pelo Hunter.',
    limit: 'RESTRITO: foco EUA; vedado para crédito, emprego, moradia e seguro. LGPD: finalidade legítima, mínimo necessário, nada de doxxing/perseguição.',
    cost: 'Consulta inicial gratuita; perfil completo pago.',
    types: ['name', 'phone', 'email'],
  },
  {
    id: 'digga', name: 'digga', url: 'https://digga.dev/',
    category: 'Site / Domínio',
    when: 'Aprofundar site de fornecedor/loja suspeita. O Hunter já replica o núcleo: RDAP, DNS, subdomínios (crt.sh), SPF/DKIM/DMARC e histórico.',
    input: 'Domínio, subdomínio ou URL.',
    limit: 'Domínio novo é sinal, não prova de golpe; antigo pode ser sequestrado. Leitura passiva apenas — não invada nem explore falha.',
    cost: 'Gratuito/open source nas referências conferidas.',
    types: ['domain'],
  },
  {
    id: 'intelbase', name: 'IntelBase', url: 'https://intelbase.is/',
    category: 'Restrito / E-mail e username', restricted: true,
    when: 'Exposição de identificador próprio/consentido ou caso legítimo documentado, para orientar proteção.',
    input: 'E-mail ou username — o Hunter não envia nada por este pivô.',
    limit: 'RESTRITO e pago, empresa pouco identificada: cautela com pagamento e dado enviado. Nunca use credencial vazada; resultado é pista, não prova.',
    cost: 'Pago por plano — conferir atual; cautela com pagamento.',
    types: ['email', 'username'],
  },
  {
    id: 'bnmp', name: 'BNMP — Portal público do CNJ',
    url: 'https://portalbnmp.cnj.jus.br/#/captcha/',
    category: 'Processos / Pessoa',
    when: 'Conferir mandado de prisão/recaptura/internação pendente de caráter aberto, com finalidade legítima e segurança.',
    input: 'Nome completo e dados que individualizem a pessoa, só no portal oficial; pode exigir cadastro/validação.',
    limit: 'Gratuito. Mandado restrito/sigiloso não aparece: vazio não prova ausência. Não confronte pessoa procurada; achou risco, polícia/advogado.',
    cost: 'Gratuito.',
    types: ['name', 'cpf'],
  },
  {
    id: 'registro-civil', name: 'Registro Civil — CRC Nacional',
    url: 'https://www.registrocivil.org.br/',
    category: 'Pessoa / Óbito e certidões',
    when: 'Buscar certidão de nascimento/casamento/óbito e localizar cartório, inclusive desaparecido com suspeita de óbito.',
    input: 'Nome, data/período, pais, cidade/cartório se souber; cadastro no portal.',
    limit: 'Busca/2ª via pode custar emolumento estadual. Registro público não autoriza exposição desnecessária; homônimo exige conferência.',
    cost: 'Primeira certidão de nascimento/óbito gratuita por lei; 2ª via/busca varia por UF.',
    types: ['name', 'cpf'],
  },
  {
    id: 'consumidor-gov', name: 'Consumidor.gov.br — Senacon',
    url: 'https://www.consumidor.gov.br/',
    category: 'Empresa / Reputação',
    when: 'Antes de contratar/pagar fornecedor: ver se aderiu, indicadores e relatos públicos; depois, reclamar com protocolo.',
    input: 'Nome da empresa para consultar; reclamação exige conta gov.br prata/ouro.',
    limit: 'Só empresas participantes; ausência não prova golpe nem boa reputação. Relato é alegação, leia resposta e período.',
    cost: 'Gratuito.',
    types: ['company', 'cnpj', 'name'],
  },
  {
    id: 'simples-nacional', name: 'Simples Nacional — Consulta Optantes',
    url: 'https://www8.receita.fazenda.gov.br/SimplesNacional/aplicacoes.aspx?id=21',
    category: 'Empresa / Fiscal',
    when: 'Confirmar se CNPJ é optante do Simples/SIMEI, desde quando e exclusões, antes de contrato/nota.',
    input: 'CNPJ completo e captcha, só no portal da Receita.',
    limit: 'Não mostra dívida nem situação cadastral completa; regime não prova idoneidade nem capacidade de pagar.',
    cost: 'Gratuito, sem login.',
    types: ['cnpj', 'company'],
  },
  {
    id: 'sintegra', name: 'SINTEGRA — Cadastros estaduais',
    url: 'http://www.sintegra.gov.br/',
    category: 'Empresa / Fiscal estadual',
    when: 'Conferir inscrição estadual/ICMS e situação do estabelecimento na UF antes de vender/comprar mercadoria.',
    input: 'UF do estabelecimento + CNPJ ou IE e captcha na Sefaz correspondente.',
    limit: 'Cada UF tem tela/regra; nem toda empresa tem IE. Situação estadual não substitui CNPJ, contrato e pagamento seguro.',
    cost: 'Gratuito.',
    types: ['cnpj', 'company'],
  },
  {
    id: 'sicar-car', name: 'SICAR — Consulta pública do CAR',
    url: 'https://consultapublica.car.gov.br/publico/imoveis/index',
    category: 'Bens rurais / Ambiental',
    when: 'Localizar imóvel rural no mapa, situação do CAR, área e demonstrativo quando houver número do registro.',
    input: 'Número do CAR ou UF/município e navegação no mapa; sem CPF/nome do dono na consulta pública.',
    limit: 'CAR é declaratório/ambiental: não prova posse nem propriedade. Matrícula no cartório continua decisiva.',
    cost: 'Gratuito.',
    types: ['name', 'company'],
  },
  {
    id: 'incra-sncr', name: 'INCRA — Consulta pública SNCR',
    url: 'https://sncr.serpro.gov.br/sncr-web/consultaPublica.jsf',
    category: 'Bens rurais / Cadastro',
    when: 'Relação de imóveis rurais cadastrados por UF/município e código do imóvel para cruzar com matrícula/CCIR.',
    input: 'UF e município na consulta pública; serviços do titular exigem gov.br.',
    limit: 'Cadastro declaratório não reconhece domínio/propriedade; código sozinho não prova bem penhorável.',
    cost: 'Consulta gratuita; CCIR pode ter taxa de serviços cadastrais.',
    types: ['name', 'company'],
  },
  {
    id: 'anac-rab', name: 'ANAC — Registro Aeronáutico Brasileiro',
    url: 'https://aeronaves.anac.gov.br/',
    category: 'Bens / Aeronave',
    when: 'Aeronave apareceu no caso: proprietário/operador, modelo, série, gravame e aeronavegabilidade pela matrícula.',
    input: 'Matrícula da aeronave (ex.: PR-XXX), só no site oficial.',
    limit: 'Consulta por aeronave, não busca patrimonial por pessoa. Proprietário pode ser banco/leasing; gravame muda a leitura.',
    cost: 'Gratuito.',
    types: ['name', 'company', 'placa'],
  },
  {
    id: 'antt-rntrc', name: 'ANTT — Consulta pública RNTRC',
    url: 'https://www.gov.br/pt-br/servicos/consultar-situacao-de-transportador-no-rntrc',
    category: 'Empresa / Transporte',
    when: 'Antes de contratar frete/transportador: situação RNTRC e vínculo veículo-transportador.',
    input: 'RNTRC ou CPF/CNPJ; veículo exige placa + documento/RNTRC.',
    limit: 'Ativo permite transportar, não garante entrega/seguro do caso. Confira contrato, placa e recebedor do Pix.',
    cost: 'Gratuito.',
    types: ['cpf', 'cnpj', 'company', 'placa'],
  },
  {
    id: 'oab-cna', name: 'OAB — Cadastro Nacional dos Advogados',
    url: 'https://cna.oab.org.br/',
    category: 'Pessoa / Profissional',
    when: 'Golpe do falso advogado ou contratação: conferir inscrição, seccional e situação antes de pagar honorários.',
    input: 'Nome ou número de inscrição + seccional, só no site oficial.',
    limit: 'Inscrição ativa não prova que quem chamou é o advogado; confirme canal oficial e nunca pague urgência por mensagem.',
    cost: 'Gratuito.',
    types: ['name'],
  },
  {
    id: 'cfm-medicos', name: 'CFM — Busca por Médicos',
    url: 'https://portal.cfm.org.br/busca-medicos',
    category: 'Pessoa / Profissional',
    when: 'Conferir CRM ativo, UF, foto e especialidade/RQE antes de consulta, procedimento ou pagamento.',
    input: 'Nome ou CRM + UF.',
    limit: 'Registro ativo não valida promessa de cura nem canal de contato; compare foto/dados e desconfie de urgência.',
    cost: 'Gratuito.',
    types: ['name'],
  },
  {
    id: 'cfp-psicologos', name: 'CFP — Cadastro Nacional de Psicólogos',
    url: 'https://cadastro.cfp.org.br/cfp/',
    category: 'Pessoa / Profissional',
    when: 'Conferir registro CRP e situação antes de contratar atendimento/documento psicológico.',
    input: 'Nome completo ou número de registro.',
    limit: 'Cadastro pode depender de autorização/atualização regional; divergência se confirma no CRP da UF.',
    cost: 'Gratuito.',
    types: ['name'],
  },
  {
    id: 'confea-crea', name: 'Confea/Crea — registro de engenharia',
    url: 'https://www.confea.org.br/',
    category: 'Pessoa / Profissional',
    when: 'Obra/laudo/ART: localizar o Crea da jurisdição e conferir registro/atribuições do responsável técnico.',
    input: 'Nome, registro e UF da atividade; consulta final no Crea regional.',
    limit: 'Não há uma busca nacional única equivalente para tudo; registro sem ART/atribuição compatível não basta.',
    cost: 'Consulta gratuita; certidões podem custar.',
    types: ['name', 'company'],
  },
  {
    id: 'epieos', name: 'Epieos', url: 'https://epieos.com/',
    category: 'Restrito / E-mail e telefone', restricted: true,
    when: 'Exposição de e-mail/telefone próprio, consentido ou caso legítimo documentado; módulos de contas vinculadas.',
    input: 'E-mail ou telefone com DDI — Hunter não envia nada.',
    limit: 'RESTRITO, uso profissional: resultado não verificado é pista. LGPD/finalidade mínima; nunca perseguir, expor ou decidir crédito/emprego.',
    cost: 'Member gratuito limitado; Osinter referência €29,99/mês — conferir atual.',
    types: ['email', 'phone'],
  },
  {
    id: 'invid', name: 'InVID WeVerify VeraAI',
    url: 'https://chromewebstore.google.com/detail/fake-news-debunker-invid/mhccpoafgdgbhnjfhkcmgknndkeenfhe',
    category: 'Imagem / Vídeo',
    when: 'Vídeo/foto de golpe ou notícia falsa: keyframes, busca reversa, metadados, lupa, OCR e filtros forenses.',
    input: 'URL ou arquivo no navegador, instalando só da loja oficial.',
    limit: 'Extensão gratuita; alguns recursos pedem registro. Keyframe igual prova reuso, não autoria nem contexto completo.',
    cost: 'Gratuito.',
    types: ['domain', 'texto'],
  },
  {
    id: 'osint-framework', name: 'OSINT Framework',
    url: 'https://osintframework.com/',
    category: 'Diretório curado',
    when: 'Mapa de ferramentas por ponto de partida: username, e-mail, domínio, empresa, transporte e mais.',
    input: 'Navegação por categorias; confira marcadores de registro/instalação.',
    limit: 'Diretório de terceiros: link pode envelhecer, cobrar ou ser inadequado. Valide legalidade antes de digitar dado.',
    cost: 'Diretório gratuito; destinos variam.',
    types: [],
  },
  {
    id: 'osint-brazuca', name: 'OSINT Brazuca',
    url: 'https://github.com/osintbrazuca/OSINT-Brazuca',
    category: 'Diretório Brasil',
    when: 'Descobrir fonte brasileira por tipo de entrada: desaparecidos, processos, imóveis, eleitoral, telecom e dados abertos.',
    input: 'Navegação no catálogo; depois abra a fonte oficial indicada.',
    limit: 'Catálogo comunitário, não fonte primária. Ignore atalho de força bruta/dado sensível; confirme no órgão oficial e LGPD.',
    cost: 'Gratuito/open source; destinos variam.',
    types: [],
  },
  {
    id: 'censys', name: 'Censys Search', url: 'https://search.censys.io/',
    category: 'Domínio / Infraestrutura',
    when: 'Site/empresa suspeita: hosts, serviços e certificados ligados a domínio/IP, como segunda leitura do Hunter.',
    input: 'Domínio, IP ou certificado; conta pode ser exigida.',
    limit: 'Leitura passiva apenas: não explore porta/serviço. Dado de varredura pode estar velho e não prova autoria do golpe.',
    cost: 'Conta gratuita limitada; planos pagos — conferir atual.',
    types: ['domain', 'ip', 'company'],
  },
  {
    id: 'dnsdumpster', name: 'DNSDumpster', url: 'https://dnsdumpster.com/',
    category: 'Domínio / Infraestrutura',
    when: 'Mapa rápido de subdomínios, registros DNS e hospedagem de loja/fornecedor suspeito.',
    input: 'Domínio, só no site oficial.',
    limit: 'Índice passivo incompleto: ausência de subdomínio não prova nada. Não acesse painel/admin descoberto.',
    cost: 'Gratuito com limites; API/plano pode custar.',
    types: ['domain', 'company'],
  },

];

export function premiumPackPivots(type: EntityType): DiscoveredEntity[] {
  return PREMIUM_PACK.filter((t) => t.types.includes(type)).map((t) => ({
    type: 'social' as const,
    label: `Premium: ${t.name}`,
    value: t.url,
    relation: `Pack Premium — ${t.category}`,
    subtitle: `${t.when} Entrada: ${t.input} Limite: ${t.limit} O Hunter não automatiza nem envia dados; abra e confira manualmente.`,
    source: 'Pack Premium',
    confidence: 'possível' as const,
  }));
}

// Defesa em profundidade: básico nunca carrega nome/link do pack, mesmo vindo
// de cache antigo ou de fonte que cite a ferramenta.
const PACK_HOSTS = PREMIUM_PACK.map((t) => new URL(t.url).hostname.replace(/^www\./, ''));
const PACK_NAMES = /emailosint|intelbase|surfface|lookups\.io|digga|e-notariado|registrodeimoveis|registrorural|patrimoniodetodos|start\.me|portalbnmp|registrocivil\.org|consumidor\.gov|simplesnacional|sintegra|consultapublica\.car|sncr\.serpro|aeronaves\.anac|consultapublica\.antt|cna\.oab|busca-medicos|cadastro\.cfp|confea\.org|epieos|invid|osintframework|osint-brazuca|censys|dnsdumpster/i;
export function isPremiumPackDiscovery(d: DiscoveredEntity): boolean {
  const text = `${d.label} ${d.value} ${d.source} ${d.sourceUrl ?? ''}`;
  if (PACK_NAMES.test(text)) return true;
  return PACK_HOSTS.some((h) => text.includes(h));
}
