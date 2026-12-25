import { DiscoveredEntity, UserApiKeys } from '../types';
import { checkAbuseChUrlhaus } from './threatIntel';
import { checkCamara, checkCvm, checkMte, checkOpenPhish, checkSenado, checkTeamCymru, mergeResults, officialPivots, SourceResult } from './debtorScam';
import { fetchWithRetry } from './utils';
import { webSearch } from './webSearch';
import { isUncommonSurname, partnerOtherCompanies, partnerSanctionsAndServant, surnameOf } from './crossData';

export async function investigateIP(
  rawInput: string,
  apiKeys?: UserApiKeys
): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const ip = rawInput.trim();
  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = [];
  const warnings: string[] = [];
  const updatedDetails: Record<string, string | number | boolean | null> = { ip };

  // Reverse DNS e Shodan são independentes da geolocalização: rodam em paralelo.
  const sideTasks = (async () => {
  // 2. Reverse DNS (PTR) via Cloudflare DoH
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) {
    try {
      const rev = ip.split('.').reverse().join('.') + '.in-addr.arpa';
      const ptrRes = await fetchWithRetry(
        `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(rev)}&type=PTR`,
        { headers: { Accept: 'application/dns-json' } },
        { timeoutMs: 4000, retries: 2 }
      );
      if (!ptrRes.ok) warnings.push(`Reverse DNS indisponível (HTTP ${ptrRes.status}).`);
      if (ptrRes.ok) {
        const ptrJson = (await ptrRes.json()) as { Answer?: Array<{ type: number; data: string }> };
        const host = ptrJson.Answer?.find((a) => a.type === 12)?.data?.replace(/\.$/, '');
        if (host) {
          sourceSummary.push('Cloudflare Reverse DNS');
          updatedDetails.ptrHostname = host;
          discoveries.push({
            type: 'domain',
            label: host,
            value: host,
            relation: 'Reverse DNS (PTR)',
            source: 'Cloudflare DoH PTR',
            confidence: 'confirmado',
          });
        }
      }
    } catch {
      warnings.push('Reverse DNS indisponível ou atingiu timeout.');
    }
  }

  // 3. Fase 2: Shodan (se chave configurada)
  if (apiKeys?.shodanKey) {
    try {
      const shRes = await fetchWithRetry(
        `https://api.shodan.io/shodan/host/${encodeURIComponent(ip)}?key=${encodeURIComponent(apiKeys.shodanKey)}`,
        {},
        { timeoutMs: 5000, retries: 2 }
      );
      if (!shRes.ok && shRes.status !== 404) {
        warnings.push(`Shodan retornou status ${shRes.status}.`);
      }
      if (shRes.ok) {
        const sh = (await shRes.json()) as {
          ports?: number[];
          os?: string;
          vulns?: string[];
        };
        sourceSummary.push('Shodan');
        updatedDetails.shodanPortas = sh.ports?.join(', ') ?? null;
        discoveries.push({
          type: 'metadata',
          label: `Shodan: ${sh.ports?.length ?? 0} porta(s) aberta(s)`,
          value: `Portas: ${sh.ports?.slice(0, 10).join(', ') || 'nenhuma'}`,
          relation: 'Portas & Serviços (Shodan)',
          subtitle: sh.os ? `OS: ${sh.os}` : undefined,
          source: 'Shodan API',
          sourceUrl: `https://www.shodan.io/host/${ip}`,
          confidence: 'confirmado',
        });
      }
    } catch {
      warnings.push('Shodan: erro ou chave inválida.');
    }
  }

  // 4. AbuseIPDB (chave gratuita do usuário): reputação/abuso do IP
  if (apiKeys?.abuseIpdbKey?.trim()) {
    try {
      const abRes = await fetchWithRetry(
        `https://api.abuseipdb.com/api/v2/check?ipAddress=${encodeURIComponent(ip)}&maxAgeInDays=90`,
        { headers: { Key: apiKeys.abuseIpdbKey.trim(), Accept: 'application/json' } },
        { timeoutMs: 5000, retries: 2 }
      );
      if (!abRes.ok) warnings.push(`AbuseIPDB retornou status ${abRes.status} (chave/cota).`);
      if (abRes.ok) {
        const ab = (await abRes.json()) as {
          data?: {
            abuseConfidenceScore?: number;
            totalReports?: number;
            lastReportedAt?: string;
            isTor?: boolean;
            usageType?: string;
            domain?: string;
          };
        };
        if (ab.data) {
          sourceSummary.push('AbuseIPDB');
          updatedDetails.abuseScore = ab.data.abuseConfidenceScore ?? null;
          updatedDetails.abuseReports = ab.data.totalReports ?? null;
          discoveries.push({
            type: (ab.data.abuseConfidenceScore ?? 0) >= 50 ? 'breach' : 'metadata',
            label: `AbuseIPDB: score ${ab.data.abuseConfidenceScore ?? 0}/100`,
            value: `${ab.data.totalReports ?? 0} denúncia(s) em 90 dias${ab.data.isTor ? ' • nó Tor' : ''}`,
            relation: 'Reputação do IP',
            subtitle: [ab.data.usageType, ab.data.domain, ab.data.lastReportedAt?.slice(0, 10)]
              .filter(Boolean)
              .join(' • ') || undefined,
            source: 'AbuseIPDB',
            sourceUrl: `https://www.abuseipdb.com/check/${encodeURIComponent(ip)}`,
            confidence: 'confirmado',
          });
        }
      }
    } catch {
      warnings.push('AbuseIPDB: erro ou chave inválida.');
    }
  }
  })();

  // 1. ip-api.com (país, cidade, ASN, provedor) with fallback to ipwho.is
  let geoFound = false;
  try {
    const res = await fetchWithRetry(
      `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,message,country,regionName,city,lat,lon,isp,org,as,timezone,query`,
      {},
      { timeoutMs: 4500, retries: 2 }
    );
    if (res.ok) {
      const data = (await res.json()) as {
        status?: string;
        country?: string;
        regionName?: string;
        city?: string;
        lat?: number;
        lon?: number;
        isp?: string;
        org?: string;
        as?: string;
        timezone?: string;
      };
      if (data.status === 'success') {
        geoFound = true;
        sourceSummary.push('ip-api.com');
        updatedDetails.pais = data.country ?? null;
        updatedDetails.regiao = data.regionName ?? null;
        updatedDetails.cidade = data.city ?? null;
        updatedDetails.isp = data.isp ?? null;
        updatedDetails.asn = data.as ?? null;
        updatedDetails.fusoHorario = data.timezone ?? null;
        if (typeof data.lat === 'number' && typeof data.lon === 'number') {
          updatedDetails.coordenadas = `${data.lat.toFixed(4)}, ${data.lon.toFixed(4)}`;
          updatedDetails.mapa = `https://www.openstreetmap.org/?mlat=${data.lat}&mlon=${data.lon}#map=10/${data.lat}/${data.lon}`;
          discoveries.push({
            type: 'social',
            label: `Mapa: ${data.city ?? ''} ${data.country ?? ''}`.trim(),
            value: updatedDetails.mapa,
            relation: 'Geolocalização aproximada (OpenStreetMap)',
            subtitle: updatedDetails.coordenadas,
            source: 'ip-api.com + OpenStreetMap',
            confidence: 'provável',
          });
        }

        if (data.org || data.isp) {
          discoveries.push({
            type: 'company',
            label: data.org || data.isp || 'Provedor ASN',
            value: data.org || data.isp || '',
            relation: data.as || 'Provedor / ASN',
            subtitle: `${data.city ?? ''}, ${data.country ?? ''}`,
            source: 'ip-api.com',
            sourceUrl: `http://ip-api.com/json/${encodeURIComponent(ip)}`,
            confidence: 'confirmado',
          });
        }
      }
    }
  } catch {
    // Fallback below
  }

  if (!geoFound) {
    try {
      const res = await fetchWithRetry(`https://ipwho.is/${encodeURIComponent(ip)}`, {}, { timeoutMs: 4500, retries: 2 });
      if (res.ok) {
        const data = (await res.json()) as {
          success?: boolean;
          country?: string;
          region?: string;
          city?: string;
          latitude?: number;
          longitude?: number;
          connection?: { asn?: number; org?: string; isp?: string };
        };
        if (data.success !== false) {
          sourceSummary.push('ipwho.is');
          updatedDetails.pais = data.country ?? null;
          updatedDetails.cidade = data.city ?? null;
          updatedDetails.isp = data.connection?.isp ?? null;
          updatedDetails.asn = data.connection?.asn ?? null;
          if (typeof data.latitude === 'number' && typeof data.longitude === 'number') {
            updatedDetails.coordenadas = `${data.latitude.toFixed(4)}, ${data.longitude.toFixed(4)}`;
            updatedDetails.mapa = `https://www.openstreetmap.org/?mlat=${data.latitude}&mlon=${data.longitude}#map=10/${data.latitude}/${data.longitude}`;
            discoveries.push({
              type: 'social',
              label: `Mapa: ${data.city ?? ''} ${data.country ?? ''}`.trim(),
              value: updatedDetails.mapa,
              relation: 'Geolocalização aproximada (OpenStreetMap)',
              subtitle: updatedDetails.coordenadas,
              source: 'ipwho.is + OpenStreetMap',
              confidence: 'provável',
            });
          }
          if (data.connection?.org || data.connection?.isp) {
            discoveries.push({
              type: 'company',
              label: data.connection.org || data.connection.isp || 'Provedor ASN',
              value: data.connection.org || data.connection.isp || '',
              relation: `ASN ${data.connection.asn ?? ''}`,
              subtitle: `${data.city ?? ''}, ${data.country ?? ''}`,
              source: 'ipwho.is',
              sourceUrl: `https://ipwho.is/${encodeURIComponent(ip)}`,
              confidence: 'confirmado',
            });
          }
        }
      }
    } catch {
      warnings.push('Falha ao consultar geolocalização de IP.');
    }
  }

  await sideTasks;

  // BGP Prefix via RIPEstat (free, no key)
  try {
    const ripeRes = await fetchWithRetry(
      `https://stat.ripe.net/data/network-info/data.json?resource=${encodeURIComponent(ip)}`,
      {},
      { timeoutMs: 3500, retries: 1 }
    );
    if (ripeRes.ok) {
      const ripe = (await ripeRes.json()) as {
        data?: { prefix?: string; asns?: string[] };
      };
      if (ripe.data?.prefix) {
        sourceSummary.push('RIPEstat BGP');
        updatedDetails.bgpPrefix = ripe.data.prefix;
        if (ripe.data.asns?.length) {
          updatedDetails.bgpAsns = ripe.data.asns.map((a) => `AS${a}`).join(', ');
        }
      }
    }
  } catch {
    // Non-fatal
  }

  // Threat Intel (Abuse.ch URLhaus) + Shodan InternetDB + HackerTarget Reverse IP + AlienVault OTX
  await Promise.allSettled([
    (async () => {
      const acc: SourceResult = { discoveries, sourceSummary, updatedDetails, warnings };
      mergeResults(acc, await checkTeamCymru(ip), await checkOpenPhish(ip));
    })(),
    (async () => {
      const threat = await checkAbuseChUrlhaus(ip, apiKeys?.abuseChKey);
      if (threat) {
        sourceSummary.push('Abuse.ch URLhaus');
        discoveries.push(threat);
      }
    })(),
    (async () => {
      if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)) return;
      const r = await fetchWithRetry(
        `https://internetdb.shodan.io/${encodeURIComponent(ip)}`,
        {},
        { timeoutMs: 3500, retries: 0 }
      );
      if (!r.ok) return;
      const db = (await r.json()) as {
        ports?: number[];
        vulns?: string[];
        hostnames?: string[];
        tags?: string[];
      };
      if (db.ports?.length || db.vulns?.length || db.hostnames?.length) {
        sourceSummary.push('Shodan InternetDB');
        if (db.ports?.length) updatedDetails.internetDbPortas = db.ports.join(', ');
        if (db.vulns?.length) updatedDetails.internetDbCves = db.vulns.slice(0, 8).join(', ');
        discoveries.push({
          type: 'metadata',
          label: `InternetDB: ${db.ports?.length ?? 0} porta(s) • ${db.vulns?.length ?? 0} CVE(s)`,
          value: `Portas: ${db.ports?.slice(0, 12).join(', ') || 'nenhuma'}${db.vulns?.length ? ` | CVEs: ${db.vulns.slice(0, 4).join(', ')}` : ''}`,
          relation: 'Portas & CVEs (Sem chave)',
          subtitle: db.tags?.join(', ') || undefined,
          source: 'Shodan InternetDB',
          sourceUrl: `https://internetdb.shodan.io/${ip}`,
          confidence: 'confirmado',
        });
        for (const h of (db.hostnames ?? []).slice(0, 2)) {
          discoveries.push({
            type: 'domain',
            label: h,
            value: h,
            relation: 'Hostname (InternetDB)',
            source: 'Shodan InternetDB',
            confidence: 'confirmado',
          });
        }
      }
    })(),
    (async () => {
      const r = await fetchWithRetry(
        `https://api.hackertarget.com/reverseiplookup/?q=${encodeURIComponent(ip)}`,
        {},
        { timeoutMs: 3500, retries: 0 }
      );
      if (!r.ok) return;
      const txt = (await r.text()).trim();
      if (!txt || /error|api count exceeded|no dns/i.test(txt)) return;
      const domains = txt
        .split(/\r?\n/)
        .map((d) => d.trim().toLowerCase())
        .filter((d) => d.includes('.') && !d.includes(' '));
      if (domains.length > 0) {
        sourceSummary.push('HackerTarget Reverse IP');
        updatedDetails.coHospedados = domains.slice(0, 6).join(', ');
        for (const dom of domains.slice(0, 4)) {
          discoveries.push({
            type: 'domain',
            label: dom,
            value: dom,
            relation: 'Co-hospedado no IP (Reverse IP)',
            source: 'HackerTarget',
            confidence: 'provável',
          });
        }
      }
    })(),
    (async () => {
      const r = await fetchWithRetry(
        `https://otx.alienvault.com/api/v1/indicators/IPv4/${encodeURIComponent(ip)}/general`,
        {},
        { timeoutMs: 3500, retries: 0 }
      );
      if (!r.ok) return;
      const otx = (await r.json()) as { pulse_info?: { count?: number } };
      const count = otx.pulse_info?.count ?? 0;
      if (count > 0) {
        sourceSummary.push('AlienVault OTX');
        discoveries.push({
          type: 'breach',
          label: `AlienVault OTX: ${count} pulso(s) de ameaça`,
          value: `https://otx.alienvault.com/indicator/ip/${ip}`,
          relation: 'Threat Intel (AlienVault OTX)',
          source: 'AlienVault OTX',
          sourceUrl: `https://otx.alienvault.com/indicator/ip/${ip}`,
          confidence: 'provável',
        });
      }
    })(),
  ]);

  return { discoveries, sourceSummary, updatedDetails, warnings };
}

async function queryQueridoDiario(
  term: string,
  warnings?: string[]
): Promise<DiscoveredEntity[]> {
  try {
    const res = await fetchWithRetry(
      `https://queridodiario.ok.org.br/api/gazettes?q=${encodeURIComponent(term)}&size=3`,
      {},
      { timeoutMs: 6000, retries: 2 }
    );
    if (!res.ok) {
      warnings?.push(`Querido Diário indisponível (HTTP ${res.status}).`);
      return [];
    }
    const data = (await res.json()) as {
      gazettes?: Array<{
        territory_name?: string;
        state_code?: string;
        date?: string;
        url?: string;
      }>;
    };
    return (data.gazettes ?? []).slice(0, 3).map((g) => ({
      type: 'social' as const,
      label: `Diário Oficial: ${g.territory_name || 'Município'}/${g.state_code || ''}`,
      value: g.url || `https://queridodiario.ok.org.br/pesquisa?q=${encodeURIComponent(term)}`,
      relation: `Publicado em ${g.date || ''}`,
      source: 'Querido Diário (OKBR)',
      sourceUrl: g.url || 'https://queridodiario.ok.org.br/',
      confidence: 'provável' as const,
    }));
  } catch {
    warnings?.push('Querido Diário indisponível ou atingiu timeout.');
    return [];
  }
}

export async function investigateName(rawInput: string, apiKeys?: UserApiKeys): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const name = rawInput.trim();
  const parts = name.toLowerCase().split(/\s+/).filter(Boolean);
  const guessedUser = parts.length >= 2 ? `${parts[0]}.${parts[parts.length - 1]}` : parts[0] || '';

  const qdWarnings: string[] = [];
  const warningsCross: string[] = [];
  const gazettes = await queryQueridoDiario(name, qdWarnings);
  const sourceSummary = [
    ...(gazettes.length ? ['Querido Diário (OKBR)'] : []),
    'OSINT Pivots',
  ];

  const discoveries: DiscoveredEntity[] = [
    ...gazettes,
    {
      type: 'social',
      label: `Busca exata: "${name}"`,
      value: `https://www.google.com/search?q=${encodeURIComponent(`"${name}"`)}`,
      relation: 'Google Dork (Nome exato)',
      source: 'OSINT Pivot',
      confidence: 'possível',
    },
    {
      type: 'social',
      label: `Jusbrasil / Processos: ${name}`,
      value: `https://www.jusbrasil.com.br/busca?q=${encodeURIComponent(name)}`,
      relation: 'Busca jurídica pública',
      source: 'OSINT Pivot',
      confidence: 'possível',
    },
    {
      type: 'social',
      label: `TSE DivulgaCand: ${name}`,
      value: `https://divulgacandcontas.tse.jus.br/divulga/#/busca`,
      relation: 'Pivô Eleitoral (TSE)',
      source: 'TSE Pivot',
      confidence: 'possível',
    },
  ];

  discoveries.push(
    {
      type: 'social',
      label: `Portal da Transparência: ${name}`,
      value: `https://portaldatransparencia.gov.br/busca?termo=${encodeURIComponent(name)}`,
      relation: 'Servidor, auxílios e contratos',
      source: 'OSINT Pivot',
      confidence: 'possível',
    },
    {
      type: 'social',
      label: `Escavador: ${name}`,
      value: `https://www.escavador.com/busca?q=${encodeURIComponent(name)}`,
      relation: 'Processos e diários',
      source: 'OSINT Pivot',
      confidence: 'possível',
    },
    {
      type: 'social',
      label: `Empresas/sócio: "${name}"`,
      value: `https://www.google.com/search?q=${encodeURIComponent(`"${name}" sócio OR empresa OR CNPJ`)}`,
      relation: 'Pivô nome → empresa (QSA público)',
      subtitle: 'Sem API pública gratuita de QSA reverso; confira nos resultados',
      source: 'OSINT Pivot',
      confidence: 'possível',
    }
  );

  const webName = await webSearch(`"${name}"`, apiKeys, 'Menção web ao nome');
  discoveries.push(...webName.discoveries);
  sourceSummary.push(...webName.sourceSummary);

  // Busca pública de perfis no GitHub por nome
  try {
    const ghRes = await fetchWithRetry(
      `https://api.github.com/search/users?q=${encodeURIComponent(name)}&per_page=2`,
      {},
      { timeoutMs: 3500, retries: 0 }
    );
    if (ghRes.ok) {
      const gh = (await ghRes.json()) as {
        items?: Array<{ login: string; html_url: string; avatar_url?: string }>;
      };
      if (gh.items?.length) {
        sourceSummary.push('GitHub User Search');
        for (const u of gh.items.slice(0, 2)) {
          discoveries.push({
            type: 'username',
            label: `@${u.login}`,
            value: u.login,
            relation: 'Username no GitHub (por nome)',
            avatarUrl: u.avatar_url,
            source: 'GitHub API',
            sourceUrl: u.html_url,
            confidence: 'possível',
          });
        }
      }
    }
  } catch {
    // Non-fatal
  }

  // Cruzamento: nome como sócio (outras empresas, sanção, servidor)
  const crossings = await Promise.allSettled([
    partnerOtherCompanies([name], apiKeys),
    partnerSanctionsAndServant([name], apiKeys),
  ]);
  for (const c of crossings) {
    if (c.status !== 'fulfilled') continue;
    discoveries.push(...c.value.discoveries);
    sourceSummary.push(...c.value.sourceSummary);
    warningsCross.push(...c.value.warnings);
  }
  const surname = surnameOf(name);
  if (isUncommonSurname(surname)) {
    const pretty = surname.charAt(0).toUpperCase() + surname.slice(1);
    discoveries.push({
      type: 'metadata',
      label: `Sobrenome incomum: ${pretty} (hipótese de parentesco)`,
      value: `Buscar outros "${pretty}" no mesmo QSA/cidade pode indicar parentes`,
      relation: 'Parentesco provável (hipótese — verificar)',
      subtitle: 'Inferência por sobrenome, NÃO confirmada',
      source: 'Cruzamento Hunter (heurística)',
      confidence: 'possível',
      details: { cruzamento: 'parentesco-hipotese', sobrenome: pretty },
    });
  }

  if (guessedUser) {
    discoveries.push({
      type: 'username',
      label: `@${guessedUser}`,
      value: guessedUser,
      relation: 'Username provável',
      source: 'Name Heuristic',
      confidence: 'possível',
    });
  }

  // IBGE Nomes (frequência no Brasil) + Wikipedia PT Summary
  const extraNameDetails: Record<string, string | number | boolean | null> = { nomeCompleto: name };
  await Promise.allSettled([
    (async () => {
      const first = parts[0]?.replace(/[^a-zA-ZÀ-ÿ]/g, '');
      if (!first || first.length < 2) return;
      const ibgeRes = await fetchWithRetry(
        `https://servicodados.ibge.gov.br/api/v2/censos/nomes/${encodeURIComponent(first)}`,
        {},
        { timeoutMs: 3500, retries: 0 }
      );
      if (!ibgeRes.ok) return;
      const ibge = (await ibgeRes.json()) as Array<{
        nome?: string;
        res?: Array<{ periodo?: string; frequencia?: number }>;
      }>;
      const total = (ibge[0]?.res ?? []).reduce((acc, r) => acc + (r.frequencia ?? 0), 0);
      if (total > 0) {
        sourceSummary.push('IBGE Nomes');
        extraNameDetails.ibgeFrequenciaPrimeiroNome = total.toLocaleString('pt-BR');
      }
    })(),
    (async () => {
      const wikiRes = await fetchWithRetry(
        `https://pt.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(name.replace(/\s+/g, '_'))}`,
        {},
        { timeoutMs: 3500, retries: 0 }
      );
      if (!wikiRes.ok) return;
      const w = (await wikiRes.json()) as {
        title?: string;
        extract?: string;
        content_urls?: { desktop?: { page?: string } };
      };
      if (w.extract && w.content_urls?.desktop?.page) {
        sourceSummary.push('Wikipedia PT');
        discoveries.push({
          type: 'social',
          label: `Wikipedia: ${w.title || name}`,
          value: w.content_urls.desktop.page,
          relation: 'Verbete Público (Wikipedia)',
          subtitle: w.extract.slice(0, 110),
          source: 'Wikipedia API',
          sourceUrl: w.content_urls.desktop.page,
          confidence: 'provável',
        });
      }
    })(),
  ]);

  {
    const acc: SourceResult = { discoveries, sourceSummary, updatedDetails: extraNameDetails, warnings: warningsCross };
    const [mte, camara, senado] = await Promise.all([checkMte(name), checkCamara(name), checkSenado(name)]);
    mergeResults(acc, mte, camara, senado);
    discoveries.push(...officialPivots(name));
  }
  return {
    discoveries,
    sourceSummary,
    updatedDetails: extraNameDetails,
    warnings: [...qdWarnings, ...webName.warnings, ...warningsCross, ...(gazettes.length === 0 && qdWarnings.length === 0 ? ['Querido Diário: sem menções diretas encontradas.'] : [])],
  };
}

export async function investigateCompany(rawInput: string, apiKeys?: UserApiKeys): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const company = rawInput.trim();
  const qdWarnings: string[] = [];
  const gazettes = await queryQueridoDiario(company, qdWarnings);
  const sourceSummary = [
    ...(gazettes.length ? ['Querido Diário (OKBR)'] : []),
    'OSINT Pivots Empresariais',
  ];

  const discoveries: DiscoveredEntity[] = [
    ...gazettes,
    {
      type: 'social',
      label: `Buscar CNPJ: ${company}`,
      value: `https://www.google.com/search?q=${encodeURIComponent(`"${company}" CNPJ`)}`,
      relation: 'Google Dork (Descobrir CNPJ)',
      source: 'OSINT Pivot',
      confidence: 'possível',
    },
    {
      type: 'social',
      label: `Portal da Transparência: ${company}`,
      value: `https://portaldatransparencia.gov.br/busca?termo=${encodeURIComponent(company)}`,
      relation: 'Contratos & Sanções BR',
      source: 'OSINT Pivot',
      confidence: 'possível',
    },
    {
      type: 'social',
      label: `PNCP Licitações: ${company}`,
      value: `https://pncp.gov.br/app/contratos?q=${encodeURIComponent(company)}`,
      relation: 'Contratações Públicas (PNCP)',
      source: 'OSINT Pivot',
      confidence: 'possível',
    },
  ];

  const webCompany = await webSearch(`"${company}" CNPJ`, apiKeys, 'Menção web à empresa');
  discoveries.push(...webCompany.discoveries);
  sourceSummary.push(...webCompany.sourceSummary);

  try {
    const wikiRes = await fetchWithRetry(
      `https://pt.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(company.replace(/\s+/g, '_'))}`,
      {},
      { timeoutMs: 3500, retries: 0 }
    );
    if (wikiRes.ok) {
      const w = (await wikiRes.json()) as {
        title?: string;
        extract?: string;
        content_urls?: { desktop?: { page?: string } };
      };
      if (w.extract && w.content_urls?.desktop?.page) {
        sourceSummary.push('Wikipedia PT');
        discoveries.push({
          type: 'social',
          label: `Wikipedia: ${w.title || company}`,
          value: w.content_urls.desktop.page,
          relation: 'Verbete Público (Wikipedia)',
          subtitle: w.extract.slice(0, 110),
          source: 'Wikipedia API',
          sourceUrl: w.content_urls.desktop.page,
          confidence: 'provável',
        });
      }
    }
  } catch {
    // Non-fatal
  }

  {
    const acc: SourceResult = { discoveries, sourceSummary, updatedDetails: {}, warnings: qdWarnings };
    const [mte, cvm] = await Promise.all([checkMte(company), checkCvm(company)]);
    mergeResults(acc, mte, cvm);
    discoveries.push(...officialPivots(company, { fuel: /combust|posto|petroleo/i.test(company) }));
  }
  return {
    discoveries,
    sourceSummary,
    updatedDetails: { empresa: company },
    warnings: [...qdWarnings, ...webCompany.warnings, ...(gazettes.length === 0 && qdWarnings.length === 0 ? ['Querido Diário: sem resultado direto para esta empresa.'] : [])],
  };
}
