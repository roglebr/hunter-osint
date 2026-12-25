
import crypto from 'node:crypto';import {NextRequest,NextResponse} from 'next/server';import {hashPremiumCode} from '@/lib/premium';
// Gera código individual. Protegido por PREMIUM_ADMIN_SECRET (header x-admin-secret).
// Retorna código (entregar ao comprador) e hash:exp para adicionar em PREMIUM_CODE_HASHES na Vercel e redeploy.
// Revogar = remover o hash da variável e redeploy (sessões existentes param de validar).
export async function POST(req:NextRequest){
 const secret=process.env.PREMIUM_ADMIN_SECRET;const given=req.headers.get('x-admin-secret')||'';
 if(!secret||given.length!==secret.length||!crypto.timingSafeEqual(Buffer.from(given),Buffer.from(secret)))return NextResponse.json({error:'Não autorizado.'},{status:401});
 const body=await req.json().catch(()=>({}));const days=Math.min(3650,Math.max(1,Number(body.days)||365));
 const raw=crypto.randomBytes(12).toString('hex').toUpperCase();const code=`HUNTER-${raw.slice(0,6)}-${raw.slice(6,12)}-${raw.slice(12,18)}-${raw.slice(18,24)}`;
 const exp=Date.now()+days*86400000;
 return NextResponse.json({code,envEntry:`${hashPremiumCode(code)}:${exp}`,expiresAt:new Date(exp).toISOString(),instrucao:'Adicione envEntry em PREMIUM_CODE_HASHES na Vercel (separado por vírgula) e faça redeploy. Entregue somente o code ao comprador.'});
}
