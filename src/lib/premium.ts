
import crypto from 'node:crypto';
import { cookies } from 'next/headers';
export const PREMIUM_COOKIE='hunter_premium';
const DAY=86400000;
export function normalizePremiumCode(c:string){return c.trim().toUpperCase().replace(/[^A-Z0-9]/g,'')}
export function hashPremiumCode(c:string){return crypto.createHash('sha256').update(normalizePremiumCode(c)).digest('hex')}
// PREMIUM_CODE_HASHES: hashes sha256 separados por vírgula, opcionalmente hash:expiracaoEpochMs
function entries(){return (process.env.PREMIUM_CODE_HASHES||'').split(',').map(s=>s.trim()).filter(Boolean).map(s=>{const [hash,exp]=s.split(':');return{hash:hash.toLowerCase(),exp:exp?Number(exp):0}})}
function secret(){return process.env.PREMIUM_SESSION_SECRET||process.env.AUTH_SECRET||''}
export function findPremiumCode(code:string){const h=hashPremiumCode(code);const e=entries().find(x=>x.hash.length===h.length&&crypto.timingSafeEqual(Buffer.from(x.hash),Buffer.from(h)));if(!e)return null;if(e.exp&&e.exp<Date.now())return null;return e}
export function signPremium(hash:string){const exp=Date.now()+180*DAY;const data=Buffer.from(JSON.stringify({h:hash.slice(0,16),exp})).toString('base64url');const sig=crypto.createHmac('sha256',secret()).update(data).digest('base64url');return{token:`${data}.${sig}`,exp}}
export function verifyPremiumToken(token?:string){if(!token||!secret())return false;const [data,sig]=token.split('.');if(!data||!sig)return false;const expSig=crypto.createHmac('sha256',secret()).update(data).digest('base64url');if(sig.length!==expSig.length||!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(expSig)))return false;try{const p=JSON.parse(Buffer.from(data,'base64url').toString());if(!p.h||p.exp<Date.now())return false;return entries().some(e=>e.hash.startsWith(p.h)&&(!e.exp||e.exp>Date.now()))}catch{return false}}
export async function hasPremium(){const c=await cookies();return verifyPremiumToken(c.get(PREMIUM_COOKIE)?.value)}
export function premiumConfigured(){return entries().length>0&&!!secret()}
