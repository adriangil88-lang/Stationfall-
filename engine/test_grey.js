'use strict';
// Dossier Billionaire — Rich: «Cannot be Bribed. When Activated, you may use a grey Bribe instead of your own. Grey Bribes only score if Billionaire Escapes.»
// Quirk: «Grey Bribes can only be used if they are still on the Billionaire's card». Hollow Promises: «Upon Reveal gain and/or return all three Grey Bribe tokens.»
const {newGame}=require('./state.js');const T=require('./turn.js');const SC=require('./scoring.js');
let bad=0;const t=require('./anclas.js')(__filename,()=>{bad++;});
const S=newGame({players:4,seed:5,chars:27});S.start=0;T.begin(S);
const P=S.cur,bl=S.chars.Billionaire;
t(bl.grey===3,'Billionaire empieza con 3 Bribes grises: '+bl.grey);
bl.pc=P;S.players[P].pcName='Billionaire';S.phase='act';S.active='Billionaire';S.acts=2;S.sub=null;S.stack=[];S.bribeFailed=false;bl.state='live';
const npc=Object.keys(S.chars).find(n=>n!=='Billionaire'&&S.chars[n].pc==null&&S.chars[n].state==='live'&&!require('./chars.js').C[n].ab.some(a=>['paranoid','rich','remoteControl'].includes(a))&&S.chars[n].at&&S.chars[n].at!=='off'&&!S.chars[n].pieces);
let d=T.getDecision(S);
const g=d.options.filter(o=>o.kind==='bribe'&&o.grey);
t(g.length>0&&g.every(o=>o.target!=='Billionaire'),'se ofrecen Bribes grises');
const o=g.find(x=>x.target===npc)||g[0];
T.apply(S,o);
t(bl.grey===2,'el Bribe gris sale de la carta');t(S.chars[o.target].bribesOn.includes('G'),'queda en la carta del objetivo');
t(S.players[P].bribe==='unused','el Bribe propio no se gasta');t(S.active===o.target&&S.acts===1,'una Acción gratuita con ese Personaje');
T.apply(S,{kind:'end'});t(bl.grey===3&&!S.chars[o.target].bribesOn.includes('G'),'cancelar devuelve el Bribe gris');
// puntuación: solo cuenta si Billionaire Escapa
S.chars[o.target].bribesOn=['G'];S.chars[o.target].pc=(P+1)%4;S.players[(P+1)%4].pcName=o.target;
const sc0=SC.score(S,(P+1)%4).bribes;bl.escaped=true;const sc1=SC.score(S,(P+1)%4).bribes;
t(sc1-sc0===1,'Bribe gris puntúa 1 solo si Billionaire Escapa: '+sc0+'→'+sc1);
console.log(bad?'test_grey: '+bad+' fallos':'test_grey OK');process.exitCode=bad?1:0;
