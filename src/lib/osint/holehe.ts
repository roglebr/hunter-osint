/**
 * Verificação de cadastro de e-mail em serviços públicos, inspirada no
 * Holehe (megadose, https://github.com/megadose/holehe — GPL-3.0),
 * reimplementada em TypeScript a partir do comportamento público dos
 * endpoints. Nenhum código do projeto original foi copiado.
 *
 * Segurança: só endpoints de validação de cadastro ("e-mail já em uso"),
 * login identifier ou listagem de dica mascarada que NÃO enviam e-mail/SMS
 * ao alvo e NÃO criam conta. Módulos do Holehe que disparam recuperação,
 * confirmação ou tentativa de cadastro capaz de criar conta foram excluídos
 * (ver HOLEHE_SKIPPED). Sem captcha bypass e sem credenciais.
 */

export type HoleheMethod = 'register' | 'login' | 'other';

export interface HoleheResult {
  name: string;
  domain: string;
  method: HoleheMethod;
  /** true = conta existe; false = não existe; null = inconclusivo. */
  exists: boolean | null;
  rateLimit: boolean;
  /** Dica mascarada retornada publicamente pelo serviço, quando houver. */
  emailRecovery?: string | null;
  phoneNumber?: string | null;
  others?: string | null;
}

export interface HoleheSummary {
  results: HoleheResult[];
  checked: number;
  found: number;
  inconclusive: number;
  total: number;
  truncated: boolean;
}

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

interface Resp {
  status: number;
  text: string;
  json: Record<string, unknown> | null;
  headers: Headers;
  setCookie: string;
}

async function req(
  url: string,
  init: RequestInit = {},
  timeoutMs = 6000
): Promise<Resp> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      redirect: init.redirect ?? 'follow',
      headers: {
        'User-Agent': UA,
        'Accept-Language': 'en-US,en;q=0.8,pt-BR;q=0.6',
        ...(init.headers as Record<string, string> | undefined),
      },
    });
    const text = await res.text().catch(() => '');
    let json: Record<string, unknown> | null = null;
    try {
      const parsed = JSON.parse(text) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        json = parsed as Record<string, unknown>;
      }
    } catch {
      /* texto puro */
    }
    const setCookie =
      typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
        : (res.headers.get('set-cookie')?.split(';')[0] ?? '');
    return { status: res.status, text, json, headers: res.headers, setCookie };
  } finally {
    clearTimeout(timer);
  }
}

const form = (data: Record<string, string>) => ({
  method: 'POST',
  body: new URLSearchParams(data).toString(),
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
});
const jsonBody = (data: unknown) => ({
  method: 'POST',
  body: JSON.stringify(data),
  headers: { 'Content-Type': 'application/json' },
});

type Check = (email: string) => Promise<Partial<HoleheResult> | boolean | null>;
interface SiteDef {
  name: string;
  domain: string;
  method: HoleheMethod;
  check: Check;
}

const enc = encodeURIComponent;
const has = (r: Resp, ...needles: string[]) => needles.some((n) => r.text.includes(n));

/** Busca página e extrai token CSRF genérico + cookies de sessão. */
async function csrfPage(url: string, patterns: RegExp[]): Promise<{ token: string; cookie: string; text: string }> {
  const r = await req(url, {}, 4000);
  let token = '';
  for (const p of patterns) {
    const m = r.text.match(p);
    if (m?.[1]) { token = m[1]; break; }
  }
  return { token, cookie: r.setCookie, text: r.text };
}

const SITES: SiteDef[] = [
  // ---------- Login identifier / validação simples ----------
  { name: 'Adobe', domain: 'adobe.com', method: 'login', check: async (email) => {
      const h = { 'X-IMS-CLIENTID': 'adobedotcom2', Origin: 'https://auth.services.adobe.com' };
      const r = await req('https://auth.services.adobe.com/signin/v1/authenticationstate',
        { ...jsonBody({ username: email, accountType: 'individual' }), headers: { ...jsonBody({}).headers, ...h } });
      if (!r.json) return null;
      if ('errorCode' in r.json) return false;
      // Lista desafios de recuperação (só dicas mascaradas, sem enviar nada).
      const state = r.headers.get('x-ims-authentication-state-encrypted');
      if (state) {
        const c = await req('https://auth.services.adobe.com/signin/v2/challenges?purpose=passwordRecovery',
          { headers: { ...h, 'X-IMS-Authentication-State-Encrypted': state } });
        if (c.json && !('errorCode' in c.json)) {
          return { exists: true,
            emailRecovery: typeof c.json.secondaryEmail === 'string' ? c.json.secondaryEmail : null,
            phoneNumber: typeof c.json.securityPhoneNumber === 'string' ? c.json.securityPhoneNumber : null };
        }
      }
      return true;
  } },
  { name: 'Atlassian', domain: 'atlassian.com', method: 'register', check: async (email) => {
      const { token, cookie } = await csrfPage('https://id.atlassian.com/login',
        [/csrfToken&quot;:&quot;([^&]+)&quot;/, /"csrfToken":"([^"]+)"/]);
      if (!token) return null;
      const r = await req('https://id.atlassian.com/rest/check-username',
        { ...form({ csrfToken: token, username: email }), headers: { ...form({}).headers, Referer: 'https://id.atlassian.com/', Origin: 'https://id.atlassian.com', Cookie: cookie } });
      const action = r.json?.action;
      return action === 'signup' ? false : action ? true : null;
  } },
  { name: 'Vox Media', domain: 'voxmedia.com', method: 'register', check: async (email) => {
      const r = await req('https://auth.voxmedia.com/chorus_auth/email_valid.json',
        { ...form({ email }), headers: { ...form({}).headers, Referer: 'https://auth.voxmedia.com/login', 'X-Requested-With': 'XMLHttpRequest' } });
      if (!r.json) return null;
      if (r.json.available === true) return false;
      if (r.json.message === 'You cannot use this email address.') return false;
      return r.json.available === false ? true : null;
  } },
  { name: 'WordPress.com', domain: 'wordpress.com', method: 'login', check: async (email) => {
      const r = await req(`https://public-api.wordpress.com/rest/v1.1/users/${enc(email)}/auth-options`);
      if (r.status === 200 && r.json && 'email_verified' in r.json) return true;
      if (has(r, 'unknown_user', 'email_login_not_allowed')) return false;
      return null;
  } },
  { name: 'HubSpot', domain: 'hubspot.com', method: 'login', check: async (email) => {
      const r = await req('https://api.hubspot.com/login-api/v1/login',
        jsonBody({ email, password: '', rememberLogin: false }));
      if (r.json?.status === 'INVALID_PASSWORD') return true;
      if (r.json?.status === 'INVALID_USER') return false;
      if (r.json?.status === 'PASSWORD_DEPRECATED') return true;
      return null;
  } },
  { name: 'Insightly', domain: 'insightly.com', method: 'register', check: async (email) => {
      const r = await req('https://accounts.insightly.com/signup/isemailvalid', form({ emailaddress: email }));
      if (has(r, 'An account exists for this address')) return true;
      return r.text.trim() === 'true' ? false : null;
  } },
  { name: 'Nimble', domain: 'nimble.com', method: 'register', check: async (email) => {
      const r = await req(`https://www.nimble.com/lib/register.php?email=${enc(email)}`);
      if (has(r, 'already registered')) return true;
      return r.text.trim() === 'true' ? false : null;
  } },
  { name: 'NoCRM', domain: 'nocrm.io', method: 'register', check: async (email) => {
      const r = await req(`https://register.nocrm.io/register/check_trial_duplicate?email=${enc(email)}`);
      if (r.json?.account === 1) return true;
      if (r.json?.account === 0) return false;
      return null;
  } },
  { name: 'Pipedrive', domain: 'pipedrive.com', method: 'register', check: async (email) => {
      const r = await req('https://app.pipedrive.com/signup-service/start',
        jsonBody({ email, language: 'pt', country_code: 'br', selectedTier: null, packages: [] }));
      if (has(r, 'Email is not available')) return true;
      const data = r.json?.data as Record<string, unknown> | undefined;
      return data?.redirectUrl ? false : null;
  } },
  { name: 'Teamleader', domain: 'teamleader.eu', method: 'register', check: async (email) => {
      const r = await req('https://focus.teamleader.eu/app/emails/availability', jsonBody({ email }));
      if (r.json?.available === false) return true;
      if (r.json?.available === true) return false;
      return null;
  } },
  { name: 'Zoho', domain: 'zoho.com', method: 'login', check: async (email) => {
      const page = await req('https://accounts.zoho.com/register', {}, 4000);
      const r = await req(`https://accounts.zoho.com/signin/v2/lookup/${enc(email)}`,
        { ...form({ mode: 'primary', servicename: 'ZohoCRM', serviceurl: 'https://crm.zoho.com/crm/ShowHomePage.do' }),
          headers: { ...form({}).headers, Cookie: page.setCookie } });
      if (r.json?.message === 'User exists') return true;
      if (r.json?.status_code === 400) return false;
      return null;
  } },
  { name: 'Coroflot', domain: 'coroflot.com', method: 'register', check: async (email) => {
      const r = await req('https://www.coroflot.com/home/signup_email_check', form({ email }));
      if (r.json?.data === -2) return true;
      return typeof r.json?.data === 'number' ? false : null;
  } },
  { name: 'Freelancer', domain: 'freelancer.com', method: 'register', check: async (email) => {
      const r = await req('https://www.freelancer.com/api/users/0.1/users/check?compact=true&new_errors=true',
        jsonBody({ user: { email } }));
      if (r.status === 409 && has(r, 'EMAIL_ALREADY_IN_USE')) return true;
      return r.status === 200 ? false : null;
  } },
  { name: 'Diigo', domain: 'diigo.com', method: 'register', check: async (email) => {
      const r = await req(`https://www.diigo.com/user_mana2/check_email?email=${enc(email)}`,
        { headers: { 'X-Requested-With': 'XMLHttpRequest', Referer: 'https://www.diigo.com/sign-up?plan=free' } });
      if (r.status !== 200) return null;
      return r.text.trim() === '0';
  } },
  { name: 'Duolingo', domain: 'duolingo.com', method: 'other', check: async (email) => {
      const r = await req(`https://www.duolingo.com/2017-06-30/users?email=${enc(email)}`);
      const users = r.json?.users as Array<{ username?: string; name?: string }> | undefined;
      if (!Array.isArray(users)) return null;
      return users.length
        ? { exists: true, others: users[0].username ? `@${users[0].username}` : null }
        : false;
  } },
  { name: 'Proton Mail', domain: 'proton.me', method: 'other', check: async (email) => {
      // Índice público de chaves PGP (HKP): só existe para contas Proton.
      const r = await req(`https://api.protonmail.ch/pks/lookup?op=index&search=${enc(email)}`);
      if (has(r, 'info:1:1')) return true;
      if (has(r, 'info:1:0')) return false;
      return null;
  } },
  { name: 'Ello', domain: 'ello.co', method: 'register', check: async (email) => {
      const r = await req('https://ello.co/api/v2/availability', jsonBody({ email }));
      const av = (r.json?.availability as Record<string, unknown> | undefined)?.email;
      return typeof av === 'boolean' ? !av : null;
  } },
  { name: 'Flickr', domain: 'flickr.com', method: 'login', check: async (email) => {
      const r = await req(`https://identity-api.flickr.com/migration?email=${enc(email)}`,
        { headers: { Referer: 'https://identity.flickr.com/login', Origin: 'https://identity.flickr.com' } });
      if (!r.json) return null;
      return r.json.state_code === '5';
  } },
  { name: 'Komoot', domain: 'komoot.com', method: 'login', check: async (email) => {
      const r = await req('https://account.komoot.com/v1/signin', jsonBody({ email }));
      const type = typeof r.json?.type === 'string' ? r.json.type : '';
      if (type.includes('login')) return true;
      return type ? false : null;
  } },
  { name: 'Rambler', domain: 'rambler.ru', method: 'register', check: async (email) => {
      const r = await req('https://id.rambler.ru/jsonrpc',
        jsonBody({ method: 'Rambler::Id::get_email_account_info', params: [{ email }], rpc: '2.0' }));
      const exists = (r.json?.result as Record<string, unknown> | undefined)?.exists;
      return typeof exists === 'number' ? exists !== 0 : null;
  } },
  { name: 'Sporcle', domain: 'sporcle.com', method: 'register', check: async (email) => {
      const r = await req('https://www.sporcle.com/auth/ajax/verify.php',
        form({ email, password1: '', password2: '', humancheck: '' }));
      if (has(r, 'account already exists with this email')) return true;
      return r.status === 200 ? false : null;
  } },
  { name: '7Cups', domain: '7cups.com', method: 'register', check: async (email) => {
      const body = new FormData();
      body.append('email', email);
      body.append('passwd', '');
      const r = await req('https://www.7cups.com/listener/CreateAccount.php', { method: 'POST', body });
      if (has(r, 'Account already exists with this email address')) return true;
      return r.status === 200 ? false : null;
  } },
  { name: 'Last.fm', domain: 'last.fm', method: 'register', check: async (email) => {
      const { token, cookie } = await csrfPage('https://www.last.fm/join',
        [/name="csrfmiddlewaretoken" value="([^"]+)"/]);
      if (!token) return null;
      const r = await req('https://www.last.fm/join/partial/validate',
        { ...form({ csrfmiddlewaretoken: token, userName: '', email }),
          headers: { ...form({}).headers, Referer: 'https://www.last.fm/join', Cookie: cookie } });
      if (has(r, 'already registered to another account')) return true;
      return r.json ? false : null;
  } },
  { name: 'Smule', domain: 'smule.com', method: 'register', check: async (email) => {
      const page = await req('https://www.smule.com/user/check_email', {}, 4000);
      const r = await req('https://www.smule.com/user/check_email',
        { ...form({ email }), headers: { ...form({}).headers, Cookie: page.setCookie } });
      if (r.json && 'email' in r.json) return String(r.json.email) === 'True';
      return null;
  } },
  { name: 'SoundCloud', domain: 'soundcloud.com', method: 'login', check: async (email) => {
      const page = await req('https://soundcloud.com/', {}, 4000);
      const clientId = page.text.match(/client_id[=:]"?([a-zA-Z0-9]{20,})/)?.[1];
      if (!clientId) return null;
      const r = await req(`https://api-auth.soundcloud.com/web-auth/identifier?q=${enc(email)}&client_id=${clientId}`);
      if (r.json?.status === 'in_use') return true;
      if (r.json?.status === 'available') return false;
      return null;
  } },
  { name: 'Spotify', domain: 'spotify.com', method: 'register', check: async (email) => {
      const r = await req(`https://spclient.wg.spotify.com/signup/public/v1/account?validate=1&email=${enc(email)}`);
      if (r.json?.status === 20) return true;
      if (r.json?.status === 1) return false;
      return null;
  } },
  { name: 'RocketReach', domain: 'rocketreach.co', method: 'register', check: async (email) => {
      const r = await req(`https://rocketreach.co/v1/validateEmail?email_address=${enc(email)}`);
      return typeof r.json?.found === 'boolean' ? r.json.found : null;
  } },
  { name: 'Any.do', domain: 'any.do', method: 'login', check: async (email) => {
      const r = await req('https://sm-prod2.any.do/check_email', jsonBody({ email }));
      return typeof r.json?.user_exists === 'boolean' ? r.json.user_exists : null;
  } },
  { name: 'Eventbrite', domain: 'eventbrite.com', method: 'login', check: async (email) => {
      const page = await req('https://www.eventbrite.com/signin/', {}, 4000);
      const csrf = page.setCookie.match(/csrftoken=([^;]+)/)?.[1] ?? '';
      const r = await req('https://www.eventbrite.com/api/v3/users/lookup/',
        { ...jsonBody({ email }), headers: { ...jsonBody({}).headers, 'X-CSRFToken': csrf, Cookie: page.setCookie, Referer: 'https://www.eventbrite.com/signin/' } });
      return typeof r.json?.exists === 'boolean' ? r.json.exists : null;
  } },
  { name: 'Nike', domain: 'nike.com', method: 'register', check: async (email) => {
      const qs = new URLSearchParams({ appVersion: '831', experienceVersion: '831',
        uxid: 'com.nike.commerce.nikedotcom.web', locale: 'pt_BR', backendEnvironment: 'identity',
        browser: '', mobile: 'false', native: 'false', visit: '1' });
      const r = await req(`https://unite.nike.com/account/email/v1?${qs}`,
        { method: 'POST', body: JSON.stringify({ emailAddress: email }),
          headers: { 'Content-Type': 'text/plain;charset=UTF-8', Origin: 'https://www.nike.com', Referer: 'https://www.nike.com/' } });
      if (r.status === 409) return true;
      if (r.status === 204) return false;
      return null;
  } },
  { name: 'Codecademy', domain: 'codecademy.com', method: 'register', check: async (email) => {
      const page = await req('https://www.codecademy.com/register', {}, 4000);
      const csrf = page.text.match(/name="csrf-token" content="([^"]+)"/)?.[1] ?? '';
      const r = await req('https://www.codecademy.com/register/validate',
        { ...jsonBody({ user: { email } }), headers: { ...jsonBody({}).headers, 'X-CSRF-Token': csrf, Cookie: page.setCookie } });
      if (has(r, 'is already taken')) return true;
      return r.status === 200 || r.status === 422 ? false : null;
  } },
  { name: 'CodePen', domain: 'codepen.io', method: 'register', check: async (email) => {
      const { token, cookie } = await csrfPage('https://codepen.io/accounts/signup/user/free',
        [/name="authenticity_token" value="([^"]+)"/, /"csrfToken":"([^"]+)"/]);
      const r = await req('https://codepen.io/accounts/duplicate_check',
        { ...form({ attribute: 'email', value: email, context: 'user', authenticity_token: token }),
          headers: { ...form({}).headers, Cookie: cookie, 'X-Requested-With': 'XMLHttpRequest' } });
      if (has(r, 'That Email is already taken')) return true;
      return r.status === 200 ? false : null;
  } },
  { name: 'GitHub', domain: 'github.com', method: 'register', check: async (email) => {
      const { token, cookie } = await csrfPage('https://github.com/join',
        [/name="authenticity_token" value="([^"]+)"/]);
      if (!token) return null;
      const r = await req('https://github.com/signup_check/email',
        { ...form({ value: email, authenticity_token: token }),
          headers: { ...form({}).headers, Cookie: cookie } });
      if (has(r, 'Your browser did something unexpected')) return null;
      if (r.status === 422) return true;
      if (r.status === 200) return false;
      return null;
  } },
  { name: 'Replit', domain: 'replit.com', method: 'register', check: async (email) => {
      const r = await req('https://replit.com/data/user/exists', jsonBody({ email }));
      return typeof r.json?.exists === 'boolean' ? r.json.exists : null;
  } },
  { name: 'Team Treehouse', domain: 'teamtreehouse.com', method: 'register', check: async (email) => {
      const page = await req('https://teamtreehouse.com/subscribe/new?trial=yes', {}, 4000);
      const csrf = page.text.match(/name="csrf-token" content="([^"]+)"/)?.[1] ?? '';
      const r = await req('https://teamtreehouse.com/account/email_address',
        { ...form({ email }), headers: { ...form({}).headers, 'X-CSRF-Token': csrf, Cookie: page.setCookie } });
      if (has(r, 'that email address is taken')) return true;
      if (r.json?.success === true) return false;
      return null;
  } },
  { name: 'VRBO', domain: 'vrbo.com', method: 'login', check: async (email) => {
      const r = await req('https://www.vrbo.com/auth/aam/v3/status',
        { ...jsonBody({ emailAddress: email }), headers: { ...jsonBody({}).headers, 'x-homeaway-site': 'vrbo', Origin: 'https://www.vrbo.com' } });
      const auth = (r.json?.authType as string[] | undefined)?.[0];
      if (auth === 'LOGIN_UMS') return true;
      if (auth === 'SIGNUP') return false;
      return null;
  } },
  { name: 'Deliveroo', domain: 'deliveroo.com', method: 'register', check: async (email) => {
      const r = await req('https://consumer-ow-api.deliveroo.com/orderapp/v1/check-email',
        jsonBody({ email_address: email }));
      return typeof r.json?.registered === 'boolean' ? r.json.registered : null;
  } },
  { name: 'Envato', domain: 'envato.com', method: 'register', check: async (email) => {
      const r = await req('https://account.envato.com/api/validate_email', form({ email }));
      if (has(r, 'Email is already in use')) return true;
      return r.status === 200 ? false : null;
  } },
  { name: 'Garmin', domain: 'garmin.com', method: 'register', check: async (email) => {
      const qs = new URLSearchParams({ service: 'https://www.garmin.com/pt-BR/account/profile/',
        webhost: 'https://www.garmin.com/pt-BR/account/create/', source: 'https://www.garmin.com/pt-BR/account/create/' });
      const page = await req(`https://sso.garmin.com/sso/createNewAccount?${qs}`, {}, 4000);
      const token = page.text.match(/name="token" value="([^"]+)"/)?.[1] ?? '';
      if (!token) return null;
      const r = await req('https://sso.garmin.com/sso/validateNewAccount',
        { ...form({ email, token }), headers: { ...form({}).headers, Cookie: page.setCookie } });
      if (r.text.trim() === 'false') return true;
      if (r.text.trim() === 'true') return false;
      return null;
  } },
  { name: 'Vivino', domain: 'vivino.com', method: 'login', check: async (email) => {
      // Login com senha inválida: só distingue "e-mail não existe" de "senha errada".
      const r = await req('https://www.vivino.com/api/login', jsonBody({ email, password: 'x' }));
      if (has(r, 'The supplied email does not exist')) return false;
      if (r.status === 400 || r.status === 401) return true;
      return null;
  } },
  { name: 'Snapchat/Bitmoji', domain: 'snapchat.com', method: 'login', check: async (email) => {
      const page = await req('https://accounts.snapchat.com', {}, 4000);
      const xsrf = page.text.match(/data-xsrf="([^"]+)"/)?.[1];
      if (!xsrf) return null;
      const r = await req('https://accounts.snapchat.com/accounts/merlin/login',
        { ...jsonBody({ email, app: 'BITMOJI_APP' }),
          headers: { ...jsonBody({}).headers, 'X-XSRF-TOKEN': xsrf, Cookie: `xsrf_token=${xsrf}` } });
      if (r.status === 204) return false;
      return typeof r.json?.hasSnapchat === 'boolean' ? r.json.hasSnapchat : null;
  } },
  { name: 'Imgur', domain: 'imgur.com', method: 'register', check: async (email) => {
      const page = await req('https://imgur.com/register?redirect=%2Fuser', {}, 4000);
      const r = await req('https://imgur.com/signin/ajax_email_available',
        { ...form({ email }), headers: { ...form({}).headers, Cookie: page.setCookie } });
      const available = (r.json?.data as Record<string, unknown> | undefined)?.available;
      if (typeof available === 'boolean') return !available;
      return null;
  } },
  { name: 'MySpace', domain: 'myspace.com', method: 'register', check: async (email) => {
      const page = await req('https://myspace.com/signup/email', {}, 4000);
      const r = await req('https://myspace.com/ajax/account/validateemail',
        { ...form({ email }), headers: { ...form({}).headers, Cookie: page.setCookie, Referer: 'https://myspace.com/signup/email' } });
      if (has(r, 'already used to create an account')) return true;
      return r.status === 200 ? false : null;
  } },
  { name: 'Patreon', domain: 'patreon.com', method: 'register', check: async (email) => {
      const r = await req('https://www.patreon.com/api/email/available?json-api-version=1.0',
        jsonBody({ data: { attributes: { email }, relationships: {} } }));
      const available = (r.json?.data as Record<string, unknown> | undefined)?.is_available;
      return typeof available === 'boolean' ? !available : null;
  } },
  { name: 'Pinterest', domain: 'pinterest.com', method: 'register', check: async (email) => {
      const data = JSON.stringify({ options: { email }, context: {} });
      const r = await req(`https://www.pinterest.com/_ngjs/resource/EmailExistsResource/get/?source_url=/&data=${enc(data)}`);
      const rr = r.json?.resource_response as Record<string, unknown> | undefined;
      if (!rr || !('data' in rr)) return null;
      if (JSON.stringify(rr.data).includes('source_field')) return false;
      return Boolean(rr.data);
  } },
  { name: 'Plurk', domain: 'plurk.com', method: 'register', check: async (email) => {
      const r = await req('https://www.plurk.com/Users/isEmailFound', form({ email }));
      if (r.text.trim() === 'True') return true;
      if (r.text.trim() === 'False') return false;
      return null;
  } },
  { name: 'Strava', domain: 'strava.com', method: 'register', check: async (email) => {
      const page = await req('https://www.strava.com/register/free', {}, 4000);
      const r = await req(`https://www.strava.com/athletes/email_unique?email=${enc(email)}`,
        { headers: { Cookie: page.setCookie } });
      if (r.text.trim() === 'false') return true;
      if (r.text.trim() === 'true') return false;
      return null;
  } },
  { name: 'Taringa', domain: 'taringa.net', method: 'register', check: async (email) => {
      const r = await req('https://www.taringa.net/api/auth/availability/email', jsonBody({ email }));
      if (r.json?.available === false) return true;
      if (r.json?.available === true) return false;
      return null;
  } },
  { name: 'Tellonym', domain: 'tellonym.me', method: 'register', check: async (email) => {
      const r = await req(`https://api.tellonym.me/accounts/check?email=${enc(email)}`,
        { headers: { Referer: 'https://tellonym.me/register/email' } });
      if (has(r, 'EMAIL_ALREADY_IN_USE')) return true;
      return r.status === 200 ? false : null;
  } },
  { name: 'Twitter/X', domain: 'x.com', method: 'register', check: async (email) => {
      const r = await req(`https://api.twitter.com/i/users/email_available.json?email=${enc(email)}`);
      if (r.json?.valid === false) return false;
      return typeof r.json?.taken === 'boolean' ? r.json.taken : null;
  } },
  { name: 'VSCO', domain: 'vsco.co', method: 'register', check: async (email) => {
      const r = await req(`https://api.vsco.co/2.0/users/email?email=${enc(email)}`);
      if (r.json?.email_status === 'has_account') return true;
      if (r.json?.email_status === 'no_account') return false;
      return null;
  } },
  { name: 'Wattpad', domain: 'wattpad.com', method: 'register', check: async (email) => {
      const page = await req('https://www.wattpad.com', {}, 4000);
      const r = await req(`https://www.wattpad.com/api/v3/users/validate?email=${enc(email)}`,
        { headers: { Cookie: page.setCookie } });
      if (r.json?.message === 'OK') return false;
      if (r.status === 400 && has(r, 'email')) return true;
      return null;
  } },
  { name: 'Xing', domain: 'xing.com', method: 'register', check: async (email) => {
      const page = await req('https://www.xing.com/start/signup?registration=1', {}, 4000);
      const r = await req('https://www.xing.com/welcome/api/signup/validate',
        { ...jsonBody({ signup_minireg: { email, password: '' }, tandc_check: '1' }),
          headers: { ...jsonBody({}).headers, Cookie: page.setCookie } });
      const errors = r.json?.errors as Record<string, string> | undefined;
      if (!errors) return r.status === 200 ? false : null;
      const msg = errors['signup_minireg[email]'] ?? '';
      if (/already|taken|exists|regist/i.test(msg)) return true;
      return false;
  } },
  { name: 'Archive.org', domain: 'archive.org', method: 'register', check: async (email) => {
      const body = new FormData();
      body.append('input_name', 'username');
      body.append('input_value', email);
      body.append('input_validator', 'true');
      body.append('submit_by_js', 'true');
      const r = await req('https://archive.org/account/signup', { method: 'POST', body });
      if (has(r, 'is already taken')) return true;
      return r.status === 200 ? false : null;
  } },
  { name: 'Docker Hub', domain: 'docker.com', method: 'register', check: async (email) => {
      // Validação de cadastro com campos vazios: só retorna erro de e-mail em uso.
      const r = await req('https://hub.docker.com/v2/users/signup/',
        jsonBody({ email, password: '', recaptcha_response: '', redirect_value: '', subscribe: false, username: '' }));
      if (has(r, 'This email is already in use')) return true;
      return r.status === 400 ? false : null;
  } },
  { name: 'Firefox/Mozilla', domain: 'mozilla.org', method: 'register', check: async (email) => {
      const r = await req('https://api.accounts.firefox.com/v1/account/status', jsonBody({ email }));
      if (r.text.includes('false')) return false;
      if (r.text.includes('true')) return true;
      return null;
  } },
  { name: 'Issuu', domain: 'issuu.com', method: 'register', check: async (email) => {
      const r = await req(`https://issuu.com/call/signup/check-email/${enc(email)}`);
      if (r.json?.status === 'unavailable') return true;
      if (r.json?.status === 'available') return false;
      return null;
  } },
  { name: 'LastPass', domain: 'lastpass.com', method: 'register', check: async (email) => {
      const qs = new URLSearchParams({ check: 'avail', skipcontent: '1', mistype: '1', username: email });
      const r = await req(`https://lastpass.com/create_account.php?${qs}`);
      if (r.text.trim() === 'no') return true;
      if (r.text.trim() === 'ok' || r.text.trim() === 'emailinvalid') return false;
      return null;
  } },
  { name: 'Office 365', domain: 'office365.com', method: 'other', check: async (email) => {
      // Autodiscover público: 200 indica conta Microsoft 365/Exchange do domínio.
      const r = await req(`https://outlook.office365.com/autodiscover/autodiscover.json/v1.0/${enc(email)}?Protocol=Autodiscoverv1`);
      if (r.status === 200) return true;
      if (r.status === 404) return false;
      return null;
  } },
  { name: 'Bodybuilding.com', domain: 'bodybuilding.com', method: 'register', check: async (email) => {
      const r = await req(`https://api.bodybuilding.com/profile/email/${enc(email)}`, { method: 'HEAD' });
      if (r.status === 200) return true;
      if (r.status === 404) return false;
      return null;
  } },
  { name: 'BlaBlaCar', domain: 'blablacar.com', method: 'register', check: async (email) => {
      const page = await req('https://www.blablacar.com.br/register', {}, 4000);
      const token = page.text.match(/"appToken":"([^"]+)"/)?.[1];
      const r = await req(`https://edge.blablacar.fr/auth/validation/email/${enc(email)}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (r.json && 'exists' in r.json) return Boolean(r.json.exists);
      return null;
  } },
  { name: 'La Poste', domain: 'laposte.fr', method: 'login', check: async (email) => {
      const r = await req('https://www.laposte.fr/authentification',
        { ...form({ email, customerId: '', tunnelSteps: '' }),
          headers: { ...form({}).headers, Origin: 'https://www.laposte.fr', Referer: 'https://www.laposte.fr/authentification' } });
      if (r.status !== 200) return null;
      return has(r, 'id="wrongEmail"');
  } },
  { name: 'Evernote', domain: 'evernote.com', method: 'login', check: async (email) => {
      const page = await req('https://www.evernote.com/Login.action', {}, 4000);
      const hpts = page.text.match(/getElementById\("hpts"\)\.value = "([^"]+)"/)?.[1] ?? '';
      const hptsh = page.text.match(/getElementById\("hptsh"\)\.value = "([^"]+)"/)?.[1] ?? '';
      const r = await req('https://www.evernote.com/Login.action',
        { ...form({ username: email, evaluateUsername: '', hpts, hptsh,
            analyticsLoginOrigin: 'login_action', clipperFlow: 'false',
            showSwitchService: 'true', usernameImmutable: 'false' }),
          headers: { ...form({}).headers, Cookie: page.setCookie, Referer: 'https://www.evernote.com/Login.action' } });
      if (has(r, 'usePasswordAuth')) return true;
      if (has(r, 'displayMessage')) return false;
      return null;
  } },
  { name: 'Quora', domain: 'quora.com', method: 'register', check: async (email) => {
      const page = await req('https://www.quora.com', {}, 4000);
      const formkey = page.text.match(/"formkey":\s*"([^"]+)"/)?.[1];
      if (!formkey) return null;
      const r = await req('https://www.quora.com/webnode2/server_call_POST',
        { ...form({ json: JSON.stringify({ args: [], kwargs: { value: email } }), formkey, __hmac: '0XXXXXXxxXDxX' }),
          headers: { ...form({}).headers, Cookie: page.setCookie } });
      if (/already|existe|compte/i.test(r.text) && r.status === 200) return true;
      return r.status === 200 ? false : null;
  } },
  { name: 'Fanpop', domain: 'fanpop.com', method: 'login', check: async (email) => {
      const r = await req('https://www.fanpop.com/login/superlogin',
        form({ 'user[email]': email, 'user[password]': '' }));
      if (has(r, 'already registered')) return true;
      return r.status === 200 ? false : null;
  } },
  { name: 'Tunefind', domain: 'tunefind.com', method: 'register', check: async (email) => {
      const page = await req('https://www.tunefind.com/user/join', {}, 4000);
      const body = new FormData();
      body.append('username', '');
      body.append('email', email);
      body.append('password', '');
      const r = await req('https://www.tunefind.com/user/join',
        { method: 'POST', body, headers: { Cookie: page.setCookie } });
      if (has(r, 'Someone is already registered with that email address')) return true;
      return r.json ? false : null;
  } },
  { name: 'CaringBridge', domain: 'caringbridge.org', method: 'login', check: async (email) => {
      const r = await req('https://www.caringbridge.org/signin',
        form({ csrf: '', email, password_placeholder: '' }), 3000);
      if (has(r, 'Welcome Back,')) return true;
      return r.status === 200 ? false : null;
  } },
  { name: 'About.me', domain: 'about.me', method: 'register', check: async (email) => {
      const page = await req('https://about.me/signup', {}, 4000);
      const token = page.text.match(/"AUTH_TOKEN":"([^"]+)"/)?.[1];
      if (!token) return null;
      // Cadastro incompleto (só e-mail): 409 = já existe; 200 = livre.
      const r = await req('https://about.me/n/signup',
        { ...jsonBody({ user_name: '', first_name: '', last_name: '', email_address: email, honeypot: '' }),
          headers: { ...jsonBody({}).headers, 'X-Auth-Token': token, Cookie: page.setCookie } });
      if (r.status === 409) return true;
      if (r.status === 200) return false;
      return null;
  } },
  { name: 'Buy Me a Coffee', domain: 'buymeacoffee.com', method: 'register', check: async (email) => {
      const page = await req('https://www.buymeacoffee.com/', {}, 4000);
      const token = page.text.match(/name="bmc_csrf_token"[^>]*value="([^"]+)"/)?.[1]
        ?? page.setCookie.match(/bmccsrftoken=([^;]+)/)?.[1] ?? '';
      if (!token) return null;
      const r = await req('https://www.buymeacoffee.com/auth/validate_email_and_password',
        { ...form({ email, password: 'HunterCheck!234', bmc_csrf_token: token }),
          headers: { ...form({}).headers, Cookie: page.setCookie } });
      if (r.json?.status === 'SUCCESS') return false;
      if (r.json?.status === 'FAIL' && has(r, 'email')) return true;
      return null;
  } },
];

/** Módulos do Holehe não implementados, com o motivo (docs/relatório). */
export const HOLEHE_SKIPPED: Array<{ site: string; reason: string }> = [
  { site: 'Discord, Facebook, Instagram', reason: 'tentativa de cadastro pode criar conta e/ou enviar confirmação ao alvo' },
  { site: 'Mail.ru, Samsung, Odnoklassniki', reason: 'fluxo de recuperação de senha (pode notificar o alvo)' },
  { site: 'Amazon, eBay, Yahoo, Google', reason: 'login/cadastro com captcha e anti-bot; sem endpoint de validação estável' },
  { site: 'Venmo, Parler', reason: 'cadastro/login com senha pode criar conta ou travar a conta do alvo' },
  { site: 'SEOClerks, Blip, Crevado, DevRant', reason: 'signup completo com senha (risco de criar conta)' },
  { site: 'Tumblr', reason: 'validação exige bearer/CSRF volátil e senha no payload' },
  { site: 'AmoCRM, Axonaut, Nutshell, amoCRM e CRMs obscuros', reason: 'baixa relevância e/ou login com senha' },
  { site: 'Sites adultos (Pornhub, Redtube, XNXX, XVideos, Babeshows)', reason: 'excluídos por política do Hunter' },
  { site: 'Fóruns obscuros do Holehe (~25)', reason: 'excluídos: baixa relevância e endpoints instáveis' },
  { site: 'Dominos FR, NaturaBuy, Armurerie Auxerre', reason: 'comércio regional sem relevância para o público' },
];

export const HOLEHE_SITE_COUNT = SITES.length;

export async function checkEmailHolehe(
  email: string,
  opts: { budgetMs?: number; concurrency?: number } = {}
): Promise<HoleheSummary> {
  const budgetMs = opts.budgetMs ?? 25000;
  const concurrency = opts.concurrency ?? 16;
  const deadline = Date.now() + budgetMs;
  const results: HoleheResult[] = [];
  let truncated = false;
  let index = 0;

  async function worker() {
    while (index < SITES.length) {
      if (Date.now() > deadline) { truncated = true; return; }
      const site = SITES[index++];
      let result: HoleheResult = {
        name: site.name, domain: site.domain, method: site.method,
        exists: null, rateLimit: false,
      };
      try {
        const out = await site.check(email);
        if (typeof out === 'boolean') result.exists = out;
        else if (out && typeof out === 'object') result = { ...result, ...out };
      } catch {
        result.rateLimit = true;
      }
      results.push(result);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, SITES.length) }, worker));
  if (results.length < SITES.length) truncated = true;
  results.sort((a, b) => a.name.localeCompare(b.name));
  return {
    results,
    checked: results.length,
    found: results.filter((r) => r.exists === true).length,
    inconclusive: results.filter((r) => r.exists === null).length,
    total: SITES.length,
    truncated,
  };
}
