import { DiscoveredEntity, UserApiKeys } from '../types';
import { fetchJson, fetchWithRetry, formatCNPJ, isValidCNPJ, onlyDigits } from './utils';

interface BrasilApiCnpj {
  cnpj: string;
  razao_social: string;
  nome_fantasia?: string;
  descricao_situacao_cadastral?: string;
  data_inicio_atividade?: string;
  cnae_fiscal_descricao?: string;
  logradouro?: string;
  numero?: string;
  municipio?: string;
  uf?: string;
  cep?: string;
  ddd_telefone_1?: string;
  email?: string;
  qsa?: Array<{
    nome_socio?: string;
    qualificacao_socio?: string;
    faixa_etaria?: string;
  }>;
}

interface ReceitaWsCnpj {
  status?: string;
  message?: string;
  nome?: string;
  fantasia?: string;
  situacao?: string;
  abertura?: string;
  atividade_principal?: Array<{ code?: string; text?: string }>;
  logradouro?: string;
  numero?: string;
  bairro?: string;
  municipio?: string;
  uf?: string;
  cep?: string;
  email?: string;
  telefone?: string;
  qsa?: Array<{ nome?: string; qual?: string }>;
}

interface NormalizedCnpj {
  razaoSocial: string;
  nomeFantasia?: string;
  situacao?: string;
  abertura?: string;
  cnae?: string;
  logradouro?: string;
  numero?: string;
  municipio?: string;
  uf?: string;
  cep?: string;
  email?: string;
  telefone?: string;
  qsa: Array<{ nome: string; qualificacao?: string; faixaEtaria?: string }>;
  sourceName: string;
  sourceLabel: string;
}

function fromBrasilApi(data: BrasilApiCnpj): NormalizedCnpj {
  return {
    razaoSocial: data.razao_social,
    nomeFantasia: data.nome_fantasia,
    situacao: data.descricao_situacao_cadastral,
    abertura: data.data_inicio_atividade,
    cnae: data.cnae_fiscal_descricao,
    logradouro: data.logradouro,
    numero: data.numero,
    municipio: data.municipio,
    uf: data.uf,
    cep: data.cep,
    email: data.email,
    telefone: data.ddd_telefone_1,
    qsa: (data.qsa ?? [])
      .filter((s) => s.nome_socio?.trim())
      .map((s) => ({
        nome: s.nome_socio!.trim(),
        qualificacao: s.qualificacao_socio,
        faixaEtaria: s.faixa_etaria,
      })),
    sourceName: 'BrasilAPI',
    sourceLabel: 'BrasilAPI (Receita Federal)',
  };
}

function fromReceitaWs(data: ReceitaWsCnpj): NormalizedCnpj {
  // ReceitaWS devolve abertura como DD/MM/YYYY; normaliza para ISO.
  let abertura = data.abertura;
  const m = abertura?.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) abertura = `${m[3]}-${m[2]}-${m[1]}`;
  const cnae = data.atividade_principal?.[0];
  return {
    razaoSocial: data.nome ?? '',
    nomeFantasia: data.fantasia,
    situacao: data.situacao,
    abertura,
    cnae: cnae ? [cnae.code, cnae.text].filter(Boolean).join(' - ') : undefined,
    logradouro: data.logradouro,
    numero: data.numero,
    municipio: data.municipio,
    uf: data.uf,
    cep: data.cep,
    email: data.email,
    // ReceitaWS pode trazer vários telefones separados por " / "; usa o primeiro.
    telefone: data.telefone?.split('/')[0]?.trim(),
    qsa: (data.qsa ?? [])
      .filter((s) => s.nome?.trim())
      .map((s) => ({ nome: s.nome!.trim(), qualificacao: s.qual })),
    sourceName: 'ReceitaWS',
    sourceLabel: 'ReceitaWS (fallback Receita Federal)',
  };
}

export async function investigateCNPJ(
  rawInput: string,
  apiKeys?: UserApiKeys
): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const digits = onlyDigits(rawInput);
  const formatted = formatCNPJ(digits);
  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = [];
  const warnings: string[] = [];
  const updatedDetails: Record<string, string | number | boolean | null> = {
    cnpj: formatted,
    valido: isValidCNPJ(digits),
  };

  if (digits.length !== 14 || !isValidCNPJ(digits)) {
    return {
      discoveries: [],
      sourceSummary: [],
      updatedDetails,
      warnings: ['CNPJ inválido. Verifique os 14 dígitos.'],
    };
  }

  // 1. BrasilAPI com retry; fallback ReceitaWS se falhar (404/429/5xx/rede).
  let data: NormalizedCnpj | null = null;
  const brasil = await fetchJson<BrasilApiCnpj>(
    `https://brasilapi.com.br/api/cnpj/v1/${digits}`,
    {},
    { timeoutMs: 6500, retries: 3 }
  );
  if (brasil.ok && brasil.data?.razao_social) {
    data = fromBrasilApi(brasil.data);
  } else {
    const receita = await fetchJson<ReceitaWsCnpj>(
      `https://receitaws.com.br/v1/cnpj/${digits}`,
      {},
      { timeoutMs: 8000, retries: 2 }
    );
    if (receita.ok && receita.data?.status !== 'ERROR' && receita.data?.nome) {
      data = fromReceitaWs(receita.data);
      warnings.push(
        `BrasilAPI indisponível (${brasil.error ?? `HTTP ${brasil.status}`}); dados via ReceitaWS (fallback).`
      );
    } else {
      warnings.push(
        `Não foi possível consultar o CNPJ: BrasilAPI (${brasil.error ?? `HTTP ${brasil.status}`}) e ReceitaWS (${receita.data?.message ?? receita.error ?? `HTTP ${receita.status}`}) falharam. Tente novamente em alguns minutos.`
      );
      return { discoveries, sourceSummary, updatedDetails, warnings };
    }
  }

  sourceSummary.push(data.sourceLabel);
  updatedDetails.razaoSocial = data.razaoSocial;
  updatedDetails.situacao = data.situacao ?? null;
  updatedDetails.abertura = data.abertura ?? null;
  updatedDetails.cnae = data.cnae ?? null;
  updatedDetails.cidadeUf = data.municipio && data.uf ? `${data.municipio}/${data.uf}` : null;

  discoveries.push({
    type: 'company',
    label: data.nomeFantasia?.trim() || data.razaoSocial,
    value: data.razaoSocial,
    relation: 'Razão Social',
    subtitle: `${data.situacao ?? 'Ativa'} • ${data.municipio ?? ''}/${data.uf ?? ''}`,
    source: data.sourceName,
    details: {
      razaoSocial: data.razaoSocial,
      nomeFantasia: data.nomeFantasia || null,
      endereco: [data.logradouro, data.numero, data.municipio, data.uf, data.cep]
        .filter(Boolean)
        .join(', '),
      cnae: data.cnae ?? null,
    },
  });

  if (data.email && data.email.includes('@')) {
    const email = data.email.trim().toLowerCase();
    discoveries.push({
      type: 'email',
      label: email,
      value: email,
      relation: 'E-mail na Receita',
      source: data.sourceName,
    });
  }

  if (data.telefone && onlyDigits(data.telefone).length >= 10) {
    const phone = `+55 ${data.telefone.trim()}`;
    discoveries.push({
      type: 'phone',
      label: phone,
      value: phone,
      relation: 'Telefone na Receita',
      source: data.sourceName,
    });
  }

  if (data.cep && onlyDigits(data.cep).length === 8) {
    const cepFmt = onlyDigits(data.cep).replace(/^(\d{5})(\d{3})$/, '$1-$2');
    discoveries.push({
      type: 'cep',
      label: cepFmt,
      value: cepFmt,
      relation: 'CEP da Sede',
      subtitle: [data.municipio, data.uf].filter(Boolean).join('/'),
      source: data.sourceName,
    });
  }

  for (const socio of data.qsa.slice(0, 6)) {
    discoveries.push({
      type: 'name',
      label: socio.nome,
      value: socio.nome,
      relation: socio.qualificacao || 'Sócio (QSA)',
      subtitle: socio.faixaEtaria ? `Faixa: ${socio.faixaEtaria}` : undefined,
      source: `${data.sourceName} QSA`,
      confidence: 'confirmado',
      details: {
        qualificacao: socio.qualificacao ?? null,
        faixaEtaria: socio.faixaEtaria ?? null,
      },
    });
  }

  // 2+3. Compras.gov e Portal da Transparência em paralelo (independentes).
  const extras: Array<Promise<void>> = [
    (async () => {
      const compras = await fetchJson<{
        resultado?: Array<{ numeroContrato?: string; nomeOrgao?: string; valorGlobal?: number }>;
      }>(
        `https://dadosabertos.compras.gov.br/modulo-contratos/1_consultarContratos?niFornecedor=${digits}&pagina=1&tamanhoPagina=3`,
        {},
        { timeoutMs: 4500, retries: 2 }
      );
      if (!compras.ok) {
        // 404 aqui normalmente significa "sem contratos para o fornecedor".
        if (compras.status !== 404) {
          warnings.push(`Compras.gov.br indisponível (${compras.error}).`);
        }
        return;
      }
      const contratos = compras.data?.resultado ?? [];
      if (contratos.length > 0) {
        sourceSummary.push('Compras.gov.br');
        updatedDetails.contratosPublicos = contratos.length;
        for (const c of contratos.slice(0, 2)) {
          discoveries.push({
            type: 'metadata',
            label: `Contrato: ${c.nomeOrgao || 'Órgão Público'}`,
            value: `Contrato ${c.numeroContrato || ''} • R$ ${c.valorGlobal ?? '--'}`,
            relation: 'Contrato Público (Compras.gov)',
            source: 'Dados Abertos Compras.gov',
            confidence: 'confirmado',
          });
        }
      }
    })(),
  ];

  if (apiKeys?.transparenciaKey?.trim()) {
    extras.push(
      (async () => {
        try {
          const ceisRes = await fetchWithRetry(
            `https://api.portaldatransparencia.gov.br/api-de-dados/ceis?cnpjSancionado=${digits}&pagina=1`,
            { headers: { 'chave-api-dados': apiKeys.transparenciaKey!.trim() } },
            { timeoutMs: 4500, retries: 2 }
          );
          if (!ceisRes.ok) {
            warnings.push(`Portal da Transparência retornou status ${ceisRes.status}.`);
            return;
          }
          const ceis = (await ceisRes.json()) as Array<{
            tipoSancao?: { descricaoResumida?: string };
            orgaoSancionador?: { nome?: string };
          }>;
          sourceSummary.push('Portal da Transparência (CEIS)');
          updatedDetails.sancoesCeis = ceis.length;
          if (ceis.length > 0) {
            discoveries.push({
              type: 'breach',
              label: `CEIS: ${ceis.length} sanção(ões)`,
              value: ceis[0]?.tipoSancao?.descricaoResumida || 'Sanção administrativa',
              relation: 'Sanção CEIS',
              subtitle: ceis[0]?.orgaoSancionador?.nome,
              source: 'Portal da Transparência API',
              sourceUrl: `https://portaldatransparencia.gov.br/busca?termo=${digits}`,
              confidence: 'confirmado',
            });
          }
        } catch {
          warnings.push('Portal da Transparência: erro ao consultar CEIS.');
        }
      })()
    );
  } else {
    warnings.push('Portal da Transparência (API): configure a chave em Configurações.');
  }

  await Promise.allSettled(extras);

  // 4. Pivôs públicos
  discoveries.push(
    {
      type: 'social',
      label: 'Portal da Transparência (Sanções/Contratos)',
      value: `https://portaldatransparencia.gov.br/busca?termo=${digits}`,
      relation: 'Pivô Transparência BR',
      source: 'OSINT Pivot',
      confidence: 'provável',
    },
    {
      type: 'social',
      label: 'PNCP (Contratações Públicas)',
      value: `https://pncp.gov.br/app/contratos?q=${digits}`,
      relation: 'Pivô PNCP',
      source: 'OSINT Pivot',
      confidence: 'provável',
    }
  );

  return { discoveries, sourceSummary, updatedDetails, warnings };
}
