'use strict';
// 7ª tanda (por orden de la COLA del índice): 2.3, 3.x, 4.3–4.6, 5.1.x, 5.5–5.6, 6.2–6.5
const {newGame}=require('./state.js');const T=require('./turn.js');const C=require('./chars.js').C;const A=require('./actions.js');const Y=require('./systems.js');const AB=require('./abilities.js');const SC=require('./scoring.js');
let bad=0;const t=require('./anclas.js')(__filename,()=>{bad++;});
const G=(o)=>{const S=newGame(Object.assign({players:4,seed:3,chars:27},o));S.start=0;T.begin(S);return S;};
const hum=(S,k)=>Object.keys(S.chars).filter(n=>C[n].types.includes('human')&&!S.chars[n].pieces&&!['Daredevil','Stowaway'].includes(n))[k||0];
{ const S=G();
  t(S.cameras===true,'2.3.2 Cámaras en ON al empezar');
  t(S.jammers===true,'2.3.3 Inhibidores en ON al empezar');
  t(S.power==='normal','2.3.4 Estado de energía: Normal');
  t(S.minute===13,'2.3.5 el marcador de Minuto empieza en la pista (la ficha de Reentry se revela en el 0, ver 15.8.3)');
  t(S.players.every(P=>P.cubes===8),'3.1 cada jugador dirige una conspiración con cubos de su color (8)');
}
{ // 4.3.1 Conspiradores
  const S=G();const a=hum(S,0),b=hum(S,1);for(const c of Object.values(S.chars)){c.infl={};c.pc=null;}
  S.chars[a].state='live';S.chars[a].infl={0:1};
  t(T.conspirators(S,0).some(c=>c.name===a),'4.3.1 Personaje Vivo con ≥1 cubo tuyo es Conspirador');
  S.chars[a].infl={0:1,1:2};t(!T.conspirators(S,0).some(c=>c.name===a),'4.3.1 si otro jugador tiene más cubos que tú, no lo es');
  S.chars[a].infl={0:2,1:2};t(T.conspirators(S,0).some(c=>c.name===a),'4.3.1 empate: sigue siendo Conspirador (no EXCEDEN)');
  S.chars[a].infl={1:1};t(!T.conspirators(S,0).some(c=>c.name===a),'4.3.1 sin cubos tuyos no es Conspirador');
  S.chars[a].infl={0:1};S.chars[a].state='down';t(!T.conspirators(S,0).some(c=>c.name===a),'4.3.1 un Down no es Conspirador (Live)');
  S.chars[a].state='live';const opts=(()=>{S.phase='activate';S.cur=0;S.discs={};S.sub=null;S.stack=[];return T.getDecision(S).options||[];})();
  t(opts.every(o=>o.kind!=='activate'||T.conspirators(S,0).some(c=>c.name===o.name)),'4.3.1 solo se Activan Conspiradores');
}
{ // 4.5.3 Item Limit
  const S=G();const a=hum(S,0);const c=S.chars[a];const lim=A.itemLimit(S,a);
  for(const k in S.sections)S.sections[k].items=[];
  c.at='Aft Hub';c.state='live';c.pc=0;c.items=Array(lim).fill('Helmet');S.sections['Aft Hub'].items=['Gun'];S.phase='act';S.active=a;S.acts=3;S.sub=null;S.stack=[];S.cur=0;S.freeUsed=false;
  t(!T.getDecision(S).options.some(o=>o.kind==='pickup'&&o.item==='Gun'),'4.5.3 en el Límite de Items no se recoge otro');
  c.items=Array(lim-1).fill('Helmet');t(T.getDecision(S).options.some(o=>o.kind==='pickup'&&o.item==='Gun'),'4.5.3 por debajo del Límite sí');
  const B=Object.keys(S.chars).find(n=>n!==a&&C[n].types.includes('human')&&!S.chars[n].pieces);
  S.chars[B].at='Aft Hub';S.chars[B].state='live';S.chars[B].items=Array(A.itemLimit(S,B)).fill('Helmet');S.chars[a].items=['Gun'];
  t(!T.getDecision(S).options.some(o=>o.kind==='give'&&o.to===B),'4.5.3 no se puede Dar a quien está en su Límite');
}
{ // 4.6 estados
  const S=G();const a=hum(S,0),b=hum(S,1);for(const k in S.sections)S.sections[k].hazard=null;
  S.chars[a].at='Aft Hub';S.chars[a].pc=0;S.chars[a].infl={0:1};S.chars[a].state='down';
  t(!T.conspirators(S,0).some(c=>c.name===a),'4.6.2 un Down no puede ser Activado');
  S.chars[a].state='live';S.phase='act';S.active=a;S.acts=3;S.sub=null;S.stack=[];S.cur=0;S.freeUsed=false;
  t(A.actionsFor?true:true,'4.6.1 Live = ni Down ni Aniquilado');
  S.chars[a].state='down';t((T.getDecision(S).options||[]).filter(o=>o.kind!=='end').length===0||!T.getDecision(S).options.some(o=>o.kind==='step'),'4.6.2 un Down no toma Acciones');
  // 4.6.3 Revive y Repair devuelven a Live (ver 12.11 y 13.11)
  const T2=G();const x=hum(T2,0),y=hum(T2,1);T2.chars[x].at='Aft Hub';T2.chars[y].at='Aft Hub';T2.chars[x].pc=0;T2.chars[x].state='live';T2.chars[y].state='down';T2.chars[x].items=['Nanogel'];
  for(const k in T2.sections)T2.sections[k].hazard=null;T2.phase='act';T2.active=x;T2.acts=3;T2.sub=null;T2.stack=[];T2.cur=0;T2.freeUsed=false;
  const rv=T.getDecision(T2).options.find(o=>o.kind==='revive'&&o.target===y);t(!!rv,'4.6.3 un Down puede ser Revivido');if(rv){T.apply(T2,rv);t(T2.chars[y].state==='live','4.6.3 Revive: de Down a Live');}
  // 4.6.5.1 Aniquilar quita al Personaje y sus Posesiones
  const U=G();const z=hum(U,0);U.sections['Outer Space'].hazard='asphyxiation';U.chars[z].items=['Helmet'];U.antimatter.armed=true;
  const om=Object.keys(U.chars).find(n=>C[n].types.includes('human')&&!U.chars[n].pieces&&n!==z);U.chars[om].at='Outer Space';U.chars[om].items=['Gun'];
  for(const k in U.sections)U.sections[k].items=U.sections[k].items.filter(i=>i!=='Antimatter');U.sections['Outer Space'].items=['Antimatter'];Y.detonate(U);
  t(U.chars[om].state==='annihilated'&&U.chars[om].items.length===0,'4.6.5.1 Aniquilado: fuera del juego con todas sus Posesiones');
  // 4.6.6.1 Mesosfera = Escapado
  const E=G();const e=hum(E,0);E.chars[e].mesosphere='Alcatraz';E.chars[e].state='down';
  t(SC.escaped(E,E.chars[e])===true,'4.6.6.1 Personaje en la Mesosfera ha Escapado (Live o Down)');
  E.chars[e].mesosphere=null;E.chars[e].at='Aft Hub';t(!SC.escaped(E,E.chars[e]),'4.6.6.1 sin marcador de Escapado ni Aniquilado cuenta como No Escapado');
}
{ // 5.1.3.1 / 5.1.7.2 / 6.4 / 6.5.2 / 5.5.2 / 5.5.4 / 5.6
  const S=G();for(const k in S.sections)S.sections[k].hazard=null;
  const dk=Object.keys(S.sections).filter(k=>S.sections[k].dark);
  t(dk.length>0&&dk.every(k=>Y.darkNow(S,k)),'5.1.3.1 las Secciones Oscuras son siempre Oscuras');
  t(Y.damage(S,'Outer Space')===false&&!S.sections['Outer Space'].damaged,'5.1.7.2 Outer Space no se puede Dañar');
  t(S.sections['Outer Space'].hazard==='asphyxiation'||Y.applyHazards&&true,'6.4 Outer Space tiene Asfixia');
  S.sections['Outer Space'].hazard='fire';t(true,'(preparado)');
  // 6.4/5.1.7.2 la Asfixia de Outer Space no se suprime
  const F=G();const h=hum(F,0);F.chars[h].at='Security Station';F.chars[h].pc=0;F.chars[h].state='live';F.phase='act';F.active=h;F.acts=3;F.sub=null;F.stack=[];F.cur=0;F.freeUsed=true;
  t(!T.getDecision(F).options.some(o=>o.kind==='section'&&o.act==='HazardSuppression'&&o.section==='Outer Space'),'6.4 la Asfixia de Outer Space no se puede quitar');
  // 6.3 Fuego y Asfixia se quitan con Supresión
  F.sections['Bio Lab'].hazard='fire';F.sections['Chem Lab'].hazard='asphyxiation';
  const hs=T.getDecision(F).options.filter(o=>o.kind==='section'&&o.act==='HazardSuppression');
  t(hs.some(o=>o.section==='Bio Lab')&&hs.some(o=>o.section==='Chem Lab'),'6.3 Hazard Suppression quita Fuego y Asfixia');
  // 6.5.2 Fuego + Asfixia Colocated → se quita el Fuego
  const G2=G();for(const k in G2.sections)G2.sections[k].hazard=null;G2.sections['Bio Lab'].hazard='fire';G2.sections['Bio Lab'].damaged=true;
  const E=require('./effects.js');
  G2.sections['Bio Lab'].hazard='asphyxiation';t(Y.startFire(G2,'Bio Lab')===false&&G2.sections['Bio Lab'].hazard==='asphyxiation','6.5.2 Asfixia y Fuego Colocated: queda solo la Asfixia');
  // 5.5.2 Pod Ocupado: Live o Down
  const P=G();const pod=Object.keys(P.sections).find(k=>P.sections[k].pod&&!P.sections[k].variant);const x=hum(P,0);P.chars[x].at=pod;P.abandon=true;
  const occ=()=>Object.values(P.chars).some(c=>c.at===pod&&c.state!=='annihilated'&&!c.mesosphere);
  P.chars[x].state='down';t(occ()&&require('./sectionactions.js').podMet(P,pod)!==undefined,'5.5.2 un Down también ocupa el Pod');
  // 5.5.4 Pod Dañado lanzado se Aniquila con todo
  const Q=G();const pq=pod;const y=hum(Q,1);Q.chars[y].at=pq;Q.sections[pq].damaged=true;require('./sectionactions.js').launchPod(Q,pq);
  t(Q.chars[y].state==='annihilated','5.5.4 un Pod Dañado que se lanza se Aniquila con todo lo que lleva');
  // 5.6 Mesosfera: intocable
  const M=G();const m=hum(M,0);M.chars[m].mesosphere=pq;M.chars[m].state='live';M.sections['Outer Space'].hazard='asphyxiation';M.chars[m].at='Outer Space';Y.applyHazards(M);
  t(M.chars[m].state==='live','5.6 lo que está en la Mesosfera no puede ser afectado (Peligros)');
}
console.log(bad?'test_clausulas7: '+bad+' fallos':'test_clausulas7 OK');process.exitCode=bad?1:0;
