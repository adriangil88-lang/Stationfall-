'use strict';
// ORÁCULO #2 (independiente) — modelo sombra de las acciones básicas, escrito SOLO desde el texto del Reference Manual
// (12.1 Step, 12.2 Pick Up, 12.3 Drop, 12.4 Give, 12.5 Throw, 12.6 Copy, 12.7 Delete, 12.8 Attack, 12.9 Rob, 12.10 Sabotage,
//  12.11 Revive, 12.12 Wait, 4.5.3 límite, 4.2.2, 5.3/5.4, 11.1, 11.2) y de los datos de cartas/tablero.
// NO importa turn.js/actions.js: solo lee el estado JSON y ejecuta el motor a través de selfplay (hooks).
// Qué compara que el oráculo #1 no hacía:
//   (a) el CONJUNTO COMPLETO de opciones que el motor ofrece frente al conjunto legal calculado por el modelo
//       (ofrecida-e-ilegal = fallo; legal-no-ofrecida = fallo salvo exención documentada: ver EXENCIONES);
//   (b) el ESTADO COMPLETO posterior de cada acción básica frente al estado esperado por el modelo (efectos colaterales).
// Uso: node oracle2.js [partidas] [semilla] [jugadores]   |   MUT=<nombre> (mutación del modelo para la autoprueba)
const fs=require('fs');const AI=require('./ai.js');const {playGame,mulberry}=require('./selfplay.js');
const B=require('../data/board.json');const CH=require('./chars.js').C;
const G=+process.argv[2]||60,SEED=+process.argv[3]||1,NP=+process.argv[4]||0,MUT=process.env.MUT||'';
const M=n=>new AI.Model(JSON.parse(fs.readFileSync(__dirname+'/../models/'+n+'.json')));
const models={easy:M('easy'),medium:M('medium'),hard:M('hard')};
const V={},COV={};let cg=0,cs=0;
const viol=(id,m)=>{const v=V[id]||(V[id]={n:0,ex:[]});v.n++;if(v.ex.length<3)v.ex.push(`g${cg}/s${cs}: ${m}`);};
const chk=(id,c,m)=>{COV[id]=(COV[id]||0)+1;if(!c)viol(id,typeof m==='function'?m():m);};
const clone=o=>JSON.parse(JSON.stringify(o));
// ---- vocabulario del reglamento ----
const has=(n,t)=>((CH[n]&&CH[n].types)||[]).includes(t);
const ab=(n,a)=>((CH[n]&&CH[n].ab)||[]).includes(a);
const gone=c=>!c||c.state==='annihilated'||c.state==='escaped'||c.mesosphere||c.escaped;       // 4.6.5.2, 4.6.6.2
const isActor=n=>has(n,'human')||has(n,'robot');                                                  // 4.2.2: Item/Data no actúan
const real=c=>c.items.filter(i=>!/^K:/.test(i));
const integral=i=>/!$/.test(i);                                                                    // 8.4
const limit=(S,n)=>((CH[n]&&CH[n].itemLimit)||3)-(S.chars[n].contaminated&&!has(n,'item')?1:0);  // 4.5.3, 8.5.1
const hasI=(c,re)=>c.items.some(i=>re.test(i));
const helmeted=(n,c)=>has(n,'human')&&hasI(c,/^Helmet/);                                          // 8.1.1
const nbrs=(S,a,kind)=>{const L=kind==='vent'?B.vents:B.corridors.concat(S.extraCorr||[]);const r=[];for(const [x,y] of L){if(x===a)r.push(y);else if(y===a)r.push(x);}return r;};
const locked=(S,a,b)=>{const x=S.sections[a],y=S.sections[b];return !!((x&&x.locked&&x.locked[b])||(y&&y.locked&&y.locked[a]));};   // 12.1.3
const coloc=(S,a,b)=>{const p=S.chars[a],q=S.chars[b];return a!==b&&!gone(p)&&!gone(q)&&!p.pieces&&!q.pieces&&p.at===q.at;};                                  // 5.2, 4.6.5.3
// Dossier Troubleshooter — Talk Them Through It: durante TU turno, si Troubleshooter está Live, tus Conspirators actúan como si tuvieran Jury Rig y Tunnel Rat
const ttti=(S,n)=>{const tb=S.chars.Troubleshooter;if(!tb||tb.pc==null||tb.state!=='live'||S.cur!==tb.pc||n==='Troubleshooter')return false;const c=S.chars[n];if(c.pc===tb.pc)return true;const mine=(c.infl&&c.infl[tb.pc])||0;if(!mine)return false;for(const q in c.infl)if(+q!==tb.pc&&c.infl[q]>mine)return false;return true;};
const keyOf=o=>JSON.stringify(Object.keys(o).sort().map(k=>[k,o[k]]));
// ---- modelo: conjunto legal por clase de acción (desde el texto) ----
function legalSet(S,n){
  const c=S.chars[n],out={step:[],pickup:[],drop:[],give:[],throw:[],attack:[],rob:[],revive:[],sabotage:[],copy:[],delete:[],robdata:[]};
  if(c.state!=='live'||gone(c)||!isActor(n)||c.pieces||!S.sections[c.at])return out;                // 11.1, 4.6.2; piezas: ver LIMITES
  const here=S.sections[c.at];
  // 12.1 Step
  const dragOK=!S.dragged;
  const dst=[];
  for(const t of nbrs(S,c.at,'corridor'))dst.push({to:t,via:'corridor',lk:locked(S,c.at,t)});
  if(ab(n,'tunnelRat')||ttti(S,n))for(const t of nbrs(S,c.at,'vent'))dst.push({to:t,via:'vent',lk:false});   // 5.4.2; 5.4.3 sin Lock
  for(const d of dst){
    if(d.lk&&!ab(n,'officer'))continue;                                                              // 12.1.3
    if(d.to==='Outer Space'||c.at==='Outer Space')continue;                                          // vía Airlock (13.13)
    out.step.push({to:d.to,via:d.via,drag:null,lk:d.lk});
    if(dragOK)for(const m of Object.keys(S.chars)){const q=S.chars[m];if(m!==n&&q.state==='down'&&coloc(S,n,m))out.step.push({to:d.to,via:d.via,drag:m,lk:d.lk});}   // 12.1.2
  }
  // 12.2 Pick Up
  const room=real(c).length<limit(S,n);
  for(const it of new Set(here.items||[])){if(/^K:/.test(it)||room)out.pickup.push({item:it,from:'section'});}   // 12.2.2, 12.2.3
  for(const m of Object.keys(S.chars)){const q=S.chars[m];if(coloc(S,n,m)&&q.state==='down'&&!q.pieces)for(const it of new Set(q.items)){if(integral(it))continue;if(/^K:/.test(it)||room)out.pickup.push({item:it,from:m});}}   // 12.2.4
  // 12.3 Drop / 12.4 Give / 12.5 Throw
  const myPrecious=it=>it==='Telepathic Rat'&&S.chars[it]&&S.chars[it].pc!=null&&S.cur!==S.chars[it].pc;   // Dossier Rat — My Precious: otros jugadores no pueden Throw, Airlock ni Drop al Rat
  for(const it of new Set(c.items)){if(integral(it))continue;
    if(!myPrecious(it))out.drop.push({item:it});
    for(const m of Object.keys(S.chars)){const q=S.chars[m];if(coloc(S,n,m)&&isActor(m)&&q.state!=='annihilated'&&real(q).length<limit(S,m))out.give.push({item:it,to:m});}   // 12.4.2
    if(!myPrecious(it))for(const t of nbrs(S,c.at,'corridor'))if(!locked(S,c.at,t)&&t!=='Outer Space')out.throw.push({item:it,to:t});          // 12.5
  }
  // 12.8 Attack / 12.9 Rob / 12.10 Sabotage
  const gun=hasI(c,/^Gun/),blud=hasI(c,/^Bludgeon/),badge=ab(n,'badge');                                        // Dossier Inspector: Badge = Rob como con Gun
  const revealed=c.pc!=null;                                                                                        // Dossier Security: Authorized Force (Reveal) pierde Peacekeeper
  const peace=ab(n,'peacekeeper')&&!revealed;
  const dark=sn=>S.power==='blackout'||!!(S.sections[sn]&&S.sections[sn].dark);
  for(const m of Object.keys(S.chars)){const q=S.chars[m];if(!coloc(S,n,m))continue;
    const live=q.state==='live';const armored=ab(m,'armored'),fast=ab(m,'fastTalk')&&!dark(c.at)&&has(n,'human');   // Dossier: Armored / Fast Talk
    const peaceOK=!peace||ab(m,'fugitive')||(q.pc!=null&&S.players[q.pc]&&S.players[q.pc].status!=='innocent'); // Dossier Security: Peacekeeper
    const bludOK=blud&&live&&(has(m,'robot')||(has(m,'human')&&!helmeted(m,q)));
    if(gun&&live&&isActor(m)&&peaceOK)out.attack.push({target:m,with:'Gun'});                                       // 12.8.2
    else if(bludOK&&!armored&&!fast&&peaceOK)out.attack.push({target:m,with:'Bludgeon'});                           // 12.8.1
    if(ab(n,'brutal')&&revealed&&blud&&live&&has(m,'human')&&helmeted(m,q)&&!armored&&!fast&&peaceOK)out.attack.push({target:m,with:'Bludgeon',brutal:true});   // Dossier Cyborg: Brutal
    const pride=ab(m,'pride');                                                                                       // Dossier: Pride = no puede ser Robado
    if(!pride){
      if((gun||badge)&&live)out.rob.push({target:m,with:'Gun'});                                         // 12.9.2 (+Badge)
      else if(bludOK&&!armored)out.rob.push({target:m,with:'Bludgeon'});}                                            // 12.9.1
    if(q.state==='down'&&hasI(c,/^Nanogel/)&&(has(m,'human')||has(m,'robot')))out.revive.push({target:m});             // 12.11.1
  }
  if((gun||blud)&&!here.damaged&&c.at!=='Outer Space'&&!peace)out.sabotage.push({});   // Dossier Security: no Sabotage                                         // 12.10, 5.1.7.2
  // 12.6 Copy / 12.7 Delete
  if(c.pc!=null&&!c.data.includes('NDA'))for(const d of c.data)out.delete.push({data:d});   // 12.7; Dossier Legal: con NDA no se puede Delete
  return out;
}
// ---- (a) comparación del conjunto de opciones ----
// EXENCIONES documentadas (el reglamento las admite por 11.2 / habilidades; el modelo no las calcula):
const EXEMPT_MISSING={
  step:'11.2 Self Preservation (Humano sin casco hacia un Peligro), 5.5.3 aforo de Pod, 4.6.5 hacia Outer Space',
  attack:'habilidades armored/peacekeeper/fast (Dossier) y 11.2',rob:'habilidades armored/peacekeeper/fast (Dossier)',
  sabotage:'Peacekeeper (Dossier) y 11.2',pickup:'Fletcher/Integral (Dossier), 11.2 Self Preservation (Items peligrosos)',
  give:'4.2.2 receptor Item/Data Integral; Fletcher',throw:'11.2 (Firebomb propia), Airlock 12.5.3',drop:'11.2 Firebomb',revive:'12.11.2 se revivirá Down otra vez',delete:'—'};
function setCompare(S,d,pre){
  const n=d.actor;if(!n||!S.chars[n]||(S.sub&&S.sub.kind!=='telepathy')||S.pending)return;
  const c=S.chars[n];if(c.pieces||c.at==='off')return;   // Stowaway fuera del tablero (Dossier): ver LIMITES
  let L;const rat=ab(n,'telepathy');
  if(rat){                                                                                                        // Dossier Telepathic Rat: SOLO Telepathy; anfitriones = Humanos Colocated sin casco y Live
    const hosts=Object.keys(S.chars).filter(m=>m!==n&&has(m,'human')&&S.chars[m].state==='live'&&!S.chars[m].pieces&&!helmeted(m,S.chars[m])&&coloc(S,n,m)&&S.chars[m].at!=='off');
    const off=d.options.filter(o=>o.kind==='ability'&&o.id==='telepathy').map(o=>o.target).sort();
    if(!S.sub&&(S.acts>0))chk('Dossier Rat: Telepathy ofrece exactamente los Humanos Colocated sin casco',JSON.stringify(off)===JSON.stringify(hosts.sort()),()=>`motor ${off} modelo ${hosts}`);
    chk('Dossier Rat: «May only perform Telepathy Actions» (sin Acciones propias)',!d.options.some(o=>['step','pickup','drop','give','throw','attack','rob','sabotage','revive','copy','delete','robdata','section'].includes(o.kind)),()=>'ofrece acciones propias');
    return;}
  L=legalSet(S,n);
  const offered={};
  for(const o of d.options){const k=o.kind;if(!(k in L))continue;(offered[k]=offered[k]||[]).push(o);}
  const norm={step:o=>keyOf({to:o.to,via:o.via,drag:o.drag||null}),pickup:o=>keyOf({item:o.item,from:o.from||'section'}),
    drop:o=>keyOf({item:o.item}),give:o=>keyOf({item:o.item,to:o.to}),throw:o=>keyOf({item:o.item,to:o.to}),
    attack:o=>keyOf({target:o.target,with:o.with,brutal:!!o.brutal}),rob:o=>keyOf({target:o.target,with:o.with}),revive:o=>keyOf({target:o.target}),
    sabotage:()=>keyOf({}),copy:o=>keyOf({data:o.data,to:o.to}),delete:o=>keyOf({data:o.data}),robdata:o=>keyOf({target:o.target,data:o.data})};
  for(const k of Object.keys(L)){
    if(k==='copy'||k==='robdata')continue;                                                                           // dependen de Jammers/Data; ver LIMITES
    const lm=new Set(L[k].map(norm[k]||(o=>keyOf(o))));const off=(offered[k]||[]).filter(o=>!(k==='step'&&(o.to==='Outer Space'||c.at==='Outer Space'))&&!(S.chars[o.target]&&S.chars[o.target].pieces)&&!(S.chars[o.to]&&S.chars[o.to].pieces)&&!(o.drag&&S.chars[o.drag]&&S.chars[o.drag].pieces)).map(norm[k]);
    const offSet=new Set(off);
    for(const x of offSet)chk(`12.x ILEGAL ofrecida: ${k}`,lm.has(x),()=>`${n}@${c.at} ofrece ${x}`);
    for(const x of lm)chk(`12.x LEGAL no ofrecida: ${k}`,offSet.has(x)||EXEMPT_ACCEPT(S,n,k,x,!!S.selfPresOff),()=>`${n}@${c.at} falta ${x} (${EXEMPT_MISSING[k]})`);
  }
}
// una opción legal puede faltar si la regla 11.2 / una habilidad documentada la retira
function EXEMPT_ACCEPT(S,n,k,x,rat){
  const c=S.chars[n],o=JSON.parse(x).reduce((a,[kk,v])=>(a[kk]=v,a),{});
  if(k==='step'){const t=S.sections[o.to];if(!t)return true;
    if(!rat&&t.hazard&&has(n,'human')&&!helmeted(n,c)&&!ab(n,'adrenaline'))return true;                                  // 11.2: 100 % Down
    if(t.pod){const occ=Object.values(S.chars).filter(q=>q.at===o.to&&q.state!=='annihilated'&&(has(q.name,'human')||has(q.name,'robot'))).length;if(occ>=(t.cap||3))return true;}   // 5.5.3
    if(o.drag&&S.chars[o.drag].mesosphere)return true;return false;}
  if(k==='attack'||k==='rob'){return false;}
  if(k==='sabotage')return (c.at==='Reactor'&&!!S.reactorToken);
  if(k==='pickup'&&o.item&&/^Fletcher|^Firebomb/.test(o.item))return true;
  if(k==='give'||k==='throw'||k==='drop')return /Firebomb|Fletcher/.test(o.item||'');
  if(k==='revive'){const q=S.chars[o.target];const t=S.sections[q.at];return !!(t&&t.hazard&&has(o.target,'human')&&!helmeted(o.target,q));}
  return false;
}
// ---- (c) Section / Console Actions (11.5, 11.6, 13.x, 14.x): conjunto legal según el reglamento ----
// Datos compartidos (declarados en LIMITES): qué Sección ofrece qué acción sale del tablero (imagen) → B.sections[..].act / .console
const POWERS=Object.keys(B.sections).filter(k=>B.sections[k].power);
const officer=(S,n)=>ab(n,'officer')||S.chars[n].data.includes('Digital Assistant')||(S.grantOfficer||[]).includes(n);   // 4.4 Officer; Dossier DA: «Characters Possessing DA have Officer for Section actions»
const blackout=S=>S.power==='blackout';
const podOcc=(S,pod)=>Object.values(S.chars).filter(q=>q.at===pod&&q.state!=='annihilated'&&q.state!=='escaped'&&!q.mesosphere&&!q.pieces).concat(Object.values(S.chars).filter(q=>q.pieces&&q.pieces.some(p=>p.at===pod&&p.state!=='annihilated')));   // 5.5.2
function secLegal(S,n){
  const c=S.chars[n],L=new Set();const add=(o)=>L.add(keyOf(o));
  if(c.state!=='live'||gone(c)||c.pieces||!S.sections[c.at])return L;
  const sec=S.sections[c.at],bd=B.sections[c.at]||{},und=!sec.damaged,bo=blackout(S);
  const human=has(n,'human'),robot=has(n,'robot');
  const canData=human||robot;                                                                                       // 4.2.2
  if(und&&!bo){
    const acts=bd.act||[];
    for(const a of acts){const base=a.replace(/\(.*\)/,''),req=(a.match(/\((.*)\)/)||[])[1];
      if(req==='Officer'&&!officer(S,n))continue;if(req==='PC only'&&c.pc==null)continue;                           // 13.3.2/13.8.3/13.12.2/13.10.2
      switch(base){
        case 'AbandonShip':if(!S.abandon)add({act:'AbandonShip'});break;                                              // 13.1
        case 'ReleaseProjectX':if(!(S.projx&&S.projx.released))add({act:'ReleaseProjectX'});break;                   // 13.3
        case 'SelfDestruct':add({act:'SelfDestruct'});break;                                                          // 13.12
        case 'BridgeLaunch':if(S.abandon)add({act:'BridgeLaunch'});break;                                             // 13.8.1
        case 'Transmit':for(const dt of c.data)for(const off of ['authorities','news'])if(!(S.annihilatedOffsites||[]).includes(off))add({act:'Transmit',data:dt,offsite:off});break;   // 13.2 (Dossier Legal: NDA prohíbe Copy/Delete/Deliver/Robbed, NO Transmit; 9.2 solo limita a Personajes)
        case 'Decontaminate':for(const o of Object.values(S.chars))if(o.at===c.at&&o.contaminated&&!gone(o)&&!o.pieces)add({act:'Decontaminate',target:o.name});break;   // 13.4
        case 'EjectAntimatter':if((sec.items||[]).includes('Antimatter'))add({act:'EjectAntimatter'});break;          // 13.5
        case 'Meditate':add({act:'Meditate'});break;                                                                  // 13.10
        case 'Repair':for(const o of Object.values(S.chars))if(o.at===c.at&&o.state==='down'&&has(o.name,'robot')&&!gone(o)&&!o.pieces)add({act:'Repair',target:o.name});break;   // 13.11
        case 'Cameras':if(!S.cameras&&S.power==='normal')add({act:'Cameras',to:true});if(S.cameras)add({act:'Cameras',to:false});break;   // 13.14 + 7.2.1.1
        case 'ManufactureEvidence':if(canData&&!c.data.includes('Evidence'))add({act:'Manufacture',data:'Evidence'});break;   // 13.9, 9.2
        case 'ManufactureXSecret':if(canData&&!c.data.includes('XSecret'))add({act:'Manufacture',data:'XSecret'});break;
        case 'ManufactureNanogel':if(real(c).length<limit(S,n))add({act:'Manufacture',item:'Nanogel2'});break;       // 13.9.2
        case 'ManufactureFirebomb':if(real(c).length<limit(S,n))add({act:'Manufacture',item:'Firebomb'});break;
        case 'ManufactureHelmetBludgeon':if(real(c).length<limit(S,n)){add({act:'Manufacture',item:'Helmet'});add({act:'Manufacture',item:'Bludgeon'});}break;
        case 'ManufactureGun':if(real(c).length<limit(S,n))add({act:'Manufacture',item:'Gun'});break;
      }}
    for(const pod of Object.keys(S.sections))if(S.sections[pod].pod&&nbrs(S,c.at,'corridor').includes(pod)&&podReady(S,pod))add({act:'SectionLaunch',pod});   // 13.7
  }
  if(bd.console&&und){                                                                                               // 11.6, 14.x: 7.2.2.1 desactiva solo Acciones de Sección; las de Consola siguen en Blackout (DUDA d1)
      for(const sn of Object.keys(S.sections))if(S.sections[sn].hazard&&sn!=='Outer Space')add({act:'HazardSuppression',section:sn});   // 14.1
      if(S.jammers||S.power==='normal')add({act:'Jammers',to:!S.jammers});                                            // 14.2 + 7.2.1.1
    }
  if(S.sections[c.at].pod&&podReady(S,c.at))add({act:'TimedLaunch',pod:c.at});                                        // 13.6 (también en Blackout)
  return L;
}
// Pod «met its launch requirement» (5.5.4, 7.1.1): Ocupado + (Abandon Ship o un ocupante con Digital Assistant); requisitos propios de cada Pod (Medevac, Legal, Inspector…) salen del motor (LIMITE l5)
function podReady(S,pod){const s=S.sections[pod];if(s.launched||s.annihilated)return false;const occ=podOcc(S,pod);if(!occ.length)return false;
  if(s.variant)return require('./sectionactions.js').podMet(S,pod);
  return !!S.abandon||occ.some(q=>q.data&&q.data.includes('Digital Assistant'));}
function secCompare(S,d){
  const n=d.actor;if(!n||!S.chars[n]||S.pending||(S.sub&&S.sub.kind!=='telepathy'))return;const c=S.chars[n];
  if(c.pieces||c.at==='off'||ab(n,'telepathy')||ab(n,'ai')||ab(n,'hacker'))return;          // Rat/AI/Hacker: ver LIMITES
  const L=secLegal(S,n);
  const MODELED=new Set(['AbandonShip','ReleaseProjectX','SelfDestruct','BridgeLaunch','Transmit','Decontaminate','EjectAntimatter','Meditate','Repair','Cameras','Manufacture','HazardSuppression','Jammers','SectionLaunch','TimedLaunch']);
  const off=new Set();
  for(const o of d.options){if(o.kind!=='section'||!MODELED.has(o.act))continue;if(o.act==='Manufacture'&&o.data==='Digital Assistant')continue;
    const k={act:o.act};for(const f of ['data','offsite','target','item','to','section','pod'])if(o[f]!==undefined)k[f]=o[f];if(o.act==='Cameras'||o.act==='Jammers')delete k.offsite;off.add(keyOf(k));}
  const modelKinds=new Set([...L].map(x=>JSON.parse(x).find(p=>p[0]==='act')[1]));
  for(const x of off)chk('13.x/14.x ILEGAL ofrecida: Section/Console Action',L.has(x),()=>`${n}@${c.at} ofrece ${x}`);
  for(const x of L)chk('13.x/14.x LEGAL no ofrecida: Section/Console Action',off.has(x),()=>`${n}@${c.at} falta ${x}`);
}
// ---- (b) estado esperado tras una acción básica ----
function shadow(pre,d,ch){
  const n=d.actor;if(!n||!pre.chars[n])return null;
  const E=clone({chars:pre.chars,sections:pre.sections});const a=E.chars[n];const sec=E.sections[a.at];
  const rm=(arr,i)=>{const k=arr.indexOf(i);if(k>=0)arr.splice(k,1);};
  switch(ch.kind){
    case 'step':a.at=ch.to;if(ch.drag)E.chars[ch.drag].at=ch.to;
      if(ch.removeLock||(ch.locked&&ab(n,'officer'))){const f=pre.sections[pre.chars[n].at],t=E.sections[ch.to];if(f.locked&&f.locked[ch.to])delete E.sections[pre.chars[n].at].locked[ch.to];if(t.locked&&t.locked[pre.chars[n].at])delete t.locked[pre.chars[n].at];}   // 12.1.3
      for(const it of pre.chars[n].items)if(E.chars[it]&&E.chars[it].at!==undefined)E.chars[it].at=ch.to;   // Item-Character poseído (Rat) viaja con su portador
      return {E,inv:[n].concat(ch.drag?[ch.drag]:[]).concat(pre.chars[n].items.filter(i=>E.chars[i])),secs:[pre.chars[n].at,ch.to]};
    case 'pickup':{const it=ch.item;if(/^K:/.test(it))return null;
      if(ch.from&&ch.from!=='section'){rm(E.chars[ch.from].items,it);}else rm(sec.items,it);a.items.push(it);return {E,inv:[n].concat(ch.from&&ch.from!=='section'?[ch.from]:[]),secs:[a.at]};}
    case 'drop':if(/Firebomb/.test(ch.item))return null;rm(a.items,ch.item);sec.items.push(ch.item);return {E,inv:[n],secs:[a.at]};
    case 'give':if(!E.chars[ch.to])return null;rm(a.items,ch.item);E.chars[ch.to].items.push(ch.item);return {E,inv:[n,ch.to],secs:[]};
    case 'throw':if(/Firebomb/.test(ch.item)||ch.airlock)return null;rm(a.items,ch.item);E.sections[ch.to].items.push(ch.item);if(E.chars[ch.item])E.chars[ch.item].at=ch.to;return {E,inv:[n].concat(E.chars[ch.item]?[ch.item]:[]),secs:[ch.to]};   // un Item-Character (Rat) lanzado cambia de Sección
    case 'delete':rm(a.data,ch.data);return {E,inv:[n],secs:[]};
    case 'wait':return {E,inv:[],secs:[]};
  }
  return null;
}
const sortI=a=>a.slice().sort();
function postCompare(pre,S,d,ch){
  const r=shadow(pre,d,ch);if(!r||S.sub||S.pending)return;const E=r.E;const k=ch.kind;
  const explainedDown=(nm)=>{const c=S.chars[nm],q=pre.chars[nm];return c&&q&&c.state!==q.state&&S.sections[c.at]&&(S.sections[c.at].hazard||c.state==='annihilated')};
  for(const nm of r.inv){const e=E.chars[nm],c=S.chars[nm];if(!c||c.pieces)continue;
    if(explainedDown(nm)||c.state==='annihilated')continue;                                                            // 6.1 / 6.3: efectos de Peligro
    chk(`12.x estado: ${k} deja la posición esperada`,k==='step'&&e.at!==c.at?false:true,()=>`${nm} ${e.at}→${c.at}`);
    if(k!=='step')chk(`12.x estado: ${k} deja los Items esperados`,JSON.stringify(sortI(e.items))===JSON.stringify(sortI(c.items)),()=>`${nm} esperado ${e.items} motor ${c.items}`);
    chk(`12.x estado: ${k} no cambia Data ajena`,JSON.stringify(sortI(e.data))===JSON.stringify(sortI(c.data)),()=>`${nm} ${e.data} vs ${c.data}`);}
  if(k==='step'){const nm=r.inv[0];const c=S.chars[nm];if(c&&c.state==='live'&&!explainedDown(nm))chk('12.1.1 Step: destino exacto',c.at===ch.to,()=>`${nm} ${c.at}≠${ch.to}`);
    if(ch.drag){const q=S.chars[ch.drag];if(q.state==='down')chk('12.1.2 Drag: el arrastrado llega con él',q.at===ch.to,()=>`${ch.drag} ${q.at}≠${ch.to}`);}}
  // ningún otro Personaje cambia de sitio, Items o Data por una acción básica (colaterales)
  for(const nm of Object.keys(pre.chars)){if(r.inv.includes(nm))continue;const q=pre.chars[nm],c=S.chars[nm];if(!c||c.pieces)continue;
    if(c.state==='annihilated'&&q.state!=='annihilated')continue;
    if(S.sections[c.at]&&q.state!==c.state)continue;
    chk(`12.x colateral: ${k} no mueve a otros Personajes`,q.at===c.at||k==='step'&&false,()=>`${nm} ${q.at}→${c.at}`);
    chk(`12.x colateral: ${k} no altera Items ajenos`,JSON.stringify(sortI(q.items))===JSON.stringify(sortI(c.items)),()=>`${nm} ${q.items}→${c.items}`);}
  for(const sn of Object.keys(pre.sections)){if(r.secs.includes(sn))continue;
    chk(`12.x colateral: ${k} no altera Items de otras Secciones`,JSON.stringify(sortI(pre.sections[sn].items||[]))===JSON.stringify(sortI(S.sections[sn].items||[])),()=>`${sn}`);}
  for(const sn of r.secs){if(k==='step')continue;const e=E.sections[sn],s=S.sections[sn];
    if(s.hazard&&/fire/.test(s.hazard))continue;
    chk(`12.x estado: ${k} deja los Items de la Sección esperados`,JSON.stringify(sortI(e.items||[]))===JSON.stringify(sortI(s.items||[])),()=>`${sn} esperado ${e.items} motor ${s.items}`);}
}
// ---- bucle ----
const t0=Date.now();let total=0;
for(let g=0;g<G;g++){
  cg=g;cs=0;const players=NP||(2+(g+SEED)%7);const rnd=mulberry(SEED*7000+g+17);const lv=['easy','medium','hard'][g%3];
  const hooks={onStep(S,d,ch,phase,p){
    if(phase==='pre'){cs++;if(d.type==='act'||d.type==='revealact')try{setCompare(S,d);secCompare(S,d);}catch(e){viol('ORACLE2-CRASH',e.stack.split('\n').slice(0,2).join(' '));}
      return {s:clone({chars:S.chars,sections:S.sections}),d:{actor:d.actor,type:d.type},ch:clone(ch)};}
    if((p.d.type==='act'||p.d.type==='revealact')&&p.d.actor)try{postCompare(p.s,S,p.d,p.ch);}catch(e){viol('ORACLE2-CRASH',e.stack.split('\n').slice(0,2).join(' '));}
  }};
  try{playGame({players,seed:SEED*6007+g},[models[lv]],[lv],rnd,false,12000,hooks);total++;}catch(e){viol('ENGINE-CRASH',`g${g}: ${e.message}`);}
}
console.log(`ORÁCULO #2: ${total}/${G} partidas, ${cs} pasos (última), ${((Date.now()-t0)/1000).toFixed(1)}s`);
for(const id of Object.keys(COV).sort())console.log('  '+id.padEnd(70)+String(COV[id]).padStart(8)+(V[id]?`   ✗ ${V[id].n}`:''));

// ---- LÍMITES y DUDAS declarados DENTRO del oráculo (no solo en una nota) ----
const LIMITES=[
 ['l-ia','IA (autoaprendizaje): las decisiones opcionales salen de una política softmax entrenada (no de reglas fijas). Medido (audit/ia_autoaprendizaje.js, engine/eval_actividad.js): en nivel fácil el 100% de acciones (mover, sobornar, recoger…) varía con la semilla; en nivel medio las acciones reales varían pero renegociar/saltar siguen casi fijos (0-13%); el nivel difícil conserva la política pasiva porque en este sistema de puntos actuar contra rivales pasivos no rinde (el jugador voraz y los modelos activos puntúan igual o peor que pasar). Atacar/forzar al rival/sacrificar/defender objetivos: no se ha demostrado aprendizaje con propósito (los modelos entrenados con currículo actúan pero pierden contra el pasivo). Liga de autojuego (engine/league.js: coevolución con versiones anteriores, bonus de entropía, mejora por búsqueda; 36 rondas ≈ 5000 partidas) implementada y ejecutada: NO superó al modelo medio actual (a las 5000 partidas, 300 de control contra 3 difíciles: 16,7% frente a 18,0% de victorias y 1,0 frente a 1,1 acciones/partida; sin mejora), por lo que no se adoptó; haría falta mucho más cómputo (decenas de miles de partidas) y no está demostrado que mejore. Orden de fuerza verificado: fácil 9% < medio 23% < difícil 37% de victorias.'],
 ['l1','board.json (adyacencias de pasillos/ventilaciones/esclusas, Secciones con Consola y listas de acciones) se transcribió a mano de la imagen del tablero; este oráculo la comparte con el motor. Lista "uncertain" en data/board.json.'],
 ['l2','Imágenes no verificables frente a texto: gráfico de nº de Personajes por jugadores (2.1.1), posición de fichas de Personaje (2.2.5) y otras fichas (2.2.6) en el tablero/fichas, valores de la pista de Minutos (2.3.1), composición de la ficha de Reentry (15.8.3), gravedad por Sección (5.1.2, datos de tablero) y ranuras de estrellas de Medical. Son los 3 HUECOS que quedan en el índice (2.1.1, 2.2.5, 2.2.6).'],
 ['l3','Datos de personajes (chars.js: tipos, habilidades, límite de Influencia) NO verificados por un tercero; solo las 24 agendas se compararon a mano con el Dossier (/tmp/cmp.py).'],
 ['l4','No modelados en este oráculo: Copy y Robdata (dependen de Jammers/Data), Telepatía→Control remoto encadenado (el motor filtra RemoteControl en Telepatía), personajes con piezas (Drones, Clones), Polizón fuera del tablero, pasos Exterior/Esclusa en la comparación de estado.'],
 ['l5','Requisitos propios de cada Pod (Medevac, Legal, Inspector) se delegan a sectionactions.podMet (no independientes).'],
 ['l6','Las habilidades por personaje del Dossier no se modelan una a una; solo las que afectan a las opciones básicas (Fast Talk, Pride, Badge, Peacekeeper, Armored, Brutal, NDA, Tunnel Rat, TTTI, My Precious). Resto: oráculo #1 y tests por habilidad.'],
 ['l7','Peligros 6.x, energía 7.x, objetos 8.x, datos 9.x, sospecha 10.x y puntuación 16.x se vigilan solo con oracle.js (#1) y pruebas; este oráculo no recalcula puntuación.'],
 ['l8','Información oculta, modo online y variantes de 2 jugadores/equipos no verificadas.'],
 ['l9','No se probó en un iPhone/iPad real; la prueba visual headless no mide gestos táctiles, rendimiento 3D ni memoria.'],
 ['l10','El reglamento de la EXPANSIÓN nunca se proporcionó: no hay reglas de expansión implementadas ni verificadas.'],
 ['l11','El usuario NO aportó registros de partidas reales (mesa o Tabletop Simulator): nada se contrastó con partidas humanas.'],
 ['l13',(()=>{try{const I=require('../audit/indice_reglas.json'),n=I.filter(s=>s.estado!=='no_normativa'),h=n.filter(s=>s.estado==='hueco'),ids=[...new Set(h.map(s=>s.id.split('.')[0]))].sort((x,y)=>x-y);return `Índice frase a frase (audit/audit_indice_reglas.js): ${h.length} de ${n.length} frases normativas del Reference Manual SIN ancla en ningún oráculo ni prueba; capítulos con huecos: ${ids.join(', ')} (preparación 1–2, variantes 2 jugadores/equipos 17, Stationfall 18, reglas generales de personajes 3–4…). NO verificadas.`;}catch(e){return 'índice frase a frase no disponible';}})()],
 ['l14','Prueba visual (audit/visual_movil.py, Chrome headless 390x844 y 844x390, 400 acciones cada una, sin render 3D): 0 ventanas fuera de pantalla, sin scroll horizontal y 0 errores de consola. NO medido: dispositivo real, gestos táctiles, rendimiento/memoria 3D, render con WebGL real. Las ventanas modales de Stationfall NO son arrastrables (esa norma se pidió para Warhammer: The Old World); tienen modo "peek" para ver el tablero.'],
 ['l12','Mutación: 14 mutantes del motor probados; sobreviven por equivalencia 11.2 Autopreservación exenta en el oráculo, hasGun/Item-Character (duda d4) y revive 12.11.2 (cubierto solo por test_revive.js).'],
];
const DUDAS=[
 ['d1','¿El Blackout desactiva también las Acciones de Consola (Hazard Suppression, Jammers) o solo las de Sección? El motor, por la letra de 7.2.2.1 (solo nombra Acciones de Sección), las deja disponibles.','test_sec2.js','¿"Section Actions … disabled" en Blackout (7.2) incluye las de Consola de 11.6?'],
 ['d2','¿Hace falta el consentimiento del anfitrión al usar Telepatía de la Rata? El motor no lo pide. Texto literal (Dossier, Rat): «Perform an Action with a Colocated Unhelmeted Human, ignoring Self-Preservation»; no menciona consentimiento, coherente con el motor.','test_telepathy.js','¿El anfitrión del Telepathic Rat puede vetar la acción?'],
 ['d3','¿Los Sobornos grises solo se usan cuando Billionaire es el Conspirador Activado? El motor lo exige. Texto literal (Dossier, Billionaire/Rich): «When Activated, you may use a grey Bribe instead of your own»; coherente con el motor. Su consejo «when you Reveal you can use your grey Bribes» es un Tip, no regla.','test_grey.js','¿Se puede usar un Soborno gris estando Activado otro Conspirador del mismo jugador?'],
 ['d4','¿Se puede atacar con Gun/Bludgeon a un Personaje-Objeto (Rata)? El motor lo excluye y ofrece Rob.','test_ratitem.js','¿Un Gun puede Annihilate a la Rata llevada como Objeto?'],
 ['d5','¿Enigma (Stranger) restaura la puntuación de Bonus Character? Se asume que sí. Texto literal (Dossier, Stranger/Enigma): «retain them as Bonus Characters»; el motor lo interpreta como que siguen puntuando; el libro no dice expresamente que puntúen.','test_powers.js','¿Un Stranger revelado como Enigma puntúa como Bonus Character?'],
 ['d6','¿Fine Print ("Activate NPCs Possessing NDA") cubre todo NPC Humano o Robot con NDA? Se asume que sí. Texto literal (Dossier, Legal): «You may Activate NPCs Possessing NDA»; sin distinción de Humano/Robot; solo Vivos pueden Activarse (4.3.1).','test_powers.js','¿Incluye Robots y Humanos Down?'],
 ['d7','Talk Them Through It: definición de Conspiradores según 4.3.1. Texto literal (Dossier, Troubleshooter): ya tiene Jury Rig y Tunnel Rat propios, así que que cuente o no como su propio Conspirador no cambia ningún resultado.','test_powers.js','¿Cuenta el Troubleshooter como su propio Conspirador?'],
];
{ // Cada duda debe tener su prueba y pasar
  const cp=require('child_process');let okd=0;
  for(const d of DUDAS){const r=cp.spawnSync('node',[d[2]],{cwd:__dirname});chk('DUDA '+d[0]+' con prueba que pasa ('+d[2]+')',r.status===0,()=>d[2]+' falla');if(r.status===0)okd++;}
  console.log(`DUDAS (${okd}/${DUDAS.length} con prueba que pasa) — preguntas para una persona:`);for(const d of DUDAS)console.log(`  ${d[0]}: ${d[1]}\n      PREGUNTA: ${d[3]}`);
  console.log(`LÍMITES (${LIMITES.length}) declarados dentro del oráculo:`);for(const l of LIMITES)console.log(`  ${l[0]}: ${l[1]}`);
}
const vs=Object.keys(V);console.log(vs.length?`VIOLACIONES (${vs.length}):`:'SIN VIOLACIONES');
for(const id of vs){console.log(` ✗ ${id}: ${V[id].n}`);for(const e of V[id].ex)console.log('     '+e);}
process.exitCode=vs.length?1:0;
