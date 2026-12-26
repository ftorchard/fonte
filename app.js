'use strict';
const KEY='fonte-v1', CFG='fonte-cfg';
const MUSCLES=['Pectoraux','Dos','Épaules','Biceps','Triceps','Quadriceps','Ischios','Fessiers','Mollets','Abdos','Autre'];
const CARDIO=['Vélo','Course à pied','Marche inclinée','Rameur','Elliptique','Stairmaster','Natation','Autre'];
const LIB={Pectoraux:['Développé couché','Développé incliné haltères','Écarté poulie','Pec deck','Dips'],Dos:['Tractions','Tirage vertical','Rowing barre','Rowing poulie assis','Rowing haltère'],'Épaules':['Développé militaire','Développé épaules haltères','Élévations latérales','Oiseau'],Biceps:['Curl barre','Curl incliné','Curl marteau'],Triceps:['Extension triceps poulie','Barre au front','Extension nuque'],Quadriceps:['Squat','Presse à cuisses','Hack squat','Leg extension','Fentes bulgares'],Ischios:['Soulevé de terre roumain','Leg curl assis','Leg curl allongé'],Fessiers:['Hip thrust','Soulevé de terre','Abduction machine'],Mollets:['Mollets debout','Mollets assis'],Abdos:['Crunch poulie','Relevé de jambes']};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const now=()=>Date.now();
function seed(){const exos={};Object.entries(LIB).forEach(([m,l])=>l.forEach(n=>{const id='lib:'+n;exos[id]={id,name:n,muscle:m,u:0}}));
 return{v:1,exos,tpl:['Upper A','Lower A','Upper B','Lower B'].map(n=>({id:'tpl:'+n,name:n,ex:[],u:0})),ses:[],cardio:[],bw:[],del:{},draft:null,dirty:false,last:0}}
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))||d}catch{return d}};
let S=read(KEY,null)||seed(), C=read(CFG,{repo:'',token:''});
let V={tab:'home'}, syncing=false;
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch{toast('Stockage plein ou bloqué')}}
function changed(){S.dirty=true;S.rev=(S.rev||0)+1;save()}
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>{const n=parseFloat(String(v).replace(',','.'));return isFinite(n)&&n>=0?n:''};
const fmt=(n,d=1)=>Number(n||0).toLocaleString('fr-FR',{maximumFractionDigits:d});
const day=t=>new Date(t).toLocaleDateString('fr-FR',{day:'numeric',month:'short'});
const iso=t=>{const d=new Date(t);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const exo=id=>S.exos[id]||{name:'Exercice supprimé',muscle:'Autre'};
const work=s=>s.filter(x=>x.done&&!x.wu&&x.r>0);
const e1rm=s=>{if(!s.w)return 0;const r=s.r+(s.rpe?Math.max(0,10-s.rpe):0);return r<=1?s.w:s.w*(1+r/30)};
const vol=s=>s.reduce((a,x)=>a+(x.w||0)*x.r,0);
const sorted=()=>[...S.ses].sort((a,b)=>a.start-b.start);
function history(x){return sorted().map(s=>({s,sets:work(s.ex.filter(e=>e.x===x).flatMap(e=>e.sets))})).filter(h=>h.sets.length)}
function records(x){const h=history(x),all=h.flatMap(a=>a.sets);if(!all.length)return null;
 const w=Math.max(...all.map(s=>s.w||0));return{w,repsAtW:Math.max(...all.filter(s=>(s.w||0)===w).map(s=>s.r)),reps:Math.max(...all.map(s=>s.r)),rm:Math.max(...all.map(e1rm)),vol:Math.max(...h.map(a=>vol(a.sets)))}}
function previous(x,tid){const h=history(x);return [...h].reverse().find(a=>a.s.tid===tid)||h[h.length-1]}
const setTxt=s=>`${fmt(s.w,2)}×${s.r}${s.rpe?' @'+fmt(s.rpe):''}`;
function toast(m){const t=document.getElementById('toast');t.textContent=m;t.style.display='block';clearTimeout(t._h);t._h=setTimeout(()=>t.style.display='none',2600)}

/* sauvegarde GitHub */
const b64=s=>{const b=new TextEncoder().encode(s);let o='';for(let i=0;i<b.length;i+=8192)o+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(o)};
const payload=()=>{const{draft,dirty,last,rev,...d}=S;return d};
function merge(r){if(!r||r.v!==1||!Array.isArray(r.ses))throw new Error('Fichier non reconnu');
 const del={...r.del,...S.del};
 const join=(a,b)=>{const m=new Map();[...(b||[]),...a].forEach(o=>{const p=m.get(o.id);if(!p||(o.u||0)>=(p.u||0))m.set(o.id,o)});return[...m.values()].filter(o=>!del[o.id])};
 S.ses=join(S.ses,r.ses);S.cardio=join(S.cardio,r.cardio);S.bw=join(S.bw,r.bw);S.tpl=join(S.tpl,r.tpl);
 S.exos=Object.fromEntries(join(Object.values(S.exos),Object.values(r.exos||{})).map(e=>[e.id,e]));S.del=del}
async function gh(path,opt={}){const r=await fetch('https://api.github.com/repos/'+C.repo+path,{cache:'no-store',...opt,headers:{Authorization:'Bearer '+C.token,Accept:'application/vnd.github+json',...opt.headers}});return r}
async function sync(manual){
 if(!C.repo||!C.token){if(manual)toast('Configure GitHub dans Réglages');return}
 if(syncing)return;if(!navigator.onLine){if(manual)toast('Hors ligne : envoi plus tard');return}
 syncing=true;
 try{
  const info=await gh('');if(!info.ok)throw new Error(info.status===401?'Clé refusée ou expirée':'Repo introuvable');
  if(!(await info.json()).private)throw new Error('Ce repo est public : utilise un repo privé');
  let sha;const g=await gh('/contents/fonte-data.json');
  if(g.ok){sha=(await g.json()).sha;const raw=await gh('/contents/fonte-data.json',{headers:{Accept:'application/vnd.github.raw+json'}});if(!raw.ok)throw new Error('Lecture impossible');merge(await raw.json())}
  else if(g.status!==404)throw new Error('Lecture impossible ('+g.status+')');
  const rev=S.rev;
  const p=await gh('/contents/fonte-data.json',{method:'PUT',body:JSON.stringify({message:'Sauvegarde '+new Date().toISOString(),content:b64(JSON.stringify(payload())),sha})});
  if(!p.ok)throw new Error('Envoi refusé ('+p.status+')');
  S.dirty=S.rev!==rev;S.last=now();save();toast('Sauvegardé sur GitHub');if(!S.draft)render();
 }catch(e){toast(e instanceof TypeError?'Réseau indisponible : envoi plus tard':e.message)}
 finally{syncing=false}
}
addEventListener('online',()=>S.dirty&&sync());
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&S.dirty)sync()});

/* graphiques */
function chart(vals,labels,bar){if(!vals.length)return'<div class="m">Pas encore de données.</div>';
 const W=340,H=150,max=Math.max(...vals,1),min=bar?0:Math.min(...vals),span=max-min||1,n=vals.length;
 const y=v=>18+(H-42)*(1-(v-min)/span);let b='';
 if(bar){const w=(W-10)/n;vals.forEach((v,i)=>b+=`<rect x="${5+i*w+2}" y="${y(v)}" width="${Math.max(w-4,2)}" height="${H-24-y(v)}" rx="4" fill="var(--a)" opacity="${i===n-1?1:.45}"/>`)}
 else{const x=i=>n===1?W/2:10+i*(W-20)/(n-1);b=`<polyline fill="none" stroke="var(--a)" stroke-width="2.5" points="${vals.map((v,i)=>x(i)+','+y(v)).join(' ')}"/>`+vals.map((v,i)=>`<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="var(--a)"/>`).join('')}
 const t=(x,y,s,a)=>`<text x="${x}" y="${y}" fill="var(--m)" font-size="11" text-anchor="${a}">${s}</text>`;
 return`<svg viewBox="0 0 ${W} ${H}">${b}${t(2,11,'max '+fmt(max),'start')}${t(W-2,11,'dernier '+fmt(vals[n-1]),'end')}${t(2,H-6,labels[0],'start')}${t(W-2,H-6,labels[n-1],'end')}</svg>`}
function monday(t){const d=new Date(t);d.setHours(0,0,0,0);d.setDate(d.getDate()-(d.getDay()+6)%7);return d}
function weeks(n){return[...Array(n)].map((_,i)=>{const a=monday(now());a.setDate(a.getDate()-7*(n-1-i));const b=new Date(a);b.setDate(b.getDate()+7);return[+a,+b]})}
function totals(a,b){const s=S.ses.filter(x=>x.start>=a&&x.start<b),sets=work(s.flatMap(x=>x.ex.flatMap(e=>e.sets))),c=S.cardio.filter(x=>x.date>=a&&x.date<b);
 return{n:s.length,sets:sets.length,reps:sets.reduce((t,x)=>t+x.r,0),vol:vol(sets),min:c.reduce((t,x)=>t+(x.min||0),0),km:c.reduce((t,x)=>t+(x.km||0),0)}}

/* écrans */
const btn=(a,label,cls='',extra='')=>`<button data-a="${a}" class="${cls}" ${extra}>${label}</button>`;
const options=(l,sel)=>l.map(o=>`<option ${o===sel?'selected':''}>${esc(o)}</option>`).join('');
const exoOptions=sel=>Object.values(S.exos).sort((a,b)=>a.muscle.localeCompare(b.muscle)||a.name.localeCompare(b.name)).map(e=>`<option value="${esc(e.id)}" ${e.id===sel?'selected':''}>${esc(e.muscle)} · ${esc(e.name)}</option>`).join('');
const picker=a=>`<div class="card"><label>Ajouter un exercice</label><select data-c="${a}"><option value="">Choisir…</option><option value="new">➕ Créer un nouvel exercice</option>${exoOptions()}</select></div>`;
const screens={
 home(){const w=totals(...weeks(1)[0]);
  return`<h1>Fonte</h1>${S.draft?btn('resume','Reprendre : '+esc(S.draft.name),'pri'):''}
  <div class="card m">Cette semaine : ${w.n} séance(s) · ${w.sets} séries · ${fmt(w.min,0)} min de cardio</div>
  ${S.tpl.map(t=>{const l=sorted().reverse().find(s=>s.tid===t.id);return`<div class="card row"><div class="g"><div class="big">${esc(t.name)}</div><div class="m">${t.ex.length} exo(s) · ${l?'dernière le '+day(l.start):'jamais faite'}</div></div>${btn('edit','Modifier','ghost',`data-v="${esc(t.id)}"`)}${btn('start','Démarrer','on',`data-v="${esc(t.id)}"`)}</div>`}).join('')}
  <div class="row">${btn('newtpl','+ Séance type','g')}${btn('start','Séance libre','g')}</div>`},
 edit(){const t=S.tpl.find(t=>t.id===V.id);
  return`<h1>${esc(t.name)}</h1><label>Nom</label><input data-c="tname" value="${esc(t.name)}">
  ${t.ex.map((e,i)=>`<div class="card"><div class="row"><b class="g">${esc(exo(e.x).name)}</b>${btn('tup','↑','ghost',`data-v="${i}"`)}${btn('trm','✕','ghost',`data-v="${i}"`)}</div>
  <div class="row">${[['sets','Séries'],['reps','Reps visées']].map(([k,l])=>`<div class="g"><label>${l}</label><input data-c="tfield" data-i="${i}" data-k="${k}" value="${esc(e[k])}" ${k==='reps'?'':'inputmode="numeric"'}></div>`).join('')}</div></div>`).join('')}
  ${picker('tadd')}${btn('go','Terminé','pri','data-v="home"')}${btn('tdel','Supprimer cette séance type','ghost')}`},
 session(){const d=S.draft;
  return`<h1>${esc(d.name)}</h1><div class="m">${day(d.start)} · charge en kg, reps, RPE · E = échauffement</div>
  ${d.ex.map((e,i)=>{const p=previous(e.x,d.tid),r=records(e.x);return`<div class="card ex"><div class="row"><b class="g">${esc(exo(e.x).name)}</b>${btn('sup','↑','ghost',`data-v="${i}"`)}${btn('srm','✕','ghost',`data-v="${i}"`)}</div>
  <div class="m">${e.target?'Objectif : '+esc(e.target)+' · ':''}${p?`Dernière (${day(p.s.start)}) : ${p.sets.map(setTxt).join(' · ')}`:'Première fois'}${r?`<br>Records : ${fmt(r.w,2)} kg × ${r.repsAtW} · ${r.reps} reps · 1RM est. ${fmt(r.rm)} kg`:''}</div>
  <div class="head"><span>Série</span><span>Poids (kg)</span><span>Reps</span><span>RPE</span><span></span></div>
  ${e.sets.map((s,j)=>`<div class="set ${s.done?'done':''}">${btn('wu',s.wu?'E':e.sets.slice(0,j+1).filter(x=>!x.wu).length,s.wu?'on':'ghost',`data-i="${i}" data-j="${j}" aria-label="Échauffement"`)}
   ${['w','r'].map(k=>`<div class="step">${btn('step','−','',`data-i="${i}" data-j="${j}" data-k="${k}" data-v="-1"`)}<input inputmode="${k==='w'?'decimal':'numeric'}" data-c="set" data-i="${i}" data-j="${j}" data-k="${k}" value="${s[k]}" placeholder="${k==='w'?'kg':'reps'}">${btn('step','+','',`data-i="${i}" data-j="${j}" data-k="${k}" data-v="1"`)}</div>`).join('')}
   <input inputmode="decimal" data-c="set" data-i="${i}" data-j="${j}" data-k="rpe" value="${s.rpe}" placeholder="RPE">${btn('done','✓','',`data-i="${i}" data-j="${j}"`)}</div>`).join('')}
  <div class="row tools">${btn('addset','+ Série','ghost g',`data-i="${i}"`)}${btn('delset','− Série','ghost g',`data-i="${i}"`)}${btn('plates','Disques','ghost g',`data-i="${i}"`)}<details ${e.note?'open':''}><summary>Note</summary><input data-c="enote" data-i="${i}" value="${esc(e.note)}" placeholder="Réglage machine, sensations…"></details></div></div>`}).join('')}
  ${picker('sadd')}<textarea data-c="snote" placeholder="Note de séance">${esc(d.note)}</textarea>
  ${btn('finish','Terminer la séance','pri')}${btn('cancel','Abandonner','ghost')}`},
 cardio(){const f=V.cf||{type:CARDIO[0],date:iso(now())},w=weeks(8),l=[...S.cardio].sort((a,b)=>b.date-a.date);
  const inp=(k,lab,m='decimal')=>`<div class="g"><label>${lab}</label><input id="c_${k}" inputmode="${m}" value="${esc(f[k]??'')}"></div>`;
  return`<h1>Cardio</h1><div class="card"><label>Activité</label><select id="c_type">${options(CARDIO,f.type)}</select><label>Date</label><input type="date" id="c_date" value="${f.date}">
  <div class="row">${inp('min','Durée (min)')}${inp('km','Distance (km)')}</div><div class="row">${inp('inc','Pente (%)')}${inp('spd','Vitesse (km/h)')}</div><div class="row">${inp('bpm','FC moy.','numeric')}${inp('kcal','Calories','numeric')}${inp('rpe','RPE')}</div>
  <label>Note</label><input id="c_note" value="${esc(f.note??'')}">${btn('csave',f.id?'Mettre à jour':'Enregistrer','pri','style="margin-top:10px"')}</div>
  <h2>Minutes par semaine</h2><div class="card">${chart(w.map(r=>totals(...r).min),w.map(r=>day(r[0])),true)}</div>
  <h2>Historique</h2>${l.map(c=>`<div class="card row"><div class="g"><b>${esc(c.type)}</b> · ${day(c.date)}<div class="m">${fmt(c.min,0)} min${c.km?` · ${fmt(c.km,2)} km · ${fmt(c.km/c.min*60)} km/h · ${pace(c)}/km`:''}${c.inc?' · pente '+fmt(c.inc)+' %':''}${!c.km&&c.spd?' · '+fmt(c.spd)+' km/h':''}${c.bpm?' · '+c.bpm+' bpm':''}${c.kcal?' · '+c.kcal+' kcal':''}${c.rpe?' · RPE '+c.rpe:''}${c.note?' · '+esc(c.note):''}</div></div>${btn('cedit','✎','ghost',`data-v="${c.id}"`)}${btn('cdel','✕','ghost',`data-v="${c.id}"`)}</div>`).join('')||'<div class="m">Aucune séance de cardio.</div>'}`},
 stats(){const n=V.period||4,w=weeks(12),lab=w.map(r=>day(r[0]));
  const end=weeks(1)[0][1],D=n*7*864e5,cur=totals(end-D,end),old=totals(end-2*D,end-D);
  const rows=[['Séances','n'],['Séries','sets'],['Reps','reps'],['Volume (kg)','vol'],['Cardio (min)','min'],['Cardio (km)','km']];
  const sets=(a,b)=>{const o={};S.ses.filter(s=>s.start>=a&&s.start<b).forEach(s=>s.ex.forEach(e=>{const m=exo(e.x).muscle;o[m]=(o[m]||0)+work(e.sets).length}));return o};
  const c=sets(...weeks(2)[1]),p=sets(...weeks(2)[0]);
  const done=Object.values(S.exos).filter(e=>history(e.id).length);
  const x=done.some(e=>e.id===V.x)?V.x:done[0]?.id, met=V.met||'rm';
  const M={rm:['1RM est.',s=>Math.max(...s.map(e1rm))],w:['Charge max',s=>Math.max(...s.map(a=>a.w||0))],reps:['Reps totales',s=>s.reduce((t,a)=>t+a.r,0)],sets:['Séries',s=>s.length],vol:['Volume',vol]};
  let detail='<div class="card m">Termine une première séance pour voir ta progression.</div>';
  if(x){const h=history(x),r=records(x);detail=`<select data-c="xsel">${done.map(e=>`<option value="${esc(e.id)}" ${e.id===x?'selected':''}>${esc(e.name)}</option>`).join('')}</select>
   <div class="chips" style="margin-top:8px">${Object.entries(M).map(([k,v])=>btn('met',v[0],k===met?'on':'',`data-v="${k}"`)).join('')}</div>
   <div class="card">${chart(h.map(a=>M[met][1](a.sets)),h.map(a=>day(a.s.start)))}</div>
   <div class="grid">${[['Charge max',fmt(r.w,2)+' kg × '+r.repsAtW],['1RM estimé',fmt(r.rm)+' kg'],['Max reps',r.reps],['Meilleur volume',fmt(r.vol,0)+' kg']].map(([a,b])=>`<div class="card"><div class="m">${a}</div><b>${b}</b></div>`).join('')}</div>
   <div class="card" style="margin-top:10px">${[...h].reverse().slice(0,10).map(a=>`<div class="m"><b>${day(a.s.start)}</b> ${esc(a.s.name)} : ${a.sets.map(setTxt).join(' · ')}</div>`).join('')}</div>`}
  return`<h1>Stats</h1><h2>Comparaison</h2><div class="chips">${[1,4,12].map(k=>btn('period',k+' sem.',k===n?'on':'',`data-v="${k}"`)).join('')}</div>
  <div class="card"><table><tr><th></th><th>Actuel</th><th>Avant</th><th>Écart</th></tr>${rows.map(([l,k])=>{const d=cur[k]-old[k];return`<tr><td>${l}</td><td>${fmt(cur[k])}</td><td>${fmt(old[k])}</td><td>${d>0?'+':''}${fmt(d)}</td></tr>`}).join('')}</table></div>
  <h2>Progression par exercice</h2>${detail}
  <h2>Volume par semaine (kg)</h2><div class="card">${chart(w.map(r=>totals(...r).vol),lab,true)}</div>
  <h2>Séries par muscle</h2><div class="card"><table><tr><th></th><th>Cette sem.</th><th>Sem. passée</th></tr>${MUSCLES.filter(m=>c[m]||p[m]).map(m=>`<tr><td>${m}</td><td>${c[m]||0}</td><td>${p[m]||0}</td></tr>`).join('')}</table></div>`},
 more(){const bw=[...S.bw].sort((a,b)=>a.date-b.date);
  return`<h1>Réglages</h1><h2>Sauvegarde GitHub</h2><div class="card"><label>Repo privé (pseudo/nom)</label><input id="repo" value="${esc(C.repo)}" autocapitalize="off" autocorrect="off"><label>Clé d'accès</label><input id="token" type="password" value="${esc(C.token)}">
  <div class="m" style="margin:8px 0">${S.last?'Dernière sauvegarde : '+new Date(S.last).toLocaleString('fr-FR'):'Jamais sauvegardé'}${S.dirty?' · en attente d’envoi':''}</div>${btn('cfg','Enregistrer et synchroniser','pri')}</div>
  <h2>Fichier de secours</h2><div class="row">${btn('export','Exporter','g')}<label class="g" style="margin:0"><button class="g" data-a="import" style="width:100%">Importer</button></label><input type="file" id="file" accept=".json" data-c="file" hidden></div>
  <h2>Poids du corps</h2><div class="card"><div class="row"><input id="bw" inputmode="decimal" placeholder="kg">${btn('bw','Ajouter')}</div>${chart(bw.map(b=>b.kg),bw.map(b=>day(b.date)))}${bw.length?btn('bwdel','Supprimer la dernière pesée','ghost'):''}</div>
  <h2>Séances passées</h2>${sorted().reverse().map(s=>`<div class="card row"><div class="g"><b>${esc(s.name)}</b><div class="m">${day(s.start)} · ${work(s.ex.flatMap(e=>e.sets)).length} séries</div></div>${btn('reopen','✎','ghost',`data-v="${s.id}"`)}${btn('sdel','✕','ghost',`data-v="${s.id}"`)}</div>`).join('')||'<div class="m">Aucune.</div>'}`}
};
function pace(c){const s=Math.round(c.min*60/c.km);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
function render(){if(V.tab==='session'&&!S.draft)V.tab='home';
 document.getElementById('app').innerHTML=screens[V.tab]();
 document.getElementById('nav').innerHTML=[['home','Muscu','M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12'],['cardio','Cardio','M3 12h4l3-7 4 14 3-7h4'],['stats','Stats','M5 20v-7M12 20V4M19 20v-11'],['more','Réglages','M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4']].map(([k,l,p])=>btn('go',`<svg viewBox="0 0 24 24"><path d="${p}"/></svg>${l}`,V.tab===k||(k==='home'&&['edit','session'].includes(V.tab))?'on':'',`data-v="${k}"`)).join('')}
function go(tab,extra){V={...V,tab,...extra};render();scrollTo(0,0)}

function newSets(x,tid,count){const p=previous(x,tid);return[...Array(count)].map((_,i)=>{const s=p&&(p.sets[i]||p.sets[p.sets.length-1]);return{w:s?s.w:'',r:s?s.r:'',rpe:'',wu:false,done:false}})}
function entry(x,tid,t={}){return{x,note:'',target:t.reps?`${t.sets} × ${t.reps}`:'',sets:newSets(x,tid,Math.min(+t.sets||3,20))}}
function createExo(){const name=(prompt('Nom de l’exercice')||'').trim();if(!name)return;
 const m=prompt('Groupe musculaire ?\n'+MUSCLES.map((m,i)=>(i+1)+'. '+m).join('\n'),'1');const id=uid();S.exos[id]={id,name,muscle:MUSCLES[m-1]||'Autre',u:now()};return id}
const remove=(key,id)=>{S[key]=S[key].filter(o=>o.id!==id);S.del[id]=now();changed()};
const actions={
 go:d=>go(d.v), resume:()=>go('session'),
 start:d=>{if(S.draft&&!confirm('Une séance est en cours. La remplacer ?'))return;const t=S.tpl.find(t=>t.id===d.v);
  S.draft={id:uid(),tid:t?t.id:'free',name:t?t.name:'Séance libre',start:now(),note:'',ex:t?t.ex.map(e=>entry(e.x,t.id,e)):[]};save();go('session')},
 newtpl:()=>{const name=(prompt('Nom de la séance')||'').trim();if(!name)return;const id=uid();S.tpl.push({id,name,ex:[],u:now()});changed();go('edit',{id})},
 edit:d=>go('edit',{id:d.v}),
 tup:d=>tplEdit(t=>{const i=+d.v;if(i)[t.ex[i-1],t.ex[i]]=[t.ex[i],t.ex[i-1]]}),
 trm:d=>tplEdit(t=>t.ex.splice(+d.v,1)),
 tdel:()=>{if(confirm('Supprimer cette séance type ? L’historique est conservé.')){remove('tpl',V.id);go('home')}},
 sup:d=>{const i=+d.v,a=S.draft.ex;if(i){[a[i-1],a[i]]=[a[i],a[i-1]];save();render()}},
 srm:d=>{if(confirm('Retirer cet exercice ?')){S.draft.ex.splice(+d.v,1);save();render()}},
 wu:d=>{const s=S.draft.ex[d.i].sets[d.j];s.wu=!s.wu;save();render()},
 step:d=>{const s=S.draft.ex[d.i].sets[d.j];s[d.k]=Math.max(0,Math.round(((+s[d.k]||0)+d.v*(d.k==='w'?2.5:1))*100)/100);s.done=false;save();render()},
 done:d=>{const e=S.draft.ex[d.i],s=e.sets[d.j];if(!s.done&&!(s.r>0))return toast('Indique les reps');s.done=!s.done;save();
  if(s.done){const r=records(e.x);if(r&&!s.wu){if((s.w||0)>r.w)toast('Record de charge !');else if((s.w||0)===r.w&&s.r>r.repsAtW)toast('Record de reps à cette charge !');else if(e1rm({...s,w:+s.w||0})>r.rm)toast('Record de 1RM estimé !')}}render()},
 addset:d=>{const a=S.draft.ex[d.i].sets,l=a[a.length-1];a.push(l?{...l,done:false,wu:false}:{w:'',r:'',rpe:'',wu:false,done:false});save();render()},
 delset:d=>{S.draft.ex[d.i].sets.pop();save();render()},
 plates:d=>{const s=S.draft.ex[d.i].sets.find(s=>!s.done)||S.draft.ex[d.i].sets[0];let side=((+(s&&s.w)||0)-20)/2;if(side<0)return alert('Charge inférieure à la barre de 20 kg.');const o=[];[25,20,15,10,5,2.5,1.25].forEach(p=>{while(side>=p){o.push(p);side-=p}});alert(`${fmt(s.w,2)} kg avec barre de 20 kg\nPar côté : ${o.join(' + ')||'rien'}${side>0.001?'\nReste non chargeable : '+fmt(side,2)+' kg':''}`)},
 finish:()=>{const d=S.draft,ex=d.ex.map(e=>({x:e.x,note:e.note,sets:e.sets.filter(s=>s.done).map(s=>({...s,w:+s.w||0}))})).filter(e=>e.sets.length);
  if(!ex.length)return toast('Valide au moins une série avec ✓');
  S.ses=S.ses.filter(s=>s.id!==d.id);S.ses.push({id:d.id,tid:d.tid,name:d.name,start:d.start,end:now(),note:d.note,ex,u:now()});S.draft=null;changed();go('home');toast('Séance enregistrée');sync()},
 cancel:()=>{if(confirm('Abandonner cette saisie ?')){S.draft=null;save();go('home')}},
 reopen:d=>{if(S.draft)return toast('Termine d’abord la séance en cours');S.draft=JSON.parse(JSON.stringify(S.ses.find(s=>s.id===d.v)));save();go('session')},
 sdel:d=>{if(confirm('Supprimer définitivement cette séance ?')){remove('ses',d.v);render();sync()}},
 csave:()=>{const g=k=>document.getElementById('c_'+k).value;const o={id:V.cf?.id||uid(),type:g('type'),date:+new Date((g('date')||iso(now()))+'T12:00'),note:g('note'),u:now()};
  ['min','km','inc','spd','bpm','kcal','rpe'].forEach(k=>o[k]=num(g(k)));if(!(o.min>0))return toast('Indique la durée');
  if(!o.km&&o.spd)o.km=Math.round(o.spd*o.min/60*100)/100;
  S.cardio=S.cardio.filter(c=>c.id!==o.id);S.cardio.push(o);V.cf=null;changed();render();toast('Cardio enregistré');sync()},
 cedit:d=>{const c=S.cardio.find(c=>c.id===d.v);go('cardio',{cf:{...c,date:iso(c.date)}})},
 cdel:d=>{if(confirm('Supprimer ce cardio ?')){remove('cardio',d.v);render();sync()}},
 period:d=>{V.period=+d.v;render()}, met:d=>{V.met=d.v;render()},
 cfg:()=>{C={repo:document.getElementById('repo').value.trim().replace(/^https:\/\/github\.com\//,'').replace(/\/$/,''),token:document.getElementById('token').value.trim()};try{localStorage.setItem(CFG,JSON.stringify(C))}catch{}sync(true)},
 export:async()=>{const f=new File([JSON.stringify(payload())],'fonte-'+iso(now())+'.json',{type:'application/json'});
  if(navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]})}catch{}return}const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click()},
 import:()=>document.getElementById('file').click(),
 bw:()=>{const kg=num(document.getElementById('bw').value);if(!kg)return;S.bw.push({id:uid(),date:now(),kg,u:now()});changed();render();sync()},
 bwdel:()=>{const l=[...S.bw].sort((a,b)=>a.date-b.date).pop();remove('bw',l.id);render();sync()}
};
function tplEdit(fn){const t=S.tpl.find(t=>t.id===V.id);fn(t);t.u=now();changed();render()}
const changes={
 tname:e=>tplEdit(t=>t.name=e.value.trim()||t.name),
 tfield:e=>tplEdit(t=>t.ex[e.dataset.i][e.dataset.k]=e.value),
 tadd:e=>{const x=e.value==='new'?createExo():e.value;if(x)tplEdit(t=>t.ex.push({x,sets:3,reps:'8-12'}));else render()},
 sadd:e=>{const x=e.value==='new'?createExo():e.value;if(x){S.draft.ex.push(entry(x,S.draft.tid));changed()}render()},
 xsel:e=>{V.x=e.value;render()},
 file:e=>{const f=e.files[0];if(f)f.text().then(t=>{merge(JSON.parse(t));changed();render();toast('Données importées')}).catch(()=>toast('Fichier non reconnu'))}
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b)actions[b.dataset.a](b.dataset)});
/* saisie enregistrée à chaque frappe, sans redessiner l'écran */
document.addEventListener('input',e=>{const t=e.target,c=t.dataset.c,d=S.draft;if(!d)return;
 if(c==='set'){const s=d.ex[t.dataset.i].sets[t.dataset.j];let v=num(t.value);if(v!==''&&t.dataset.k==='r')v=Math.round(v);if(v!==''&&t.dataset.k==='rpe')v=Math.min(v,10);s[t.dataset.k]=v}
 else if(c==='enote')d.ex[t.dataset.i].note=t.value;else if(c==='snote')d.note=t.value;else return;save()});
document.addEventListener('change',e=>{const h=changes[e.target.dataset.c];if(h)h(e.target)});
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
navigator.storage?.persist?.().catch(()=>{});
render();if(S.dirty)sync();
