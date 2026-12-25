import { DiscoveredEntity } from '../types';
import { fetchJson, fetchWithRetry, normalizeDomain, onlyDigits } from './utils';

/**
 * Lote devedor/golpe — fontes públicas gratuitas (sem chave).
 * Regras: resultado é pista com fonte/data; nome igual = hipótese de
 * homônimo; fonte bloqueada/indisponível = inconclusivo, nunca ausência;
 * nenhuma consulta notifica o alvo nem usa dado vazado.
 */
export interface SourceResult {
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}
const empty = (): SourceResult => ({ discoveries: [], sourceSummary: [], updatedDetails: {}, warnings: [] });

export function normalizeText(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}
function maskCpfInText(s: string): string {
  return s.replace(/\b\d{3}\.\d{3}\.\d{3}-(\d{2})\b/g, '***.***.***-$1');
}

// Cache em memória da instância (serverless: pode reiniciar; TTL curto o bastante).
const memCache = new Map<string, { at: number; text: string }>();
async function fetchTextCached(key: string, url: string, ttlMs: number, encoding: string): Promise<string | null> {
  const hit = memCache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.text;
  try {
    const res = await fetchWithRetry(url, {}, { timeoutMs: 9000, retries: 2 });
    if (!res.ok) return null;
    const buf = await res.arrayBuffer();
    const text = new TextDecoder(encoding).decode(buf);
    if (text.length < 100) return null;
    memCache.set(key, { at: Date.now(), text });
    return text;
  } catch { return null; }
}

/* ---------------- MTE — Cadastro de Empregadores (trabalho análogo ao escravo) ---------------- */
const MTE_URL = 'https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/areas-de-atuacao/cadastro_de_empregadores.txt';
export function parseMteMatches(text: string, query: string): string[] {
  const digits = onlyDigits(query);
  const lines = text.split(/\r?\n/);
  if (digits.length === 11 || digits.length === 14) {
    return lines.filter((l) => onlyDigits(l).includes(digits)).slice(0, 3);
  }
  const q = normalizeText(query);
  if (q.length < 8) return [];
  return lines.filter((l) => normalizeText(l).includes(q)).slice(0, 3);
}
export async function checkMte(query: string): Promise<SourceResult> {
  const out = empty();
  const text = await fetchTextCached('mte', MTE_URL, 12 * 3600_000, 'iso-8859-1');
  if (!text) { out.warnings.push('MTE Cadastro de Empregadores indisponível (inconclusivo, não prova ausência).'); return out; }
  const version = text.match(/Cadastro atualizado em ([0-9/]+)/)?.[1];
  const matches = parseMteMatches(text, query);
  out.sourceSummary.push('MTE Cadastro de Empregadores');
  out.updatedDetails.mteCadastro = matches.length ? `${matches.length} ocorrência(s)` : 'sem ocorrência na versão consultada';
  if (version) out.updatedDetails.mteVersao = version;
  const byDocument = [11, 14].includes(onlyDigits(query).length);
  for (const line of matches) {
    out.discoveries.push({
      type: 'breach',
      label: 'MTE: empregador no cadastro de trabalho análogo ao escravo',
      value: maskCpfInText(line.trim().replace(/\s+/g, ' ')).slice(0, 220),
      relation: 'Cadastro de Empregadores (MTE)',
      subtitle: byDocument ? 'Correspondência por documento na lista oficial vigente' : 'Correspondência por nome — hipótese de homônimo, conferir documento',
      source: 'MTE (gov.br)',
      sourceUrl: MTE_URL,
      confidence: byDocument ? 'confirmado' : 'possível',
      details: { versaoCadastro: version ?? null },
    });
  }
  return out;
}

/* ---------------- CVM — cadastro de companhias abertas (CSV diário) ---------------- */
const CVM_URL = 'https://dados.cvm.gov.br/dados/CIA_ABERTA/CAD/DADOS/cad_cia_aberta.csv';
export function parseCvmMatches(csv: string, query: string): Array<Record<string, string>> {
  const lines = csv.split(/\r?\n/).filter(Boolean);
  if (!lines.length) return [];
  const header = lines[0].split(';').map((h) => h.trim());
  const digits = onlyDigits(query);
  const q = normalizeText(query);
  const rows: Array<Record<string, string>> = [];
  for (const line of lines.slice(1)) {
    const cols = line.split(';');
    const row: Record<string, string> = {};
    header.forEach((h, i) => { row[h] = (cols[i] ?? '').trim(); });
    const hit = digits.length === 14
      ? onlyDigits(row.CNPJ_CIA ?? '') === digits
      : q.length >= 6 && (normalizeText(row.DENOM_SOCIAL ?? '').includes(q) || normalizeText(row.DENOM_COMERC ?? '').includes(q));
    if (hit) rows.push(row);
    if (rows.length >= 3) break;
  }
  return rows;
}
export async function checkCvm(query: string): Promise<SourceResult> {
  const out = empty();
  const csv = await fetchTextCached('cvm', CVM_URL, 24 * 3600_000, 'iso-8859-1');
  if (!csv) { out.warnings.push('CVM cadastro de companhias abertas indisponível (inconclusivo).'); return out; }
  const rows = parseCvmMatches(csv, query);
  out.sourceSummary.push('CVM Dados Abertos');
  out.updatedDetails.cvmCompanhiaAberta = rows.length ? 'sim' : 'não consta no cadastro consultado';
  const byDocument = onlyDigits(query).length === 14;
  for (const r of rows) {
    out.discoveries.push({
      type: 'company',
      label: `CVM: ${r.DENOM_SOCIAL || r.DENOM_COMERC}`,
      value: r.DENOM_SOCIAL || query,
      relation: 'Companhia aberta registrada na CVM',
      subtitle: [r.SIT, r.CATEG_REG, r.SETOR_ATIV, r.DT_REG ? `registro ${r.DT_REG}` : null].filter(Boolean).join(' • ') || undefined,
      source: 'CVM Dados Abertos',
      sourceUrl: 'https://dados.cvm.gov.br/dataset/cia_aberta-cad',
      confidence: byDocument ? 'confirmado' : 'provável',
      details: { codigoCvm: r.CD_CVM ?? null, situacao: r.SIT ?? null, categoria: r.CATEG_REG ?? null, setor: r.SETOR_ATIV ?? null },
    });
  }
  return out;
}

/* ---------------- OpenPhish — feed público de phishing ---------------- */
export function openPhishMatches(feed: string, host: string): string[] {
  const h = normalizeDomain(host);
  return feed.split(/\r?\n/).map((u) => u.trim()).filter((u) => {
    try { const uh = new URL(u).hostname.replace(/^www\./, ''); return uh === h || uh.endsWith(`.${h}`); }
    catch { return false; }
  }).slice(0, 3);
}
export async function checkOpenPhish(host: string): Promise<SourceResult> {
  const out = empty();
  const feed = await fetchTextCached('openphish', 'https://openphish.com/feed.txt', 3600_000, 'utf-8');
  if (!feed) { out.warnings.push('OpenPhish indisponível (inconclusivo, não prova ausência).'); return out; }
  const hits = openPhishMatches(feed, host);
  out.sourceSummary.push('OpenPhish');
  out.updatedDetails.openPhish = hits.length ? `${hits.length} URL(s) no feed` : 'sem ocorrência no feed atual';
  for (const url of hits) {
    out.discoveries.push({
      type: 'breach', label: 'OpenPhish: URL de phishing ativa no feed', value: url,
      relation: 'Feed público de phishing (OpenPhish)', subtitle: 'Host presente no feed atual — forte sinal de golpe',
      source: 'OpenPhish', sourceUrl: 'https://openphish.com/', confidence: 'confirmado',
    });
  }
  return out;
}

/* ---------------- OpenPGP — chave pública do e-mail (keys.openpgp.org) ---------------- */
export async function checkOpenPgp(email: string): Promise<SourceResult> {
  const out = empty();
  try {
    const res = await fetchWithRetry(
      `https://keys.openpgp.org/vks/v1/by-email/${encodeURIComponent(email)}`,
      {}, { timeoutMs: 4000, retries: 1 }
    );
    if (res.status === 404) { out.sourceSummary.push('OpenPGP (keys.openpgp.org)'); out.updatedDetails.openPgp = 'sem chave pública'; return out; }
    if (!res.ok) { out.warnings.push(`OpenPGP indisponível (HTTP ${res.status}, inconclusivo).`); return out; }
    const key = await res.text();
    const fingerprint = key.match(/Fingerprint:\s*([0-9A-F ]+)/i)?.[1]?.trim();
    out.sourceSummary.push('OpenPGP (keys.openpgp.org)');
    out.updatedDetails.openPgp = 'chave pública encontrada';
    out.discoveries.push({
      type: 'metadata', label: 'Chave pública OpenPGP vinculada ao e-mail',
      value: fingerprint || 'Chave PGP pública (keys.openpgp.org)',
      relation: 'Identidade criptográfica pública', subtitle: 'Quem publica chave costuma ser usuário técnico; não prova identidade civil',
      source: 'keys.openpgp.org', sourceUrl: `https://keys.openpgp.org/search?q=${encodeURIComponent(email)}`, confidence: 'confirmado',
    });
  } catch { out.warnings.push('OpenPGP indisponível (inconclusivo).'); }
  return out;
}

/* ---------------- Câmara + Senado — mandato federal por nome ---------------- */
export async function checkCamara(name: string): Promise<SourceResult> {
  const out = empty();
  const r = await fetchJson<{ dados?: Array<{ id: number; nome: string; siglaPartido?: string; siglaUf?: string; urlFoto?: string; email?: string }> }>(
    `https://dadosabertos.camara.leg.br/api/v2/deputados?nome=${encodeURIComponent(name)}&itens=3&ordem=ASC&ordenarPor=nome`,
    { headers: { Accept: 'application/json' } }, { timeoutMs: 5000, retries: 1 }
  );
  if (!r.ok || !r.data) { out.warnings.push(`Câmara Dados Abertos indisponível (${r.error ?? `HTTP ${r.status}`}, inconclusivo).`); return out; }
  out.sourceSummary.push('Câmara Dados Abertos');
  const q = normalizeText(name);
  for (const d of (r.data.dados ?? []).slice(0, 3)) {
    const exact = normalizeText(d.nome) === q;
    out.discoveries.push({
      type: 'name', label: `Deputado(a) federal: ${d.nome}`, value: d.nome,
      relation: 'Mandato na Câmara dos Deputados',
      subtitle: [d.siglaPartido, d.siglaUf].filter(Boolean).join('/') || undefined,
      source: 'Câmara Dados Abertos', sourceUrl: `https://www.camara.leg.br/deputados/${d.id}`,
      avatarUrl: d.urlFoto, confidence: exact ? 'provável' : 'possível',
      details: { homonimo: exact ? 'nome parlamentar igual — conferir' : 'nome parecido — hipótese de homônimo' },
    });
    if (d.email) out.discoveries.push({ type: 'email', label: d.email, value: d.email, relation: 'E-mail parlamentar público', source: 'Câmara Dados Abertos', confidence: 'provável' });
  }
  if (!(r.data.dados ?? []).length) out.updatedDetails.camara = 'sem deputado com esse nome';
  return out;
}

function collectSenators(node: unknown, acc: Array<Record<string, string>>): void {
  if (!node || typeof node !== 'object') return;
  const obj = node as Record<string, unknown>;
  const id = obj.IdentificacaoParlamentar as Record<string, unknown> | undefined;
  if (id && (id.NomeParlamentar || id.NomeCompletoParlamentar)) {
    acc.push({
      nome: String(id.NomeParlamentar ?? ''), completo: String(id.NomeCompletoParlamentar ?? ''),
      partido: String(id.SiglaPartidoParlamentar ?? ''), uf: String(id.UfParlamentar ?? ''),
      foto: String(id.UrlFotoParlamentar ?? ''), codigo: String(id.CodigoParlamentar ?? ''),
      email: String(id.EmailParlamentar ?? ''),
    });
  }
  for (const v of Object.values(obj)) {
    if (Array.isArray(v)) v.forEach((x) => collectSenators(x, acc));
    else if (v && typeof v === 'object') collectSenators(v, acc);
  }
}
export async function checkSenado(name: string): Promise<SourceResult> {
  const out = empty();
  const text = await fetchTextCached('senado', 'https://legis.senado.leg.br/dadosabertos/senador/lista/atual.json', 24 * 3600_000, 'utf-8');
  if (!text) { out.warnings.push('Senado Dados Abertos indisponível (inconclusivo).'); return out; }
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { out.warnings.push('Senado Dados Abertos: resposta inválida (inconclusivo).'); return out; }
  const senators: Array<Record<string, string>> = [];
  collectSenators(parsed, senators);
  out.sourceSummary.push('Senado Dados Abertos');
  const q = normalizeText(name);
  const hits = senators.filter((s) => normalizeText(s.completo) === q || normalizeText(s.nome) === q || (q.length >= 10 && normalizeText(s.completo).includes(q))).slice(0, 3);
  if (!hits.length) out.updatedDetails.senado = 'sem senador com esse nome';
  for (const s of hits) {
    out.discoveries.push({
      type: 'name', label: `Senador(a): ${s.nome || s.completo}`, value: s.completo || s.nome,
      relation: 'Mandato no Senado Federal', subtitle: [s.partido, s.uf].filter(Boolean).join('/') || undefined,
      source: 'Senado Dados Abertos', sourceUrl: s.codigo ? `https://www25.senado.leg.br/web/senadores/senador/-/perfil/${s.codigo}` : 'https://www25.senado.leg.br/web/senadores',
      avatarUrl: s.foto || undefined, confidence: 'provável',
      details: { homonimo: 'conferir se é a mesma pessoa' },
    });
    if (s.email?.includes('@')) out.discoveries.push({ type: 'email', label: s.email, value: s.email, relation: 'E-mail parlamentar público', source: 'Senado Dados Abertos', confidence: 'provável' });
  }
  return out;
}

/* ---------------- Team Cymru — ASN/prefixo via DNS público (DoH) ---------------- */
export async function checkTeamCymru(ip: string): Promise<SourceResult> {
  const out = empty();
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return out;
  const reversed = ip.split('.').reverse().join('.');
  const r = await fetchJson<{ Answer?: Array<{ data: string }> }>(
    `https://cloudflare-dns.com/dns-query?name=${reversed}.origin.asn.cymru.com&type=TXT`,
    { headers: { Accept: 'application/dns-json' } }, { timeoutMs: 4000, retries: 1 }
  );
  const data = r.data?.Answer?.[0]?.data?.replace(/"/g, '');
  if (!r.ok || !data) return out;
  const [asn, prefix, country, registry, allocated] = data.split('|').map((s) => s.trim());
  out.sourceSummary.push('Team Cymru ASN');
  out.updatedDetails.cymruAsn = asn ? `AS${asn}` : null;
  out.updatedDetails.cymruPrefixo = prefix ?? null;
  out.discoveries.push({
    type: 'metadata', label: `Team Cymru: AS${asn} • ${prefix}`,
    value: `AS${asn} ${prefix} ${country} ${registry} ${allocated}`.trim(),
    relation: 'Rede/ASN de origem (DNS público)', subtitle: 'Complementa RIPEstat; ASN de datacenter/VPN é sinal em golpe',
    source: 'Team Cymru', sourceUrl: 'https://www.team-cymru.com/ip-asn-mapping', confidence: 'confirmado',
  });
  return out;
}

/* ---------------- Pivôs oficiais sem API gratuita de consulta ---------------- */
export function officialPivots(term: string, opts: { document?: string; fuel?: boolean } = {}): DiscoveredEntity[] {
  const q = encodeURIComponent(term);
  const pivots: DiscoveredEntity[] = [
    {
      type: 'social', label: 'PGFN Dívida Aberta (dívida ativa da União)',
      value: 'https://www.gov.br/pgfn/pt-br/assuntos/divida-ativa-da-uniao/transparencia-fiscal-1/divida-aberta',
      relation: 'Pivô oficial PGFN', subtitle: `Consultar manualmente por ${opts.document ? 'CPF/CNPJ' : 'nome'} — sem API gratuita de consulta (base trimestral/captcha); ausência aqui não foi verificada`,
      source: 'OSINT Pivot', confidence: 'possível',
    },
    {
      type: 'social', label: `INPI Marcas: ${term}`,
      value: 'https://servicos.busca.inpi.gov.br/',
      relation: 'Pivô oficial INPI', subtitle: 'Buscar marca/titular manualmente — API pública de busca ainda não liberada; bem que pode aparecer',
      source: 'OSINT Pivot', confidence: 'possível',
    },
    {
      type: 'social', label: `BNDES Operações de Financiamento: ${term}`,
      value: 'https://dadosabertos.bndes.gov.br/dataset/?tags=Financiamentos',
      relation: 'Pivô oficial BNDES', subtitle: 'Base CSV desde 2002 sem consulta por CNPJ via API; baixar/filtrar para confirmar financiamento',
      source: 'OSINT Pivot', confidence: 'possível',
    },
  ];
  if (opts.fuel) pivots.push({
    type: 'social', label: 'ANP Consulta Posto Web (revendedor autorizado)',
    value: 'https://www.gov.br/anp/pt-br/assuntos/distribuicao-e-revenda/revendedor/consulta-posto-web-1',
    relation: 'Pivô oficial ANP', subtitle: `Conferir autorização do posto por CNPJ ${opts.document ?? ''} — cadastro CSV sem API de consulta`,
    source: 'OSINT Pivot', confidence: 'possível',
  });
  void q;
  return pivots;
}

export function mergeResults(target: SourceResult, ...results: SourceResult[]): void {
  for (const r of results) {
    target.discoveries.push(...r.discoveries);
    target.sourceSummary.push(...r.sourceSummary);
    Object.assign(target.updatedDetails, r.updatedDetails);
    target.warnings.push(...r.warnings);
  }
}
