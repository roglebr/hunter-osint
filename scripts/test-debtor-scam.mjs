// Teste real (rede) do lote devedor/golpe: node scripts/test-debtor-scam.mjs
// Não usa dados pessoais: CNPJ público da Petrobras, IP público do Google DNS.
const checks = [];
async function check(name, fn) {
  try { const detail = await fn(); checks.push(`OK   ${name}: ${detail}`); }
  catch (e) { checks.push(`FAIL ${name}: ${e.message}`); process.exitCode = 1; }
}
const get = async (url, headers = {}) => {
  const r = await fetch(url, { headers: { 'user-agent': 'HunterOSINT-test', ...headers } });
  return r;
};

await check('MTE cadastro TXT', async () => {
  const r = await get('https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/areas-de-atuacao/cadastro_de_empregadores.txt');
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const text = new TextDecoder('iso-8859-1').decode(await r.arrayBuffer());
  const version = text.match(/Cadastro atualizado em ([0-9/]+)/)?.[1];
  if (!version || text.length < 50000) throw new Error('sem versão/conteúdo');
  return `versão ${version}, ${text.length} chars`;
});
await check('CVM companhias abertas CSV (Petrobras)', async () => {
  const r = await get('https://dados.cvm.gov.br/dados/CIA_ABERTA/CAD/DADOS/cad_cia_aberta.csv');
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const text = new TextDecoder('iso-8859-1').decode(await r.arrayBuffer());
  if (!text.includes('33000167000101') && !text.replace(/\D/g, '').includes('33000167000101')) throw new Error('Petrobras não encontrada');
  return `${text.split('\n').length} linhas, Petrobras presente`;
});
await check('OpenPhish feed', async () => {
  const r = await get('https://openphish.com/feed.txt');
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const lines = (await r.text()).split('\n').filter((l) => l.startsWith('http'));
  if (lines.length < 50) throw new Error(`só ${lines.length} URLs`);
  return `${lines.length} URLs ativas`;
});
await check('Team Cymru via DoH (8.8.8.8)', async () => {
  const r = await get('https://cloudflare-dns.com/dns-query?name=8.8.8.8.origin.asn.cymru.com&type=TXT', { accept: 'application/dns-json' });
  const data = (await r.json())?.Answer?.[0]?.data ?? '';
  if (!data.includes('15169')) throw new Error(`resposta inesperada: ${data}`);
  return data.replace(/"/g, '');
});
await check('OpenPGP keys.openpgp.org', async () => {
  const r = await get('https://keys.openpgp.org/vks/v1/by-email/test@example.com');
  if (![200, 404].includes(r.status)) throw new Error(`HTTP ${r.status}`);
  return `HTTP ${r.status} (404 = sem chave, esperado)`;
});
await check('Câmara Dados Abertos (pode bloquear IP da VM)', async () => {
  try {
    const r = await get('https://dadosabertos.camara.leg.br/api/v2/deputados?itens=1', { accept: 'application/json' });
    return `HTTP ${r.status}${r.ok ? '' : ' — inconclusivo neste IP, API oficial sem chave'}`;
  } catch { return 'rede bloqueada neste IP — inconclusivo, API oficial sem chave'; }
});
await check('abuse.ch URLhaus sem chave (esperado 401)', async () => {
  const r = await fetch('https://urlhaus-api.abuse.ch/v1/host/', { method: 'POST', body: new URLSearchParams({ host: 'example.com' }) });
  return `HTTP ${r.status} — sem ABUSECH_AUTH_KEY fica inconclusivo`;
});
console.log(checks.join('\n'));
