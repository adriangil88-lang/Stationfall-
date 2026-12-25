'use strict';
// 12ª tanda (COLA final): 4.5.3.1, 15.5.2, 15.5.4.1, 15.5.5.1
const {newGame}=require('./state.js');const T=require('./turn.js');const C=require('./chars.js').C;const A=require('./actions.js');const E=require('./effects.js');const AB=require('./abilities.js');
let bad=0;const t=require('./anclas.js')(__filename,()=>{bad++;});
function game(){const S=newGame({players:4,seed:3,chars:27});S.start=0;T.begin(S);
  S.players.forEach((P,i)=>{const n=String(P.secret).split('~')[0];P.pcName=n;S.chars[n].pc=i;S.chars[n].state='live';S.chars[n].at='Aft Hub';P.status='innocent';});
  for(const sn in S.sections){S.sections[sn].hazard=null;S.sections[sn].locked={};}return S;}
{ // 4.5.3.1 Poder de Revelación que da un Item con el Personaje en su Límite
  const S=game();const x=S.chars[S.players[0].pcName];const lim=A.itemLimit(S,x.name);
  x.items=Array(lim).fill('Helmet');x.items[0]='Gun';S.sections[x.at].items=[];
  E.grant(S,0,x.name,'Nanogel2');
  t(S.q&&S.q.some(q=>q.id==='grantDrop'&&q.player===0&&q.options.includes('Gun')&&q.options.includes('Helmet')),'4.5.3.1 con varios Items el jugador que Revela elige cuál se Suelta (decisión grantDrop del jugador activo)');
  const S2=game();const y=S2.chars[S2.players[0].pcName];y.items=Array(A.itemLimit(S2,y.name)).fill('Helmet');S2.sections[y.at].items=[];
  E.grant(S2,0,y.name,'Nanogel2');
  t(y.items.length===A.itemLimit(S2,y.name)&&y.items.includes('Nanogel2')&&S2.sections[y.at].items.includes('Helmet'),'4.5.3.1 al recibir el Item en el Límite, el Personaje Suelta otro inmediatamente y queda con el nuevo');
  const S3=game();const z=S3.chars[S3.players[0].pcName];z.items=Array(A.itemLimit(S3,z.name)-1).fill('Helmet');E.grant(S3,0,z.name,'Gun');
  t(z.items.includes('Gun')&&!S3.sections[z.at].items.length,'4.5.3.1 por debajo del Límite no se Suelta nada');
}
{ // 15.5.2 Activar: 2 Acciones si no Exhausto, 1 si Exhausto
  const S=game();const a=Object.keys(S.chars).find(n=>C[n].types.includes('human')&&!S.chars[n].pieces&&!C[n].ab.includes('uncanny')&&S.chars[n].pc==null);
  S.chars[a].infl={0:1};S.chars[a].state='live';S.phase='activate';S.cur=0;S.discs={};S.sub=null;S.stack=[];
  T.apply(S,{kind:'activate',name:a});t(S.acts===2&&S.active===a,'15.5.2 un Conspirador no Exhausto hace dos Acciones');
  const S2=game();S2.chars[a].infl={0:1};S2.chars[a].state='live';S2.phase='activate';S2.cur=0;S2.discs={1:a};S2.sub=null;S2.stack=[];
  T.apply(S2,{kind:'activate',name:a});t(S2.acts===1,'15.5.2 un Conspirador Exhausto hace una sola Acción');
  t(S.discs[0]===a,'15.5.2 el disco de Activación se coloca sobre el Conspirador');
  const S3=game();const ne=Object.keys(S3.chars).find(n=>n!==a&&S3.chars[n].pc==null);S3.chars[ne].infl={};
  t(!T.getDecision(Object.assign(S3,{phase:'activate',cur:0,discs:{},sub:null,stack:[]})).options.some(o=>o.name===ne&&o.kind==='activate'),'15.5.2 solo se Activan Conspiradores (con cubos propios)');
}
{ // 15.5.4.1 Soborno: una vez por partida con un NPC Vivo que no haya Escapado
  const S=game();const a=S.chars[S.players[0].pcName];a.at='Aft Hub';S.phase='act';S.active=a.name;S.acts=2;S.cur=0;S.sub=null;S.stack=[];S.usedKomp=false;S.freeUsed=false;
  const npc=Object.keys(S.chars).find(n=>S.chars[n].pc==null&&C[n].types.includes('human')&&!S.chars[n].pieces&&!AB.has(S,n,'paranoid')&&!AB.has(S,n,'rich')&&n!=='Billionaire');
  S.chars[npc].state='live';S.chars[npc].mesosphere=null;S.chars[npc].at='Aft Hub';
  const bo=()=>T.getDecision(S).options.filter(o=>o.kind==='bribe'&&o.target===npc);
  t(bo().length===1,'15.5.4.1 con el Soborno sin usar se puede Sobornar a un NPC Vivo');
  S.chars[npc].state='down';t(bo().length===0,'15.5.4.1 …no a un NPC Down');
  S.chars[npc].state='live';S.chars[npc].mesosphere='Alcatraz';t(bo().length===0,'15.5.4.1 …ni a uno que ha Escapado');
  S.chars[npc].mesosphere=null;S.players[0].bribe='used';t(bo().length===0,'15.5.4.1 solo una vez por partida: con el Soborno usado no se ofrece');
}
{ // 15.5.5.1 Kompromat: uno por turno
  const S=game();const x=S.chars[S.players[0].pcName],y=S.chars[S.players[1].pcName];x.at='Aft Hub';y.at='Aft Hub';S.players[0].hand=[y.name];
  S.phase='act';S.active=x.name;S.acts=2;S.cur=0;S.sub=null;S.stack=[];S.usedKomp=false;S.freeUsed=false;
  const ko=T.getDecision(S).options.find(o=>o.kind==='komp'&&o.target===y.name);t(!!ko,'15.5.5.1 con un Kompromat en la mano se ofrece usarlo en tu fase de Activar');
  S.usedKomp=true;t(!T.getDecision(S).options.some(o=>o.kind==='komp'),'15.5.5.1 sólo un Kompromat por turno');
}
console.log(bad?'test_clausulas12: '+bad+' fallos':'test_clausulas12 OK');process.exitCode=bad?1:0;
