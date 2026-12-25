import crypto from 'node:crypto';
const DAY=86400000;
export const normalizeEmail=e=>String(e||'').trim().toLowerCase();
export const sha256=s=>crypto.createHash('sha256').update(String(s)).digest('hex');
export const orderHash=id=>sha256(`order:${String(id)}`);
const B32='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b64u(input){const buf=Buffer.from(input);let bits=0,val=0,out='';for(const b of buf){val=(val<<8)|b;bits+=8;while(bits>=5){out+=B32[(val>>>(bits-5))&31];bits-=5}}if(bits>0)out+=B32[(val<<(5-bits))&31];return out}
function unb64u(s){let bits=0,val=0;const out=[];for(const c of s){const i=B32.indexOf(c);if(i<0)throw new Error('b32');val=(val<<5)|i;bits+=5;if(bits>=8){out.push((val>>>(bits-8))&255);bits-=8}}return Buffer.from(out)}
function group(s){return s.match(/.{1,6}/g).join('-')}
// Código determinístico assinado: payload {o:orderHash,e:emailHash,p:productId,x:expMs} + HMAC truncado.
// Mesmo pedido+email+produto+data-base => mesmo código (idempotente em retry da Cakto).
export function createSignedPremiumCode({orderId,email,productId,baseDate,secret,days=365}){
  if(!secret||!orderId||!normalizeEmail(email)||!productId)throw new Error('missing_fields');
  const base=baseDate?new Date(baseDate).getTime():NaN;
  if(!Number.isFinite(base))throw new Error('missing_base_date');
  const exp=base+Math.min(3650,Math.max(1,Number(days)||365))*DAY;
  const payload={o:orderHash(orderId).slice(0,32),e:sha256(normalizeEmail(email)).slice(0,16),p:String(productId),x:exp};
  const body=b64u(JSON.stringify(payload));
  const sig=crypto.createHmac('sha256',secret).update(`hunter-premium-v2.${body}`).digest('hex').slice(0,32).toUpperCase();
  return {code:`HUNTER2-${group(body)}-${group(sig)}`,expiresAt:new Date(exp).toISOString(),orderHash:payload.o};
}
export function parseSignedPremiumCode(code,secret){
  if(!secret||typeof code!=='string')return null;
  const clean=code.trim().toUpperCase();
  if(!clean.startsWith('HUNTER2-'))return null;
  const compact=clean.slice(8).replace(/-/g,'');
  if(compact.length<=32)return null;
  const body=compact.slice(0,-32),sig=compact.slice(-32);
  const expected=crypto.createHmac('sha256',secret).update(`hunter-premium-v2.${body}`).digest('hex').slice(0,32).toUpperCase();
  if(sig.length!==expected.length||!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(expected)))return null;
  try{const p=JSON.parse(unb64u(body).toString());if(!p.o||!p.e||!p.p||!p.x||p.x<Date.now())return null;return p}catch{return null}
}
export function verifyCaktoSignature({rawBody,timestamp,signature,secret,nowSec=Math.floor(Date.now()/1000)}){
  if(!secret||!timestamp||!signature)return false;
  const ts=Number(timestamp);if(!Number.isFinite(ts)||Math.abs(nowSec-ts)>300)return false;
  const given=String(signature).split(',').map(s=>s.trim()).find(s=>s.startsWith('v1='))?.slice(3);
  if(!given)return false;
  const expected=crypto.createHmac('sha256',secret).update(`${timestamp}.${rawBody}`).digest('hex');
  return given.length===expected.length&&crypto.timingSafeEqual(Buffer.from(given),Buffer.from(expected));
}
export function safeEqual(a,b){a=String(a||'');b=String(b||'');return a.length===b.length&&a.length>0&&crypto.timingSafeEqual(Buffer.from(a),Buffer.from(b))}
export function maskEmail(email){const e=normalizeEmail(email);const [u,d]=e.split('@');if(!u||!d)return '***';return `${u.slice(0,2)}***@${d}`}
