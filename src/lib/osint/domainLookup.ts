import { DiscoveredEntity, UserApiKeys } from '../types';
import { runPhotonCrawl } from './photonCrawler';
import { checkAbuseChUrlhaus } from './threatIntel';
import { fetchJson, fetchWithRetry, formatCNPJ, formatCPF, normalizeDomain, onlyDigits } from './utils';

interface RdapResponse {
  ldhName?: string;
  status?: string[];
  events?: Array<{ eventAction?: string; eventDate?: string }>;
  entities?: Array<{
    roles?: string[];
    handle?: string;
    publicIds?: Array<{ type?: string; identifier?: string }>;
    vcardArray?: [string, Array<[string, Record<string, unknown>, string, unknown]>];
  }>;
  nameservers?: Array<{ ldhName?: string }>;
}

interface DohResponse {
  Answer?: Array<{ name: string; type: number; data: string }>;
}

export async function investigateDomain(
  rawInput: string,
  apiKeys?: UserApiKeys
): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const domain = normalizeDomain(rawInput);
  const discoveries: DiscoveredEntity[] = [];
  const sourceSummary: string[] = [];
  const warnings: string[] = [];
  const updatedDetails: Record<string, string | number | boolean | null> = {
    dominio: domain,
  };

  if (!domain || !domain.includes('.')) {
    return {
      discoveries: [],
      sourceSummary: [],
      updatedDetails,
      warnings: ['Domínio inválido. Informe algo como exemplo.com.br'],
    };
  }

  // Fontes independentes em paralelo: uma fonte lenta não empilha timeout nas outras.
  const tasks: Array<Promise<void>> = [];
  tasks.push(
    (async () => {
  // 1. RDAP Lookup (Registro.br for .br domains, rdap.org for others)
  try {
    const rdapUrl = domain.endsWith('.br')
      ? `https://rdap.registro.br/domain/${encodeURIComponent(domain)}`
      : `https://rdap.org/domain/${encodeURIComponent(domain)}`;
    const rdapResult = await fetchJson<RdapResponse>(
      rdapUrl,
      { headers: { Accept: 'application/rdap+json, application/json' } },
      { timeoutMs: 6000, retries: 3 }
    );
    if (!rdapResult.ok || !rdapResult.data) {
      warnings.push(`RDAP indisponível (${rdapResult.error ?? 'sem dados'}).`);
    } else {
      const rdap = rdapResult.data;
      sourceSummary.push(domain.endsWith('.br') ? 'RDAP Registro.br' : 'RDAP.org');

      const regDate = rdap.events?.find((e) => e.eventAction === 'registration')?.eventDate;
      const expDate = rdap.events?.find((e) => e.eventAction === 'expiration')?.eventDate;
      if (regDate) updatedDetails.criadoEm = regDate.slice(0, 10);
      if (expDate) updatedDetails.expiraEm = expDate.slice(0, 10);
      if (rdap.status?.length) updatedDetails.statusRdap = rdap.status.join(', ');

      for (const entity of rdap.entities ?? []) {
        const vcard = entity.vcardArray?.[1] ?? [];
        const fnEntry = vcard.find((item) => item[0] === 'fn');
        const orgEntry = vcard.find((item) => item[0] === 'org');
        const emailEntry = vcard.find((item) => item[0] === 'email');
        const holderName = String(fnEntry?.[3] ?? orgEntry?.[3] ?? '').trim();
        const role = entity.roles?.join(', ') || 'Entidade';

        if (holderName && !holderName.toLowerCase().includes('redacted')) {
          discoveries.push({
            type: 'company',
            label: holderName,
            value: holderName,
            relation: `Titular (${role})`,
            subtitle: entity.handle ? `Handle: ${entity.handle}` : undefined,
            source: 'RDAP',
            details: { role, handle: entity.handle ?? null },
          });
        }

        if (emailEntry?.[3]) {
          const email = String(emailEntry[3]).trim();
          discoveries.push({
            type: 'email',
            label: email,
            value: email,
            relation: 'Contato RDAP',
            source: 'RDAP',
          });
        }

        for (const pub of entity.publicIds ?? []) {
          const digits = onlyDigits(pub.identifier ?? '');
          if (digits.length === 14) {
            const cnpj = formatCNPJ(digits);
            discoveries.push({
              type: 'cnpj',
              label: cnpj,
              value: cnpj,
              relation: 'CNPJ Titular',
              subtitle: holderName || undefined,
              source: 'RDAP Registro.br',
            });
          } else if (digits.length === 11) {
            const cpf = formatCPF(digits);
            discoveries.push({
              type: 'cpf',
              label: cpf,
              value: cpf,
              relation: 'CPF Titular',
              subtitle: holderName || undefined,
              source: 'RDAP Registro.br',
            });
          }
        }
      }
    }
  } catch {
    warnings.push('RDAP indisponível ou atingiu timeout.');
  }
    })()
  );

  tasks.push(
    (async () => {
  // 2. DNS over HTTPS (A, AAAA, CNAME, MX, TXT/SPF, DMARC & NS records)
  try {
    const [aRes, aaaaRes, cnameRes, mxRes, txtRes, nsRes] = await Promise.all([
      fetchWithRetry(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=A`, { headers: { Accept: 'application/dns-json' } }, { timeoutMs: 4500, retries: 2 }),
      fetchWithRetry(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=AAAA`, { headers: { Accept: 'application/dns-json' } }, { timeoutMs: 4500, retries: 2 }),
      fetchWithRetry(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=CNAME`, { headers: { Accept: 'application/dns-json' } }, { timeoutMs: 4500, retries: 2 }),
      fetchWithRetry(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=MX`, { headers: { Accept: 'application/dns-json' } }, { timeoutMs: 4500, retries: 2 }),
      fetchWithRetry(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=TXT`, { headers: { Accept: 'application/dns-json' } }, { timeoutMs: 4500, retries: 2 }),
      fetchWithRetry(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=NS`, { headers: { Accept: 'application/dns-json' } }, { timeoutMs: 4500, retries: 2 }),
    ]);

    if (aRes.ok) {
      const aJson = (await aRes.json()) as DohResponse;
      const ips = (aJson.Answer ?? []).filter((a) => a.type === 1).map((a) => a.data);
      if (ips.length) {
        sourceSummary.push('Cloudflare DNS');
        const primaryIp = ips[0];
        updatedDetails.ipPrincipal = primaryIp;
        discoveries.push({
          type: 'ip',
          label: primaryIp,
          value: primaryIp,
          relation: 'Registro A (Servidor)',
          subtitle: ips.length > 1 ? `+${ips.length - 1} IP(s)` : undefined,
          source: 'Cloudflare DoH',
          sourceUrl: `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(domain)}&type=A`,
          confidence: 'confirmado',
          details: { todosIps: ips.join(', ') },
        });
      }
    }

    if (aaaaRes.ok) {
      const aaaaJson = (await aaaaRes.json()) as DohResponse;
      const ipv6 = (aaaaJson.Answer ?? []).filter((a) => a.type === 28).map((a) => a.data);
      if (ipv6.length) updatedDetails.ipv6 = ipv6[0];
    }

    if (cnameRes.ok) {
      const cnameJson = (await cnameRes.json()) as DohResponse;
      const cname = (cnameJson.Answer ?? []).find((a) => a.type === 5)?.data;
      if (cname) updatedDetails.cname = cname.replace(/\.$/, '');
    }

    if (mxRes.ok) {
      const mxJson = (await mxRes.json()) as DohResponse;
      const mxHosts = (mxJson.Answer ?? []).filter((a) => a.type === 15).map((a) => a.data);
      if (mxHosts.length) {
        updatedDetails.mx = mxHosts.slice(0, 2).join(' | ');
      }
    }

    if (nsRes.ok) {
      const nsJson = (await nsRes.json()) as DohResponse;
      const nsHosts = (nsJson.Answer ?? []).filter((a) => a.type === 2).map((a) => a.data);
      if (nsHosts.length) {
        updatedDetails.nameservers = nsHosts.slice(0, 3).join(', ');
      }
    }

    if (txtRes.ok) {
      const txtJson = (await txtRes.json()) as DohResponse;
      const txts = (txtJson.Answer ?? []).filter((a) => a.type === 16).map((a) => a.data);
      const spf = txts.find((t) => t.toLowerCase().includes('v=spf1'));
      if (spf) updatedDetails.spf = spf.slice(0, 120);
    }

    // DMARC check (_dmarc.domain)
    const dmarcRes = await fetchWithRetry(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(`_dmarc.${domain}`)}&type=TXT`,
      { headers: { Accept: 'application/dns-json' } },
      { timeoutMs: 3500, retries: 2 }
    );
    if (dmarcRes.ok) {
      const dmarcJson = (await dmarcRes.json()) as DohResponse;
      const dmarc = (dmarcJson.Answer ?? []).find((a) => a.data.toLowerCase().includes('v=dmarc1'));
      if (dmarc) updatedDetails.dmarc = dmarc.data.slice(0, 120);
    }
  } catch {
    warnings.push('Falha ao consultar DNS DoH.');
  }
    })()
  );

  tasks.push(
    (async () => {
  // 2c. urlscan.io Public Search
  try {
    const usRes = await fetchWithRetry(
      `https://urlscan.io/api/v1/search/?q=domain:${encodeURIComponent(domain)}&size=2`,
      {},
      { timeoutMs: 4500, retries: 2 }
    );
    if (!usRes.ok) warnings.push(`urlscan.io indisponível (HTTP ${usRes.status}).`);
    if (usRes.ok) {
      const us = (await usRes.json()) as {
        results?: Array<{
          task?: { time?: string; uuid?: string };
          page?: { ip?: string; asnname?: string; country?: string };
          result?: string;
          screenshot?: string;
        }>;
      };
      const first = us.results?.[0];
      if (first?.result) {
        sourceSummary.push('urlscan.io');
        const scanId = first.result.split('/').pop();
        discoveries.push({
          type: 'social',
          label: `urlscan.io (${first.page?.asnname || domain})`,
          value: `https://urlscan.io/result/${scanId}/`,
          relation: 'Relatório urlscan.io',
          subtitle: first.page?.ip ? `IP: ${first.page.ip} (${first.page.country || ''})` : undefined,
          source: 'urlscan.io',
          confidence: 'confirmado',
          avatarUrl:
            first.screenshot ||
            (scanId ? `https://urlscan.io/screenshots/${scanId}.png` : undefined),
          details: {
            screenshot: first.screenshot || (scanId ? `https://urlscan.io/screenshots/${scanId}.png` : null),
            scanData: first.task?.time?.slice(0, 10) ?? null,
          },
        });
      }
    }
  } catch {
    warnings.push('urlscan.io indisponível ou atingiu timeout.');
  }
    })()
  );

  tasks.push(
    (async () => {
  // 2d. Wayback CDX API (Histórico)
  try {
    const wbRes = await fetchWithRetry(
      `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(domain)}&output=json&limit=500&fl=timestamp,original,statuscode&collapse=timestamp:8`,
      {},
      { timeoutMs: 7000, retries: 2 }
    );
    if (!wbRes.ok) warnings.push(`Wayback CDX indisponível (HTTP ${wbRes.status}).`);
    if (wbRes.ok) {
      const rows = (await wbRes.json()) as string[][];
      const entries = rows.slice(1);
      if (entries.length > 0) {
        sourceSummary.push('Wayback CDX');
        const first = entries[0];
        const latest = entries[entries.length - 1];
        const fmt = (ts: string) => `${ts.slice(0, 4)}-${ts.slice(4, 6)}-${ts.slice(6, 8)}`;
        updatedDetails.waybackCapturas = `${entries.length}+ dias com captura (${fmt(first[0])} a ${fmt(latest[0])})`;
        updatedDetails.waybackPrimeira = fmt(first[0]);
        updatedDetails.waybackUltima = fmt(latest[0]);
        discoveries.push({
          type: 'social',
          label: `Wayback: ${fmt(first[0])} → ${fmt(latest[0])}`,
          value: `https://web.archive.org/web/${latest[0]}/${domain}`,
          relation: 'Histórico Wayback CDX',
          subtitle: `${entries.length}+ dias com captura (collapse diário, teto 500)`,
          source: 'Wayback CDX',
          sourceUrl: `https://web.archive.org/web/${domain}`,
          confidence: 'confirmado',
        });
      }
    }
  } catch {
    warnings.push('Wayback CDX indisponível ou atingiu timeout.');
  }
    })()
  );

  tasks.push(
    (async () => {
  // 2e. Fase 2: VirusTotal (se chave configurada pelo usuário)
  if (apiKeys?.virustotalKey) {
    try {
      const vtRes = await fetchWithRetry(
        `https://www.virustotal.com/api/v3/domains/${encodeURIComponent(domain)}`,
        { headers: { 'x-apikey': apiKeys.virustotalKey } },
        { timeoutMs: 4500, retries: 2 }
      );
      if (!vtRes.ok) warnings.push(`VirusTotal retornou status ${vtRes.status}.`);
      if (vtRes.ok) {
        const vt = (await vtRes.json()) as {
          data?: {
            attributes?: {
              last_analysis_stats?: { malicious?: number; suspicious?: number; harmless?: number };
              reputation?: number;
            };
          };
        };
        const stats = vt.data?.attributes?.last_analysis_stats;
        if (stats) {
          sourceSummary.push('VirusTotal');
          updatedDetails.virusTotalMalicious = stats.malicious ?? 0;
          discoveries.push({
            type: 'metadata',
            label: `VirusTotal: ${stats.malicious ?? 0} malicioso(s)`,
            value: `Maliciosos: ${stats.malicious ?? 0} | Suspeitos: ${stats.suspicious ?? 0} | Seguros: ${stats.harmless ?? 0}`,
            relation: 'Reputação VirusTotal',
            source: 'VirusTotal API',
            sourceUrl: `https://www.virustotal.com/gui/domain/${domain}`,
            confidence: 'confirmado',
          });
        }
      }
    } catch {
      warnings.push('VirusTotal: erro ou limite atingido.');
    }
  }
    })()
  );

  tasks.push(
    (async () => {
  // 2b. Certificate Transparency (crt.sh) for subdomains
  try {
    const crtRes = await fetchWithRetry(
      `https://crt.sh/?q=%25.${encodeURIComponent(domain)}&output=json`,
      {},
      { timeoutMs: 6000, retries: 2 }
    );
    if (!crtRes.ok) warnings.push(`crt.sh indisponível (HTTP ${crtRes.status}).`);
    if (crtRes.ok) {
      const certs = (await crtRes.json()) as Array<{ name_value?: string; not_before?: string; not_after?: string; issuer_name?: string }>;
      if (certs.length > 0) {
        const now = Date.now();
        const valid = certs.filter((c) => c.not_after && Date.parse(c.not_after) > now);
        const expired = certs.length - valid.length;
        const latest = [...certs].sort((a, b) => Date.parse(b.not_before ?? '') - Date.parse(a.not_before ?? ''))[0];
        updatedDetails.certificadosCrtSh = `${certs.length} (${valid.length} válidos, ${expired} expirados)`;
        if (latest?.not_after) updatedDetails.certificadoMaisRecenteValidoAte = latest.not_after.slice(0, 10);
        discoveries.push({
          type: 'metadata',
          label: `Certificados SSL: ${valid.length} válido(s) / ${expired} expirado(s)`,
          value: latest?.issuer_name ? `Emissor recente: ${latest.issuer_name.slice(0, 80)}` : `${certs.length} certificado(s) no crt.sh`,
          relation: 'Certificate Transparency (crt.sh)',
          subtitle: latest?.not_after ? `Mais recente válido até ${latest.not_after.slice(0, 10)}` : undefined,
          source: 'crt.sh',
          sourceUrl: `https://crt.sh/?q=${encodeURIComponent(domain)}`,
          confidence: 'confirmado',
        });
      }
      const subs = new Set<string>();
      for (const c of certs.slice(0, 200)) {
        for (const line of (c.name_value || '').split('\n')) {
          const clean = line.trim().toLowerCase().replace(/^\*\./, '');
          if (clean && clean !== domain && clean.endsWith(`.${domain}`)) {
            subs.add(clean);
          }
          if (subs.size >= 4) break;
        }
        if (subs.size >= 4) break;
      }
      if (subs.size > 0) {
        sourceSummary.push('crt.sh SSL');
        updatedDetails.subdominios = Array.from(subs).join(', ');
        for (const sub of subs) {
          discoveries.push({
            type: 'domain',
            label: sub,
            value: sub,
            relation: 'Subdomínio (SSL)',
            source: 'crt.sh',
          });
        }
      }
    }
  } catch {
    warnings.push('crt.sh indisponível ou atingiu timeout.');
  }
    })()
  );

  tasks.push(
    (async () => {
  // 3. HTML Metadata, Tech Fingerprint, Trackers & Exposed Contacts
  try {
    let pageRes: Response | null = null;
    try {
      pageRes = await fetchWithRetry(`https://${domain}`, {}, { timeoutMs: 4500, retries: 2 });
      if (!pageRes.ok) throw new Error(`HTTP ${pageRes.status}`);
    } catch {
      // Fallback HTTP para sites sem HTTPS válido.
      try {
        pageRes = await fetchWithRetry(`http://${domain}`, {}, { timeoutMs: 4500, retries: 1 });
      } catch {
        pageRes = null;
      }
    }
    if (pageRes?.ok) {
      const html = (await pageRes.text()).slice(0, 120000);
      sourceSummary.push('HTML Scraper');
      const titleMatch = html.match(/<title[^>]*>([^<]{1,120})<\/title>/i);
      if (titleMatch?.[1]) {
        updatedDetails.tituloPagina = titleMatch[1].trim();
      }

      const metaContent = (attr: string, name: string): string | null => {
        const re = new RegExp(
          `<meta[^>]+${attr}=["']${name}["'][^>]*content=["']([^"']{1,200})["']`,
          'i'
        );
        const alt = new RegExp(
          `<meta[^>]+content=["']([^"']{1,200})["'][^>]*${attr}=["']${name}["']`,
          'i'
        );
        return html.match(re)?.[1]?.trim() ?? html.match(alt)?.[1]?.trim() ?? null;
      };
      const description =
        metaContent('name', 'description') ?? metaContent('property', 'og:description');
      if (description) updatedDetails.descricaoPagina = description;
      const siteName = metaContent('property', 'og:site_name');
      if (siteName) updatedDetails.nomeSite = siteName;

      // Tech Fingerprint (Headers + HTML)
      const techs = new Set<string>();
      const serverHdr = pageRes.headers.get('server');
      const poweredBy = pageRes.headers.get('x-powered-by');
      if (serverHdr) techs.add(serverHdr);
      if (poweredBy) techs.add(poweredBy);
      if (pageRes.headers.get('cf-ray')) techs.add('Cloudflare');
      if (/wp-content|wp-includes/i.test(html)) techs.add('WordPress');
      if (/_next\/static/i.test(html)) techs.add('Next.js');
      if (/cdn\.shopify\.com/i.test(html)) techs.add('Shopify');
      if (/googletagmanager\.com/i.test(html)) techs.add('Google Tag Manager');
      if (techs.size > 0) {
        updatedDetails.tecnologias = Array.from(techs).slice(0, 6).join(', ');
      }

      // Tracking IDs (GA4, UA, GTM) for cross-site correlation
      const trackerMatches = html.match(/\b(?:G-[A-Z0-9]{8,12}|UA-\d{4,10}-\d{1,4}|GTM-[A-Z0-9]{6,10})\b/g) ?? [];
      for (const tid of Array.from(new Set(trackerMatches)).slice(0, 2)) {
        discoveries.push({
          type: 'metadata',
          label: `Tracker: ${tid}`,
          value: tid,
          normalizedValue: tid.toUpperCase(),
          relation: 'ID de Rastreamento (Correlação)',
          source: 'HTML Tracker',
          confidence: 'confirmado',
        });
      }

      const emailMatches = html.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? [];
      const uniqueEmails = Array.from(new Set(emailMatches.map((e) => e.toLowerCase())))
        .filter((e) => !/\.(png|jpg|jpeg|gif|webp|svg)$/.test(e))
        .slice(0, 3);
      // Valida MX do domínio de cada e-mail extraído (DoH, sem enviar nada).
      const mxByDomain = new Map<string, boolean | null>();
      await Promise.allSettled(
        Array.from(new Set(uniqueEmails.map((e) => e.split('@')[1]))).map(async (d) => {
          const r = await fetchJson<{ Answer?: Array<{ type: number }> }>(
            `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(d)}&type=MX`,
            { headers: { Accept: 'application/dns-json' } },
            { timeoutMs: 3500, retries: 1 }
          );
          mxByDomain.set(d, r.ok && r.data ? Boolean(r.data.Answer?.some((a) => a.type === 15)) : null);
        })
      );
      for (const email of uniqueEmails) {
        const mx = mxByDomain.get(email.split('@')[1]);
        discoveries.push({
          type: 'email',
          label: email,
          value: email,
          relation: 'E-mail exposto no site',
          subtitle: mx === true ? 'MX válido' : mx === false ? 'Sem MX (provável inválido)' : 'MX não verificado',
          source: 'HTML Metadata + DoH MX',
          confidence: mx === true ? 'provável' : 'possível',
          details: { mxValido: mx ?? null },
        });
      }

      const socialRegex =
        /https?:\/\/(?:www\.)?(instagram\.com|linkedin\.com|github\.com|x\.com|twitter\.com|youtube\.com)\/[a-zA-Z0-9_.\-/]+/gi;
      const socialMatches = html.match(socialRegex) ?? [];
      const uniqueSocials = Array.from(new Set(socialMatches)).slice(0, 3);
      for (const url of uniqueSocials) {
        discoveries.push({
          type: 'social',
          label: url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40),
          value: url,
          relation: 'Link social no site',
          source: 'HTML Metadata',
          details: { url },
        });
      }

      // Extract exposed CNPJ in footer/HTML
      const cnpjMatches = html.match(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g) ?? [];
      for (const cnpj of Array.from(new Set(cnpjMatches)).slice(0, 2)) {
        discoveries.push({
          type: 'cnpj',
          label: cnpj,
          value: cnpj,
          relation: 'CNPJ citado no site',
          source: 'HTML Metadata',
        });
      }

      // Extract WhatsApp wa.me links
      const waMatches = html.match(/https?:\/\/(?:wa\.me|api\.whatsapp\.com\/send\?phone=)\/?(\d{10,15})/gi) ?? [];
      for (const wa of Array.from(new Set(waMatches)).slice(0, 2)) {
        const digits = wa.replace(/\D/g, '');
        if (digits.length >= 10) {
          discoveries.push({
            type: 'phone',
            label: `+${digits}`,
            value: `+${digits}`,
            relation: 'WhatsApp no site',
            source: 'HTML Metadata',
          });
        }
      }

      // Telefones BR expostos (tel: e formato (DD) 9XXXX-XXXX / (DD) XXXX-XXXX)
      const telMatches = html.match(/href=["']tel:\+?(\d{10,15})["']/gi) ?? [];
      const fmtMatches =
        html.match(/\(\d{2}\)\s?9?\d{4}[-. ]\d{4}/g) ?? [];
      const phoneDigits = new Set<string>();
      for (const t of telMatches) phoneDigits.add(t.replace(/\D/g, ''));
      for (const t of fmtMatches) phoneDigits.add(`55${t.replace(/\D/g, '')}`);
      for (const digits of Array.from(phoneDigits).slice(0, 3)) {
        if (digits.length >= 12 && digits.length <= 13) {
          discoveries.push({
            type: 'phone',
            label: `+${digits}`,
            value: `+${digits}`,
            relation: 'Telefone exposto no site',
            source: 'HTML Metadata',
          });
        }
      }

      // Photon-style fast OSINT crawl (internal routes, JS, docs, external domains)
      try {
        const photon = await runPhotonCrawl(domain, html);
        sourceSummary.push('Photon Crawler');
        if (photon.result.internalPaths.length > 0) {
          updatedDetails.photonRotasInternas = photon.result.internalPaths.slice(0, 8).join(', ');
        }
        if (photon.result.jsFiles.length > 0) {
          updatedDetails.photonScriptsJs = `${photon.result.jsFiles.length} arquivo(s) .js`;
        }
        if (photon.result.externalDomains.length > 0) {
          updatedDetails.photonDominiosExternos = photon.result.externalDomains.slice(0, 6).join(', ');
        }
        discoveries.push(...photon.discoveries);
        for (const em of photon.result.extraEmails.slice(0, 2)) {
          discoveries.push({
            type: 'email',
            label: em,
            value: em,
            relation: 'E-mail em página interna (Photon)',
            source: 'Photon Crawler',
            confidence: 'confirmado',
          });
        }
        for (const cnpj of photon.result.extraCnpjs.slice(0, 1)) {
          discoveries.push({
            type: 'cnpj',
            label: cnpj,
            value: cnpj,
            relation: 'CNPJ em página interna (Photon)',
            source: 'Photon Crawler',
            confidence: 'confirmado',
          });
        }
      } catch {
        // Non-fatal
      }
    } else {
      warnings.push('Site não respondeu em HTTPS nem HTTP para extração de HTML.');
    }
  } catch {
    warnings.push('Falha ao extrair HTML do site (bloqueio ou timeout).');
  }
    })()
  );

  await Promise.allSettled(tasks);

  // 4. robots.txt & /.well-known/security.txt
  await Promise.allSettled([
    (async () => {
      const robRes = await fetchWithRetry(`https://${domain}/robots.txt`, {}, { timeoutMs: 2500, retries: 1 });
      if (robRes.ok) {
        const text = (await robRes.text()).slice(0, 8000);
        if (/user-agent:/i.test(text)) {
          const sitemaps = text.match(/Sitemap:\s*(\S+)/gi) ?? [];
          updatedDetails.robotsTxt = sitemaps.length
            ? `Presente (${sitemaps.length} sitemap)`
            : 'Presente';
        }
      }
    })(),
    (async () => {
      const secRes = await fetchWithRetry(
        `https://${domain}/.well-known/security.txt`,
        {},
        { timeoutMs: 2500, retries: 1 }
      );
      if (secRes.ok) {
        const text = (await secRes.text()).slice(0, 4000);
        const contact = text.match(/Contact:\s*(\S+)/i)?.[1];
        if (contact) {
          updatedDetails.securityTxt = contact;
          if (contact.includes('@') && !contact.startsWith('http')) {
            const email = contact.replace(/^mailto:/i, '').trim();
            discoveries.push({
              type: 'email',
              label: email,
              value: email,
              relation: 'Contato security.txt',
              source: 'security.txt',
              confidence: 'confirmado',
            });
          }
        }
      }
    })(),
    (async () => {
      const threat = await checkAbuseChUrlhaus(domain);
      if (threat) {
        sourceSummary.push('Abuse.ch URLhaus');
        discoveries.push(threat);
      }
    })(),
  ]);

  // Deduplicate by type+value
  const seen = new Set<string>();
  const deduped = discoveries.filter((d) => {
    const key = `${d.type}:${d.value.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return {
    discoveries: deduped,
    sourceSummary: Array.from(new Set(sourceSummary)),
    updatedDetails,
    warnings,
  };
}
