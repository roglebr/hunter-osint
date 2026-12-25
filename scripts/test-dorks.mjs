import assert from 'node:assert';
import { blockedReason, buildDorks, cleanDomain, googleUrl } from '../src/lib/dorks.mjs';

// Pessoa: aspas, cidade, site:, exclusão, filetype
const pessoa = buildDorks('pessoa', { nome: 'Maria Silva', cidade: 'Aracaju SE', termos: 'professora, escola' });
assert.ok(pessoa.length >= 5, 'pessoa gera conjunto');
assert.equal(pessoa[0].query, '"Maria Silva" "Aracaju SE"');
assert.ok(pessoa.some((d) => d.query.includes('site:instagram.com') && d.query.includes(' OR ')), 'redes com site:/OR');
assert.ok(pessoa.some((d) => d.query.includes('-site:facebook.com')), 'exclusão');
assert.ok(pessoa.some((d) => d.query.includes('filetype:pdf')), 'filetype');
assert.ok(pessoa.every((d) => d.explanation.length > 40), 'explicação leiga em todas');

// Empresa + domínio + excluir + filetype forçado
const empresa = buildDorks('empresa', { empresa: 'Loja Exemplo', dominio: 'https://www.lojaexemplo.com.br/promo', excluir: 'vaga' }, { filetype: 'pdf' });
assert.ok(empresa.some((d) => d.query.includes('site:reclameaqui.com.br')), 'reclamações');
assert.ok(empresa.some((d) => d.query.includes('-site:lojaexemplo.com.br')), 'domínio limpo na exclusão');
assert.ok(empresa.every((d) => d.query.endsWith('-"vaga"') || d.query.includes('-"vaga"')), 'excluir aplicado');
assert.equal(cleanDomain('exemplo.com.br'), 'exemplo.com.br');
assert.equal(cleanDomain('não é domínio'), '');

// Documento: intitle/inurl/filetype OR
const doc = buildDorks('documento', { termos: 'edital concurso 2026', empresa: 'Prefeitura de Socorro' });
assert.ok(doc.some((d) => d.query.startsWith('intitle:edital')), 'intitle');
assert.ok(doc.some((d) => d.query.includes('inurl:edital')), 'inurl');
assert.ok(doc.some((d) => d.query.includes('(filetype:pdf OR filetype:doc')), 'filetype OR');

// Rede social: @usuário em inurl
const rede = buildDorks('rede-social', { nome: '@MariaSilva' });
assert.ok(rede.some((d) => d.query.includes('inurl:mariasilva')), 'inurl usuário');
assert.ok(rede.some((d) => d.query.includes('intitle:')), 'intitle perfil');

// Site: mapa, institucional, menções
const site = buildDorks('site', { dominio: 'exemplo.com.br', empresa: 'Loja Exemplo', termos: 'entrega' });
assert.ok(site.some((d) => d.query === 'site:exemplo.com.br'), 'site puro');
assert.ok(site.some((d) => d.query.includes('intitle:"entrega"')), 'assunto no site');
assert.ok(site.some((d) => d.query.includes('-site:exemplo.com.br')), 'menções externas');

// Sem campo principal: nada gerado
assert.equal(buildDorks('pessoa', {}).length, 0);
assert.equal(buildDorks('site', { dominio: 'inválido' }).length, 0);

// Travas: CPF, senha, vazamento, área restrita, doxxing
assert.ok(blockedReason({ nome: 'Maria 123.456.789-09' }), 'CPF bloqueia');
assert.ok(blockedReason({ termos: 'senha vazada' }), 'senha/vazamento bloqueia');
assert.ok(blockedReason({ termos: 'index of /backup' }), 'index of bloqueia');
assert.ok(blockedReason({ termos: 'telefone pessoal dela' }), 'doxxing bloqueia');
assert.equal(blockedReason({ nome: 'Maria Silva', cidade: 'Aracaju' }), null, 'busca legítima passa');

// Injeção de operador no campo é neutralizada
const inj = buildDorks('pessoa', { nome: 'Maria site:evil.example' });
assert.ok(!inj[0].query.includes('site:evil'), 'operador injetado removido');

// URL do Google codificada
assert.equal(googleUrl('"a b" site:gov.br'), 'https://www.google.com/search?q=%22a%20b%22%20site%3Agov.br');

console.log('dorks ok:', pessoa.length, empresa.length, doc.length, rede.length, site.length, 'consultas por objetivo');
