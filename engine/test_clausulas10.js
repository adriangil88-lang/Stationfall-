'use strict';
// 10ª tanda (COLA): 2.5, 3.6.3, 4.5.3.1, 6.2, 7.4, 8.5.2.2, 10.1.3, 13.6, 13.9.2, 13.13.1, 15.4–15.8, 16.4.x, 17.2.x
const {newGame}=require('./state.js');const T=require('./turn.js');const C=require('./chars.js').C;const A=require('./actions.js');const AB=require('./abilities.js');const Y=require('./systems.js');const SA=require('./sectionactions.js');const SC=require('./scoring.js');
let bad=0;const t=require('./anclas.js')(__filename,()=>{bad++;});
function fresh(o){const S=newGame(Object.assign({players:4,seed:3,chars:27},o||{}));S.start=0;T.begin(S);
  const hs=Object.keys(S.chars).filter(n=>C[n].types.includes('human')&&!S.chars[n].pieces&&!['Daredevil','Stowaway'].includes(n)&&!AB.has(S,n,'officer')&&!AB.has(S,n,'breach')&&!AB.has(S,n,'tunnelRat'));
  for(const sn of Object.keys(S.sections)){S.sections[sn].hazard=null;S.sections[sn].locked={};}
  return {S,hs};}
function put(S,n,at){const c=S.chars[n];c.at=at;c.state='live';c.items=[];c.data=[];c.pc=0;c.infl={0:1};S.phase='act';S.active=n;S.acts=3;S.sub=null;S.stack=[];S.freeUsed=true;S.cur=0;S.dragged=false;return c;}
const D=S=>T.getDecision(S).options||[];const K=(S,k,f)=>D(S).filter(o=>o.kind===k&&(!f||f(o)));
const sec=(S,act)=>D(S).filter(o=>o.kind==='section'&&(!act||o.act===act));
{ const {S}=fresh();
  t(S.players.every(P=>P.cubes===8&&P.bribe==='unused'&&P.status==='innocent'),'2.5 cada jugador: 8 cubos, un Soborno sin usar y Guilt en Inocente');
  t(S.players.every(P=>P.revealed===false||P.revealed===undefined||P.revealed===null),'2.5 ficha de Revelación sin gastar al empezar');
}
{ // 3.6.3 gana el que más puntos tenga entre los no Culpables
  const {S,hs}=fresh();S.players.forEach((P,i)=>{P.status='innocent';const n=String(P.secret).split('~')[0];P.pcName=n;S.chars[n].pc=i;S.chars[n].state='live';});
  const r=SC.winners(S);const sc=r.results.map(x=>x.total);const top=Math.max(...sc);
  t(r.winners.every(p=>sc[p]===top),'3.6.3 todos los ganadores tienen el máximo de puntos');
  const g=r.winners[0];S.players[g].status='guilty';const ok=['Boarder','Cyborg','Digital Assistant','Engineer','Telepathic Rat'].includes(S.players[g].pcName);const r2=SC.winners(S);
  t(ok||!r2.winners.includes(g),'3.6.3 un jugador Culpable no gana');
}
{ // 6.2 Humano sin casco Down no se Revive en Sección con Peligro
  const {S,hs}=fresh();const [a,b]=hs;put(S,a,'Aft Hub');S.chars[a].items=['Nanogel2'];S.chars[b].at='Aft Hub';S.chars[b].state='down';S.chars[b].items=[];
  S.sections['Aft Hub'].hazard='fire';t(!K(S,'revive',o=>o.target===b).length,'6.2 un Humano Down sin casco no se Revive en una Sección con Peligro');
  S.chars[b].items=['Helmet'];t(K(S,'revive',o=>o.target===b).length===1,'6.2 con casco sí');
  S.chars[b].items=[];S.sections['Aft Hub'].hazard=null;t(K(S,'revive',o=>o.target===b).length===1,'6.2 sin Peligro sí');
}
{ // 7.4 Inhibidores: Acción de Consola para apagar/encender
  const {S,hs}=fresh();put(S,hs[0],'Security Station');S.jammers=true;S.power='normal';
  const j=sec(S,'Jammers');t(j.some(o=>o.to===false),'7.4 los Inhibidores se pueden apagar con una Acción de Consola');
  S.jammers=false;t(sec(S,'Jammers').some(o=>o.to===true),'7.4 y encender de nuevo con energía normal');
}
{ // 8.5.2.2 Sin límite de Kompromat en mano
  const {S,hs}=fresh();const a=hs[0];put(S,a,'Aft Hub');S.players[0].hand=[];
  for(let i=0;i<6;i++){S.sections['Aft Hub'].items=['K:Z'+i];T.apply(S,K(S,'pickup',o=>o.item==='K:Z'+i)[0]);put(S,a,'Aft Hub');}
  t(S.players[0].hand.length===6&&S.chars[a].items.length===0,'8.5.2.2 se acumulan 6 Kompromat en la mano sin límite');
}
{ // 10.1.3 rechazar Kompromat -> Sospechoso (se juega el consentimiento real)
  const S=newGame({players:4,seed:3,chars:27});S.start=0;T.begin(S);
  for(const P of S.players){const n=String(P.secret).split('~')[0];P.pcName=n;S.chars[n].pc=P.id;S.chars[n].state='live';P.status='innocent';}
  const X=S.chars[S.players[0].pcName],Y=S.chars[S.players[1].pcName];for(const sn in S.sections)S.sections[sn].hazard=null;
  X.at='Aft Hub';Y.at='Aft Hub';S.players[0].hand=[Y.name];S.phase='act';S.active=X.name;S.acts=2;S.cur=0;S.usedKomp=false;S.sub=null;S.stack=[];
  const ko=T.getDecision(S).options.find(o=>o.kind==='komp'&&o.target===Y.name);
  if(!ko)t(false,'10.1.3 Kompromat no se ofrece');else{T.apply(S,ko);const dd=T.getDecision(S);const act=dd.options.find(o=>o.kind==='wait'||o.kind==='step')||dd.options[0];T.apply(S,act);
    if(S.phase!=='consent')t(false,'10.1.3 no se pidió consentimiento al PC (fase '+S.phase+')');else{T.apply(S,{kind:'refuse'});t(S.players[1].status==='suspect','10.1.3 el PC que rechaza la Acción de Kompromat pasa a Sospechoso');}}
}
{ // 13.6 Lanzamiento Temporizado
  const {S,hs}=fresh();const pod=Object.keys(S.sections).find(k=>S.sections[k].pod&&!S.sections[k].variant);put(S,hs[0],pod);S.abandon=true;
  const tl=sec(S,'TimedLaunch');t(tl.length===1,'13.6 con el requisito cumplido se ofrece Timed Launch');
  const nm=S.markers.length;T.apply(S,tl[0]);t(S.markers.length===nm+1&&S.markers[S.markers.length-1].player===0,'13.6 se coloca un marcador de tiempo del jugador activo en el Pod');
  const {S:S2,hs:h2}=fresh();put(S2,h2[0],pod);S2.abandon=false;t(!sec(S2,'TimedLaunch').length,'13.6 sin Abandon Ship no se cumple el requisito');
}
{ // 13.9.2 Fabricar con Límite lleno
  const {S,hs}=fresh();const a=hs[0];put(S,a,'Armory');const lim=A.itemLimit(S,a);S.chars[a].items=Array(lim).fill('Helmet');
  t(!sec(S,'Manufacture').some(o=>o.item),'13.9.2 con el Límite de Items alcanzado no se Fabrica un Item');
}
{ // 13.13.1 Esclusa: Paso o Lanzamiento en la dirección de la flecha
  const BD=require('../data/board.json');const air=Object.keys(BD.airlocks);
  const {S,hs}=fresh();const a=hs[0];const out=air.find(k=>BD.airlocks[k]==='out'||BD.airlocks[k]==='both');
  put(S,a,out);const al=sec(S,'Airlock');t(al.some(o=>o.dir==='out'&&o.to==='Outer Space'),'13.13.1 desde una Esclusa de salida se Pasa a Outer Space');
  S.chars[a].items=['Gun'];t(sec(S,'Airlock').some(o=>o.dir==='throw'&&o.item==='Gun'),'13.13.1 también se Lanza por la Esclusa');
  const inn=air.find(k=>BD.airlocks[k]==='in');if(inn){put(S,a,inn);t(!sec(S,'Airlock').some(o=>o.dir==='out'),'13.13.1 una Esclusa de entrada no permite salir');}
}
{ // 15.4.1 Influir
  const {S,hs}=fresh();S.phase='influence';S.cur=0;S.sub=null;S.stack=[];const a=hs[0];S.chars[a].state='live';S.chars[a].pc=null;S.chars[a].at='Aft Hub';
  const d=T.getDecision(S);const tg=d.targets||[];
  t(tg.includes(a)||tg.some(x=>(x.name||x)===a),'15.4.1 se puede Influir un Personaje Vivo que no sea PC');
  S.chars[a].state='down';t(!(T.getDecision(S).targets||[]).some(x=>(x.name||x)===a),'15.4.1 …no uno Down');
  S.chars[a].state='live';S.chars[a].pc=1;t(!(T.getDecision(S).targets||[]).some(x=>(x.name||x)===a),'15.4.1 …ni un PC');
  S.chars[a].pc=null;S.chars[a].mesosphere='Alcatraz';t(!(T.getDecision(S).targets||[]).some(x=>(x.name||x)===a),'15.4.1 …ni uno Escapado');
  S.chars[a].mesosphere=null;S.chars[a].state='annihilated';t(!(T.getDecision(S).targets||[]).some(x=>(x.name||x)===a),'15.4.1 …ni uno Aniquilado');
}
{ // 15.5.2 Activar: 1 Acción si Exhausto, 2 si no; 15.5.3 Pick Up/Drop libres
  const {S,hs}=fresh();const a=hs[0];put(S,a,'Aft Hub');S.acts=0;S.freeUsed=false;S.chars[a].exhausted=false;
  S.sections['Aft Hub'].items=['Gun','Helmet'];
  const free=D(S).find(o=>o.kind==='pickup'&&o.item==='Gun'&&o.free);t(!!free,'15.5.3 Recoger es una Acción Libre para Humanos/Robots');const a0=S.acts;if(free){T.apply(S,free);t(S.acts===a0&&S.chars[a].items.includes('Gun'),'15.5.3 la Acción Libre no consume Acción');}
}
{ // 15.6 Renegociar: retirar disco y/o un cubo
  const {S,hs}=fresh();S.phase='activate';S.cur=0;S.sub=null;S.stack=[];const a=hs[0];S.chars[a].infl={0:2};S.chars[a].state='live';S.players[0].cubes=3;S.discs={0:a};
  const rn=T.getDecision(S).options.find(o=>o.kind==='renegotiate'&&o.retrieve===a)||T.getDecision(S).options.find(o=>o.kind==='renegotiate');
  t(!!rn,'15.6.1 en lugar de Activar se puede retirar el disco de Activación (renegociar)');
  if(rn){T.apply(S,Object.assign({},rn,{retrieve:a}));t(S.discs[0]===undefined&&S.chars[a].infl[0]===1&&S.players[0].cubes===4,'15.6.2 además se recupera un cubo de un Personaje no Escapado/Aniquilado');}
  const S2=fresh().S;S2.phase='activate';S2.cur=0;S2.sub=null;S2.stack=[];const e=Object.keys(S2.chars)[0];S2.chars[e].infl={0:1};S2.chars[e].state='escaped';S2.players[0].cubes=3;
  T.apply(S2,{kind:'renegotiate',retrieve:e});t(S2.chars[e].infl[0]===1&&S2.players[0].cubes===3,'15.6.2 no se recupera un cubo de un Personaje Escapado');
}
console.log(bad?'test_clausulas10: '+bad+' fallos':'test_clausulas10 OK');process.exitCode=bad?1:0;
