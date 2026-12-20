import { DiscoveredEntity, UserApiKeys } from '../types';
import { fetchWithTimeout, formatCNPJ, isValidCNPJ, onlyDigits } from './utils';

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

  try {
    const res = await fetchWithTimeout(`https://brasilapi.com.br/api/cnpj/v1/${digits}`, {}, 6500);
    if (!res.ok) {
      warnings.push(`BrasilAPI retornou status ${res.status}.`);
      return { discoveries, sourceSummary, updatedDetails, warnings };
    }

    const data = (await res.json()) as BrasilApiCnpj;
    sourceSummary.push('BrasilAPI (Receita Federal)');

    updatedDetails.razaoSocial = data.razao_social;
    updatedDetails.situacao = data.descricao_situacao_cadastral ?? null;
    updatedDetails.abertura = data.data_inicio_atividade ?? null;
    updatedDetails.cnae = data.cnae_fiscal_descricao ?? null;
    updatedDetails.cidadeUf = data.municipio && data.uf ? `${data.municipio}/${data.uf}` : null;

    discoveries.push({
      type: 'company',
      label: data.nome_fantasia?.trim() || data.razao_social,
      value: data.razao_social,
      relation: 'Razão Social',
      subtitle: `${data.descricao_situacao_cadastral ?? 'Ativa'} • ${data.municipio ?? ''}/${data.uf ?? ''}`,
      source: 'BrasilAPI',
      details: {
        razaoSocial: data.razao_social,
        nomeFantasia: data.nome_fantasia || null,
        endereco: [data.logradouro, data.numero, data.municipio, data.uf, data.cep].filter(Boolean).join(', '),
        cnae: data.cnae_fiscal_descricao ?? null,
      },
    });

    if (data.email && data.email.includes('@')) {
      const email = data.email.trim().toLowerCase();
      discoveries.push({
        type: 'email',
        label: email,
        value: email,
        relation: 'E-mail na Receita',
        source: 'BrasilAPI',
      });
    }

    if (data.ddd_telefone_1 && onlyDigits(data.ddd_telefone_1).length >= 10) {
      const phone = `+55 ${data.ddd_telefone_1.trim()}`;
      discoveries.push({
        type: 'phone',
        label: phone,
        value: phone,
        relation: 'Telefone na Receita',
        source: 'BrasilAPI',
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
        source: 'BrasilAPI',
      });
    }

    for (const socio of (data.qsa ?? []).slice(0, 6)) {
      if (socio.nome_socio?.trim()) {
        discoveries.push({
          type: 'name',
          label: socio.nome_socio.trim(),
          value: socio.nome_socio.trim(),
          relation: socio.qualificacao_socio || 'Sócio (QSA)',
          subtitle: socio.faixa_etaria ? `Faixa: ${socio.faixa_etaria}` : undefined,
          source: 'BrasilAPI QSA',
          confidence: 'confirmado',
          details: {
            qualificacao: socio.qualificacao_socio ?? null,
            faixaEtaria: socio.faixa_etaria ?? null,
          },
        });
      }
    }

    // 2. PNCP / Compras.gov.br (Contratos Públicos)
    try {
      const comprasRes = await fetchWithTimeout(
        `https://dadosabertos.compras.gov.br/modulo-contratos/1_consultarContratos?niFornecedor=${digits}&pagina=1&tamanhoPagina=3`,
        {},
        4500
      );
      if (comprasRes.ok) {
        const compras = (await comprasRes.json()) as {
          resultado?: Array<{
            numeroContrato?: string;
            nomeOrgao?: string;
            valorGlobal?: number;
          }>;
        };
        const contratos = compras.resultado ?? [];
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
      }
    } catch {
      // Non-fatal
    }

    // 3. Portal da Transparência (CEIS Sanções - Fase 2 com chave do usuário)
    if (apiKeys?.transparenciaKey?.trim()) {
      try {
        const ceisRes = await fetchWithTimeout(
          `https://api.portaldatransparencia.gov.br/api-de-dados/ceis?cnpjSancionado=${digits}&pagina=1`,
          { headers: { 'chave-api-dados': apiKeys.transparenciaKey.trim() } },
          4500
        );
        if (ceisRes.ok) {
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
        }
      } catch {
        warnings.push('Portal da Transparência: erro ao consultar CEIS.');
      }
    } else {
      warnings.push('Portal da Transparência (API): configure a chave em Configurações.');
    }

    // 4. Portal da Transparência / PNCP Pivots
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
  } catch {
    warnings.push('Falha ao consultar BrasilAPI.');
  }

  return { discoveries, sourceSummary, updatedDetails, warnings };
}
