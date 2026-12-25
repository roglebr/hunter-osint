
import {NextRequest,NextResponse} from 'next/server';
import {findPremiumCode,signPremium,PREMIUM_COOKIE,premiumConfigured,isRevokedOrder} from '@/lib/premium';
const attempts=new Map<string,{n:number,until:number}>();
export async function POST(req:NextRequest){
 if(!premiumConfigured())return NextResponse.json({error:'Premium ainda não configurado.'},{status:503});
 const ip=req.headers.get('x-forwarded-for')?.split(',')[0]||'local';const now=Date.now();const a=attempts.get(ip);
 if(a&&a.until>now&&a.n>=5)return NextResponse.json({error:'Muitas tentativas. Aguarde 15 minutos.'},{status:429});
 const {code}=await req.json().catch(()=>({code:''}));
 const found=typeof code==='string'?findPremiumCode(code):null;
 const revoked=found?.kind==='signed'?await isRevokedOrder(found.id):false;
 if(!found||revoked){attempts.set(ip,{n:(a&&a.until>now?a.n:0)+1,until:now+15*60000});return NextResponse.json({error:'Código inválido, expirado ou revogado.'},{status:401})}
 attempts.delete(ip);const {token}=signPremium(found);
 const res=NextResponse.json({premium:true});res.cookies.set(PREMIUM_COOKIE,token,{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',maxAge:180*86400});return res;
}
