import {NextRequest,NextResponse} from 'next/server';
// @ts-ignore módulo JS compartilhado
import {createSignedPremiumCode,verifyCaktoSignature,safeEqual,maskEmail,orderHash,normalizeEmail} from '@/lib/premiumCodes.mjs';
import {redisCmd,revokeOrder} from '@/lib/premium';

const seenMemory=new Set<string>();
function allowedProduct(order:any){
  const ids=(process.env.CAKTO_PREMIUM_PRODUCT_IDS||'').split(',').map(s=>s.trim()).filter(Boolean);
  if(!ids.length)return process.env.CAKTO_WEBHOOK_ALLOW_ANY_PRODUCT==='1';
  const candidates=[order?.product?.id,order?.product?.short_id].filter(Boolean).map(String);
  return candidates.some(id=>ids.includes(id));
}
async function sendEmail(to:string,name:string,code:string,expiresAt:string){
  const key=process.env.RESEND_API_KEY,from=process.env.PREMIUM_EMAIL_FROM;
  if(!key||!from)return{status:'pending_no_email_config'};
  const base=(process.env.NEXT_PUBLIC_SITE_URL||'https://hunter-osint.vercel.app').replace(/\/+$/,'');
  const first=String(name||'').trim().split(/\s+/)[0]||'aluno';
  const exp=new Date(expiresAt).toLocaleDateString('pt-BR');
  const html=`<div style="background:#07090d;color:#f5f7fa;font-family:Arial,sans-serif;padding:32px"><div style="max-width:560px;margin:auto;border:1px solid #2a2f3a;border-top:6px solid #e10600;padding:28px"><p style="letter-spacing:3px;color:#ffb300;font-weight:bold">HUNTER PREMIUM</p><h1 style="font-size:30px;line-height:1.1">Seu acesso foi liberado, ${first}.</h1><p>Compra aprovada. Use o código abaixo para ativar a investigação profunda, scans completos e relatório/exportação.</p><p style="background:#111722;border:1px dashed #ffb300;padding:16px;font-size:18px;font-weight:bold;word-break:break-all">${code}</p><p><a href="${base}/premium" style="background:#e10600;color:#fff;padding:14px 22px;text-decoration:none;font-weight:bold;display:inline-block">ATIVAR HUNTER PREMIUM</a></p><p>Validade do código: ${exp}. Não compartilhe: ele é individual e pode ser revogado em reembolso/chargeback.</p><p>Suporte: faleconoscorbs@gmail.com</p></div></div>`;
  const text=`Hunter Premium liberado.\nCódigo: ${code}\nAtive em ${base}/premium\nValidade: ${exp}\nSuporte: faleconoscorbs@gmail.com`;
  const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({from,to:[to],subject:'Seu código Hunter Premium chegou',html,text})});
  return{status:res.ok?'sent':'email_failed',http:res.status};
}
async function processOrder(event:string,order:any){
  const orderId=String(order?.id||'');
  if(!orderId||!allowedProduct(order))return{status:'ignored_product_or_order'};
  const oh=orderHash(orderId).slice(0,32);
  if(event==='refund'||event==='chargeback'){
    const stored=await revokeOrder(oh);
    console.info('[cakto] premium revogado', {event,order:oh.slice(0,8),stored:stored?'kv':'env_fallback_needed'});
    return{status:stored?'revoked':'revoke_pending_env',order:oh.slice(0,8)};
  }
  if(event!=='purchase_approved')return{status:'ignored_event'};
  const email=normalizeEmail(order?.customer?.email);
  if(!email)return{status:'missing_email'};
  const {code,expiresAt}=createSignedPremiumCode({orderId,email,productId:String(order.product.id||order.product.short_id),baseDate:order.paidAt||order.createdAt,secret:process.env.PREMIUM_ADMIN_SECRET,days:Number(process.env.PREMIUM_CODE_DAYS)||365});
  // Dedupe de e-mail: KV SET NX; sem KV, memória da instância (retry em outra instância pode reenviar o mesmo código).
  let first=true;
  const kv=await redisCmd(['SET',`hunter:premium:emailed:${oh}`,'1','NX','EX',String(400*86400)]);
  if(kv===null){first=!seenMemory.has(oh);seenMemory.add(oh)}else first=kv==='OK';
  if(!first)return{status:'duplicate',order:oh.slice(0,8)};
  const mail=await sendEmail(email,order.customer?.name,code,expiresAt);
  if(mail.status!=='sent'){
    // Libera dedupe para reenvio manual do evento após configurar e-mail.
    await redisCmd(['DEL',`hunter:premium:emailed:${oh}`]);seenMemory.delete(oh);
    console.warn('[cakto] premium gerado, email pendente',{order:oh.slice(0,8),email:maskEmail(email),reason:mail.status});
  }else console.info('[cakto] premium enviado',{order:oh.slice(0,8),email:maskEmail(email)});
  return{status:mail.status,order:oh.slice(0,8)};
}
export async function POST(req:NextRequest){
  const secret=process.env.CAKTO_WEBHOOK_SECRET||'';
  if(!secret||!process.env.PREMIUM_ADMIN_SECRET)return NextResponse.json({error:'webhook_not_configured'},{status:503});
  const raw=await req.text();
  const sigOk=verifyCaktoSignature({rawBody:raw,timestamp:req.headers.get('x-cakto-timestamp'),signature:req.headers.get('x-cakto-signature'),secret});
  let payload:any;try{payload=JSON.parse(raw)}catch{return NextResponse.json({error:'invalid_json'},{status:400})}
  if(!sigOk||!safeEqual(payload?.secret,secret))return NextResponse.json({error:'invalid_signature'},{status:401});
  const event=String(payload.event||'');
  if(!['purchase_approved','refund','chargeback'].includes(event))return NextResponse.json({ok:true,status:'ignored_event'});
  const orders=Array.isArray(payload.data)?payload.data:[payload.data];
  const results=[];
  for(const order of orders){try{results.push(await processOrder(event,order))}catch(e){console.error('[cakto] erro processando',{event,error:String(e).slice(0,120)});results.push({status:'error'})}}
  return NextResponse.json({ok:true,results});
}
