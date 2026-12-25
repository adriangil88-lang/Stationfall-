'use strict';
// Pruebas dirigidas por frase del Reference Manual (huecos del índice audit/indice_reglas.json). Cada bloque cita su cláusula: 13.1, 13.3 …
const {newGame}=require('./state.js');const T=require('./turn.js');const C=require('./chars.js').C;const SA=require('./sectionactions.js');
let bad=0;const t=require('./anclas.js')(__filename,()=>{bad++;});
function fresh(seed){const S=newGame({players:4,seed:seed||3,chars:27});S.start=0;T.begin(S);
  const hs=Object.keys(S.chars).filter(n=>C[n].types.includes('human')&&!S.chars[n].pieces&&!['Daredevil','Stowaway'].includes(n));
  for(const x of Object.values(S.chars)){if(x.at!=='off')x.at='Aft Hub';}
  for(const sn of Object.keys(S.sections))S.sections[sn].hazard=null;
  return {S,hs};}
function put(S,n,at){const c=S.chars[n];c.at=at;c.state='live';c.items=[];c.data=[];c.pc=0;S.phase='act';S.active=n;S.acts=3;S.sub=null;S.stack=[];S.freeUsed=true;S.cur=0;return c;}
const opts=(S,act)=>T.getDecision(S).options.filter(o=>o.kind==='section'&&(!act||o.act===act));
const OFF=(S,n)=>{S.chars[n].grantOfficer=true;S.grantOfficer=(S.grantOfficer||[]).concat([n]);};
{ // 13.1 / 13.3 / 13.8 / 13.12: Oficial en el Puente
  const {S,hs}=fresh();const [a,b]=hs;
  put(S,a,'Bridge');const nonOff=!opts(S,'AbandonShip').length;
  const hasOfficer=Object.keys(S.chars).find(n=>require('./abilities.js').has(S,n,'officer')&&C[n].types.includes('human')&&!S.chars[n].pieces);
  t(hasOfficer,'existe algún Oficial en la partida');
  if(!nonOff)console.log('(nota) el personaje elegido ya era Oficial');
  const o=hasOfficer;put(S,o,'Bridge');
  t(opts(S,'AbandonShip').length===1&&opts(S,'ReleaseProjectX').length===1&&opts(S,'SelfDestruct').length===1,'13.1/13.3.2/13.12.2 Oficial en Bridge ofrece AbandonShip, ReleaseProjectX y SelfDestruct');
  t(!opts(S,'BridgeLaunch').length,'13.8.1 BridgeLaunch exige Abandon Ship previo');
  const S2=JSON.parse(JSON.stringify(S));
  T.apply(S,opts(S,'ReleaseProjectX')[0]);
  t(S.abandon===true&&S.projx.released===true,'13.3.1 Release Project X dispara Abandon Ship y libera Project X');
  t(S.projxEverReleased===true,'7.6.1 Project X liberado');
  t(opts(S,'BridgeLaunch').length===1,'13.8.1 con Abandon Ship ya se ofrece BridgeLaunch');
  T.apply(S2,opts(S2,'SelfDestruct')[0]);
  t(S2.antimatter.armed===true&&S2.abandon===true,'13.12.1 Self-Destruct arma Antimatter y dispara Abandon Ship');
  t(S2.markers.some(m=>m.type==='antimatter'&&m.minute===S2.minute-4),'7.3.1 marcador a 4 Minutos en el futuro');
  // 13.8.3 solo en Bridge
  put(S,o,'Aft Hub');t(!opts(S,'BridgeLaunch').length,'13.8.3 BridgeLaunch solo en Bridge');
  // 13.3.2 también en Cryo Lab, solo con Officer
  const S3=fresh().S;const o3=Object.keys(S3.chars).find(n=>require('./abilities.js').has(S3,n,'officer')&&C[n].types.includes('human')&&!S3.chars[n].pieces);
  put(S3,o3,'Cryo Lab');t(opts(S3,'ReleaseProjectX').length===1,'13.3.2 Release Project X en Cryo Lab');
  const nonO=Object.keys(S3.chars).find(n=>!require('./abilities.js').has(S3,n,'officer')&&C[n].types.includes('human')&&!S3.chars[n].pieces&&n!=='Digital Assistant');
  put(S3,nonO,'Cryo Lab');t(!opts(S3,'ReleaseProjectX').length,'13.3.2 sin Officer no se libera');
}
{ // 13.4 Decontaminate / 13.11 Repair / 13.10 Meditate / 13.14 Cameras / 13.9 Manufacture
  const {S,hs}=fresh();const [a,b]=hs;
  put(S,a,'Tanks');S.chars[b].at='Tanks';S.chars[b].contaminated=true;
  const d=opts(S,'Decontaminate').find(o=>o.target===b);t(!!d,'13.4.2 cualquiera en Tanks puede descontaminar');
  T.apply(S,d);t(!S.chars[b].contaminated,'13.4.1 se quita la Contaminación');
  const rob=Object.keys(S.chars).find(n=>C[n].types.includes('robot')&&!S.chars[n].pieces&&n!=='Digital Assistant'&&n!==a&&n!==b);
  if(rob){put(S,a,'Machine Shop');S.chars[rob].at='Machine Shop';S.chars[rob].state='down';
    const r=opts(S,'Repair').find(o=>o.target===rob);t(!!r,'13.11 Repair sobre Robot Down Colocated');if(r){T.apply(S,r);t(S.chars[rob].state==='live','13.11 el Robot vuelve a Live');}}
  put(S,a,'Therapy Garden');t(opts(S,'Meditate').length===1,'13.10.2 un PC puede Meditar en Therapy Garden');
  S.players[0].cubes=0;S.betrayal={0:3};T.apply(S,opts(S,'Meditate')[0]);t(S.players[0].cubes===3&&S.betrayal[0]===0,'13.10.1 recupera todos los cubos de la caja de Traición');
  put(S,a,'Security Station');S.cameras=false;S.power='normal';
  const cm=opts(S,'Cameras');t(cm.some(o=>o.to===true),'13.14 Cámaras ON con energía normal');T.apply(S,cm.find(o=>o.to===true));t(S.cameras===true,'13.14 Cámaras ON');
  t(opts(S,'Cameras').some(o=>o.to===false),'13.14 se pueden apagar');
  put(S,a,'Bio Lab');const before=S.chars[a].items.length+S.chars[a].data.length;
  const mf=opts(S,'Manufacture');t(mf.length>0,'13.9 Bio Lab fabrica');const m1=mf.find(o=>o.item)||mf[0];T.apply(S,m1);
  t(S.chars[a].items.length+S.chars[a].data.length===before+1,'13.9.1 lo creado queda en posesión del Personaje');
}
{ // 13.8.2 Pods ocupados con requisito cumplido van a la Mesosfera; los Dañados se Aniquilan; 13.5 Antimatter; 7.3.3
  const {S,hs}=fresh();const [a,b,c3]=hs;const pod=Object.keys(S.sections).find(k=>S.sections[k].pod&&!S.sections[k].variant);
  const o=Object.keys(S.chars).find(n=>require('./abilities.js').has(S,n,'officer')&&C[n].types.includes('human')&&!S.chars[n].pieces);
  put(S,o,'Bridge');S.abandon=true;S.chars[b].at=pod;
  T.apply(S,opts(S,'BridgeLaunch')[0]);
  t(S.sections[pod].launched===true&&S.chars[b].mesosphere,'13.8.2 el Pod ocupado va a la Mesosfera');
  const f2=fresh();const S2=f2.S;const pod2=pod;put(S2,o,'Bridge');S2.abandon=true;S2.chars[f2.hs[1]].at=pod2;S2.sections[pod2].damaged=true;
  T.apply(S2,opts(S2,'BridgeLaunch')[0]);
  t(S2.chars[f2.hs[1]].state==='annihilated','13.8.2 un Pod Dañado se Aniquila con su contenido: '+S2.chars[f2.hs[1]].state);
  const f3=fresh();const S3=f3.S;put(S3,f3.hs[0],'Magnetic Containment');S3.sections['Magnetic Containment'].items.push('Antimatter');S3.antimatter.armed=false;
  const ej=opts(S3,'EjectAntimatter');t(ej.length===1,'13.5 Eject Antimatter ofrecido');T.apply(S3,ej[0]);
  t(S3.sections['Outer Space'].items.includes('Antimatter')&&S3.antimatter.armed,'13.5 pasa a Outer Space y se arma (7.3.1)');
}
{ // 13.2 Transmit / 13.13.2 eject / 7.4–7.5
  const {S,hs}=fresh();const [a,b]=hs;put(S,a,'Array Control');S.chars[a].data=['Evidence'];
  const tr=opts(S,'Transmit');t(tr.length>=2,'13.2.2 cualquiera en Array Control Transmite');
  T.apply(S,tr.find(o=>o.offsite==='news'));t(S.offsites.news.includes('Evidence')&&S.chars[a].data.includes('Evidence'),'13.2.1 se COPIA (el Personaje conserva el Dato)');
  const f=fresh();const S2=f.S;const air=Object.keys(S2.sections).find(k=>require('../data/board.json').airlocks[k]);
  if(air){put(S2,f.hs[0],air);S2.chars[f.hs[1]].at=air;S2.chars[f.hs[1]].state='down';
    const ej=opts(S2,'Airlock').find(o=>o.dir==='eject'&&o.target===f.hs[1]);t(!!ej,'13.13.2 expulsar a un Down Colocated');
    if(ej){T.apply(S2,ej);t(S2.chars[f.hs[1]].at==='Outer Space','13.13.2 queda en Outer Space');}
    S2.sections[air].damaged=true;put(S2,f.hs[0],'Outer Space');t(!opts(S2,'Airlock').some(o=>o.to===air),'13.13.3 no se entra desde Outer Space a una Sección Dañada');}
}
console.log(bad?'test_clausulas: '+bad+' fallos':'test_clausulas OK');process.exitCode=bad?1:0;
