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
    types: ['cpf', 'name'],
  },
  {
    id: 'registro-imoveis', name: 'Registro de Imóveis do Brasil',
    url: 'https://www.registrodeimoveis.org.br/',
    category: 'Oficial / Bens urbanos',
    when: 'Certidão digital, pesquisa qualificada, Pesquisa Nacional de Bens, matrícula e calculadora de emolumentos.',
    input: 'Dados do imóvel/pessoa conforme o serviço escolhido no portal.',
    limit: 'Certidão mostra o registro, não garante bem livre/penhorável. Confirme ônus, homônimo e atualidade; execução é com advogado/juiz.',
    types: ['cpf', 'cnpj', 'name', 'company'],
  },
  {
    id: 'registro-rural', name: 'Registro Rural',
    url: 'https://www.registrorural.com.br/',
    category: 'Bens rurais / Pago',
    when: 'Terra/garantia rural: CAR/SICAR, INCRA/SNCR, SIGEF, CAFIR/NIRF, embargos e mapa.',
    input: 'Nome, CPF/CNPJ, município/UF ou código do imóvel.',
    limit: 'Plataforma privada paga; cadastro rural não substitui matrícula do cartório e vínculo pode ser inferência — valide na fonte primária.',
    types: ['cpf', 'cnpj', 'name', 'company'],
  },
  {
    id: 'spu', name: 'Patrimônio de Todos — SPU (requerimento 38)',
    url: 'https://sistema.patrimoniodetodos.gov.br/requerimento/38',
    category: 'Oficial / Imóvel da União',
    when: 'Só imóvel da União: terreno de marinha, beira-mar/rio/ferrovia, ilha, loteamento da União, ocupação/aforamento.',
    input: 'Conta gov.br + CPF/CNPJ do responsável ou RIP, só no portal oficial. Salve print/protocolo com data.',
    limit: 'É “Consultar Dados Cadastrais de Imóvel da União”: não é certidão patrimonial do devedor, não cobre imóvel privado/cartório e vazio não prova ausência de bem/direito.',
    types: ['cpf', 'cnpj', 'name', 'company'],
  },
  {
    id: 'startme', name: 'Painel de atalhos OSINT (Start.me)',
    url: 'https://start.me/p/wMdQMQ/tools',
    category: 'Diretório curado',
    when: 'Descobrir ferramenta para uma tarefa específica e montar seu próprio painel testado.',
    input: 'Navegação por categorias — conteúdo de terceiros, não verificado link a link.',
    limit: 'Confira cada destino antes de usar: pode mudar, cobrar ou pedir dado sensível. Nunca digite senha/dado de caso em site desconhecido.',
    types: [],
  },
  {
    id: 'emailosint', name: 'EmailOSINT', url: 'https://emailosint.org/',
    category: 'Restrito / E-mail', restricted: true,
    when: 'Medir exposição de e-mail próprio, consentido ou de caso legítimo documentado, e orientar troca de senha/2FA.',
    input: 'E-mail — o Hunter não envia nada; você decide e digita lá.',
    limit: 'RESTRITO: contas/vazamentos/infostealer são pista, resumo de IA pode errar. Nunca acesse conta com credencial vazada. LGPD: finalidade e mínimo necessário.',
    types: ['email'],
  },
  {
    id: 'surfface', name: 'Surfface', url: 'https://surfface.com/',
    category: 'Restrito / Foto', restricted: true,
    when: 'Foto reutilizada em golpe/catfishing ou checar a própria exposição, com finalidade legítima.',
    input: 'Foto de adulto obtida licitamente — o Hunter não envia imagem.',
    limit: 'RESTRITO: menor de idade proibido. Foco EUA, semelhante/homônimo é pista. Não perseguir, expor nem decidir crédito/emprego.',
    types: ['name'],
  },
  {
    id: 'lookups', name: 'Lookups.io', url: 'https://lookups.io/',
    category: 'Restrito / Pessoas', restricted: true,
    when: 'Pivotar identificador já conhecido em caso legítimo, comparando fontes lado a lado.',
    input: 'Nome, telefone, e-mail ou endereço — digitado só lá, nunca pelo Hunter.',
    limit: 'RESTRITO: foco EUA; vedado para crédito, emprego, moradia e seguro. LGPD: finalidade legítima, mínimo necessário, nada de doxxing/perseguição.',
    types: ['name', 'phone', 'email'],
  },
  {
    id: 'digga', name: 'digga', url: 'https://digga.dev/',
    category: 'Site / Domínio',
    when: 'Aprofundar site de fornecedor/loja suspeita. O Hunter já replica o núcleo: RDAP, DNS, subdomínios (crt.sh), SPF/DKIM/DMARC e histórico.',
    input: 'Domínio, subdomínio ou URL.',
    limit: 'Domínio novo é sinal, não prova de golpe; antigo pode ser sequestrado. Leitura passiva apenas — não invada nem explore falha.',
    types: ['domain'],
  },
  {
    id: 'intelbase', name: 'IntelBase', url: 'https://intelbase.is/',
    category: 'Restrito / E-mail e username', restricted: true,
    when: 'Exposição de identificador próprio/consentido ou caso legítimo documentado, para orientar proteção.',
    input: 'E-mail ou username — o Hunter não envia nada por este pivô.',
    limit: 'RESTRITO e pago, empresa pouco identificada: cautela com pagamento e dado enviado. Nunca use credencial vazada; resultado é pista, não prova.',
    types: ['email', 'username'],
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
const PACK_NAMES = /emailosint|intelbase|surfface|lookups\.io|digga|e-notariado|registrodeimoveis|registrorural|patrimoniodetodos|start\.me/i;
export function isPremiumPackDiscovery(d: DiscoveredEntity): boolean {
  const text = `${d.label} ${d.value} ${d.source} ${d.sourceUrl ?? ''}`;
  if (PACK_NAMES.test(text)) return true;
  return PACK_HOSTS.some((h) => text.includes(h));
}
