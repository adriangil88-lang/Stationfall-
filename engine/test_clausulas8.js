'use strict';
// 8ª tanda (COLA del índice): 7.1.2, 7.2.x, 7.3, 7.4, 7.5, 8.1.x, 8.2, 8.5.2.2, 9.4, 9.6.1, 10.x, 11.1, 11.5
const {newGame}=require('./state.js');const T=require('./turn.js');const C=require('./chars.js').C;const A=require('./actions.js');const Y=require('./systems.js');const SA=require('./sectionactions.js');const SC=require('./scoring.js');const AB=require('./abilities.js');
let bad=0;const t=require('./anclas.js')(__filename,()=>{bad++;});
function fresh(seed){const S=newGame({players:4,seed:seed||3,chars:27});S.start=0;T.begin(S);
  const hs=Object.keys(S.chars).filter(n=>C[n].types.includes('human')&&!S.chars[n].pieces&&!['Daredevil','Stowaway'].includes(n));
  for(const x of Object.values(S.chars)){if(x.at!=='off')x.at='Aft Hub';}
  for(const sn of Object.keys(S.sections))S.sections[sn].hazard=null;
  return {S,hs};}
function put(S,n,at){const c=S.chars[n];c.at=at;c.state='live';c.items=[];c.data=[];c.pc=0;S.phase='act';S.active=n;S.acts=3;S.sub=null;S.stack=[];S.freeUsed=true;S.cur=0;return c;}
const opts=(S,act)=>T.getDecision(S).options.filter(o=>o.kind==='section'&&(!act||o.act===act));
const G=(o)=>{const S=newGame(Object.assign({players:4,seed:3,chars:27},o));S.start=0;T.begin(S);return S;};
const hum=(S,k)=>Object.keys(S.chars).filter(n=>C[n].types.includes('human')&&!S.chars[n].pieces&&!['Daredevil','Stowaway'].includes(n))[k||0];
const clear=S=>{for(const k in S.sections){S.sections[k].hazard=null;S.sections[k].items=S.sections[k].items.filter(i=>i==='Antimatter');}};
const act=(S,a)=>{S.phase='act';S.active=a;S.cur=0;S.acts=3;S.sub=null;S.stack=[];S.freeUsed=false;S.chars[a].state='live';S.chars[a].pc=0;S.chars[a].infl={0:1};};
const PW=Y.POWER;
{ // 7.1.2 Abandon Ship al llegar el marcador de Minuto a 1: se juega el Minuto 2 entero con el motor real
  const S=G();for(const k in S.sections)S.sections[k].hazard=null;S.abandon=false;S.minute=2;S.turn=0;
  let n=0;while(S.minute>=2&&!S.over&&n++<4000){const d=T.getDecision(S);if(!d)break;const o=d.kind==='influence'?{kind:'skip'}:((d.options||[]).find(o=>o.kind==='end')||(d.options||[])[0]||{kind:'skip'});T.apply(S,o);}
  t(S.minute===1&&S.abandon===true,'7.1.2 Abandon Ship se activa al llegar el marcador de Minuto a 1 (minute='+S.minute+')');
}
{ // 7.2.1.x Energía de reserva
  const S=G();t(S.cameras&&S.jammers,'7.2.1.1 (partida con energía normal: Cámaras e Inhibidores ON)');
  S.sections[PW[0]].damaged=true;Y.updatePower(S);
  t(S.power==='backup'&&S.cameras===false&&S.jammers===false,'7.2.1.1 una Sección de Energía Dañada: Reserva, Cámaras e Inhibidores se apagan');
  S.sections[PW[0]].damaged=false;Y.updatePower(S);
  t(S.power==='normal'&&S.cameras===false&&S.jammers===false,'7.2.1.2 reparar permite encenderlos pero la reparación no los enciende');
}
{ // 7.2.2.x Blackout
  const S=G();clear(S);S.abandon=false;const hu=hum(S,0);
  S.sections[PW[0]].damaged=true;S.sections[PW[1]].damaged=true;S.sections['Aft Hub'].locked={};Y.updatePower(S);
  t(S.power==='blackout'&&Object.keys(S.sections).every(k=>Y.darkNow(S,k)),'7.2.2.1 en Blackout todas las Secciones son Oscuras');
  t(S.abandon===true&&S.projx.released===true,'7.2.2.1 Blackout activa Abandon Ship y libera Project X');
  // 7.2.2.2 Brecha para Humanos y Robots
  const a=hum(S,0);const lk=Object.keys(S.sections).find(k=>Object.keys(S.sections[k].locked||{}).length);
  t(AB.mayBreach(S,a),'7.2.2.2 un Humano tiene Brecha en Blackout');
  const rob=Object.keys(C).find(n=>C[n].types.includes('robot')&&!C[n].types.includes('human'));if(rob)t(AB.mayBreach(S,rob),'7.2.2.2 un Robot tiene Brecha en Blackout');
  const mon=Object.keys(C).find(n=>C[n].types.includes('monster')&&!C[n].types.includes('human')&&!C[n].types.includes('robot'));if(mon)t(!AB.mayBreach(S,mon)||AB.has(S,mon,'breach'),'7.2.2.2 un Monstruo no la tiene por Blackout');
  // 7.2.2.3 Oficiales no pasan Cerrojos en Blackout
  const off=Object.keys(S.chars).find(n=>AB.has(S,n,'officer'));if(off)t(!AB.mayPassLocks(S,off),'7.2.2.3 los Oficiales no atraviesan Cerrojos durante el Blackout');
  // 7.2.2.4 volver a Reserva: restaura todo y quita Cerrojos
  S.sections['Reactor'].locked={'Magnetic Containment':true};S.sections['Magnetic Containment'].locked={'Reactor':true};
  S.sections[PW[1]].damaged=false;Y.updatePower(S);
  t(S.power==='backup'&&Object.values(S.sections).every(s=>!Object.keys(s.locked||{}).length),'7.2.2.4 volver a Reserva quita todos los Cerrojos');
  t(Object.keys(S.sections).every(k=>Y.darkNow(S,k)===!!S.sections[k].dark),'7.2.2.4 las Secciones vuelven a su estado previo (Oscuras solo las del tablero)');
}
{ // 7.3 / 7.3.3 Antimateria
  const S=G();clear(S);const a=hum(S,0);
  t(Y.antimatterWhere(S)!==undefined,'7.3 la Antimateria es un Item localizable');
  S.sections['Outer Space'].items=['Antimatter'];for(const k in S.sections)if(k!=='Outer Space')S.sections[k].items=S.sections[k].items.filter(i=>i!=='Antimatter');
  S.antimatter.armed=true;const y=Object.keys(S.chars).find(n=>n!==a&&C[n].types.includes('human')&&!S.chars[n].pieces);S.chars[y].at='Outer Space';S.chars[y].state='live';
  Y.detonate(S);t(S.chars[y].state==='annihilated','7.3.3 la Antimateria que iba a Aniquilarse detona inmediatamente');
}
{ // 7.4 Inhibidores
  const S=G();clear(S);const a=hum(S,0),b=hum(S,1),c=hum(S,2);act(S,a);
  for(const n of Object.keys(S.chars))if(![a,b,c].includes(n)){S.chars[n].at='Outer Space';S.chars[n].mesosphere=null;}
  S.chars[a].at='Aft Hub';S.chars[a].data=['Evidence'];S.chars[b].at='Aft Hub';S.chars[b].state='live';S.chars[c].at='Bio Lab';S.chars[c].state='live';S.chars[c].data=[];
  S.jammers=true;S.power='normal';const cp=()=>T.getDecision(S).options.filter(o=>o.kind==='copy');
  t(cp().every(o=>S.chars[o.to].at===S.chars[a].at)&&cp().length>0,'7.4.1 con Inhibidores ON solo se Copia a Personajes Colocated');
  S.jammers=false;t(cp().some(o=>o.to===c),'7.4.2 con Inhibidores OFF se Copia a cualquier Personaje que no haya Escapado');
  S.chars[c].mesosphere='Alcatraz';t(!cp().some(o=>o.to===c),'7.4.2 …pero no a quien ya Escapó');
  S.chars[c].mesosphere=null;
}
{ // 7.5 Cámaras / 10.1.1 / 10.1.2
  const S=G();clear(S);const a=hum(S,0),b=hum(S,1);S.chars[a].at='Aft Hub';S.chars[b].at='Aft Hub';
  for(const k in S.sections)S.sections[k].dark=false;S.cameras=true;S.players[0].status='innocent';
  SA.downHuman(S,a,b,0);t(S.players[0].status==='suspect','10.1.2 Derribar a un Humano en Sección Lit con Cámaras ON: Sospechoso');
  t(S.players[0].status==='suspect','10.1.1 Inocente pasa a Sospechoso');
  const S2=G();clear(S2);for(const k in S2.sections)S2.sections[k].dark=false;S2.cameras=false;S2.chars[a].at='Aft Hub';S2.chars[b].at='Aft Hub';SA.downHuman(S2,a,b,0);
  t(S2.players[0].status==='innocent','7.5 con Cámaras OFF no hay testigos');
  const S3=G();clear(S3);for(const k in S3.sections)S3.sections[k].dark=false;S3.cameras=true;S3.sections['Aft Hub'].dark=true;S3.chars[a].at='Aft Hub';S3.chars[b].at='Aft Hub';SA.downHuman(S3,a,b,0);
  t(S3.players[0].status==='innocent','7.5 solo se testifican las Secciones Lit');
  const S4=G();S4.players[0].status='guilty';SA.becomeSuspect(S4,0);t(S4.players[0].status==='guilty','10.1.1 no afecta a quien ya es Culpable');
  S4.players[1].status='suspect';SA.becomeSuspect(S4,1);t(S4.players[1].status==='suspect','10.1.1 no afecta a quien ya es Sospechoso');
}
{ // 10.2.1 / 10.2.2 / 10.2.3
  const f=fresh();const S=f.S;const a=f.hs[0];put(S,a,'Array Control');S.chars[a].data=['Evidence'];S.players[0].status='suspect';S.players[1].status='suspect';S.players[2].status='suspect';
  T.apply(S,opts(S,'Transmit').find(o=>o.offsite==='authorities'&&o.data==='Evidence'));
  t(S.players[1].status==='guilty'&&S.players[2].status==='guilty'&&S.players[0].status==='suspect','10.2.1 Transmitir Evidence a Authorities hace Culpables a los demás Sospechosos');
  const S2=fresh().S;S2.players[1].status='suspect';S2.players[0].status='guilty';S2.deliver={queue:[0],done:{}};S2.offsites={authorities:[],news:[]};
  SC.applyDeliver(S2,{kind:'deliver',data:'Evidence',offsite:'authorities'});
  t(S2.players[1].status==='suspect','10.2.2 Entregar Evidence en Stationfall no hace Culpables a los demás Sospechosos');
  t(S2.players[0].status==='suspect','10.2.3 un Culpable que Entrega Evidence a Authorities en Stationfall puede dejar de serlo (bajar a Sospechoso)');
}
{ // 8.1.2 Nanogel, 8.1.3 Firebomb, 8.2 Artifact/Briefcase, 8.5.2.2 mano ilimitada
  const S=G();clear(S);const a=hum(S,0),b=hum(S,1);act(S,a);S.chars[a].at='Aft Hub';S.chars[b].at='Aft Hub';S.chars[b].state='down';S.chars[a].items=['Nanogel'];
  t(T.getDecision(S).options.some(o=>o.kind==='revive'&&o.target===b),'8.1.2 Nanogel Revive a un Humano Down');
  const rob=Object.keys(C).find(n=>C[n].types.includes('robot')&&!C[n].types.includes('human')&&!S.chars[n].pieces);
  if(rob){S.chars[rob].at='Aft Hub';S.chars[rob].state='down';t(T.getDecision(S).options.some(o=>o.kind==='revive'&&o.target===rob),'8.1.2 Nanogel Revive a un Robot Down');}
  const S2=G();clear(S2);act(S2,a);S2.chars[a].at='Aft Hub';S2.chars[a].items=['Firebomb'];
  t(T.getDecision(S2).options.some(o=>o.kind==='drop'&&o.item==='Firebomb'),'8.1.3 Firebomb se puede Soltar');
  t(T.getDecision(S2).options.some(o=>o.kind==='throw'&&o.item==='Firebomb'),'8.1.3 Firebomb se puede Lanzar');
  const S3=G();clear(S3);act(S3,a);S3.chars[a].at='Aft Hub';S3.chars[a].items=['Artifact','Briefcase'];
  t(!T.getDecision(S3).options.some(o=>o.kind==='attack'||o.kind==='revive'||o.kind==='sabotage'),'8.2 Artifact y Briefcase no tienen habilidades especiales');
  }
{ // 9.4 Tipos de Dato, 9.6.1 Offsites
  const S=G();clear(S);const a=hum(S,0);act(S,a);S.chars[a].at='Aft Hub';
  S.chars[a].data=['Evidence'];const dd=T.getDecision(S).options.filter(o=>o.kind==='copy'||o.kind==='delete');
  t(dd.every(o=>o.data==='Evidence'),'9.4 cada tipo de Dato se Copia por separado (solo se ofrece el que se posee)');
  const f=fresh();const S5=f.S;const p=f.hs[0];put(S5,p,'Array Control');S5.chars[p].data=['Evidence'];
  T.apply(S5,opts(S5,'Transmit').find(o=>o.offsite==='news'));S5.chars[p].state='annihilated';S5.chars[p].data=[];
  t(S5.offsites.news.includes('Evidence'),'9.6.1 el Dato Transmitido a un Offsite permanece aunque el Personaje se Aniquile (Offsite fuera de la Estación)');
  t(!opts(S5,'Transmit').some(o=>o.offsite==='bogus'),'9.6.1 los Offsites son Authorities y News');
}
{ // 11.1 / 11.5
  const S=G();clear(S);const a=hum(S,0);act(S,a);S.chars[a].at='Aft Hub';S.chars[a].state='down';
  t(!(T.getDecision(S).options||[]).some(o=>['step','pickup','drop','attack','copy','give','throw'].includes(o.kind)),'11.1 un Personaje Down no hace Acciones');
  const S2=G();clear(S2);act(S2,a);S2.chars[a].at='Security Station';S2.chars[a].pc=0;
  const so=T.getDecision(S2).options.filter(o=>o.kind==='section');t(so.length>0,'11.5 Acción de Sección disponible en la Sección sin Dañar');
  S2.sections['Security Station'].damaged=true;t(!T.getDecision(S2).options.some(o=>o.kind==='section'&&o.section==='Security Station'),'11.5 …y desaparece si la Sección está Dañada');
}
console.log(bad?'test_clausulas8: '+bad+' fallos':'test_clausulas8 OK');process.exitCode=bad?1:0;
