'use strict';
// Regresión nacida de la mutación (audit/mutacion.sh): 13.6/13.7 Pods, 14.2 Jammers, 14.1 Hazard Suppression, 12.x Give con capacidad
const {newGame}=require('./state.js');const T=require('./turn.js');const C=require('./chars.js').C;
let bad=0;const t=require('./anclas.js')(__filename,()=>{bad++;});
const S=newGame({players:4,seed:3,chars:27});S.start=0;T.begin(S);
const hs=Object.keys(S.chars).filter(n=>C[n].types.includes('human')&&!S.chars[n].pieces&&!['Daredevil','Stowaway'].includes(n));
const [a,b]=hs;const A=S.chars[a];const B=S.chars[b];
for(const x of Object.values(S.chars)){if(x!==A&&x!==B&&x.at!=='off')x.at='Bridge';}
const acts=()=>T.getDecision(S).options.filter(o=>o.kind==='section'||o.kind==='act');
const set=(at)=>{A.at=at;A.state='live';A.items=[];A.data=[];B.at='Bridge';B.state='live';S.phase='act';S.active=a;S.acts=3;S.sub=null;S.stack=[];S.freeUsed=true;A.pc=0;S.cur=0;};
const sa=()=>T.getDecision(S).options.filter(o=>o.kind==='section');
// Jammers: solo con energía normal para encender (7.2.1.1)
set('Security Station');
for(const sn of Object.keys(S.sections))S.sections[sn].hazard=null;
S.jammers=false;S.power='normal';
t(sa().some(o=>o.act==='Jammers'),'Jammers ON con energía normal en la Consola');
const PW=require('./systems.js').POWER;S.sections[PW[0]].damaged=true;S.power='backup';t(!sa().some(o=>o.act==='Jammers'),'Jammers ON NO con energía de reserva');
S.jammers=true;t(sa().some(o=>o.act==='Jammers'&&o.to===false),'Jammers OFF siempre posible');
S.jammers=false;S.sections[PW[0]].damaged=false;S.power='normal';
// Hazard Suppression: nunca en Outer Space (14.1)
S.sections['Outer Space'].hazard='vacuum';S.sections['Bio Lab'].hazard='fire';
t(!sa().some(o=>o.act==='HazardSuppression'&&o.section==='Outer Space'),'14.1 Outer Space no se suprime');
t(sa().some(o=>o.act==='HazardSuppression'&&o.section==='Bio Lab'),'14.1 Bio Lab sí');
S.sections['Outer Space'].hazard=null;S.sections['Bio Lab'].hazard=null;
// DUDA d1: 7.2.2.1 desactiva solo Acciones de Sección; las de Consola siguen disponibles (lectura literal) — ver oracle2.js DUDAS
for(const p of PW.slice(0,2))S.sections[p].damaged=true;S.power='blackout';
S.sections['Bio Lab'].hazard='fire';S.jammers=true;
t(sa().some(o=>o.act==='HazardSuppression'&&o.section==='Bio Lab')&&sa().some(o=>o.act==='Jammers'&&o.to===false),'d1: en Blackout siguen disponibles las Acciones de Consola (7.2.2.1 solo nombra las de Sección)');
S.jammers=false;t(!sa().some(o=>o.act==='Jammers'),'7.2.1.1 en Blackout los Inhibidores no se pueden encender');S.sections['Bio Lab'].hazard=null;
for(const p of PW)S.sections[p].damaged=false;S.power='normal';
// Pods: Sección adyacente al Pod + Pod ocupado + Abandon Ship (5.5.4, 13.7)
const AJ=require('./core.js').adjacencyFor(S);
const pod=Object.keys(S.sections).find(p=>S.sections[p].pod&&!S.sections[p].variant);
const nb=pod&&Object.keys(AJ.corr).find(k=>!S.sections[k].pod&&(AJ.corr[k]||[]).includes(pod));
if(pod&&nb){
  const occ=Object.values(S.chars).find(x=>x!==A&&x!==B&&x.at==='Bridge'&&C[x.name].types.includes('human'));
  set(nb);S.abandon=false;
  const sl=()=>sa().some(o=>o.act==='SectionLaunch'&&o.pod===pod);
  occ.at=pod;t(!sl(),'13.7 sin Abandon Ship no se lanza el Pod');
  S.abandon=true;t(sl(),'13.7 con Abandon Ship y ocupante sí');
  occ.at='Bridge';t(!sl(),'13.7 Pod vacío no se lanza');
}else{bad++;console.log('FALLO no se halló Pod con vecino:',pod,nb);}
console.log(bad?'test_sec2: '+bad+' fallos':'test_sec2 OK');process.exitCode=bad?1:0;
