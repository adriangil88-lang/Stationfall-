'use strict';
// 9ª tanda (COLA): capítulo 12 (Acciones básicas) y 13.6, 13.9.2, 13.13.1
const {newGame}=require('./state.js');const T=require('./turn.js');const C=require('./chars.js').C;const A=require('./actions.js');const AB=require('./abilities.js');const Y=require('./systems.js');const SA=require('./sectionactions.js');
let bad=0;const t=require('./anclas.js')(__filename,()=>{bad++;});
function fresh(seed){const S=newGame({players:4,seed:seed||3,chars:27});S.start=0;T.begin(S);
  const hs=Object.keys(S.chars).filter(n=>C[n].types.includes('human')&&!S.chars[n].pieces&&!['Daredevil','Stowaway'].includes(n)&&!AB.has(S,n,'officer')&&!AB.has(S,n,'breach')&&!AB.has(S,n,'tunnelRat'));
  for(const x of Object.values(S.chars)){if(x.at!=='off')x.at='Outer Space';x.mesosphere=null;}
  for(const sn of Object.keys(S.sections)){S.sections[sn].hazard=null;S.sections[sn].items=S.sections[sn].items.filter(i=>i==='Antimatter');S.sections[sn].locked={};}
  return {S,hs};}
function put(S,n,at){const c=S.chars[n];c.at=at;c.state='live';c.items=[];c.data=[];c.pc=0;c.infl={0:1};S.phase='act';S.active=n;S.acts=3;S.sub=null;S.stack=[];S.freeUsed=true;S.cur=0;S.dragged=false;return c;}
const D=S=>T.getDecision(S).options||[];
const K=(S,k,f)=>D(S).filter(o=>o.kind===k&&(!f||f(o)));
const B=require('../data/board.json');const AJ=require('./core.js').adjacencyFor;
{ const {S,hs}=fresh();const [a,b,c]=hs;
  const adj=AJ(S);const nb=adj.corr['Aft Hub'];
  put(S,a,'Aft Hub');
  t(K(S,'step').length>0&&K(S,'step').every(o=>(adj.corr['Aft Hub']||[]).includes(o.to)||(B.airlocks&&B.airlocks['Aft Hub'])),'12.1.1 un Paso va a una Sección conectada por Pasillo (o Esclusa)');
  t(!K(S,'step').some(o=>(adj.vent['Aft Hub']||[]).includes(o.to)&&!(adj.corr['Aft Hub']||[]).includes(o.to)),'12.1.1 sin Tunnel Rat no se pasa por Ventilaciones');
  const rat=Object.keys(S.chars).find(n=>AB.has(S,n,'tunnelRat')&&C[n].types.includes('human'));
  if(rat){const vt=Object.keys(adj.vent).find(k=>(adj.vent[k]||[]).some(x=>!(adj.corr[k]||[]).includes(x)));
    if(vt){put(S,rat,vt);t(K(S,'step').some(o=>(adj.vent[vt]||[]).includes(o.to)),'12.1.1 con Tunnel Rat se pasa por Ventilaciones');}}
  // 12.1.2 Arrastre
  put(S,a,'Aft Hub');S.chars[b].at='Aft Hub';S.chars[b].state='down';S.chars[c].at='Aft Hub';S.chars[c].state='down';
  t(K(S,'step',o=>o.drag===b).length>0,'12.1.2 en un Paso se puede Arrastrar a un Personaje Down Colocated');
  const st=K(S,'step',o=>o.drag===b)[0];T.apply(S,st);
  t(S.chars[b].at===st.to&&S.chars[a].at===st.to,'12.1.2 el Arrastrado se mueve con el Personaje');
  t(S.dragged===true,'12.1.2 se anota que ya hubo Arrastre este turno');
  put(S,a,'Aft Hub');S.chars[c].at='Aft Hub';S.dragged=true;
  t(K(S,'step').every(o=>!o.drag),'12.1.2 nadie Arrastra ni es Arrastrado más de una vez por turno');
  // 12.1.3 Cerrojos
  const {S:S2,hs:h2}=fresh();put(S2,h2[0],'Aft Hub');const n0=AJ(S2).corr['Aft Hub'][0];S2.sections['Aft Hub'].locked[n0]=true;S2.sections[n0].locked['Aft Hub']=true;
  t(!K(S2,'step').some(o=>o.to===n0),'12.1.3 un Cerrojo impide el Paso por un Pasillo');
  const off=Object.keys(S2.chars).find(n=>AB.has(S2,n,'officer')&&C[n].types.includes('human')&&!S2.chars[n].pieces);
  if(off){put(S2,off,'Aft Hub');const st2=K(S2,'step',o=>o.to===n0)[0];t(!!st2,'12.1.3 un Oficial puede Pasar por un Cerrojo');if(st2){T.apply(S2,st2);t(!S2.sections['Aft Hub'].locked[n0]&&!S2.sections[n0].locked['Aft Hub'],'12.1.3 …y al hacerlo el Cerrojo se quita');}}
}
{ const {S,hs}=fresh();const [a,b]=hs;const lim=A.itemLimit(S,a);
  put(S,a,'Aft Hub');S.sections['Aft Hub'].items=['Gun'];
  t(K(S,'pickup',o=>o.item==='Gun').length===1,'12.2.1 se puede Recoger un Item Colocated');
  T.apply(S,K(S,'pickup',o=>o.item==='Gun')[0]);t(S.chars[a].items.includes('Gun')&&!S.sections['Aft Hub'].items.includes('Gun'),'12.2.1 el Item pasa a la carta del Personaje');
  put(S,a,'Aft Hub');S.chars[a].items=Array(lim).fill('Helmet');S.sections['Aft Hub'].items=['Gun'];
  t(K(S,'pickup',o=>o.item==='Gun').length===0,'12.2.2 no se Recoge si se supera el Límite de Items');
  put(S,a,'Aft Hub');S.chars[a].items=Array(lim).fill('Helmet');S.sections['Aft Hub'].items=['K:Zed'];
  t(K(S,'pickup',o=>o.item==='K:Zed').length===1,'12.2.3 el Kompromat se Recoge aunque estés en el Límite (va a la mano)');
  const h0=S.players[0].hand.length;T.apply(S,K(S,'pickup',o=>o.item==='K:Zed')[0]);t(S.players[0].hand.length===h0+1&&S.chars[a].items.length===lim,'12.2.3 el Kompromat va a la mano del jugador activo');
  // 12.2.4 solo de Down
  put(S,a,'Aft Hub');S.chars[b].at='Aft Hub';S.chars[b].items=['Gun'];S.chars[b].state='live';
  t(!K(S,'pickup',o=>o.from===b).length,'12.2.4 no se Recoge de un Personaje Vivo');
  S.chars[b].state='down';t(K(S,'pickup',o=>o.from===b&&o.item==='Gun').length===1,'12.2.4 sí de un Personaje Down Colocated');
  // 12.3 Soltar
  put(S,a,'Aft Hub');S.chars[a].items=['Gun'];T.apply(S,K(S,'drop')[0]);t(!S.chars[a].items.includes('Gun')&&S.sections['Aft Hub'].items.includes('Gun'),'12.3 Soltar mueve el Item de la carta a la Sección actual');
  // 12.4 Dar
  put(S,a,'Aft Hub');S.chars[a].items=['Gun'];S.chars[b].at='Aft Hub';S.chars[b].state='live';S.chars[b].items=[];S.chars[b].pc=1;
  const gv=K(S,'give',o=>o.to===b);t(gv.length===1,'12.4.1 se Da un Item a otro Personaje Colocated');
  T.apply(S,gv[0]);t(S.chars[b].items.includes('Gun')&&!S.chars[a].items.includes('Gun'),'12.4.1 el Item pasa a la carta del otro Personaje');
  put(S,a,'Aft Hub');S.chars[a].items=['Gun'];S.chars[b].items=Array(A.itemLimit(S,b)).fill('Helmet');
  t(!K(S,'give',o=>o.to===b).length,'12.4.2 no se Da si el otro superaría su Límite de Items');
  // 12.5 Lanzar
  put(S,a,'Aft Hub');S.chars[a].items=['Gun'];const n0=AJ(S).corr['Aft Hub'][0];
  const th=K(S,'throw',o=>o.to===n0);t(th.length===1,'12.5.1 se Lanza a una Sección conectada por Pasillo sin Cerrojo');
  S.sections['Aft Hub'].locked[n0]=true;S.sections[n0].locked['Aft Hub']=true;t(!K(S,'throw',o=>o.to===n0).length,'12.5.1 …y no a través de un Cerrojo');
  t(K(S,'throw').every(o=>o.to!=='Outer Space'),'12.5.3 el Lanzamiento a Outer Space no es la Acción Throw (va por la Esclusa)');
}
{ const {S,hs}=fresh();const [a,b,c]=hs;
  // 12.6 Copiar
  put(S,a,'Aft Hub');S.chars[a].data=['Evidence'];S.chars[b].at='Aft Hub';S.chars[b].state='live';S.chars[c].at='Bio Lab';S.chars[c].state='live';S.chars[c].data=[];S.chars[b].data=[];
  S.jammers=true;S.power='normal';
  t(K(S,'copy',o=>o.to===b).length===1,'12.6.1 se Copia un Dato a un Personaje Colocated');
  T.apply(S,K(S,'copy',o=>o.to===b)[0]);t(S.chars[b].data.includes('Evidence')&&S.chars[a].data.includes('Evidence'),'12.6.1 se coloca un duplicado (el original se queda)');
  S.chars[b].data=[];S.jammers=false;t(K(S,'copy',o=>o.to===c).length===1,'12.6.2 con Inhibidores OFF se Copia a cualquier Personaje que no haya Escapado');
  S.chars[c].state='annihilated';t(!K(S,'copy',o=>o.to===c).length,'12.6.2 …ni Aniquilado');
  S.chars[c].state='live';S.chars[c].mesosphere='Alcatraz';t(!K(S,'copy',o=>o.to===c).length,'12.6.2 …ni Escapado');
  // 12.9 Robar
  S.chars[c].mesosphere=null;S.chars[c].at='Aft Hub';
  put(S,a,'Aft Hub');S.chars[a].items=['Bludgeon'];S.chars[b].at='Aft Hub';S.chars[b].state='live';S.chars[b].items=['Gun'];S.chars[b].data=['X-Secret'];S.chars[b].pc=1;S.chars[c].at='Aft Hub';S.chars[c].state='live';S.chars[c].items=['Helmet'];
  const rb=K(S,'rob');t(rb.some(o=>o.target===b),'12.9.1 con Bludgeon se Roba a un Humano sin casco Colocated');
  const hu=C[c].types.includes('human');t(!hu||!rb.some(o=>o.target===c),'12.9.1 …pero no a uno con Helmet');
  t(K(S,'robdata',o=>o.target===b).length===1,'12.9.1 con Bludgeon se Copia un Dato de un Humano sin casco');
  S.chars[b].state='down';t(!K(S,'rob',o=>o.target===b).length,'12.9.1 solo a Personajes Vivos');
  put(S,a,'Aft Hub');S.chars[a].items=['Gun'];S.chars[b].state='live';
  t(K(S,'rob',o=>o.target===c).length===1,'12.9.2 con Gun se Roba a cualquier Personaje Vivo Colocated (incluso con casco)');
  S.chars[c].state='down';t(!K(S,'rob',o=>o.target===c).length,'12.9.2 …pero no a uno Down');
  // 12.10 Sabotaje
  put(S,a,'Aft Hub');S.chars[a].items=['Bludgeon'];t(K(S,'sabotage').length===1,'12.10 con Bludgeon se Sabotea la Sección actual');
  T.apply(S,K(S,'sabotage')[0]);t(S.sections['Aft Hub'].damaged===true,'12.10 la Sección queda Dañada');
  t(!K(S,'sabotage').length,'12.10 no se Sabotea una Sección ya Dañada');
  put(S,a,'Aft Hub');S.chars[a].items=[];S.sections['Bio Lab'].damaged=false;t(!K(S,'sabotage').length,'12.10 sin Bludgeon ni Gun no hay Sabotaje');
  S.sections['Aft Hub'].damaged=true;S.sections['Aft Hub'].items=[];
  const act=K(S,'section');t(!act.some(o=>o.section==='Aft Hub'),'12.10 la Acción de Sección de una Sección Dañada no se puede realizar');
}
{ const {S,hs}=fresh();const [a,b]=hs;
  // 12.11.1 Nanogel 2→1→suministro
  put(S,a,'Aft Hub');S.chars[a].items=['Nanogel2'];S.chars[b].at='Aft Hub';S.chars[b].state='down';
  t(K(S,'revive',o=>o.target===b).length===1,'12.11.1 Nanogel Revive a un Humano Down Colocated');
  T.apply(S,K(S,'revive')[0]);t(S.chars[b].state==='live'&&S.chars[a].items.includes('Nanogel')&&!S.chars[a].items.includes('Nanogel2'),'12.11.1 el Personaje vuelve a Live y el token baja de 2 a 1');
  S.chars[b].state='down';T.apply(S,K(S,'revive')[0]);t(S.chars[b].state==='live'&&!S.chars[a].items.some(i=>/^Nanogel/.test(i)),'12.11.1 con el token en 1 se devuelve al suministro');
  // 12.12 Esperar
  put(S,a,'Aft Hub');const acts0=S.acts;t(K(S,'wait').length===1,'12.12 Esperar siempre está disponible');
  T.apply(S,K(S,'wait')[0]);t(S.acts===acts0-1,'12.12 Esperar consume una Acción ('+acts0+'→'+S.acts+')');
}
console.log(bad?'test_clausulas9: '+bad+' fallos':'test_clausulas9 OK');process.exitCode=bad?1:0;
