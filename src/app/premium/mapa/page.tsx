import { Suspense } from 'react';
import Link from 'next/link';
import { connection } from 'next/server';
import { hasPremium } from '@/lib/premium';
import { PREMIUM_PACK } from '@/lib/premiumPack';
import { DECISION_MAP, PLAYBOOKS } from '@/lib/premiumPlaybooks';
import { ADVANCED_DORK_SETS } from '@/lib/dorksPremium';
import DossieClient from './DossieClient';

// Server gate: sem Premium, mapa/playbooks/pack nem são renderizados.
export default function MapaPage(){return <Suspense fallback={<main style={{padding:24}}>Carregando…</main>}><Mapa/></Suspense>}
async function Mapa(){
 await connection();
 if(!(await hasPremium())) return <main style={{maxWidth:640,margin:'48px auto',padding:24,fontFamily:'system-ui'}}><h1>Mapa Premium</h1><p>Área exclusiva de quem ativou o Hunter Premium com o código do Completo do Investigador Digital Profissional — Pós-golpe: localizar pessoas, bens e registros públicos, preservar evidências e montar relatório.</p><p><Link href="/premium">Ativar meu código Premium</Link></p></main>;
 const items=[...PLAYBOOKS.map(p=>({id:'pb-'+p.id,label:p.title})),...PREMIUM_PACK.map(t=>({id:'tool-'+t.id,label:t.name}))];
 return <main style={{maxWidth:1000,margin:'0 auto',padding:'40px 24px',fontFamily:'system-ui',color:'#e4e4e7',background:'#050505'}}>
  <p style={{color:'#fbbf24',letterSpacing:2,fontWeight:800}}>INVESTIGADOR DIGITAL PROFISSIONAL · HUNTER PREMIUM</p>
  <h1 style={{color:'#fff',fontSize:44,lineHeight:1.05}}>Acolher. Preservar. Investigar.<br/><span style={{color:'#f59e0b'}}>Mapa, playbooks e dossiê.</span></h1>
  <p>O golpe ou a dívida já aconteceu: acolha sem culpar, preserve a prova, acione MED e boletim de ocorrência, investigue recebedor, empresa e bens em fontes públicas e feche com relatório para cobrar ou judicializar. Prevenção vem depois, como etapa secundária. Sem promessa de recuperar dinheiro ou localizar qualquer pessoa.</p>
  <p><Link href="/premium/tools" style={{color:'#fbbf24'}}>Abrir pack Premium de 43 ferramentas →</Link></p>
  <h2 style={{color:'#fff'}}>Mapa do caso ocorrido, por etapa</h2>
  <div style={{display:'grid',gap:12,gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))'}}>{DECISION_MAP.map(m=><section key={m.task} style={{background:'#111',border:'1px solid #333',borderRadius:14,padding:16}}><h3 style={{color:'#fbbf24',marginTop:0}}>{m.task}</h3><p><strong>{m.ask}</strong></p><p style={{color:'#a1a1aa'}}>{m.route}</p></section>)}</div>
  <h2 style={{color:'#fff',marginTop:36}}>Playbooks — pós-golpe e devedor primeiro</h2>
  <div style={{display:'grid',gap:16}}>{PLAYBOOKS.map(p=><article key={p.id} style={{background:'#0c0a09',border:'1px solid #44403c',borderRadius:16,padding:20}}>
   <h3 style={{color:'#fff',fontSize:24,marginTop:0}}>{p.title}</h3><p><strong>Objetivo:</strong> {p.goal}</p><p><strong>Pergunta:</strong> {p.question}</p>
   <ol>{p.steps.map(s=><li key={s} style={{margin:'6px 0'}}>{s}</li>)}</ol>
   <p><strong>Verificação cruzada:</strong> {p.cross}</p><p><strong>Confiança:</strong> {p.confidence}</p>
   <p style={{color:'#fca5a5'}}><strong>Quando parar:</strong> {p.stop}</p><p style={{color:'#a1a1aa'}}><strong>Limite legal:</strong> {p.limit}</p>
  </article>)}</div>
  <h2 style={{color:'#fff',marginTop:36}}>Dorks avançadas por caso — sequência pronta</h2>
  <p style={{color:'#a1a1aa'}}>O gerador público em <Link href="/dorks" style={{color:'#fbbf24'}}>/dorks</Link> monta a consulta avulsa; aqui ficam as sequências por situação, na ordem de uso. Troque os trechos entre [colchetes] pelos dados públicos do caso e rode uma de cada vez, registrando data, consulta e o que cada resultado prova — e o que não prova. Só página pública indexada: sem vazamento, sem área restrita, sem dado pessoal privado.</p>
  <div style={{display:'grid',gap:16}}>{ADVANCED_DORK_SETS.map(s=><article key={s.id} style={{background:'#0c0a09',border:'1px solid #44403c',borderRadius:16,padding:20}}>
   <h3 style={{color:'#fff',fontSize:22,marginTop:0}}>{s.title}</h3>
   <p><strong>Quando usar:</strong> {s.when}</p>
   <ol>{s.steps.map(st=><li key={st.query} style={{margin:'10px 0'}}><code style={{display:'block',background:'#000',border:'1px solid #333',borderRadius:10,padding:'8px 12px',color:'#fde68a',wordBreak:'break-all'}}>{st.query}</code><span style={{color:'#a1a1aa',fontSize:14}}>{st.why}</span></li>)}</ol>
   <p style={{color:'#fca5a5'}}><strong>Ponto de parada:</strong> {s.stop}</p>
  </article>)}</div>
  <DossieClient items={items}/>
 </main>;
}
