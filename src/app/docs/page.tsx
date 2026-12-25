'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpen, CheckCircle2, KeyRound, ShieldAlert } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/lib/useAuth';
import { AdSlot } from '@/components/AdSense';

const GUIDES = [
  {
    titlePt: 'Sites & Domínios (RDAP + DNS Completo + crt.sh + urlscan + Wayback CDX)',
    titleEn: 'Websites & Domains (RDAP + Full DNS + crt.sh + urlscan + Wayback CDX)',
    statusPt: 'Fase 1 — Sem chave',
    statusEn: 'Phase 1 — No key',
    descPt:
      'Consulta RDAP oficial (Registro.br / RDAP.org), DNS completo via Cloudflare DoH, subdomínios e validade de certificados via crt.sh (válidos/expirados), urlscan.io, histórico Wayback (primeira/última captura) e extração HTML de e-mails (com validação MX), CNPJs, WhatsApp e redes sociais. Suporta VirusTotal na Fase 2.',
    descEn:
      'Queries official RDAP (Registro.br / RDAP.org), full DNS via Cloudflare DoH (A, AAAA, CNAME, MX, NS, TXT/SPF, _dmarc), subdomains via crt.sh, urlscan.io reports, Wayback CDX history, and HTML extraction. Supports VirusTotal in Phase 2.',
  },
  {
    titlePt: 'IP & Rede (ip-api.com + Reverse DNS PTR + Shodan)',
    titleEn: 'IP & Network (ip-api.com + Reverse DNS PTR + Shodan)',
    statusPt: 'Fase 1 + Fase 2 (Shodan)',
    statusEn: 'Phase 1 + Phase 2 (Shodan)',
    descPt:
      'Retorna país, cidade, ASN, provedor e coordenadas via ip-api.com (com fallback ipwho.is) e resolve Reverse DNS (PTR) via Cloudflare DoH. Se a chave Shodan estiver configurada, lista portas e serviços.',
    descEn:
      'Returns country, city, ASN, ISP and coordinates via ip-api.com (with ipwho.is fallback) plus Reverse DNS (PTR). Lists open ports and services when Shodan key is configured.',
  },
  {
    titlePt: 'CNPJ, Empresas & Diários Oficiais (BrasilAPI + ReceitaWS fallback + Compras.gov + Querido Diário)',
    titleEn: 'CNPJ, Companies & Official Gazettes (BrasilAPI + ReceitaWS fallback + Compras.gov + Querido Diário)',
    statusPt: 'Fase 1 + Fase 2 (Transparência)',
    statusEn: 'Phase 1 + Phase 2 (Transparency)',
    descPt:
      'Consulta Receita Federal via BrasilAPI (razão social, QSA de sócios, contatos e CEP), com fallback automático para a ReceitaWS se a BrasilAPI falhar; contratos públicos no Compras.gov.br, diários municipais no Querido Diário (OKBR) e pivôs PNCP. Com chave do Portal da Transparência em Configurações, consulta sanções CEIS.',
    descEn:
      'Queries Brazilian corporate registry via BrasilAPI (partners QSA, contacts, ZIP) with automatic ReceitaWS fallback, public contracts on Compras.gov.br, municipal gazettes via Querido Diário, and CEIS sanctions with a user Transparency Portal key.',
  },
  {
    titlePt: 'Devedor & Golpe (MTE + CVM + OpenPhish + Câmara/Senado + OpenPGP + Team Cymru)',
    titleEn: 'Debtor & Scam (MTE + CVM + OpenPhish + Chamber/Senate + OpenPGP + Team Cymru)',
    statusPt: 'Fase 1 — Sem chave',
    statusEn: 'Phase 1 — No key',
    descPt:
      'CNPJ/CPF/nome/empresa: Cadastro de Empregadores do MTE (trabalho análogo ao escravo, lista oficial vigente com versão) e cadastro CVM de companhias abertas; nome também cruza Câmara e Senado (mandato federal, homônimo é hipótese). Domínio/IP: feed OpenPhish de phishing ativo e URLhaus; IP ganha ASN/prefixo Team Cymru via DNS público; e-mail ganha chave pública OpenPGP. PGFN dívida ativa, INPI marcas, BNDES e ANP não têm API pública legítima de consulta sem login/captcha: entram como pivô oficial guiado para conferência manual, sem afirmar ausência. Fonte bloqueada = inconclusivo.',
    descEn:
      'CNPJ/CPF/name/company: MTE employer registry (slave-like labor, current official list with version) and CVM listed-company registry; names also cross Chamber and Senate (federal mandate, homonym is a hypothesis). Domain/IP: OpenPhish active-phishing feed and URLhaus; IP gains Team Cymru ASN/prefix via public DNS; email gains OpenPGP public key. PGFN federal debt, INPI trademarks, BNDES and ANP have no legitimate public query API without login/captcha: they appear as guided official pivots for manual checking, never as proven absence. Blocked source = inconclusive.',
  },
  {
    titlePt: 'CEP / Endereço (BrasilAPI CEP v2 + ViaCEP)',
    titleEn: 'ZIP / CEP Address (BrasilAPI CEP v2 + ViaCEP)',
    statusPt: 'Fase 1 — Sem chave',
    statusEn: 'Phase 1 — No key',
    descPt:
      'Retorna logradouro, bairro, cidade/UF, DDD e coordenadas aproximadas com link direto para o mapa.',
    descEn:
      'Returns street, neighborhood, city/state, area code and coordinates with a direct map link.',
  },
  {
    titlePt: 'Processos Judiciais CNJ (DataJud + Jusbrasil)',
    titleEn: 'Brazilian Lawsuits CNJ (DataJud + Jusbrasil)',
    statusPt: 'Fase 2 (Chave DataJud)',
    statusEn: 'Phase 2 (DataJud Key)',
    descPt:
      'Valida os 20 dígitos do padrão CNJ, identifica o tribunal (TJ, TRF, TRT) e consulta a API pública DataJud quando a chave está configurada em Configurações.',
    descEn:
      'Validates 20-digit CNJ numbers, identifies the court, and queries DataJud public API when configured in Settings.',
  },
  {
    titlePt: 'E-mail (MX + Gravatar + GitHub + Holehe + XposedOrNot + HIBP)',
    titleEn: 'Email (MX + Gravatar + GitHub + Holehe + XposedOrNot + HIBP)',
    statusPt: 'Fase 1 + Fase 2 (HIBP)',
    statusEn: 'Phase 1 + Phase 2 (HIBP)',
    descPt:
      'Valida MX via Cloudflare DoH (fallback Google DoH), consulta Gravatar, GitHub Email Search e roda a verificação estilo Holehe (inspirada no Holehe de megadose, reimplementada): cerca de 60 serviços (Adobe, Atlassian, GitHub, Spotify, WordPress, Pinterest, Strava, Duolingo, Proton Mail, Snapchat, Docker, Firefox, LastPass…) são consultados para saber onde o e-mail está cadastrado, usando só endpoints de validação/login que NÃO notificam o alvo nem criam conta; módulos que disparam recuperação/confirmação ou cadastro (Discord, Facebook, Instagram, Mail.ru, Samsung) e sites adultos ficam de fora. Resultado provável por serviço, com dica mascarada quando o serviço a expõe, e contagem de verificados/encontrados/inconclusivos (bloqueio não prova ausência). Também traz empresa provável pelo domínio corporativo, busca web real (SerpApi/Google) e exposições no XposedOrNot (ou HIBP na Fase 2). Nunca exibe senhas nem dispara e-mail.',
    descEn:
      'Validates MX via Cloudflare DoH (Google DoH fallback), checks Gravatar, GitHub Email Search, and runs a Holehe-style check (inspired by megadose Holehe, reimplemented): ~60 services (Adobe, Atlassian, GitHub, Spotify, WordPress, Pinterest, Strava, Duolingo, Proton Mail, Snapchat, Docker, Firefox, LastPass…) are queried for account registration using only validation/login endpoints that do NOT notify the target or create accounts; recovery/confirmation or signup modules (Discord, Facebook, Instagram, Mail.ru, Samsung) and adult sites are excluded. Probable result per service, masked hint when exposed, and checked/found/inconclusive counts (a block does not prove absence). Also company guess from corporate domain, real web search (SerpApi/Google) and XposedOrNot breaches (or HIBP in Phase 2). Never exposes passwords or sends email.',
  },
  {
    titlePt: 'Username (APIs + grandes redes + WhatsMyName + Maigret)',
    titleEn: 'Username (APIs + major networks + WhatsMyName + Maigret)',
    statusPt: 'Fase 1 — Sem chave',
    statusEn: 'Phase 1 — No key',
    descPt:
      'APIs públicas sem chave com avatar/bio (GitHub, GitLab, Reddit, Keybase, HackerNews, Bluesky, Dev.to, Hashnode, Mastodon, StackOverflow, Steam) = confirmado; checagem direta da URL pública nas grandes redes (Instagram, Facebook, TikTok, X, Threads, YouTube, LinkedIn, Pinterest, Snapchat, Twitch, Spotify, SoundCloud, Medium, Substack, Telegram, Discord, PlayStation, Xbox): 200+marcador = provável, só 200 = possível, bloqueio/login = inconclusivo. WhatsMyName oficial completo (~540 sites confiáveis, sem NSFW/anti-bot) e, em paralelo, busca profunda estilo Maigret (soxoj/maigret, licença MIT, reimplementada): recorte do banco de sites com ~5.700 entradas (mais acessados, 169 brasileiros como Mercado Livre/Filmow/Letras/Cifra Club e instâncias JSON de Mastodon/Lemmy/Misskey/PeerTube/Discourse/Gitea/GitLab), checagem por status/mensagem/URL com strings de presença/ausência e erros por site (bloqueio/login = inconclusivo), extração de perfil (nome, avatar, bio) e usernames ligados via rel=me/sameAs como nós expansíveis. Orçamento de ~24s por fonte com rotação de fila por username (cada expansão continua de onde a anterior parou até cobrir a base inteira; cobertura acumulada nos detalhes), até 60 nós sociais (lista completa nos detalhes), busca web exata e variantes sugeridas separadas. Mesmo username é pista, não prova de identidade.',
    descEn:
      'Keyless public APIs with avatar/bio (GitHub, GitLab, Reddit, Keybase, HN, Bluesky, Dev.to, Hashnode, Mastodon, StackOverflow, Steam) = confirmed; direct public-profile checks on major networks (Instagram, Facebook, TikTok, X, Threads, YouTube, LinkedIn, Pinterest, Snapchat, Twitch, Spotify, SoundCloud, Medium, Substack, Telegram, Discord, PlayStation, Xbox): 200+marker = likely, 200 only = possible, block/login = inconclusive. Full official WhatsMyName (~540 reliable sites, no NSFW/anti-bot) plus, in parallel, a Maigret-style deep search (soxoj/maigret, MIT license, reimplemented): a filtered site database of ~5,700 entries (top-ranked sites, 169 Brazilian ones such as Mercado Livre/Filmow/Letras/Cifra Club, and JSON instances of Mastodon/Lemmy/Misskey/PeerTube/Discourse/Gitea/GitLab), status/message/URL checks with per-site presence/absence/error strings (block/login = inconclusive), profile extraction (name, avatar, bio) and linked usernames via rel=me/sameAs as expandable nodes. ~24s budget per source with per-username queue rotation (each expansion resumes where the previous stopped until the whole database is covered; accumulated coverage in details), up to 60 social nodes (full list in details), exact web search and separate variant suggestions. The same username is a lead, not proof of identity.',
  },
  {
    titlePt: 'Busca Web Real, Nome/Empresa, CPF & Telefone (SerpApi / Google Custom Search)',
    titleEn: 'Real Web Search, Name/Company, CPF & Phone (SerpApi / Google Custom Search)',
    statusPt: 'Fase 2 — Chave gratuita',
    statusEn: 'Phase 2 — Free key',
    descPt:
      'Com SerpApi ou Google Custom Search (100/dia grátis) em Configurações, resultados web viram nós no quadro para CPF, telefone, nome, empresa e e-mail (sem scraping). Nome ganha pivôs Transparência/Escavador/empresa-sócio e Querido Diário; não há API pública gratuita de QSA reverso, então esse passo segue como pivô honesto. O quadro exporta relatório imprimível/PDF com nós, fontes, confiança e data.',
    descEn:
      'With SerpApi or Google Custom Search (100/day free) in Settings, web results become board nodes for CPF, phone, name, company and email (no scraping). Name gains Transparency/Escavador/company pivots and Querido Diário; there is no free public reverse-QSA API, so that step stays an honest pivot. The board exports a printable/PDF report with nodes, sources, confidence and date.',
  },
  {
    titlePt: 'Placa Veicular & Chave Pix (formato + pivôs oficiais)',
    titleEn: 'License Plate & Pix Key (format + official pivots)',
    statusPt: 'Fase 1 — Sem chave',
    statusEn: 'Phase 1 — No key',
    descPt:
      'Placa: valida formato antigo/Mercosul, converte entre formatos, estima a UF pela faixa de letras CONTRAN (provável) e gera pivôs Sinesp/Senatran/Detran/recall, menções no Querido Diário e busca web. Proprietário nunca é consultado (LGPD). Chave Pix: classifica CPF/CNPJ/e-mail/telefone/aleatória, valida dígitos e cria nó ligável do identificador para expandir; não consulta o DICT nem identifica titular — nunca faça pagamento de teste.',
    descEn:
      'Plate: validates old/Mercosul formats, converts between them, estimates state from CONTRAN letter ranges (probable) and provides Sinesp/Senatran/Detran/recall pivots, Querido Diário mentions and web search. Owner is never queried (LGPD). Pix key: classifies CPF/CNPJ/email/phone/random, validates check digits and creates a linkable node; it never queries DICT or identifies the holder — never make a test payment.',
  },
  {
    titlePt: 'Quadro: expansão em cadeia, conexões, linha do tempo e JSON',
    titleEn: 'Board: chain expansion, connections, timeline and JSON',
    statusPt: 'Fase 1 — Sem chave',
    statusEn: 'Phase 1 — No key',
    descPt:
      'Botão Expandir em cadeia expande nós não investigados até profundidade 2 (limite de 12 expansões, com cancelar). Nós com muitas conexões ganham selo ×N. O relatório PDF inclui linha do tempo dos nós com data detectável. Exportar/Importar JSON restaura nós e arestas da investigação. CNPJ soma contratos PNCP, sócios com documento mascarado e sanções CEIS+CNEP; processo traz andamentos DataJud; IP traz AbuseIPDB (chave grátis) e mapa OpenStreetMap; domínio traz screenshot do urlscan.',
    descEn:
      'Chain expansion expands uninvestigated nodes up to depth 2 (12-expansion cap, cancellable). Highly connected nodes get a ×N badge. The PDF report includes a timeline of dated nodes. JSON export/import restores nodes and edges. CNPJ adds PNCP contracts, partners with masked documents and CEIS+CNEP sanctions; lawsuits include DataJud movements; IP includes AbuseIPDB (free key) and an OpenStreetMap link; domains include the urlscan screenshot.',
  },
  {
    titlePt: 'Cruzamento de dados: sócio, contato compartilhado e parentesco (hipótese)',
    titleEn: 'Cross-data: partners, shared contact and kinship (hypothesis)',
    statusPt: 'Fase 1 + chaves gratuitas',
    statusEn: 'Phase 1 + free keys',
    descPt:
      'Ao expandir um CNPJ, cada sócio do QSA (até 5) é cruzado com busca web (SerpApi/Google, chave gratuita) e Querido Diário para achar outras empresas e menções; endereço, telefone e e-mail da empresa são buscados exatos para revelar outras empresas com o mesmo contato (sinal de grupo econômico). Com a chave do Portal da Transparência, sócios (até 3) são consultados por nome em sanções CEIS/CNEP e como servidor federal. Sobrenome incomum compartilhado entre sócios gera nó de possível parentesco marcado como HIPÓTESE. Limite central: homônimos — resultado por nome nunca prova identidade; confirme documento mascarado, cidade e contexto antes de afirmar.',
    descEn:
      'Expanding a CNPJ cross-checks each QSA partner (up to 5) via web search (SerpApi/Google, free key) and Querido Diário for other companies and mentions; the company address, phone and email are searched verbatim to reveal other companies sharing the same contact (an economic-group signal). With a Transparency Portal key, partners (up to 3) are checked by name for CEIS/CNEP sanctions and federal-servant status. A shared uncommon surname between partners creates a possible-kinship node marked as a HYPOTHESIS. Key limit: homonyms — a name match never proves identity; confirm masked document, city and context before asserting.',
  },
  {
    titlePt: 'Imagens (EXIF + OCR Local + Busca Reversa)',
    titleEn: 'Images (EXIF + Local OCR + Reverse Search)',
    statusPt: '100% Local no Navegador',
    statusEn: '100% Local in Browser',
    descPt:
      'Parser EXIF próprio (JPEG APP1/TIFF e PNG tEXt/eXIf) rodando 100% no navegador — a imagem nunca é enviada ao servidor: GPS com link de mapa, data/hora original, aparelho e dimensões viram nós ligados à imagem, junto de SHA-256, OCR local (Tesseract.js) e busca reversa (Google Lens, Yandex, Bing). Limite honesto: WhatsApp, Instagram e outras redes removem o EXIF ao publicar; ausência de EXIF não prova que a foto é falsa, e data/GPS dependem do relógio e do GPS do aparelho.',
    descEn:
      'Built-in EXIF parser (JPEG APP1/TIFF and PNG tEXt/eXIf) running 100% in the browser — the image is never uploaded: GPS with a map link, original date/time, device and dimensions become nodes linked to the image, plus SHA-256, local OCR (Tesseract.js) and reverse search (Google Lens, Yandex, Bing). Honest limit: WhatsApp, Instagram and other networks strip EXIF on upload; missing EXIF does not prove a photo is fake, and date/GPS depend on the device clock and GPS.',
  },
  {
    titlePt: 'Domínios Parecidos, CISA KEV & Texto/IOC (inspirado no maltego-ltc)',
    titleEn: 'Lookalike Domains, CISA KEV & Text/IOC (inspired by maltego-ltc)',
    statusPt: 'Sem chave',
    statusEn: 'No key',
    descPt:
      'Ao expandir um domínio: DNSTwist gera até 300 permutações (omissão, troca, tecla vizinha, hífen, TLD, prefixos de golpe) e verifica via DNS quais estão registradas — alerta de possível golpe, nunca prova; punycode é decodificado com alerta de homógrafo. Tecnologias detectadas no HTML (WordPress, Joomla, Drupal, Magento etc.) são cruzadas com o catálogo público CISA KEV de vulnerabilidades exploradas (CVE, data e prazo; sem versão confirmada). O tipo Texto/IOC extrai de texto colado CPF/CNPJ/CNJ validados, telefone, e-mail, placa, domínio, URL, IP, CEP, chave Pix e @username como nós expansíveis. Inspirado nos módulos dnstwist, cisa e IOCparser do maltego-ltc (MaltegoTech, licença MIT), reimplementado em TypeScript.',
    descEn:
      'Expanding a domain runs DNSTwist (up to 300 permutations checked via DNS; a registered lookalike is an alert, not proof of fraud; punycode is decoded with a homograph warning) and matches detected technologies (WordPress, Joomla, Drupal, Magento…) against the public CISA KEV exploited-vulnerabilities catalog (CVE, dates, due date; version unconfirmed). The Text/IOC type extracts validated CPF/CNPJ/CNJ, phone, email, plate, domain, URL, IP, ZIP, Pix key and @username from pasted text as expandable nodes. Inspired by the dnstwist, cisa and IOCparser modules of maltego-ltc (MaltegoTech, MIT license), reimplemented in TypeScript.',
  },
  {
    titlePt: 'Chassi/VIN, Segurança de E-mail & Subdomínios (inspirado no X-osint)',
    titleEn: 'Chassis/VIN, Email Security & Subdomains (inspired by X-osint)',
    statusPt: 'Sem chave',
    statusEn: 'No key',
    descPt:
      'Novo tipo Chassi/VIN: valida os 17 caracteres (sem I/O/Q), confere o dígito verificador da posição 9, decodifica o WMI (fabricante/país, incl. Brasil 9B*), ano-modelo provável (posição 10), planta e série, com pivôs Senatran/recall/Sinesp — proprietário nunca é consultado (LGPD); ligue ao nó Placa no quadro. Ao expandir um domínio, o Hunter lê SPF (política -all/~all e includes), DMARC (_dmarc: p=none/quarantine/reject e rua), DKIM nos seletores comuns e MX via DNS público, com avaliação de risco de falsificação de e-mail — sem DMARC ou p=none gera alerta. Subdomínios vêm dos certificados crt.sh mais uma wordlist de 19 prefixos comuns (www, mail, admin, api, dev, staging, portal, vpn…) verificada só no DNS, até 30 nós com a lista completa nos detalhes. Inspirado nas funções VIN, SMTP Analysis e Subdomain Enumeration do X-osint (GPL-3.0), reimplementadas do zero em TypeScript; nenhuma conexão SMTP é feita e nenhum subdomínio é acessado.',
    descEn:
      'New Chassis/VIN type: validates the 17 characters (no I/O/Q), checks the position-9 check digit, decodes the WMI (manufacturer/country, incl. Brazil 9B*), probable model year (position 10), plant and serial, with Senatran/recall/Sinesp pivots — the owner is never queried (LGPD); link it to the Plate node on the board. Expanding a domain reads SPF (policy -all/~all and includes), DMARC (_dmarc: p=none/quarantine/reject and rua), DKIM on common selectors and MX via public DNS, with an email-spoofing risk rating — missing DMARC or p=none raises a warning. Subdomains come from crt.sh certificates plus a 19-prefix wordlist (www, mail, admin, api, dev, staging, portal, vpn…) checked only via DNS, up to 30 nodes with the full list in details. Inspired by the VIN, SMTP Analysis and Subdomain Enumeration features of X-osint (GPL-3.0), reimplemented from scratch in TypeScript; no SMTP connection is made and no subdomain is visited.',
  },
  {
    titlePt:
      'Ferramentas de Rede & Busca Reversa de Imagem (/tools — URL, dHash, DNS, Headers E-mail & MAC)',
    titleEn:
      'Network Tools & Reverse Image Search (/tools — URL, dHash, DNS, Email Headers & MAC)',
    statusPt: 'Fase 1 (+ SerpApi opcional)',
    statusEn: 'Phase 1 (+ optional SerpApi)',
    descPt:
      'Busca Reversa por URL (Google Lens, Yandex, Bing e TinEye automáticos + SerpApi opcional) e por arquivo local (SHA-256, dHash perceptual 64-bit, EXIF/GPS e OCR). Inclui Expansor de URL, Consulta DNS Rápida, Auditor de Segurança HTTP (HSTS/CSP), Analisador de Cabeçalhos de E-mail (SPF/DKIM/DMARC e rota Received) e Fabricante MAC (OUI).',
    descEn:
      'Reverse Image Search by URL (auto Google Lens, Yandex, Bing & TinEye + optional SerpApi) and local file (SHA-256, 64-bit perceptual dHash, EXIF/GPS & OCR). Includes URL Unshortener, Quick DNS Lookup, HTTP Security Audit (HSTS/CSP), Email Header Analyzer (SPF/DKIM/DMARC & Received hops), and MAC Vendor (OUI) lookup.',
  },
];

export default function DocsPage() {
  const [lang, setLang] = useState<'pt' | 'en'>('pt');
  const { user } = useAuth();
  const isPt = lang === 'pt';

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <Navbar lang={lang} onToggleLang={setLang} />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <Link
            href="/boards"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />{' '}
            {isPt ? 'Voltar para Meus Quadros' : 'Back to My Boards'}
          </Link>
          {user?.isAdmin && (
          <Link
            href="/configuracoes"
            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-3 py-1 text-xs text-zinc-300 hover:text-white"
          >
            <KeyRound className="h-3.5 w-3.5 text-amber-400" />
            {isPt ? 'Chaves de API (administrador)' : 'API Keys (admin)'}
          </Link>
          )}
        </div>

        <div className="flex items-center gap-3">
          <BookOpen className="h-6 w-6 text-blue-400" />
          <h1 className="font-display text-2xl sm:text-3xl text-white">
            {isPt ? 'GUIAS INVESTIGATIVOS OSINT' : 'OSINT INVESTIGATION GUIDES'}
          </h1>
        </div>
        <p className="mt-2 text-sm text-zinc-400">
          {isPt
            ? 'Fontes conectadas, cache de 24h, deduplicação automática, níveis de confiança e limites.'
            : 'Connected sources, 24h cache, automatic deduplication, confidence levels, and limits.'}
        </p>

        <div className="mt-8 space-y-4">
          {GUIDES.map((g) => (
            <div
              key={g.titlePt}
              className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-semibold text-white">
                  {isPt ? g.titlePt : g.titleEn}
                </h2>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" /> {isPt ? g.statusPt : g.statusEn}
                </span>
              </div>
              <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                {isPt ? g.descPt : g.descEn}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-8 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 flex gap-3">
          <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-zinc-300 leading-relaxed">
            <strong className="text-amber-300">
              {isPt ? 'Aviso LGPD e Limites:' : 'LGPD & Rate-Limit Notice:'}
            </strong>{' '}
            {isPt
              ? 'O Hunter utiliza exclusivamente fontes públicas oficiais e nunca retorna dados cadastrais restritos de CPF/telefone de terceiros nem senhas de vazamentos. Consultas repetidas usam cache de 24h para respeitar limites das APIs.'
              : 'Hunter uses only official public sources and never returns restricted private CPF/phone records or leaked passwords. Repeated queries use a 24h cache to respect API rate limits.'}
          </div>
        </div>
        <AdSlot slotId={process.env.NEXT_PUBLIC_ADSENSE_SLOT_DOCS} />
      </main>
    </div>
  );
}
