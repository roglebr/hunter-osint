import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth';
import { hasPremium } from '@/lib/premium';
import { isPremiumPackDiscovery, premiumPackPivots } from '@/lib/premiumPack';
import { getAdminApiKeys } from '@/lib/serverKeys';
import {
  getCachedInvestigationPersistent,
  normalizeEntityValue,
  setCachedInvestigationPersistent,
} from '@/lib/osint/cache';
import { investigateCEP } from '@/lib/osint/cepLookup';
import { investigateCNPJ } from '@/lib/osint/cnpjLookup';
import { investigateCPF } from '@/lib/osint/cpfLookup';
import { investigateDomain } from '@/lib/osint/domainLookup';
import { investigateEmail } from '@/lib/osint/emailLookup';
import {
  investigateCompany,
  investigateIP,
  investigateName,
} from '@/lib/osint/ipAndNameLookup';
import { investigatePhone } from '@/lib/osint/phoneLookup';
import { investigatePlaca } from '@/lib/osint/placaLookup';
import { investigatePix } from '@/lib/osint/pixLookup';
import { investigateProcessoCNJ } from '@/lib/osint/processoLookup';
import { investigateUsername } from '@/lib/osint/usernameLookup';
import { investigateTexto } from '@/lib/osint/iocParser';
import { investigateChassi } from '@/lib/osint/chassiLookup';
import { ConfidenceLevel, InvestigateRequest, InvestigateResponse } from '@/lib/types';

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as InvestigateRequest;
    const { type, value, includeMockFallback = false, depth = 'basic' } = body;
    const premium = await hasPremium();
    if (depth === 'premium' && !premium) return NextResponse.json({ error: 'Investigação profunda é Premium. Ative seu código em /premium.' }, { status: 403 });
    // Provider keys are admin-managed and resolved server-side for every
    // user; any apiKeys sent by a client are ignored.
    const { keys: apiKeys } = await getAdminApiKeys(session);

    if (!type || !value?.trim()) {
      return NextResponse.json(
        { error: 'Informe o tipo e o valor para investigar.' },
        { status: 400 }
      );
    }

    const normalizedValue = normalizeEntityValue(type, value);
    const keyFingerprint = crypto
      .createHash('sha256')
      .update(JSON.stringify(apiKeys ?? {}) + String(includeMockFallback))
      .digest('hex')
      .slice(0, 8);
    const cacheKey = `${type}:${normalizedValue}:${keyFingerprint}:${premium && depth==='premium' ? 'premium' : 'basic'}:pack1`;

    const cached = await getCachedInvestigationPersistent(cacheKey);
    if (cached) {
      // Username com cobertura Maigret incompleta: o cache não pode travar
      // a rotação da fila por 24h. Após 60s, reexpande e continua a fila.
      const details = cached.updatedSourceDetails ?? {};
      const maigretTotal = Number(details.maigretTotal ?? 0);
      const maigretCovered = Number(details.maigretCoberturaAcumulada ?? 0);
      const ageMs = Date.now() - Date.parse(cached.fetchedAt ?? '');
      const rotationPending =
        type === 'username' &&
        maigretTotal > 0 &&
        maigretCovered < maigretTotal &&
        Number.isFinite(ageMs) &&
        ageMs > 60_000;
      if (!rotationPending) {
        return NextResponse.json(cached);
      }
    }

    let result: {
      discoveries: InvestigateResponse['discoveries'];
      sourceSummary: string[];
      updatedDetails: Record<string, string | number | boolean | null>;
      warnings: string[];
    };

    switch (type) {
      case 'domain':
        result = await investigateDomain(value, apiKeys);
        break;
      case 'cnpj':
        result = await investigateCNPJ(value, apiKeys);
        break;
      case 'cep':
        result = await investigateCEP(value);
        break;
      case 'email':
        result = await investigateEmail(value, apiKeys);
        break;
      case 'username':
        result = await investigateUsername(value, apiKeys);
        break;
      case 'phone':
        result = await investigatePhone(value, includeMockFallback, apiKeys);
        break;
      case 'cpf':
        result = await investigateCPF(value, includeMockFallback, apiKeys);
        break;
      case 'ip':
        result = await investigateIP(value, apiKeys);
        break;
      case 'name':
        result = await investigateName(value, apiKeys);
        break;
      case 'company':
        result = await investigateCompany(value, apiKeys);
        break;
      case 'processo':
        result = await investigateProcessoCNJ(value, apiKeys);
        break;
      case 'placa':
        result = await investigatePlaca(value, apiKeys);
        break;
      case 'pix':
        result = await investigatePix(value, apiKeys);
        break;
      case 'chassi':
        result = await investigateChassi(value, apiKeys);
        break;
      case 'texto':
        result = await investigateTexto(value);
        break;
      default:
        result = {
          discoveries: [],
          sourceSummary: [],
          updatedDetails: {},
          warnings: [`Tipo "${type}" não possui expansor automático.`],
        };
    }

    const now = new Date().toISOString();
    const stamped = result.discoveries.map((d) => ({
      ...d,
      normalizedValue: d.normalizedValue || normalizeEntityValue(d.type, d.value),
      fetchedAt: d.fetchedAt || now,
      confidence: (d.confidence ?? (d.isMock ? 'possível' : 'confirmado')) as ConfidenceLevel,
    }));

    // Deduplica por type+normalizedValue fundindo fontes: 2+ fontes
    // independentes confirmando o mesmo dado sobem a confiança.
    const confidenceRank: Record<ConfidenceLevel, number> = {
      'possível': 1,
      'provável': 2,
      confirmado: 3,
    };
    const byKey = new Map<string, (typeof stamped)[number] & { fontesSet: Set<string> }>();
    for (const d of stamped) {
      const key = `${d.type}:${d.normalizedValue}`;
      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, { ...d, fontesSet: new Set([d.source]) });
        continue;
      }
      existing.fontesSet.add(d.source);
      if (confidenceRank[d.confidence] > confidenceRank[existing.confidence]) {
        existing.confidence = d.confidence;
      }
      existing.details = { ...(d.details ?? {}), ...(existing.details ?? {}) };
      existing.subtitle = existing.subtitle ?? d.subtitle;
      existing.avatarUrl = existing.avatarUrl ?? d.avatarUrl;
      existing.sourceUrl = existing.sourceUrl ?? d.sourceUrl;
    }
    const stampedDiscoveries = Array.from(byKey.values()).map(({ fontesSet, ...d }) => {
      const fontes = Array.from(fontesSet);
      return {
        ...d,
        source: fontes.join(' + '),
        confidence: (fontes.length >= 2 ? 'confirmado' : d.confidence) as ConfidenceLevel,
        details: { ...(d.details ?? {}), fontes: fontes.join(', ') },
      };
    });

    const isPremiumResult = premium && depth === 'premium';
    const visibleDiscoveries = isPremiumResult
      ? [...stampedDiscoveries, ...premiumPackPivots(type)]
      : stampedDiscoveries.filter(d=>!/maigret|cruzamento/i.test(d.source) && !isPremiumPackDiscovery(d)).slice(0,15);
    const payload: InvestigateResponse = {
      query: { type, value: value.trim(), normalizedValue },
      sourceSummary: Array.from(new Set(result.sourceSummary)).filter(s=>isPremiumResult || !/emailosint|intelbase|surfface|lookups|digga|e-notariado|registro de im|registro rural|patrim|start\.me/i.test(s)),
      updatedSourceDetails: result.updatedDetails,
      discoveries: visibleDiscoveries,
      warnings: Array.from(new Set([...result.warnings, ...(isPremiumResult?[]:['Hunter básico: resultado essencial (até 15 itens, sem busca profunda/cruzamento). Premium libera investigação completa.'])])),
      cached: false,
      fetchedAt: now,
    };

    // Resultado vazio ou só com warnings pode ser falha transitória de fonte:
    // cache curto (5 min) em vez de congelar por 24h.
    const weakResult = stampedDiscoveries.length === 0;
    await setCachedInvestigationPersistent(cacheKey, payload, weakResult ? 5 * 60 * 1000 : undefined);
    return NextResponse.json(payload);
  } catch (err) {
    console.error('Investigation API error:', err instanceof Error ? err.name : 'unknown');
    return NextResponse.json(
      { error: 'Erro interno ao processar investigação OSINT.' },
      { status: 500 }
    );
  }
}
