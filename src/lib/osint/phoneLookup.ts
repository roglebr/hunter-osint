import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { DiscoveredEntity, UserApiKeys } from '../types';
import { fetchJson, onlyDigits } from './utils';
import { webSearch } from './webSearch';

const DDD_TO_STATE: Record<string, string> = {
  '11': 'São Paulo (Capital/RM) - SP',
  '12': 'Vale do Paraíba - SP',
  '13': 'Baixada Santista - SP',
  '14': 'Bauru/Marília - SP',
  '15': 'Sorocaba - SP',
  '16': 'Ribeirão Preto - SP',
  '17': 'São José do Rio Preto - SP',
  '18': 'Presidente Prudente - SP',
  '19': 'Campinas - SP',
  '21': 'Rio de Janeiro - RJ',
  '22': 'Campos dos Goytacazes - RJ',
  '24': 'Volta Redonda/Petrópolis - RJ',
  '27': 'Vitória - ES',
  '28': 'Cachoeiro de Itapemirim - ES',
  '31': 'Belo Horizonte - MG',
  '32': 'Juiz de Fora - MG',
  '33': 'Governador Valadares - MG',
  '34': 'Uberlândia - MG',
  '35': 'Poços de Caldas - MG',
  '37': 'Divinópolis - MG',
  '38': 'Montes Claros - MG',
  '41': 'Curitiba - PR',
  '42': 'Ponta Grossa - PR',
  '43': 'Londrina - PR',
  '44': 'Maringá - PR',
  '45': 'Foz do Iguaçu - PR',
  '46': 'Francisco Beltrão - PR',
  '47': 'Joinville/Blumenau - SC',
  '48': 'Florianópolis - SC',
  '49': 'Chapecó - SC',
  '51': 'Porto Alegre - RS',
  '53': 'Pelotas - RS',
  '54': 'Caxias do Sul - RS',
  '55': 'Santa Maria - RS',
  '61': 'Brasília - DF',
  '62': 'Goiânia - GO',
  '63': 'Palmas - TO',
  '64': 'Rio Verde - GO',
  '65': 'Cuiabá - MT',
  '66': 'Rondonópolis - MT',
  '67': 'Campo Grande - MS',
  '68': 'Rio Branco - AC',
  '69': 'Porto Velho - RO',
  '71': 'Salvador - BA',
  '73': 'Ilhéus/Itabuna - BA',
  '74': 'Juazeiro - BA',
  '75': 'Feira de Santana - BA',
  '77': 'Vitória da Conquista - BA',
  '79': 'Aracaju - SE',
  '81': 'Recife - PE',
  '82': 'Maceió - AL',
  '83': 'João Pessoa - PB',
  '84': 'Natal - RN',
  '85': 'Fortaleza - CE',
  '86': 'Teresina - PI',
  '87': 'Petrolina - PE',
  '88': 'Juazeiro do Norte - CE',
  '89': 'Picos - PI',
  '91': 'Belém - PA',
  '92': 'Manaus - AM',
  '93': 'Santarém - PA',
  '94': 'Marabá - PA',
  '95': 'Boa Vista - RR',
  '96': 'Macapá - AP',
  '97': 'Interior - AM',
  '98': 'São Luís - MA',
  '99': 'Imperatriz - MA',
};

export async function investigatePhone(
  rawInput: string,
  includeMockFallback = false,
  apiKeys?: UserApiKeys
): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const parsed = parsePhoneNumberFromString(rawInput, 'BR');
  const digits = onlyDigits(rawInput);
  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = ['libphonenumber-js'];
  const warnings: string[] = [];

  const e164 = parsed?.number ?? (digits.startsWith('55') ? `+${digits}` : `+55${digits}`);
  const national = parsed?.nationalNumber ?? digits;
  const ddd = national.length >= 10 ? national.slice(0, 2) : '';
  const region = DDD_TO_STATE[ddd] || parsed?.country || 'Desconhecido';
  const isMobile = parsed?.country === 'BR' ? national.length === 11 && national[2] === '9' : true;

  const updatedDetails: Record<string, string | number | boolean | null> = {
    e164,
    valido: parsed?.isValid() ?? false,
    pais: parsed?.country ?? 'BR',
    ddd: ddd || null,
    regiao: region,
    tipo: isMobile ? 'Celular' : 'Fixo',
  };

  discoveries.push({
    type: 'metadata',
    label: `Região: ${region}`,
    value: `${e164} • ${isMobile ? 'Celular' : 'Fixo'}`,
    relation: 'Localização por DDD',
    subtitle: `DDD ${ddd || '--'} • ${parsed?.isValid() ? 'Válido' : 'Formato irregular'}`,
    source: 'libphonenumber + Tabela ANATEL',
  });

  const waDigits = e164.replace(/\D/g, '');
  discoveries.push({
    type: 'social',
    label: `WhatsApp: ${parsed?.formatNational() || e164}`,
    value: `https://wa.me/${waDigits}`,
    relation: 'Link direto WhatsApp',
    subtitle: 'Abrir conversa / checar foto pública',
    source: 'OSINT Pivot',
  });

  if (ddd) {
    const dddRes = await fetchJson<{ state?: string; cities?: string[] }>(`https://brasilapi.com.br/api/ddd/v1/${ddd}`, {}, { timeoutMs: 8000 });
    if (dddRes.ok && dddRes.data?.cities?.length) {
      sourceSummary.push('BrasilAPI DDD');
      updatedDetails.uf = dddRes.data.state ?? null;
      updatedDetails.cidadesDdd = dddRes.data.cities.length;
      discoveries.push({ type: 'metadata', label: `DDD ${ddd} — ${dddRes.data.state ?? ''} (${dddRes.data.cities.length} cidades)`, value: dddRes.data.cities.slice(0, 12).join(', '), relation: 'Cobertura do DDD', subtitle: 'Cidades atendidas pelo DDD (BrasilAPI)', source: 'BrasilAPI', confidence: 'confirmado' });
    }
  }
  const nationalFmt = parsed?.formatNational() || e164;
  const variants = [nationalFmt, e164, waDigits, national];
  const pivots: Array<[string, string, string]> = [
    ['Telegram', `https://t.me/+${waDigits}`, 'Abrir perfil/conversa se houver conta'],
    ['Google — número exato', `https://www.google.com/search?q=${encodeURIComponent(variants.map((v) => `"${v}"`).join(' OR '))}`, 'Anúncios, empresas e menções públicas'],
    ['Bing — número exato', `https://www.bing.com/search?q=${encodeURIComponent(`"${nationalFmt}" OR "${waDigits}"`)}`, 'Menções públicas'],
    ['Truecaller', `https://www.truecaller.com/search/br/${waDigits}`, 'Identificação colaborativa (pode pedir login)'],
    ['Quem me ligou', `https://www.google.com/search?q=${encodeURIComponent(`"${nationalFmt}" quem me ligou OR golpe OR spam`)}`, 'Relatos de spam/golpe'],
    ['Reclame Aqui', `https://www.reclameaqui.com.br/busca/?q=${encodeURIComponent(nationalFmt)}`, 'Reclamações citando o número'],
  ];
  for (const [label, url, subtitle] of pivots) discoveries.push({ type: 'social', label: `Consultar ${label}`, value: url, relation: 'Pivô OSINT público', subtitle, source: 'OSINT Pivot', confidence: 'possível' });
  sourceSummary.push('Pivôs públicos (Google, Telegram, Truecaller)');
  const qd = await fetchJson<{ gazettes?: Array<{ territory_name?: string; date?: string; url?: string; excerpts?: string[] }> }>(`https://api.queridodiario.ok.org.br/gazettes?querystring=${encodeURIComponent(`"${nationalFmt}"`)}&size=5&excerpt_size=200`, {}, { timeoutMs: 9000 });
  if (qd.ok && qd.data?.gazettes?.length) {
    sourceSummary.push('Querido Diário (OKBR)');
    for (const g of qd.data.gazettes.slice(0, 5)) discoveries.push({ type: 'metadata', label: `Diário oficial: ${g.territory_name ?? 'município'} ${g.date ?? ''}`.trim(), value: g.url ?? 'https://queridodiario.ok.org.br', relation: 'Menção ao telefone', subtitle: (g.excerpts?.[0] ?? '').replace(/<[^>]+>/g, '').slice(0, 180) || undefined, source: 'Querido Diário', confidence: 'provável' });
  }

  const web = await webSearch(variants.map((v) => `"${v}"`).join(' OR '), apiKeys, 'Menção web ao telefone');
  discoveries.push(...web.discoveries);
  sourceSummary.push(...web.sourceSummary);
  warnings.push(...web.warnings);

  if (includeMockFallback) {
    discoveries.push({
      type: 'name',
      label: 'Titular Simulado (Demo)',
      value: 'Carlos Eduardo Ferreira (Demo)',
      relation: 'Possível titular (Demo)',
      subtitle: 'Ative API comercial (Infosimples/Assertiva) para dados reais',
      source: 'Mock Demo',
      isMock: true,
    });
  } else {
    warnings.push(
      'Titular/operadora atual exigem API comercial (LGPD/portabilidade); acima estão DDD, mensageiros e menções públicas reais.'
    );
  }

  return { discoveries, sourceSummary, updatedDetails, warnings };
}
