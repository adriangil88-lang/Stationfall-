'use strict';
// Pruebas dirigidas, 2ª tanda: capítulos 8 (Objetos), 9 (Datos), 15 (turno), 2.3 (marcadores)
const {newGame}=require('./state.js');const T=require('./turn.js');const C=require('./chars.js').C;const A=require('./actions.js');
let bad=0;const t=require('./anclas.js')(__filename,()=>{bad++;});
function fresh(seed){const S=newGame({players:4,seed:seed||3,chars:27});S.start=0;T.begin(S);
  const hs=Object.keys(S.chars).filter(n=>C[n].types.includes('human')&&!S.chars[n].pieces&&!['Daredevil','Stowaway','Inspector','Legal','Security','Colonel'].includes(n)&&!['armored','fastTalk','peacekeeper','badge','brutal','pride'].some(k=>require('./abilities.js').has(S,n,k)));
  for(const x of Object.values(S.chars))if(x.at!=='off')x.at='Aft Hub';
  for(const sn of Object.keys(S.sections)){S.sections[sn].hazard=null;S.sections[sn].items=[];}
  return {S,hs};}
function put(S,n,at){const c=S.chars[n];c.at=at;c.state='live';c.items=[];c.data=[];c.pc=n===PCN?0:1;S.phase='act';S.active=n;S.acts=3;S.sub=null;S.stack=[];S.freeUsed=false;S.cur=0;return c;}
let PCN=null;
let ACT=null;const acts=(S,k)=>{if(ACT)S.active=ACT;return T.getDecision(S).options.filter(o=>o.kind===k);};
{ // 8.1.1 Helmet; 8.1.4 Bludgeon; 8.1.5 Gun; 8.3 poseer para usar
  const {S,hs}=fresh();const [a,b]=hs;PCN=a;ACT=a;put(S,a,'Aft Hub');put(S,b,'Aft Hub');
  t(!acts(S,'attack').length,'8.3 sin Item no hay Ataque');
  S.chars[a].items=['Bludgeon'];t(acts(S,'attack').some(o=>o.target===b&&o.with==='Bludgeon'),'8.1.4 Bludgeon ataca a Humano sin casco');
  S.chars[b].items=['Helmet'];t(!acts(S,'attack').some(o=>o.target===b&&o.with==='Bludgeon'),'8.1.1 Helmet protege de Bludgeon');
  S.chars[a].items=['Gun'];t(acts(S,'attack').some(o=>o.target===b&&o.with==='Gun'),'8.1.5 Gun ataca a Humano con casco');
  t(A.helmeted(S,b)&&!A.helmeted(S,a),'8.1.1 Helmeted = Poseer Helmet');
  const rob=Object.keys(S.chars).find(n=>C[n].types.includes('robot')&&!S.chars[n].pieces&&n!=='Digital Assistant');
  if(rob){put(S,rob,'Aft Hub');S.chars[rob].items=['Helmet'];put(S,a,'Aft Hub');S.chars[a].items=['Bludgeon'];S.phase='act';S.active=a;
    t(acts(S,'attack').some(o=>o.target===rob&&o.with==='Bludgeon'),'8.1.1.1 un Robot nunca está Helmeted: el Bludgeon le ataca aunque tenga Helmet');}
}
{ // 8.4 Integral no se quita; 8.1 Items: Pick up/Drop/Give/Throw
  const {S,hs}=fresh();const [a,b]=hs;PCN=a;ACT=a;put(S,a,'Aft Hub');put(S,b,'Aft Hub');S.chars[a].items=['Bludgeon!','Helmet'];
  const d=acts(S,'drop'),g=acts(S,'give'),th=acts(S,'throw');
  t(!d.some(o=>o.item==='Bludgeon!')&&!g.some(o=>o.item==='Bludgeon!')&&!th.some(o=>o.item==='Bludgeon!'),'8.4 un Item Integral no se Suelta/Da/Lanza');
  t(d.some(o=>o.item==='Helmet')&&g.some(o=>o.item==='Helmet')&&th.some(o=>o.item==='Helmet'),'8.1 los Items se Sueltan, Dan y Lanzan');
  S.chars[a].items=['Gun'];S.chars[a].items.push('Helmet');T.apply(S,acts(S,'drop').find(o=>o.item==='Gun'));
  t(S.sections['Aft Hub'].items.includes('Gun')&&!S.chars[a].items.includes('Gun'),'8.1 Drop deja el Item en la Sección');
}
{ // 8.5.1 Contaminación: ocupa hueco, una sola ficha
  const {S,hs}=fresh();const [a]=hs;PCN=a;ACT=a;put(S,a,'Aft Hub');const c=S.chars[a];
  A.contaminate&&A.contaminate(S,a);A.contaminate&&A.contaminate(S,a);
  t(c.contaminated===true,'8.5.1 queda Contaminado');
  const lim=A.itemLimit(S,a);const slots=c.items.length+(c.contaminated?1:0);
  S.sections['Aft Hub'].items=['Gun','Helmet','Firebomb','Bludgeon'];
  const maxPick=lim-slots;const pk=acts(S,'pickup');
  t(maxPick>0?pk.length>0:pk.filter(o=>!o.item.startsWith('K:')).length===0,'8.5.1 la Contaminación ocupa un hueco de Item: límite '+lim+' con '+slots+' ocupados');
}
{ // 8.5.2 Kompromat va a la mano; 8.5.2.2 sin límite
  const {S,hs}=fresh();const [a]=hs;PCN=a;ACT=a;put(S,a,'Aft Hub');S.sections['Aft Hub'].items=['K:Engineer','K:Doctor','K:Botanist','Helmet'];
  const hand0=S.players[0].hand.length;
  for(let i=0;i<3;i++){const k=acts(S,'pickup').find(o=>o.item.startsWith('K:'));if(!k)break;T.apply(S,k);S.acts=3;S.freeUsed=true;S.active=a;}
  t(S.players[0].hand.length>=hand0+1&&S.chars[a].items.every(i=>!i.startsWith('K:')),'8.5.2.1 el Kompromat va a la mano, no a los huecos de Items');
}
{ // 9.x Datos: un solo ejemplar (9.2), Manufacture duplica (9.5), X-Secret en Bio Lab y Evidence en Security Station (9.4.x)
  const {S,hs}=fresh();const [a]=hs;PCN=a;ACT=a;put(S,a,'Bio Lab');
  const m=()=>T.getDecision(S).options.filter(o=>o.kind==='section'&&o.act==='Manufacture');
  t(m().some(o=>o.data==='XSecret'),'9.4.1 X-Secret se fabrica en Bio Lab');
  T.apply(S,m().find(o=>o.data==='XSecret'));t(S.chars[a].data.includes('XSecret'),'9.5 el Dato queda en posesión del Personaje que actúa');
  t(!m().some(o=>o.data==='XSecret'),'9.2 solo una copia de cada tipo de Dato');
  put(S,a,'Security Station');t(T.getDecision(S).options.some(o=>o.kind==='section'&&o.act==='Manufacture'&&o.data==='Evidence'),'9.4.2 Evidence en Security Station');
  t(!A.canHoldData||A.canHoldData(S,a),'9.3 un Humano guarda Datos');
}
{ // 15.x estructura del turno y del Minuto (con una partida real del motor)
  const {playGame}=require('./selfplay.js');const AI=require('./ai.js');const fs=require('fs');
  const model=new AI.Model(JSON.parse(fs.readFileSync('../models/easy.json')));
  let seq=[],minutes=[],startMin=null,turns=0;const rnd=(()=>{let x=12345;return()=>{x=(x*1664525+1013904223)>>>0;return x/4294967296;};})();
  playGame({players:4,seed:3},[model],['easy'],rnd,false,12000,{onStep(S,d,ch,phase,p){
    if(phase!=='pre')return;if(startMin===null)startMin=S.minute;
    if(S.turn===0&&seq[seq.length-1]!==d.type)seq.push(d.type);
    if(minutes[minutes.length-1]!==S.minute)minutes.push(S.minute);}});
  t(startMin===13,'2.3.1 el marcador de Minuto parte según jugadores (4 → 13) [valor de la imagen del tablero, límite l2]');
  t(seq[0]==='reveal','15.2 el turno empieza por Revelar: '+seq.join('>'));
  t(seq.indexOf('influence')>seq.indexOf('reveal')&&seq.indexOf('activate')>seq.indexOf('influence')||seq.indexOf('act')>seq.indexOf('influence'),'15.2 orden Revelar → Influir → Activar: '+seq.join('>'));
  t(minutes.every((m,i)=>i===0||m===minutes[i-1]-1),'15.8.1 el marcador de Minuto avanza de uno en uno: '+minutes.join(','));
}
console.log(bad?'test_clausulas2: '+bad+' fallos':'test_clausulas2 OK');process.exitCode=bad?1:0;
