
import {NextResponse} from 'next/server';import {hasPremium} from '@/lib/premium';
export async function GET(){return NextResponse.json({premium:await hasPremium()})}
export async function POST(){const p=await hasPremium();return p?NextResponse.json({premium:true}):NextResponse.json({error:'Recurso Premium. Ative seu código em /premium.'},{status:403})}
