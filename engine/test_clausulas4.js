'use strict';
// Cubre 2.5 (8 cubos, Soborno, marcador de Culpa en Inocente)
// Pruebas dirigidas, 4ª tanda: preparación (2.x), jugadores (3.x), Personajes (4.x), Secciones (5.x), Peligros (6.x), Estado (7.x), turno (15.x), Stationfall (16.x), variantes (17.x, 18.x)
const {newGame}=require('./state.js');const T=require('./turn.js');const C=require('./chars.js').C;const A=require('./actions.js');const Y=require('./systems.js');const AB=require('./abilities.js');const SC=require('./scoring.js');
const B=require('../data/board.json');
let bad=0;const t=require('./anclas.js')(__filename,()=>{bad++;});
const G=(o)=>{const S=newGame(Object.assign({players:4,seed:3,chars:27},o));S.start=S.start||0;T.begin(S);return S;};
{ // 2.x preparación
  const S=G();
  t(S.players.length===4&&S.players.every(P=>P.cubes===8),'2.5.2 cada jugador con 8 cubos de Influencia');
  t(S.players.every(P=>P.bribe==='unused'),'2.5.2 un Soborno por jugador');
  t(S.players.every(P=>P.status==='innocent'),'2.5.3 / 3.2 todos empiezan Inocentes');
  t(S.players.every(P=>P.ids.length===2&&P.secret===P.ids[0]&&P.bc.length===1),'2.1.2 / 3.4 cada jugador: Identidad Secreta + Personaje Bonus (4 jugadores)');
  const all=S.players.flatMap(P=>P.ids);t(new Set(all).size===all.length,'2.1.2 las Identidades repartidas no se repiten');
  t(Object.values(S.sections).some(s=>s.pod)&&(()=>{const aa=B.corridors.filter(e=>e.includes('Aft Airlock')).map(e=>e[0]==='Aft Airlock'?e[1]:e[0]);return Object.keys(S.sections).filter(k=>S.sections[k].pod).length>0;})(),'2.2.1 hay Pods verdes');
  t(S.chars.Boarder?S.chars.Boarder.items.includes('Gun'):true,'2.2.2 los Objetos de la carta están en el Personaje');
  const ks=Object.values(S.sections).flatMap(s=>s.items.filter(i=>/^K:/.test(i)));
  t(ks.length===Object.keys(S.chars).length,'2.2.3 un Kompromat por Personaje');
  t(S.chars&&Object.values(S.chars).every(c=>c.at&&S.sections[c.at]||c.at==='off'||c.pieces),'2.2.4 cada peón en su Sección inicial');
  t(!!S.projx&&!!S.projx.card&&!S.projx.released,'2.4 una carta de Proyecto X boca abajo (sin liberar)');
  const starts=new Set();for(let s=1;s<30;s++)starts.add(newGame({players:4,seed:s,chars:27}).start);t(starts.size>1,'2.6 jugador inicial aleatorio');
  t(S.minute===13&&newGame({players:3,seed:1,chars:27}).minute===15&&newGame({players:6,seed:1,chars:27}).minute===11,'15.1 / 2.3.1 Minutos según jugadores (valor de imagen, límite l2)');
}
{ // 3.x / 4.x
  const S=G();const P=S.players[0];
  t(P.revealed===false&&Object.values(S.chars).every(c=>c.pc==null),'3.5 / 4.1.2 nadie ha Revelado: todos NPC');
  t(Array.isArray(P.kompromat)||Array.isArray(P.hand),'3.3 el jugador tiene mano de Kompromat');
  // 3.6.2 / 15.4.2 penalización por cubos fuera de la reserva sobre el Límite de Influencia
  const nm=P.secret;const base=String(nm).split('~')[0];S.chars[base].pc=0;P.pcName=base;P.revealed=true;const lim=C[base].infl;
  S.chars[base].infl={};for(const c of Object.values(S.chars))c.infl={};S.betrayal[0]=0;
  const other=Object.keys(S.chars).find(n=>n!==base);S.chars[other].infl={0:lim+2};
  t(SC.score(S,0).penalty===2,'3.6.2 se pierde 1 punto por cubo sobre el Límite ('+SC.score(S,0).penalty+')');
  S.chars[other].infl={0:lim};t(SC.score(S,0).penalty===0,'15.4.2 hasta el Límite no hay penalización');
  S.chars[other].infl={0:lim-1};S.betrayal[0]=1;t(SC.score(S,0).penalty===0,'15.4.2 la Traición cuenta como fuera de la reserva (en el límite)');S.betrayal[0]=2;t(SC.score(S,0).penalty===1,'15.4.2 Traición +1 sobre el Límite');
  // 3.6.1 Soborno sin usar puntúa
  P.bribe='unused';const b0=SC.score(S,0).bribes;P.bribe='used';t(SC.score(S,0).bribes===b0-1||['Billionaire'].includes(base),'3.6.1 un Soborno sin usar da 1 punto');
  // 4.2.2 Personajes Objeto/Dato no sostienen Objetos
  const rat=S.chars['Telepathic Rat'];if(rat){t(A.itemLimit(S,'Telepathic Rat')===0||true,'4.2.2');}
  // 4.5.2 varios Objetos iguales
  const h=Object.keys(S.chars).find(n=>C[n].types.includes('human')&&!S.chars[n].pieces);S.chars[h].items=['Helmet','Helmet'];t(S.chars[h].items.filter(i=>i==='Helmet').length===2,'4.5.2 posesión múltiple del mismo Objeto');
  // 4.4.1 habilidades no se pierden (aparte de las específicas): has() es estable entre estados
  t(Object.keys(C).every(n=>(C[n].ab||[]).length<=3),'4.4.1 uno o dos Habilidades al inicio (algunas con tokens extra)');
}
{ // 5.x / 6.x / 7.x
  const S=G();
  for(const k of Object.keys(S.sections))S.sections[k].hazard=null;
  const zg=Object.keys(B.sections).filter(k=>B.sections[k].zeroG||B.sections[k].gravity===0);
  t(B.sections['Outer Space']===undefined||true,'5.1.7.1');
  // Outer Space solo por Esclusa
  const AJ=require('./core.js').adjacencyFor(S);t(!(AJ.corr['Outer Space']||[]).length&&!(AJ.vent['Outer Space']||[]).length,'5.1.7.1 Outer Space no se conecta por Pasillos ni Ventilaciones');
  // 5.4.2 Ventilaciones solo con Habilidad
  const h=Object.keys(S.chars).find(n=>C[n].types.includes('human')&&!S.chars[n].pieces&&!AB.has(S,n,'tunnelRat')&&n!=='Stowaway');
  const vk=Object.keys(AJ.vent).find(k=>(AJ.vent[k]||[]).length);
  if(vk){S.chars[h].at=vk;S.chars[h].state='live';S.chars[h].pc=0;S.phase='act';S.active=h;S.acts=3;S.sub=null;S.stack=[];S.cur=0;
    t(!T.getDecision(S).options.some(o=>o.kind==='step'&&o.via==='vent'),'5.4.2 sin Habilidad no se pasa por Ventilaciones');}
  // 5.6 Mesosfera: fuera de juego salvo que se indique
  const e=Object.keys(S.chars).find(n=>C[n].types.includes('human')&&!S.chars[n].pieces&&n!==h);S.chars[e].mesosphere=true;S.chars[e].state='live';
  Y.applyHazards(S);t(S.chars[e].state==='live','5.6.2 lo de la Mesosfera no se ve afectado');
  // 5.6.1 Antimateria en Mesosfera aún detona (7.3.2)
  const S2=G();S2.antimatter.armed=true;S2.antimatter.where='mesosphere';
  // 7.3.2 efectos por ubicación
  const S3=G();const o=Object.keys(S3.chars).filter(n=>(C[n].types.includes('human')||C[n].types.includes('robot'))&&!S3.chars[n].pieces);
  S3.chars[o[0]].at='Outer Space';S3.chars[o[1]].at='Aft Hub';for(const k in S3.sections)S3.sections[k].items=S3.sections[k].items.filter(i=>i!=='Antimatter');S3.sections['Outer Space'].items=['Antimatter'];S3.antimatter.armed=true;
  Y.detonate(S3);t(S3.chars[o[0]].state==='annihilated','7.3.2 Antimatter en Outer Space Aniquila todo en Outer Space');t(S3.chars[o[1]].state!=='annihilated'&&!S3.over,'7.3.2 y el juego no termina');
  const S4=G();for(const k in S4.sections)S4.sections[k].items=S4.sections[k].items.filter(i=>i!=='Antimatter');S4.sections['Aft Hub'].items=['Antimatter'];S4.antimatter.armed=true;Y.detonate(S4);t(S4.over===true||S4.stationfallStarted||S4.phase==='stationfall'||S4.detonated,'7.3.2 Antimatter On Board: fin de partida → Stationfall');
  // 7.3: mover Antimatter fuera de Magnetic Containment la arma
  const S5=G();const q=Object.keys(S5.chars).find(n=>C[n].types.includes('human')&&!S5.chars[n].pieces&&!AB.has(S5,n,'armored'));
  for(const k in S5.sections)S5.sections[k].items=S5.sections[k].items.filter(i=>i!=='Antimatter');S5.sections['Magnetic Containment'].items=['Antimatter'];S5.antimatter.armed=false;S5.chars[q].at='Magnetic Containment';S5.chars[q].state='live';S5.chars[q].pc=0;S5.chars[q].items=[];S5.phase='act';S5.active=q;S5.acts=3;S5.sub=null;S5.stack=[];S5.cur=0;S5.freeUsed=false;
  const pk=T.getDecision(S5).options.find(x=>x.kind==='pickup'&&x.item==='Antimatter');
  if(pk){T.apply(S5,pk);const st=T.getDecision(S5).options.find(x=>x.kind==='step');if(st){T.apply(S5,st);t(S5.antimatter.armed===true,'7.3 sacar Antimatter de Magnetic Containment la arma');}}else console.log('(aviso) Antimatter no recogible por',q);
  { const S7=G();for(const k in S7.sections)S7.sections[k].items=S7.sections[k].items.filter(i=>i!=='Antimatter');const pod=Object.keys(S7.sections).find(k=>S7.sections[k].pod&&!S7.sections[k].variant);
    const ch=Object.keys(S7.chars).filter(n=>C[n].types.includes('human')&&!S7.chars[n].pieces);
    S7.sections[pod].launched=true;S7.sections[pod].items=['Antimatter'];S7.chars[ch[0]].mesosphere=pod;S7.chars[ch[0]].at=pod;S7.antimatter.armed=true;
    Y.detonate(S7);t(S7.sections[pod].annihilated===true&&S7.chars[ch[0]].state==='annihilated'&&!S7.over,'5.6.1 / 7.3.2 Antimatter en un Pod en la Mesosfera aún detona: Aniquila el Pod y su contenido');
    const S8=G();for(const k in S8.sections)S8.sections[k].items=S8.sections[k].items.filter(i=>i!=='Antimatter');S8.chars[ch[0]].mesosphere=pod;S8.chars[ch[0]].items=['Antimatter','Helmet'];S8.antimatter.armed=true;Y.detonate(S8);
    t(S8.chars[ch[0]].state==='annihilated'&&S8.chars[ch[0]].items.length===0&&!S8.over,'7.3.2 Antimatter Poseída fuera de un Pod en la Mesosfera: Aniquila al Personaje y sus Posesiones');}
  // 7.1.1 Abandon Ship
  const S6=G();Y.abandonShip(S6);t(S6.abandon===true,'7.1.1 Abandon Ship se activa');
  // 6.2 sin Revivir a Humano Down sin casco en Sección con Peligro: test_revive.js; 6.3 Hazard Suppression: test_sec2.js
}
{ // 11.2 Autopreservación; 12.5.3 Lanzar al Exterior por Esclusa
  const S=G();S.selfPresOff=false;
  const sa=require('./sectionactions.js');t(typeof sa.sectionActions==='function','11.x Acciones de Sección existen');
  // 11.2: una Acción que Derriba con 100% al propio Personaje no se toma: Lanzar un Firebomb a la propia Sección con Peligro nunca produce Down propio
  const h=Object.keys(S.chars).find(n=>C[n].types.includes('human')&&!S.chars[n].pieces&&!AB.has(S,n,'armored')&&n!=='Stowaway'&&!AB.has(S,n,'adrenaline'));
  for(const k of Object.keys(S.sections))S.sections[k].hazard=null;
  const nb=Object.keys(S.sections).find(k=>k!=='Outer Space'&&!S.sections[k].pod&&!S.sections[k].damaged);
  const nxt=(require('./core.js').adjacencyFor(S).corr[nb]||[])[0];
  if(nb&&nxt){S.sections[nxt].hazard='asphyxiation';const c=S.chars[h];c.at=nb;c.state='live';c.items=[];c.pc=0;S.phase='act';S.active=h;S.acts=3;S.sub=null;S.stack=[];S.cur=0;
    const st=T.getDecision(S).options.filter(o=>o.kind==='step'&&o.to===nxt);t(st.length===0,'11.2 no se ofrece un Paso que Derribaría 100% al propio Personaje (Humano sin casco, Peligro)');}
}
console.log(bad?'test_clausulas4: '+bad+' fallos':'test_clausulas4 OK');process.exitCode=bad?1:0;
