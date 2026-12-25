import { DiscoveredEntity, UserApiKeys } from '../types';
import { fetchJson, formatCPF, isValidCPF, onlyDigits } from './utils';
import { webSearch } from './webSearch';
import { checkMte, mergeResults, officialPivots, SourceResult } from './debtorScam';

const CPF_REGION_BY_9TH_DIGIT: Record<string, string> = {
  '0': 'RS',
  '1': 'DF, GO, MS, MT, TO',
  '2': 'AC, AM, AP, PA, RO, RR',
  '3': 'CE, MA, PI',
  '4': 'AL, PB, PE, RN',
  '5': 'BA, SE',
  '6': 'MG',
  '7': 'ES, RJ',
  '8': 'SP',
  '9': 'PR, SC',
};

export async function investigateCPF(
  rawInput: string,
  includeMockFallback = false,
  apiKeys?: UserApiKeys
): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const digits = onlyDigits(rawInput);
  const formatted = formatCPF(digits);
  const valid = isValidCPF(digits);
  const fiscalRegion = digits.length === 11 ? CPF_REGION_BY_9TH_DIGIT[digits[8]] ?? 'Desconhecida' : 'Desconhecida';

  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = ['Validador Receita / Região Fiscal'];
  const warnings: string[] = [];

  const updatedDetails: Record<string, string | number | boolean | null> = {
    cpf: formatted,
    valido: valid,
    regiaoFiscalEmissao: fiscalRegion,
  };

  if (digits.length !== 11 || !valid) {
    return {
      discoveries: [],
      sourceSummary,
      updatedDetails,
      warnings: ['CPF inválido (dígito verificador não confere).'],
    };
  }

  discoveries.push({
    type: 'metadata',
    label: `Região Fiscal: ${fiscalRegion}`,
    value: `CPF emitido na UF: ${fiscalRegion}`,
    relation: 'Origem fiscal (9º dígito)',
    source: 'Algoritmo Receita Federal',
  });

  const masked = `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`;
  const maskedAlt = `${digits.slice(0, 3)}.***.***-${digits.slice(9)}`;
  updatedDetails.cpfMascarado = masked;

  const pivots: Array<[string, string, string]> = [
    ['Portal da Transparência', `https://portaldatransparencia.gov.br/busca?termo=${digits}`, 'Servidores, auxílios, sanções e contratos'],
    ['Google — CPF formatado', `https://www.google.com/search?q=${encodeURIComponent(`"${formatted}"`)}`, 'Menções públicas exatas'],
    ['Google — CPF mascarado', `https://www.google.com/search?q=${encodeURIComponent(`"${masked}" OR "${maskedAlt}"`)}`, 'Diários oficiais e editais'],
    ['Bing — CPF', `https://www.bing.com/search?q=${encodeURIComponent(`"${formatted}" OR "${digits}"`)}`, 'Menções públicas exatas'],
    ['Jusbrasil', `https://www.jusbrasil.com.br/busca?q=${encodeURIComponent(formatted)}`, 'Processos e diários da Justiça'],
    ['Escavador', `https://www.escavador.com/busca?q=${encodeURIComponent(formatted)}`, 'Processos, diários e publicações'],
    ['Querido Diário', `https://queridodiario.ok.org.br/pesquisa?term=${encodeURIComponent(masked)}`, 'Diários oficiais municipais'],
  ];
  for (const [label, url, subtitle] of pivots) {
    discoveries.push({ type: 'social', label: `Consultar ${label}`, value: url, relation: 'Pivô OSINT público', subtitle, source: 'OSINT Pivot', confidence: 'possível' });
  }
  sourceSummary.push('Pivôs públicos (Transparência, Google, Jusbrasil, Escavador)');

  const qd = await fetchJson<{ gazettes?: Array<{ territory_name?: string; date?: string; url?: string; excerpts?: string[] }> }>(
    `https://api.queridodiario.ok.org.br/gazettes?querystring=${encodeURIComponent(`"${masked}"`)}&size=5&excerpt_size=200`, {}, { timeoutMs: 9000 });
  if (qd.ok && qd.data?.gazettes?.length) {
    sourceSummary.push('Querido Diário (OKBR)');
    for (const g of qd.data.gazettes.slice(0, 5)) {
      discoveries.push({
        type: 'metadata',
        label: `Diário oficial: ${g.territory_name ?? 'município'} ${g.date ?? ''}`.trim(),
        value: g.url ?? 'https://queridodiario.ok.org.br',
        relation: 'Menção ao CPF mascarado',
        subtitle: (g.excerpts?.[0] ?? '').replace(/<[^>]+>/g, '').slice(0, 180) || undefined,
        source: 'Querido Diário',
        confidence: 'provável',
      });
    }
  } else if (!qd.ok) {
    warnings.push('Querido Diário indisponível no momento; use o pivô de consulta.');
  }

  const tKey = apiKeys?.transparenciaKey?.trim();
  if (tKey) {
    const endpoints: Array<[string, string]> = [
      ['Servidor federal', `https://api.portaldatransparencia.gov.br/api-de-dados/servidores?cpf=${digits}&pagina=1`],
      ['Sanção CEIS', `https://api.portaldatransparencia.gov.br/api-de-dados/ceis?cpfSancionado=${digits}&pagina=1`],
      ['Sanção CNEP', `https://api.portaldatransparencia.gov.br/api-de-dados/cnep?cpfSancionado=${digits}&pagina=1`],
    ];
    const results = await Promise.allSettled(endpoints.map(([, url]) =>
      fetchJson<unknown[]>(url, { headers: { "chave-api-dados": tKey } }, { timeoutMs: 9000 })));
    let anyHit = false;
    results.forEach((r, i) => {
      if (r.status === 'fulfilled' && r.value.ok && Array.isArray(r.value.data) && r.value.data.length) {
        anyHit = true;
        const first = r.value.data[0] as Record<string, unknown>;
        const nome = (first?.servidor as Record<string, unknown> | undefined)?.nome ?? first?.nomeSancionado ?? first?.nome ?? '';
        discoveries.push({
          type: nome ? 'name' : 'metadata',
          label: nome ? String(nome) : endpoints[i][0],
          value: nome ? String(nome) : `https://portaldatransparencia.gov.br/busca?termo=${digits}`,
          relation: endpoints[i][0],
          subtitle: `${r.value.data.length} registro(s) no Portal da Transparência`,
          source: 'Portal da Transparência (API)',
          confidence: 'confirmado',
        });
      }
    });
    sourceSummary.push('Portal da Transparência (API)');
    if (!anyHit) warnings.push('Portal da Transparência: nenhum registro de servidor/sanção para este CPF.');
  } else {
    warnings.push('Configure a chave gratuita do Portal da Transparência em Configurações para consultar servidor federal e sanções (CEIS/CNEP) por CPF.');
  }

  {
    const acc: SourceResult = { discoveries, sourceSummary, updatedDetails, warnings };
    mergeResults(acc, await checkMte(digits));
    discoveries.push(...officialPivots(formatted, { document: formatted }).slice(0, 1));
  }
  const web = await webSearch(`"${formatted}" OR "${masked}" OR "${maskedAlt}"`, apiKeys, 'Menção web ao CPF');
  discoveries.push(...web.discoveries);
  sourceSummary.push(...web.sourceSummary);
  warnings.push(...web.warnings);

  if (includeMockFallback) {
    discoveries.push(
      {
        type: 'name',
        label: 'Mariana Costa Almeida (Demo)',
        value: 'Mariana Costa Almeida',
        relation: 'Titular (Simulado)',
        subtitle: 'Modo Demo — conecte Serpro/BigDataCorp para real',
        source: 'Mock Demo',
        isMock: true,
      },
      {
        type: 'email',
        label: 'mariana.almeida.demo@example.com',
        value: 'mariana.almeida.demo@example.com',
        relation: 'E-mail vinculado (Simulado)',
        source: 'Mock Demo',
        isMock: true,
      },
      {
        type: 'phone',
        label: '+55 11 98765-4321',
        value: '+55 11 98765-4321',
        relation: 'Telefone vinculado (Simulado)',
        source: 'Mock Demo',
        isMock: true,
      }
    );
  } else {
    warnings.push(
      'Dados cadastrais completos de CPF são protegidos pela LGPD e exigem API comercial (Serpro/BigDataCorp). Ative o "Modo Demo" se quiser simular a expansão.'
    );
  }

  return { discoveries, sourceSummary, updatedDetails, warnings };
}
