'use client';
import { useEffect, useState } from 'react';
type Ev={date:string;url:string;source:string;confidence:string;note:string};
type State={favorites:string[];notes:string;checklist:Record<string,boolean>;evidence:Ev[]};
const KEY='hunter-premium-dossie-v1';
const CHECKS=['Finalidade legítima em uma frase','Dado obtido licitamente','Mínimo necessário coletado','Duas fontes independentes','Fonte primária confirmada','Data, URL e contexto registrados','Hipótese marcada como hipótese','Limite legal revisado'];
export default function DossieClient({items}:{items:{id:string;label:string}[]}){
 const [s,setS]=useState<State>({favorites:[],notes:'',checklist:{},evidence:[]});
 const [ev,setEv]=useState<Ev>({date:'',url:'',source:'',confidence:'média',note:''});
 useEffect(()=>{try{const r=localStorage.getItem(KEY);if(r)setS(JSON.parse(r))}catch{}},[]);
 const save=(n:State)=>{setS(n);localStorage.setItem(KEY,JSON.stringify(n))};
 const toggleFav=(id:string)=>save({...s,favorites:s.favorites.includes(id)?s.favorites.filter(x=>x!==id):[...s.favorites,id]});
 const exportJson=()=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(s,null,2)],{type:'application/json'}));a.download='dossie-hunter-premium.json';a.click()};
 const importJson=(f:File)=>f.text().then(t=>{const d=JSON.parse(t);save({favorites:d.favorites||[],notes:d.notes||'',checklist:d.checklist||{},evidence:d.evidence||[]})}).catch(()=>alert('Arquivo inválido'));
 const inp={width:'100%',padding:10,borderRadius:8,background:'#111',color:'#fff',border:'1px solid #333'} as const;
 return <section style={{marginTop:32,border:'1px solid #92400e',borderRadius:16,padding:20,background:'#0c0a09'}}>
  <h2 style={{color:'#fbbf24'}}>Meu dossiê (só neste aparelho)</h2>
  <p style={{color:'#d4d4d8'}}>Favoritos, notas, checklist e evidências ficam no navegador. Nada é enviado ao servidor. Não guarde senha, dado vazado ou dado sensível de terceiro.</p>
  <h3 style={{color:'#fff'}}>Favoritos</h3>
  <div style={{display:'flex',flexWrap:'wrap',gap:8}}>{items.map(i=><button key={i.id} onClick={()=>toggleFav(i.id)} style={{padding:'8px 12px',borderRadius:999,border:'1px solid #444',background:s.favorites.includes(i.id)?'#b45309':'#18181b',color:'#fff',cursor:'pointer'}}>{s.favorites.includes(i.id)?'★ ':'☆ '}{i.label}</button>)}</div>
  <h3 style={{color:'#fff'}}>Notas do caso</h3>
  <textarea value={s.notes} onChange={e=>save({...s,notes:e.target.value})} rows={4} style={inp} placeholder="Pergunta investigativa, decisão, próximo passo…"/>
  <h3 style={{color:'#fff'}}>Checklist de fontes</h3>
  {CHECKS.map(c=><label key={c} style={{display:'block',color:'#e4e4e7',margin:'6px 0'}}><input type="checkbox" checked={!!s.checklist[c]} onChange={e=>save({...s,checklist:{...s.checklist,[c]:e.target.checked}})}/> {c}</label>)}
  <h3 style={{color:'#fff'}}>Registrar evidência</h3>
  <div style={{display:'grid',gap:8,gridTemplateColumns:'repeat(auto-fit,minmax(180px,1fr))'}}>
   <input type="date" value={ev.date} onChange={e=>setEv({...ev,date:e.target.value})} style={inp}/>
   <input placeholder="URL/fonte" value={ev.url} onChange={e=>setEv({...ev,url:e.target.value})} style={inp}/>
   <input placeholder="Fonte primária" value={ev.source} onChange={e=>setEv({...ev,source:e.target.value})} style={inp}/>
   <select value={ev.confidence} onChange={e=>setEv({...ev,confidence:e.target.value})} style={inp}><option>baixa</option><option>média</option><option>alta</option></select>
   <input placeholder="O que prova / limite" value={ev.note} onChange={e=>setEv({...ev,note:e.target.value})} style={inp}/>
  </div>
  <button onClick={()=>{if(ev.url||ev.source)save({...s,evidence:[...s.evidence,ev]})}} style={{marginTop:10,padding:'10px 16px',borderRadius:10,background:'#b45309',color:'#fff',border:0,fontWeight:700,cursor:'pointer'}}>Adicionar evidência</button>
  <ul style={{color:'#e4e4e7'}}>{s.evidence.map((e,i)=><li key={i}>{e.date} — {e.source} — {e.url} — confiança {e.confidence} — {e.note} <button onClick={()=>save({...s,evidence:s.evidence.filter((_,j)=>j!==i)})}>remover</button></li>)}</ul>
  <div style={{display:'flex',gap:10,flexWrap:'wrap',marginTop:12}}>
   <button onClick={exportJson} style={{padding:'10px 16px',borderRadius:10,background:'#f59e0b',color:'#000',border:0,fontWeight:700,cursor:'pointer'}}>Exportar JSON</button>
   <label style={{padding:'10px 16px',borderRadius:10,background:'#27272a',color:'#fff',cursor:'pointer'}}>Importar JSON<input type="file" accept="application/json" hidden onChange={e=>e.target.files?.[0]&&importJson(e.target.files[0])}/></label>
  </div>
 </section>;
}
