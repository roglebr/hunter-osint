import { DiscoveredEntity } from '../types';
import { fetchJson } from './utils';

/**
 * CISA KEV — catálogo público de vulnerabilidades exploradas conhecidas.
 * Inspirado no módulo cisa do maltego-ltc (MaltegoTech, MIT),
 * reimplementado em TypeScript. Fonte oficial gratuita, sem chave.
 */

const KEV_URL = 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json';
const KEV_TTL_MS = 6 * 60 * 60 * 1000; // 6h

export interface KevEntry {
  cveID: string;
  vendorProject: string;
  product: string;
  vulnerabilityName: string;
  dateAdded: string;
  dueDate?: string;
  knownRansomwareCampaignUse?: string;
}

interface KevCatalog {
  vulnerabilities?: KevEntry[];
  catalogVersion?: string;
  dateReleased?: string;
}

const globalKev = globalThis as unknown as {
  __hunterKevCache?: { expiresAt: number; entries: KevEntry[] };
};

export async function loadKevCatalog(): Promise<KevEntry[] | null> {
  const cached = globalKev.__hunterKevCache;
  if (cached && Date.now() < cached.expiresAt) return cached.entries;
  const res = await fetchJson<KevCatalog>(KEV_URL, {}, { timeoutMs: 12000, retries: 2 });
  if (!res.ok || !res.data?.vulnerabilities?.length) return cached?.entries ?? null;
  globalKev.__hunterKevCache = { expiresAt: Date.now() + KEV_TTL_MS, entries: res.data.vulnerabilities };
  return res.data.vulnerabilities;
}

export interface DetectedTech {
  name: string;
  /** Termos para casar com vendorProject/product do KEV. */
  kevTerms: string[];
  evidence: string;
}

const TECH_MARKERS: Array<{ name: string; kevTerms: string[]; patterns: RegExp[] }> = [
  { name: 'WordPress', kevTerms: ['wordpress'], patterns: [/wp-content\//i, /wp-includes\//i, /name=["']generator["'][^>]*wordpress/i] },
  { name: 'Joomla', kevTerms: ['joomla'], patterns: [/\/media\/jui\//i, /name=["']generator["'][^>]*joomla/i, /joomla/i] },
  { name: 'Drupal', kevTerms: ['drupal'], patterns: [/drupal\.settings/i, /\/sites\/default\/files\//i, /name=["']generator["'][^>]*drupal/i] },
  { name: 'Magento', kevTerms: ['magento', 'adobe commerce'], patterns: [/magento/i, /\/static\/version\d+\/frontend\//i, /mage\/cookies/i] },
  { name: 'WooCommerce', kevTerms: ['woocommerce'], patterns: [/woocommerce/i] },
  { name: 'Elementor', kevTerms: ['elementor'], patterns: [/elementor/i] },
  { name: 'Apache', kevTerms: ['apache'], patterns: [/apache/i] },
  { name: 'nginx', kevTerms: ['nginx'], patterns: [/nginx/i] },
  { name: 'Microsoft IIS', kevTerms: ['internet information services', 'iis'], patterns: [/microsoft-iis/i, /asp\.net/i] },
  { name: 'PHP', kevTerms: ['php'], patterns: [/x-powered-by:\s*php/i, /\.php(\?|"|')/i] },
  { name: 'Citrix', kevTerms: ['citrix'], patterns: [/citrix/i, /netscaler/i] },
  { name: 'Fortinet FortiGate', kevTerms: ['fortigate', 'fortinet'], patterns: [/fortigate/i, /fortinet/i] },
  { name: 'Palo Alto PAN-OS', kevTerms: ['pan-os', 'palo alto'], patterns: [/pan-os/i, /globalprotect/i] },
  { name: 'VMware', kevTerms: ['vmware'], patterns: [/vmware/i] },
  { name: 'Atlassian Confluence', kevTerms: ['confluence'], patterns: [/confluence/i] },
  { name: 'Atlassian Jira', kevTerms: ['jira'], patterns: [/jira/i] },
  { name: 'GitLab', kevTerms: ['gitlab'], patterns: [/gitlab/i] },
  { name: 'Zimbra', kevTerms: ['zimbra'], patterns: [/zimbra/i] },
  { name: 'Roundcube', kevTerms: ['roundcube'], patterns: [/roundcube/i] },
  { name: 'Next.js', kevTerms: ['next.js', 'nextjs'], patterns: [/__next_data__/i, /\/_next\/static\//i] },
];

export function detectTechnologies(html: string, headersText = ''): DetectedTech[] {
  const haystack = `${headersText}\n${html}`.slice(0, 200000);
  const found: DetectedTech[] = [];
  for (const tech of TECH_MARKERS) {
    const hit = tech.patterns.find((p) => p.test(haystack));
    if (hit) found.push({ name: tech.name, kevTerms: tech.kevTerms, evidence: hit.source.slice(0, 60) });
  }
  return found;
}

export function matchKev(entries: KevEntry[], techs: DetectedTech[], limit = 8): Array<{ tech: DetectedTech; entry: KevEntry }> {
  const matches: Array<{ tech: DetectedTech; entry: KevEntry }> = [];
  const seenCve = new Set<string>();
  for (const tech of techs) {
    const hits = entries
      .filter((e) => {
        const hay = `${e.vendorProject} ${e.product}`.toLowerCase();
        return tech.kevTerms.some((t) => hay.includes(t));
      })
      .sort((a, b) => b.dateAdded.localeCompare(a.dateAdded));
    for (const entry of hits.slice(0, 3)) {
      if (seenCve.has(entry.cveID)) continue;
      seenCve.add(entry.cveID);
      matches.push({ tech, entry });
      if (matches.length >= limit) return matches;
    }
  }
  return matches;
}

export async function investigateCisaKev(
  html: string,
  headersText = ''
): Promise<{
  discoveries: DiscoveredEntity[];
  sourceSummary: string[];
  updatedDetails: Record<string, string | number | boolean | null>;
  warnings: string[];
}> {
  const discoveries: DiscoveredEntity[] = [];
  const warnings: string[] = [];
  const updatedDetails: Record<string, string | number | boolean | null> = {};

  const techs = detectTechnologies(html, headersText);
  if (techs.length) updatedDetails.tecnologiasDetectadas = techs.map((t) => t.name).join(', ');

  if (!techs.length) {
    warnings.push('CISA KEV: nenhuma tecnologia conhecida detectada no HTML — sem cruzamento (não significa site seguro).');
    return { discoveries, sourceSummary: [], updatedDetails, warnings };
  }

  const entries = await loadKevCatalog();
  if (!entries) {
    warnings.push('CISA KEV: catálogo indisponível no momento.');
    discoveries.push({
      type: 'social',
      label: 'Consultar CISA KEV',
      value: 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog',
      relation: 'Pivô CISA KEV',
      subtitle: `Tecnologias detectadas: ${techs.map((t) => t.name).join(', ')}`,
      source: 'CISA KEV',
      confidence: 'possível',
    });
    return { discoveries, sourceSummary: [], updatedDetails, warnings };
  }

  const matches = matchKev(entries, techs);
  updatedDetails.cisaKevCorrespondencias = matches.length;
  for (const { tech, entry } of matches) {
    discoveries.push({
      type: 'breach',
      label: `${entry.cveID} — ${entry.product}`,
      value: entry.cveID,
      relation: 'Vulnerabilidade explorada (CISA KEV)',
      subtitle: `${tech.name} detectado • incluída em ${entry.dateAdded}${entry.dueDate ? ` • prazo ${entry.dueDate}` : ''}${entry.knownRansomwareCampaignUse === 'Known' ? ' • uso em ransomware' : ''}`,
      source: 'CISA KEV',
      sourceUrl: `https://www.cisa.gov/known-exploited-vulnerabilities-catalog?search_api_fulltext=${encodeURIComponent(entry.cveID)}`,
      confidence: 'provável',
      details: {
        cve: entry.cveID,
        fornecedor: entry.vendorProject,
        produto: entry.product,
        vulnerabilidade: entry.vulnerabilityName,
        dataInclusao: entry.dateAdded,
        prazoCorrecao: entry.dueDate ?? null,
        tecnologiaDetectada: tech.name,
      },
    });
  }
  if (!matches.length) {
    warnings.push(
      `CISA KEV: tecnologias detectadas (${techs.map((t) => t.name).join(', ')}) sem correspondência recente no catálogo de exploradas.`
    );
  } else {
    warnings.push(
      'CISA KEV: correspondência por tecnologia detectada, sem versão confirmada — verifique se a versão do site é a afetada antes de concluir exposição.'
    );
  }

  return { discoveries, sourceSummary: ['CISA KEV'], updatedDetails, warnings };
}
