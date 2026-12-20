import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from '@/lib/auth';
import { investigateCEP } from '@/lib/osint/cepLookup';
import { investigateCNPJ } from '@/lib/osint/cnpjLookup';
import { investigateCPF } from '@/lib/osint/cpfLookup';
import { investigateDomain } from '@/lib/osint/domainLookup';
import { investigateEmail } from '@/lib/osint/emailLookup';
import { investigateCompany, investigateIP, investigateName } from '@/lib/osint/ipAndNameLookup';
import { investigatePhone } from '@/lib/osint/phoneLookup';
import { investigateProcessoCNJ } from '@/lib/osint/processoLookup';
import { investigateUsername } from '@/lib/osint/usernameLookup';
import { InvestigateRequest, InvestigateResponse } from '@/lib/types';

export async function POST(req: NextRequest) {
  const session = await getServerSession();
  if (!session) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as InvestigateRequest;
    const { type, value, includeMockFallback = false } = body;

    if (!type || !value?.trim()) {
      return NextResponse.json(
        { error: 'Informe o tipo e o valor para investigar.' },
        { status: 400 }
      );
    }

    let result: {
      discoveries: InvestigateResponse['discoveries'];
      sourceSummary: string[];
      updatedDetails: Record<string, string | number | boolean | null>;
      warnings: string[];
    };

    switch (type) {
      case 'domain':
        result = await investigateDomain(value);
        break;
      case 'cnpj':
        result = await investigateCNPJ(value);
        break;
      case 'cep':
        result = await investigateCEP(value);
        break;
      case 'email':
        result = await investigateEmail(value);
        break;
      case 'username':
        result = await investigateUsername(value);
        break;
      case 'phone':
        result = await investigatePhone(value, includeMockFallback);
        break;
      case 'cpf':
        result = await investigateCPF(value, includeMockFallback);
        break;
      case 'ip':
        result = await investigateIP(value);
        break;
      case 'name':
        result = await investigateName(value);
        break;
      case 'company':
        result = await investigateCompany(value);
        break;
      case 'processo':
        result = await investigateProcessoCNJ(value);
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
    const stampedDiscoveries = result.discoveries.map((d) => ({
      ...d,
      fetchedAt: d.fetchedAt || now,
      confidence: d.confidence ?? (d.isMock ? 'baixa' : 'alta'),
    }));

    const payload: InvestigateResponse = {
      query: { type, value: value.trim() },
      sourceSummary: result.sourceSummary,
      updatedSourceDetails: result.updatedDetails,
      discoveries: stampedDiscoveries,
      warnings: result.warnings,
    };

    return NextResponse.json(payload);
  } catch (err) {
    console.error('Investigation API error:', err);
    return NextResponse.json(
      { error: 'Erro interno ao processar investigação OSINT.' },
      { status: 500 }
    );
  }
}
