import crypto from 'node:crypto';
import assert from 'node:assert';
import {createSignedPremiumCode,parseSignedPremiumCode,verifyCaktoSignature} from '../src/lib/premiumCodes.mjs';
const secret='test-secret',admin='test-admin';
const a=createSignedPremiumCode({orderId:'order-1',email:'Aluno@Exemplo.com',productId:'prod-completo',baseDate:'2026-12-24T12:00:00Z',secret:admin});
const b=createSignedPremiumCode({orderId:'order-1',email:'aluno@exemplo.com',productId:'prod-completo',baseDate:'2026-12-24T12:00:00Z',secret:admin});
assert.equal(a.code,b.code,'determinístico/idempotente');
assert.ok(parseSignedPremiumCode(a.code,admin),'ativa código gerado');
assert.equal(parseSignedPremiumCode(a.code,'outro'),null,'assinatura errada rejeita');
assert.equal(parseSignedPremiumCode(a.code.slice(0,-1)+(a.code.endsWith('A')?'B':'A'),admin),null,'adulterado rejeita');
const payload=JSON.stringify({secret,event:'purchase_approved',data:{id:'order-1'}});
const ts=String(Math.floor(Date.now()/1000));
const sig='v1='+crypto.createHmac('sha256',secret).update(`${ts}.${payload}`).digest('hex');
assert.ok(verifyCaktoSignature({rawBody:payload,timestamp:ts,signature:sig,secret}),'webhook válido');
assert.ok(!verifyCaktoSignature({rawBody:payload+' ',timestamp:ts,signature:sig,secret}),'webhook adulterado rejeita');
assert.ok(!verifyCaktoSignature({rawBody:payload,timestamp:String(Number(ts)-1000),signature:sig,secret}),'timestamp velho rejeita');
console.log('unit ok',a.code.slice(0,14)+'…');
// Integração opcional: BASE_URL=http://localhost:3000 CAKTO_WEBHOOK_SECRET=... PREMIUM_ADMIN_SECRET=... node scripts/test-cakto-premium.mjs
if(process.env.BASE_URL){
  const mk=(event,productId)=>{const body=JSON.stringify({secret:process.env.CAKTO_WEBHOOK_SECRET,event,data:{id:'order-test-1',status:event==='purchase_approved'?'paid':'refunded',paidAt:'2026-12-24T12:00:00Z',createdAt:'2026-12-24T12:00:00Z',customer:{name:'Aluno Teste',email:'aluno@exemplo.com'},product:{id:productId,short_id:productId}}});const t=String(Math.floor(Date.now()/1000));const s='v1='+crypto.createHmac('sha256',process.env.CAKTO_WEBHOOK_SECRET).update(`${t}.${body}`).digest('hex');return fetch(process.env.BASE_URL+'/api/cakto/webhook',{method:'POST',headers:{'Content-Type':'application/json','X-Cakto-Timestamp':t,'X-Cakto-Signature':s},body})};
  let r=await mk('purchase_approved','produto-errado');console.log('produto errado',r.status,await r.text());
  r=await mk('purchase_approved',process.env.TEST_PRODUCT_ID||'prod-completo');console.log('aprovado sem Resend=pendente controlado',r.status,await r.text());
  const code=createSignedPremiumCode({orderId:'order-test-1',email:'aluno@exemplo.com',productId:process.env.TEST_PRODUCT_ID||'prod-completo',baseDate:'2026-12-24T12:00:00Z',secret:process.env.PREMIUM_ADMIN_SECRET}).code;
  r=await fetch(process.env.BASE_URL+'/api/premium/activate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code})});console.log('ativação assinado',r.status,await r.text());
  r=await mk('refund',process.env.TEST_PRODUCT_ID||'prod-completo');console.log('refund',r.status,await r.text());
  r=await fetch(process.env.BASE_URL+'/api/premium/activate',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code})});console.log('ativação pós-refund (401 se KV/env revogação ativa)',r.status,await r.text());
}
