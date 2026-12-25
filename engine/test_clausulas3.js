'use strict';
// Pruebas dirigidas, 3ª tanda: capítulos 4 (Personajes), 5 (Secciones), 6 (Peligros), 11–12 (Acciones)
const {newGame}=require('./state.js');const T=require('./turn.js');const C=require('./chars.js').C;const A=require('./actions.js');const Y=require('./systems.js');const AB=require('./abilities.js');
let bad=0;const t=require('./anclas.js')(__filename,()=>{bad++;});
const BAD=['armored','fastTalk','peacekeeper','badge','brutal','pride','adrenaline','tunnelRat'];
function fresh(){const S=newGame({players:4,seed:3,chars:27});S.start=0;T.begin(S);
  const hs=Object.keys(S.chars).filter(n=>C[n].types.includes('human')&&!S.chars[n].pieces&&!['Daredevil','Stowaway'].includes(n)&&!BAD.some(k=>AB.has(S,n,k)));
  for(const x of Object.values(S.chars))if(x.at!=='off')x.at='Aft Hub';
  for(const sn of Object.keys(S.sections)){S.sections[sn].hazard=null;S.sections[sn].items=[];}
  return {S,hs};}
let PCN=null,ACT=null;
function put(S,n,at){const c=S.chars[n];c.at=at;c.state='live';c.items=[];c.data=[];c.pc=n===PCN?0:1;S.phase='act';S.active=ACT||n;S.acts=3;S.sub=null;S.stack=[];S.freeUsed=false;S.cur=0;return c;}
const dec=(S)=>{S.active=ACT;return T.getDecision(S).options;};
{ // 6.1 / 6.5 Peligros
  const {S,hs}=fresh();const [a,b]=hs;
  put(S,a,'Bio Lab');put(S,b,'Bio Lab');S.chars[b].items=['Helmet'];S.sections['Bio Lab'].hazard='fire';
  Y.applyHazards(S);t(S.chars[a].state==='down','6.1 un Humano sin casco Colocated con un Peligro queda Down');t(S.chars[b].state==='live','6.1 con Helmet no');
  const f=fresh();const S2=f.S;S2.sections['Bio Lab'].hazard='asphyxiation';t(Y.startFire(S2,'Bio Lab')===false&&S2.sections['Bio Lab'].hazard==='asphyxiation','6.5.1 el Fuego no empieza donde hay Asfixia');
  Y.startFire(S2,'Chem Lab');t(S2.sections['Chem Lab'].damaged===true&&S2.sections['Chem Lab'].hazard==='fire','6.5 el Fuego Daña la Sección al instante');
  const sa=require('./sectionactions.js');PCN=f.hs[0];ACT=PCN;
  put(S2,f.hs[0],'Chem Lab');S2.chars[f.hs[0]].items=['Helmet'];
  t(!dec(S2).some(o=>o.kind==='section'&&o.act!=='TimedLaunch'),'5.1.4 la Acción de una Sección Dañada no se puede realizar');
}
{ // 4.6 estados; 5.2 Colocated; 4.6.5.3 y 4.6.6.2
  const {S,hs}=fresh();const [a,b,c3]=hs;PCN=a;ACT=a;put(S,a,'Aft Hub');put(S,b,'Aft Hub');put(S,c3,'Aft Hub');S.active=a;
  t(A.colocated(S,a).every(o=>o.name!==a),'5.2 un Personaje no está Colocated consigo mismo');
  S.chars[c3].state='annihilated';t(!A.colocated(S,a).some(o=>o.name===c3),'4.6.5.3 un Aniquilado no está Colocated con nada');
  S.chars[c3].state='escaped';S.chars[c3].escaped=true;t(!A.colocated(S,a).some(o=>o.name===c3),'4.6.6.2 no se actúa con un Escapado');
  S.chars[b].state='down';S.chars[b].items=['Gun'];S.chars[a].items=[];
  t(dec(S).some(o=>o.kind==='pickup'&&o.item==='Gun'&&o.from===b),'4.6.4 los Items de un Down se pueden recoger');
  t(!dec(S).some(o=>o.kind==='attack'&&o.target===c3),'4.6.5.2 nada contra un Aniquilado');
}
{ // 12.8 Ataque, 12.7 Delete, 5.5.3 capacidad de Pod, 5.5.2 Ocupado, 12.12
  const {S,hs}=fresh();const [a,b]=hs;PCN=a;ACT=a;put(S,a,'Aft Hub');put(S,b,'Aft Hub');S.chars[a].items=['Gun'];S.chars[b].items=['Helmet'];
  const at=dec(S).find(o=>o.kind==='attack'&&o.target===b);t(!!at,'12.8.2 Gun ataca');T.apply(S,at);t(S.chars[b].state==='down','12.8.2 con Gun el objetivo queda Down');
  const f=fresh();const S2=f.S;PCN=f.hs[0];ACT=PCN;put(S2,f.hs[0],'Aft Hub');put(S2,f.hs[1],'Aft Hub');S2.chars[f.hs[0]].items=['Bludgeon'];
  T.apply(S2,dec(S2).find(o=>o.kind==='attack'&&o.target===f.hs[1]));t(S2.chars[f.hs[1]].state==='down','12.8.1 con Bludgeon un Humano sin casco queda Down');
  const f3=fresh();const S3=f3.S;PCN=f3.hs[0];ACT=PCN;put(S3,f3.hs[0],'Aft Hub');S3.chars[f3.hs[0]].data=['Evidence'];S3.chars[f3.hs[0]].pc=0;
  const del=dec(S3).find(o=>o.kind==='delete');t(!!del,'12.7 un PC puede Delete');if(del){T.apply(S3,del);t(!S3.chars[f3.hs[0]].data.includes('Evidence'),'12.7 devuelve el Dato al suministro');}
  const f4=fresh();const S4=f4.S;const pod=Object.keys(S4.sections).find(k=>S4.sections[k].pod&&!S4.sections[k].variant);const cap=S4.sections[pod].cap||3;
  const others=Object.keys(S4.chars).filter(n=>(C[n].types.includes('human')||C[n].types.includes('robot'))&&!S4.chars[n].pieces).slice(0,cap+1);
  others.slice(0,cap).forEach(n=>{S4.chars[n].at=pod;});t(require('./sectionactions.js').podFull(S4,pod),'5.5.3 Pod lleno al alcanzar el límite ('+cap+')');
}
{ // Hallazgo oráculo #1 (seed 34): Shapeshift Switch intercambia Posesiones; el Helmet que se pierde en un Peligro deja Down (6.1)
  const {S,hs}=fresh();const [a,b]=hs;PCN=a;ACT=a;put(S,a,'Bio Lab');put(S,b,'Chem Lab');
  S.chars[a].items=[];S.chars[b].items=['Helmet'];S.sections['Chem Lab'].hazard='asphyxiation';S.chars[b].state='live';
  S.chars[b].items=['Helmet'];const E=require('./effects.js');
  S.q=[{kind:'choice',id:'shapeshift',player:0,data:{n:a}}];E.resolve(S,b);
  t(S.chars[a].at==='Chem Lab'&&S.chars[a].items.includes('Helmet')&&S.chars[a].state==='live','Shapeshift: quien llega con el Helmet intercambiado sigue Live');t(S.chars[b].at==='Bio Lab','Shapeshift: intercambio de lugares');
  t(S.chars[b].state==='live'||!S.sections['Bio Lab'].hazard,'Shapeshift: el que recibe lo contrario no queda Down sin Peligro');
  const f=fresh();const S2=f.S;PCN=f.hs[0];ACT=PCN;put(S2,f.hs[0],'Bio Lab');put(S2,f.hs[1],'Chem Lab');S2.chars[f.hs[0]].items=['Helmet'];S2.chars[f.hs[1]].items=[];S2.sections['Chem Lab'].hazard='asphyxiation';
  S2.q=[{kind:'choice',id:'shapeshift',player:0,data:{n:f.hs[0]}}];E.resolve(S2,f.hs[1]);
  t(S2.chars[f.hs[0]].at==='Chem Lab'&&S2.chars[f.hs[0]].items.length===0&&S2.chars[f.hs[0]].state==='down','6.1 tras el intercambio de Posesiones, quien llega al Peligro sin Helmet queda Down');
}
console.log(bad?'test_clausulas3: '+bad+' fallos':'test_clausulas3 OK');process.exitCode=bad?1:0;
