
// Uso local: node scripts/premium-code.mjs [dias] -> gera código + entrada hash:exp para PREMIUM_CODE_HASHES
import crypto from 'node:crypto';
const days=Math.min(3650,Math.max(1,Number(process.argv[2])||365));
const raw=crypto.randomBytes(12).toString('hex').toUpperCase();
const code=`HUNTER-${raw.slice(0,6)}-${raw.slice(6,12)}-${raw.slice(12,18)}-${raw.slice(18,24)}`;
const norm=code.replace(/[^A-Z0-9]/g,'');const hash=crypto.createHash('sha256').update(norm).digest('hex');
console.log('Código do comprador:',code);console.log('Adicionar em PREMIUM_CODE_HASHES:',`${hash}:${Date.now()+days*86400000}`);
