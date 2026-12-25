import crypto from 'node:crypto';
import { cookies } from 'next/headers';
// @ts-ignore módulo JS compartilhado com testes
import { parseSignedPremiumCode } from './premiumCodes.mjs';
export const PREMIUM_COOKIE='hunter_premium';
const DAY=86400000;
export function normalizePremiumCode(c:string){return c.trim().toUpperCase().replace(/[^A-Z0-9]/g,'')}
export function hashPremiumCode(c:string){return crypto.createHash('sha256').update(normalizePremiumCode(c)).digest('hex')}
function entries(){return (process.env.PREMIUM_CODE_HASHES||'').split(',').map(s=>s.trim()).filter(Boolean).map(s=>{const [hash,exp]=s.split(':');return{hash:hash.toLowerCase(),exp:exp?Number(exp):0}})}
function secret(){return process.env.PREMIUM_SESSION_SECRET||process.env.AUTH_SECRET||''}
function adminSecret(){return process.env.PREMIUM_ADMIN_SECRET||''}
export type PremiumIdentity={kind:'manual'|'signed',id:string,exp?:number};
export function findManualPremiumCode(code:string){const h=hashPremiumCode(code);const e=entries().find(x=>x.hash.length===h.length&&crypto.timingSafeEqual(Buffer.from(x.hash),Buffer.from(h)));if(!e)return null;if(e.exp&&e.exp<Date.now())return null;return e}
export function findPremiumCode(code:string):PremiumIdentity|null{
  const signed=parseSignedPremiumCode(code,adminSecret());
  if(signed)return{kind:'signed',id:signed.o,exp:signed.x};
  const manual=findManualPremiumCode(code);
  return manual?{kind:'manual',id:manual.hash,exp:manual.exp||undefined}:null;
}
// Revogação: KV/Upstash (SET hunter:premium:revoked) ou PREMIUM_REVOKED_ORDER_HASHES (prefixos hash do pedido, vírgula).
function redisConfig(){const url=(process.env.UPSTASH_REDIS_REST_URL||process.env.KV_REST_API_URL)?.replace(/\/+$/,'');const token=process.env.UPSTASH_REDIS_REST_TOKEN||process.env.KV_REST_API_TOKEN;return url&&token?{url,token}:null}
export async function redisCmd(cmd:(string|number)[]){const r=redisConfig();if(!r)return null;try{const res=await fetch(r.url,{method:'POST',headers:{Authorization:`Bearer ${r.token}`,'Content-Type':'application/json'},body:JSON.stringify(cmd),cache:'no-store'});if(!res.ok)return null;const j=await res.json();return j.result}catch{return null}}
const revCache=new Map<string,{v:boolean,until:number}>();
export async function isRevokedOrder(orderHashPrefix:string){
  const env=(process.env.PREMIUM_REVOKED_ORDER_HASHES||'').split(',').map(s=>s.trim().toLowerCase()).filter(Boolean);
  if(env.some(h=>orderHashPrefix.startsWith(h)||h.startsWith(orderHashPrefix)))return true;
  const c=revCache.get(orderHashPrefix);if(c&&c.until>Date.now())return c.v;
  const r=await redisCmd(['SISMEMBER','hunter:premium:revoked',orderHashPrefix]);
  const v=r===1||r==='1';revCache.set(orderHashPrefix,{v,until:Date.now()+60000});return v;
}
export async function revokeOrder(orderHashPrefix:string){
  revCache.set(orderHashPrefix,{v:true,until:Date.now()+60000});
  const r=await redisCmd(['SADD','hunter:premium:revoked',orderHashPrefix]);
  return r!==null;
}
export function signPremium(identity:PremiumIdentity){
  const exp=Math.min(Date.now()+180*DAY,identity.exp||Infinity);
  const data=Buffer.from(JSON.stringify({k:identity.kind,h:identity.id.slice(0,32),exp})).toString('base64url');
  const sig=crypto.createHmac('sha256',secret()).update(data).digest('base64url');
  return{token:`${data}.${sig}`,exp};
}
export async function verifyPremiumToken(token?:string){
  if(!token||!secret())return false;
  const [data,sig]=token.split('.');if(!data||!sig)return false;
  const expSig=crypto.createHmac('sha256',secret()).update(data).digest('base64url');
  if(sig.length!==expSig.length||!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(expSig)))return false;
  try{
    const p=JSON.parse(Buffer.from(data,'base64url').toString());
    if(!p.h||p.exp<Date.now())return false;
    if(p.k==='signed')return !(await isRevokedOrder(p.h));
    // sessões manuais antigas (sem k) e novas
    return entries().some(e=>e.hash.startsWith(p.h)&&(!e.exp||e.exp>Date.now()));
  }catch{return false}
}
export async function hasPremium(){const c=await cookies();return verifyPremiumToken(c.get(PREMIUM_COOKIE)?.value)}
export function premiumConfigured(){return !!secret()&&(entries().length>0||!!adminSecret())}
