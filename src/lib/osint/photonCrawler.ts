import { DiscoveredEntity } from '../types';
import { fetchWithRetry, normalizeDomain } from './utils';

export interface PhotonCrawlResult {
  internalPaths: string[];
  externalDomains: string[];
  jsFiles: string[];
  publicDocs: string[];
  extraEmails: string[];
  extraCnpjs: string[];
  extraPhones: string[];
}

const IGNORED_EXTERNAL = new Set([
  'w3.org',
  'schema.org',
  'googleapis.com',
  'gstatic.com',
  'googletagmanager.com',
  'google-analytics.com',
  'cloudflare.com',
  'jsdelivr.net',
  'unpkg.com',
  'fontawesome.com',
  'instagram.com',
  'facebook.com',
  'linkedin.com',
  'github.com',
  'x.com',
  'twitter.com',
  'youtube.com',
  'wa.me',
]);

export async function runPhotonCrawl(
  domain: string,
  homeHtml: string
): Promise<{
  result: PhotonCrawlResult;
  discoveries: DiscoveredEntity[];
}> {
  const internalPaths = new Set<string>();
  const externalDomains = new Set<string>();
  const jsFiles = new Set<string>();
  const publicDocs = new Set<string>();
  const extraEmails = new Set<string>();
  const extraCnpjs = new Set<string>();
  const extraPhones = new Set<string>();

  const scanHtml = (html: string) => {
    // href links
    const hrefs = html.match(/href=["']([^"'#]{1,220})["']/gi) ?? [];
    for (const raw of hrefs) {
      const url = raw.replace(/^href=["']|["']$/gi, '').trim();
      if (!url || url.startsWith('javascript:') || url.startsWith('mailto:') || url.startsWith('tel:')) {
        continue;
      }

      if (/\.(pdf|docx?|xlsx?|csv|txt|xml)(\?|$)/i.test(url)) {
        publicDocs.add(url.startsWith('http') ? url : `https://${domain}${url.startsWith('/') ? '' : '/'}${url}`);
      }

      if (url.startsWith('/')) {
        const cleanPath = url.split('?')[0];
        if (cleanPath.length > 1 && cleanPath.length < 80) {
          internalPaths.add(cleanPath);
        }
      } else if (/^https?:\/\//i.test(url)) {
        const extDom = normalizeDomain(url);
        if (extDom === domain || extDom.endsWith(`.${domain}`)) {
          try {
            const p = new URL(url).pathname;
            if (p.length > 1 && p.length < 80) internalPaths.add(p);
          } catch {
            // ignore
          }
        } else if (extDom && extDom.includes('.') && !IGNORED_EXTERNAL.has(extDom)) {
          externalDomains.add(extDom);
        }
      }
    }

    // JS files
    const srcs = html.match(/src=["']([^"']+\.js(?:\?[^"']*)?)["']/gi) ?? [];
    for (const s of srcs) {
      jsFiles.add(s.replace(/^src=["']|["']$/gi, '').split('?')[0]);
    }

    // Emails, CNPJs, WhatsApp
    for (const em of html.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? []) {
      const low = em.toLowerCase();
      if (!/\.(png|jpg|jpeg|gif|webp|svg|css|js)$/.test(low)) extraEmails.add(low);
    }
    for (const cnpj of html.match(/\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g) ?? []) {
      extraCnpjs.add(cnpj);
    }
    for (const wa of html.match(/https?:\/\/(?:wa\.me|api\.whatsapp\.com\/send\?phone=)\/?(\d{10,15})/gi) ?? []) {
      const d = wa.replace(/\D/g, '');
      if (d.length >= 10) extraPhones.add(`+${d}`);
    }
  };

  scanHtml(homeHtml);

  // Pick up to 3 high-value internal paths (contact/about/privacy + discovered) to crawl
  const priorityPaths = ['/contato', '/contact', '/sobre', '/about'];
  const targets = new Set<string>();
  for (const p of priorityPaths) {
    if (internalPaths.has(p)) targets.add(p);
  }
  for (const p of internalPaths) {
    if (targets.size >= 3) break;
    if (!/\.(css|js|png|jpg|svg|ico|pdf)$/i.test(p)) targets.add(p);
  }

  await Promise.allSettled([
    ...Array.from(targets).map(async (p) => {
      try {
        const r = await fetchWithRetry(
          `https://${domain}${p}`,
          {},
          { timeoutMs: 2500, retries: 0 }
        );
        if (r.ok) {
          const text = (await r.text()).slice(0, 80000);
          scanHtml(text);
        }
      } catch {
        // Non-fatal
      }
    }),
    (async () => {
      try {
        const sm = await fetchWithRetry(
          `https://${domain}/sitemap.xml`,
          {},
          { timeoutMs: 2500, retries: 0 }
        );
        if (sm.ok) {
          const xml = (await sm.text()).slice(0, 60000);
          const locs = xml.match(/<loc>([^<]+)<\/loc>/gi) ?? [];
          for (const loc of locs.slice(0, 15)) {
            const u = loc.replace(/<\/?loc>/gi, '').trim();
            try {
              const p = new URL(u).pathname;
              if (p.length > 1) internalPaths.add(p);
            } catch {
              // ignore
            }
          }
        }
      } catch {
        // Non-fatal
      }
    })(),
  ]);

  const discoveries: DiscoveredEntity[] = [];

  for (const ext of Array.from(externalDomains).slice(0, 3)) {
    discoveries.push({
      type: 'domain',
      label: ext,
      value: ext,
      relation: 'Domínio externo linkado (Photon)',
      source: 'Photon Crawler',
      confidence: 'provável',
    });
  }

  if (publicDocs.size > 0) {
    const docList = Array.from(publicDocs).slice(0, 5);
    discoveries.push({
      type: 'metadata',
      label: `Photon: ${publicDocs.size} documento(s) público(s)`,
      value: docList.join(', '),
      relation: 'Documentos expostos (PDF/DOC/CSV)',
      subtitle: docList[0],
      source: 'Photon Crawler',
      confidence: 'confirmado',
      details: { documentos: docList.join('\n') },
    });
  }

  return {
    result: {
      internalPaths: Array.from(internalPaths).slice(0, 20),
      externalDomains: Array.from(externalDomains).slice(0, 15),
      jsFiles: Array.from(jsFiles).slice(0, 15),
      publicDocs: Array.from(publicDocs).slice(0, 10),
      extraEmails: Array.from(extraEmails).slice(0, 5),
      extraCnpjs: Array.from(extraCnpjs).slice(0, 3),
      extraPhones: Array.from(extraPhones).slice(0, 3),
    },
    discoveries,
  };
}
