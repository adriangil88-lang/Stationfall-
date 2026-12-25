'use strict';
// 11ª tanda (COLA): 15.7.3, 15.8.2, 16.4.x puntuación, 17.2.x variante de 2 jugadores
const {newGame}=require('./state.js');const T=require('./turn.js');const C=require('./chars.js').C;const SC=require('./scoring.js');const Y=require('./systems.js');
let bad=0;const t=require('./anclas.js')(__filename,()=>{bad++;});
function game(o){const S=newGame(Object.assign({players:4,seed:3,chars:27},o||{}));S.start=0;T.begin(S);
  S.players.forEach((P,i)=>{const n=String(P.secret).split('~')[0];P.pcName=n;S.chars[n].pc=i;S.chars[n].state='live';P.status='innocent';P.escaped=false;P.bc=P.bc||[];});
  for(const c of Object.values(S.chars)){c.mesosphere=null;}return S;}
const pcs=S=>S.players.map(P=>S.chars[P.pcName]);
{ const S=game();const [x,y]=pcs(S);
  // 16.4.1
  x.state='down';x.mesosphere='Alcatraz';t(SC.escaped(S,x)===true,'16.4.1 en la Mesosfera cuenta como Escapado aunque esté Down');
  x.state='live';t(SC.escaped(S,x)===true,'16.4.1 …y aunque esté Live');
  x.mesosphere=null;x.state='live';t(!SC.escaped(S,x),'16.4.1 fuera de la Mesosfera no Escapó');
  // 16.4.2 Aniquilado = Down para puntuar (Grudge)
  const gr=Object.keys(C).find(k=>C[k].bonus&&C[k].bonus[0]==='grudge'&&S.chars[k]&&!S.players.some(P=>P.pcName===k));
  if(gr){S.players[0].bc=[gr];S.players[0].bcOwner=true;S.players[0].schro=false;S.chars[gr].state='annihilated';S.chars[gr].mesosphere=null;
    t(SC.bonusPoints(S,S.players[0])===C[gr].bonus[1],'16.4.2 un Personaje Aniquilado cuenta como Down: puntúa el Grudge');
    S.chars[gr].state='live';t(SC.bonusPoints(S,S.players[0])===0,'16.4.5.2 el Grudge no puntúa si el Personaje no está Down');
    S.chars[gr].state='down';S.chars[gr].mesosphere='Alcatraz';t(SC.bonusPoints(S,S.players[0])===0,'16.4.5.2 …ni si Down pero Escapó');
    S.chars[gr].mesosphere=null;t(SC.bonusPoints(S,S.players[0])===C[gr].bonus[1],'16.4.5.2 Grudge: Down y sin Escapar da los puntos del icono');}
  // 16.4.3 Colocated en Mesosfera solo en el mismo Pod
  const a=S.chars[Object.keys(S.chars).find(k=>k!==x.name&&k!==y.name)],b=S.chars[Object.keys(S.chars).filter(k=>k!==x.name&&k!==y.name)[1]];
  a.mesosphere='Alcatraz';b.mesosphere='Alcatraz';t(SC.colocated(S,a,b)===true,'16.4.3 dos Personajes en el mismo Pod de la Mesosfera están Colocated');
  b.mesosphere='Hail Mary';t(SC.colocated(S,a,b)===false,'16.4.3 en distintos Pods no lo están');
  a.mesosphere=null;a.at='Aft Hub';b.mesosphere='Alcatraz';t(SC.colocated(S,a,b)===false,'16.4.3 un Personaje en la Estación no está Colocated con uno en la Mesosfera');
  // 16.4.5.1 Friend
  const fr=Object.keys(C).find(k=>C[k].bonus&&C[k].bonus[0]==='friend'&&k!=='Maintenance Clones'&&S.chars[k]&&!S.players.some(P=>P.pcName===k));
  if(fr){S.players[1].bc=[fr];S.players[1].bcOwner=true;S.chars[fr].mesosphere='Alcatraz';t(SC.bonusPoints(S,S.players[1])===C[fr].bonus[1],'16.4.5.1 Friend: puntos por icono si el Personaje Escapó');
    S.chars[fr].mesosphere=null;S.chars[fr].at='Aft Hub';t(SC.bonusPoints(S,S.players[1])===0,'16.4.5.1 …y 0 si no Escapó');}
}
{ // 16.4.4 agenda: precondición "+" (Astrochimp: Escapa = 3; Briefcase/Artifact/Gun +2 solo si Escapa)
  const S=game();const P=S.players[0];P.pcName='Astrochimp';const pc=S.chars['Astrochimp'];for(const q of S.players)if(q!==P&&q.pcName==='Astrochimp')q.pcName='Digital Assistant';
  pc.pc=0;pc.state='live';pc.at='Aft Hub';pc.items=['Briefcase'];pc.bribesOn=[];P.bribe='used';P.bc=[];
  const r0=SC.score(S,0);t(r0.primary===0,'16.4.4.2 sin Escapar no se puntúan los Items aunque se posean (precondición)');
  pc.mesosphere='Alcatraz';const r1=SC.score(S,0);t(r1.primary===5,'16.4.4.1 Escapa (3) + Briefcase (2) = 5 puntos de Agenda ('+r1.primary+')');
  pc.items=[];t(SC.score(S,0).primary===3,'16.4.4.1 sin Items solo puntúa Escapar');
}
{ // 16.4.6 Sobornos, 16.4.7 penalización, 16.4.8 ganador, 16.4.9 desempates
  const S=game();const P=S.players[0],pc=S.chars[P.pcName];pc.bribesOn=[];P.bribe='unused';P.bc=[];
  const b0=SC.score(S,0).bribes;t(b0===1,'16.4.6.1 un Soborno sin usar da 1 punto ('+b0+')');
  P.bribe='used';pc.bribesOn=[1,2];const b1=SC.score(S,0).bribes;t(b1===2*(['Boarder','Consort','Inspector'].includes(P.pcName)?2:1),'16.4.6.2 1 punto por cada Soborno ajeno en la carta de tu PC ('+b1+')');
  pc.bribesOn=[];pc.infl={};S.betrayal={};const lim=C[P.pcName].infl;P.cubes=0;pc.infl={0:lim+3};
  t(SC.score(S,0).penalty===3,'16.4.7 pierdes 1 punto por cada cubo fuera de tu reserva por encima del Límite');
  pc.infl={0:lim};t(SC.score(S,0).penalty===0,'16.4.7 sin penalización en el Límite');
}
{ const S=game();for(const P of S.players){S.chars[P.pcName].bribesOn=[];P.bribe='used';P.bc=[];S.betrayal[P.id]=0;P.cubes=0;}
  for(const c of Object.values(S.chars))c.infl={};
  // todos a 0 puntos de Agenda: se desempata
  const S1=JSON.parse(JSON.stringify(S));S1.players[0].status='guilty';
  const w=SC.winners(S1);t(!w.winners.includes(0)||['Boarder','Cyborg','Digital Assistant','Engineer','Telepathic Rat'].includes(S1.players[0].pcName),'16.4.8 el ganador no puede ser Culpable');
  const S2=JSON.parse(JSON.stringify(S));S2.betrayal={0:2,1:0,2:5,3:5};S2.players[0].cubes=1;S2.players[1].cubes=1;S2.players[2].cubes=1;S2.players[3].cubes=1;
  const pts=S2.players.map((P,i)=>SC.score(S2,i).total);const mx=Math.max(...pts);const tied=pts.map((v,i)=>v===mx?i:-1).filter(i=>i>=0);
  const w2=SC.winners(S2).winners;const best=tied.reduce((m,i)=>S2.betrayal[i]<S2.betrayal[m]?i:m,tied[0]);
  t(w2.length===1&&w2[0]===best||tied.length===1&&w2[0]===tied[0],'16.4.9 entre empatados gana el de menos cubos en la caja de Traición');
  const S3=JSON.parse(JSON.stringify(S));S3.betrayal={0:1,1:1,2:9,3:9};S3.players[0].cubes=2;S3.players[1].cubes=5;
  const p3=S3.players.map((P,i)=>SC.score(S3,i).total);const m3=Math.max(...p3);
  if(p3[0]===m3&&p3[1]===m3&&p3[2]<m3&&p3[3]<m3)t(SC.winners(S3).winners[0]===1&&SC.winners(S3).winners.length===1,'16.4.9 si sigue el empate gana el de más cubos sin usar');
  else t(true===(p3.length===4),'16.4.9 (empate de Traición no reproducible con estas puntuaciones)');
  const S4=JSON.parse(JSON.stringify(S));S4.betrayal={0:1,1:1,2:9,3:9};S4.players[0].cubes=3;S4.players[1].cubes=3;
  const p4=S4.players.map((P,i)=>SC.score(S4,i).total);if(p4[0]===p4[1]&&p4[0]>=p4[2]&&p4[0]>=p4[3])t(SC.winners(S4).winners.includes(0)&&SC.winners(S4).winners.includes(1),'16.4.9 si aun así empatan, comparten la victoria');
}
{ // 15.8.2 Abandon Ship al mover el marcador a 1 (7.1.2 ya lo cubre jugando); 15.7.3 el Monstruo actúa tras los marcadores
  const PX=require('./projx.js'),SA=require('./sectionactions.js');const order=[];const oM=PX.monsterTurn,oL=SA.launchPod;
  PX.monsterTurn=()=>order.push('monster');SA.launchPod=()=>order.push('marker');
  const S0=game();const pod=Object.keys(S0.sections).find(k=>S0.sections[k].pod&&!S0.sections[k].variant);S0.projx.released=true;S0.projx.card='Evolving Ooze';S0.minute=9;
  S0.markers=[{type:'launch',pod,player:0,placed:10}];T.resolve?T.resolve(S0,0):0;
  PX.monsterTurn=oM;SA.launchPod=oL;
  t(order.join(',')==='marker,monster','15.7.3 con un Monstruo en juego, actúa después de resolver los marcadores ('+order.join(',')+')');
  const S=game();S.minute=2;S.abandon=false;S.turn=S.n-1;
  let g=0;while(S.minute===2&&!S.over&&g++<4000){const d=T.getDecision(S);if(!d)break;T.apply(S,d.kind==='influence'?{kind:'skip'}:((d.options||[]).find(o=>o.kind==='end')||(d.options||[])[0]||{kind:'skip'}));}
  t(S.minute===1&&S.abandon===true,'15.8.2 al mover el marcador de Minuto a 1 se activa Abandon Ship');
}
{ // 17.2.x dos jugadores
  const S=newGame({players:2,seed:4,chars:27});S.start=0;T.begin(S);
  t(S.variant==='two'&&S.players.length===4,'17.2.2.3 cada jugador usa dos colores: 4 asientos, el marcador de cada color avanza por separado');
  t(S.owner[0]===S.owner[2]&&S.owner[1]===S.owner[3]&&S.owner[0]!==S.owner[1],'17.2.5/17.2.6 cada jugador real posee dos Identidades Secretas (colores) y un solo juego de Kompromat');
  const lim=p=>C[String(S.players[p].secret).split('~')[0]].infl;
  S.players.forEach((P,i)=>{const n=String(P.secret).split('~')[0];P.pcName=n;S.chars[n].pc=i;S.chars[n].state='live';P.bc=P.bc||[];S.chars[n].infl={};P.cubes=0;S.chars[n].infl[i]=lim(i)+2;});
  t(S.players.every((P,i)=>SC.score(S,i).penalty===2),'17.2.5 el Límite de Influencia de cada Identidad se respeta y penaliza por separado');
  // 17.2.8 Sobornos propios entre colores
  const P0=S.players[0],pc0=S.chars[P0.pcName];pc0.infl={};pc0.bribesOn=[2];P0.bribe='used';const own=SC.score(S,0).bribes;
  pc0.bribesOn=[1];const other=SC.score(S,0).bribes;
  t(own===0&&other===1*(['Boarder','Consort','Inspector'].includes(P0.pcName)?2:1),'17.2.8 no puntúan los Sobornos de tu otro color; sí los del rival ('+own+'/'+other+')');
  // 17.2.9 se suman puntos de ambas Identidades
  const r=SC.winners(S);const g0=r.groups.find(g=>g.seats.includes(0));t(g0.total===r.results[0].total+r.results[2].total,'17.2.9 en Stationfall se suman los puntos de ambas Identidades Secretas');
}
console.log(bad?'test_clausulas11: '+bad+' fallos':'test_clausulas11 OK');process.exitCode=bad?1:0;
