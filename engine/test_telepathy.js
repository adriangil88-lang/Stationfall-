'use strict';
// Dossier Telepathic Rat — Telepathy: «Perform an Action with a Colocated Unhelmeted Human, ignoring Self-Preservation. May only perform Telepathy Actions.»
const {newGame}=require('./state.js');const T=require('./turn.js');
let bad=0;const t=require('./anclas.js')(__filename,()=>{bad++;});
const S=newGame({players:4,seed:3,chars:27});S.start=0;T.begin(S);
const rat='Telepathic Rat',R=S.chars[rat];
// montar la escena: el Rat es PC del jugador activo, con dos Humanos Colocated (uno con casco, uno sin casco) y un Peligro adyacente
const P=S.cur;R.pc=P;S.players[P].pcName=rat;S.players[P].status='innocent';
const hum=Object.keys(S.chars).filter(n=>S.chars[n].types===undefined&&require('./chars.js').C[n].types.includes('human')&&!S.chars[n].pieces&&n!=='Billionaire');
const [h1,h2]=hum;R.at='Bio Lab';for(const h of [h1,h2]){const c=S.chars[h];c.at='Bio Lab';c.state='live';c.items=[];c.pc=null;}
S.chars[h1].items=['Helmet'];
const adj=(require('./core.js').adjacencyFor(S).corr['Bio Lab']||[]);const haz=adj[0];S.sections[haz].hazard='fire';
S.phase='act';S.active=rat;S.acts=2;S.sub=null;S.stack=[];S.freeUsed=false;
let d=T.getDecision(S);
t(d.type==='act','decisión act');
const tele=d.options.filter(o=>o.kind==='ability'&&o.id==='telepathy');
t(tele.length===1&&tele[0].target===h2,'solo el Humano sin casco Colocated es anfitrión: '+JSON.stringify(tele));
t(!d.options.some(o=>['step','pickup','drop','give','throw','attack','rob','sabotage','wait'].includes(o.kind)),'el Rat no tiene Acciones propias (solo Telepathy)');
T.apply(S,tele[0]);d=T.getDecision(S);
t(S.active===h2&&S.sub&&S.sub.kind==='telepathy','actúa el Humano anfitrión');
t(d.options.some(o=>o.kind==='step'&&o.to===haz),'Telepathy ignora Self-Preservation (puede entrar en el Peligro)');
T.apply(S,d.options.find(o=>o.kind==='step'&&o.to===haz));
t(S.chars[h2].at===haz||S.chars[h2].state!=='live','el anfitrión ejecuta la Acción (se mueve o cae)');
t(S.active===rat&&S.acts===1&&!S.sub,'vuelve al Rat con 1 Acción restante');
t(S.chars[rat].at==='Bio Lab','el Rat no se mueve');
console.log(bad?'test_telepathy: '+bad+' fallos':'test_telepathy OK');process.exitCode=bad?1:0;
