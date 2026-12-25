'use strict';
// 12.11 Revive: Nanogel (token 2→1→suministro), 12.11.2 no se Revive a un Humano que volvería a quedar Down; Badge vs Armored (Dossier)
const {newGame}=require('./state.js');const T=require('./turn.js');
let bad=0;const t=require('./anclas.js')(__filename,()=>{bad++;});
const S=newGame({players:4,seed:3,chars:27});S.start=0;T.begin(S);
const hs=Object.keys(S.chars).filter(n=>require('./chars.js').C[n].types.includes('human')&&!S.chars[n].pieces&&!['Daredevil'].includes(n));
const [a,b,c2]=hs;const A=S.chars[a],B=S.chars[b],C=S.chars[c2];
for(const x of [A,B,C]){x.at='Bio Lab';x.state='live';x.items=[];}
A.items=['Nanogel2'];B.state='down';C.state='down';S.sections['Bio Lab'].hazard=null;
S.phase='act';S.active=a;S.acts=3;S.sub=null;S.stack=[];S.freeUsed=true;
let o=T.getDecision(S).options.filter(x=>x.kind==='revive');
t(o.length===2,'Nanogel2 permite Revive: '+o.length);
T.apply(S,o.find(x=>x.target===b));
t(B.state==='live'&&A.items.includes('Nanogel')&&!A.items.includes('Nanogel2'),'el token pasa de 2 a 1: '+A.items);
S.sections['Bio Lab'].hazard='fire';
t(!T.getDecision(S).options.some(x=>x.kind==='revive'),'12.11.2: no Revive de un Humano sin casco en una Sección con Peligro');
S.sections['Bio Lab'].hazard=null;
T.apply(S,T.getDecision(S).options.find(x=>x.kind==='revive'&&x.target===c2));
t(C.state==='live'&&!A.items.some(i=>/^Nanogel/.test(i)),'ya estaba en 1: vuelve al suministro: '+A.items);
console.log(bad?'test_revive: '+bad+' fallos':'test_revive OK');process.exitCode=bad?1:0;
