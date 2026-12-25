'use strict';
// Poderes del Dossier que la 1.ª auditoría no cubría: Troubleshooter (Talk Them Through It), Legal (Fine Print), Stranger (Enigma)
const {newGame}=require('./state.js');const T=require('./turn.js');const AB=require('./abilities.js');const SC=require('./scoring.js');
let bad=0;const t=require('./anclas.js')(__filename,()=>{bad++;});
const mk=()=>{const S=newGame({players:4,seed:7,chars:27});S.start=0;T.begin(S);return S;};
// --- Talk Them Through It
{const S=mk(),P=S.cur,tb=S.chars.Troubleshooter;tb.pc=P;S.players[P].pcName='Troubleshooter';tb.state='live';
 const other=Object.keys(S.chars).find(n=>require('./chars.js').C[n].types.includes('human')&&!['Troubleshooter'].includes(n)&&!(require('./chars.js').C[n].ab.includes('tunnelRat'))&&!(require('./chars.js').C[n].ab.includes('juryRig'))&&!S.chars[n].pieces);
 const o=S.chars[other];o.infl={[P]:1};o.state='live';S.active=other;
 t(AB.has(S,other,'juryRig')&&AB.has(S,other,'tunnelRat'),'Conspirator del Troubleshooter actúa como si tuviera Jury Rig y Tunnel Rat');
 S.cur=(P+1)%4;t(!AB.has(S,other,'juryRig'),'solo durante TU turno');S.cur=P;
 tb.state='down';t(!AB.has(S,other,'tunnelRat'),'solo si Troubleshooter está Live');tb.state='live';
 o.infl={[P]:1,[(P+1)%4]:2};t(!AB.has(S,other,'tunnelRat'),'solo para tus Conspirators (4.3.1)');}
// --- Fine Print
{const S=mk(),P=S.cur,lg=S.chars.Legal;lg.pc=P;S.players[P].pcName='Legal';
 const npc=Object.keys(S.chars).find(n=>require('./chars.js').C[n].types.includes('human')&&S.chars[n].pc==null&&!S.chars[n].pieces);S.chars[npc].state='live';S.chars[npc].data=['NDA'];S.chars[npc].infl={};
 t(T.conspirators(S,P).some(c=>c.name===npc),'Legal puede Activar NPCs que Poseen NDA');
 S.chars[npc].data=[];t(!T.conspirators(S,P).some(c=>c.name===npc),'sin NDA no es Conspirator');}
// --- Enigma
{const S=mk(),P=S.cur,Pl=S.players[P];Pl.secret='Boarder';Pl.bc=['Stranger','Colonel'];S.variant=null;
 const bonus0=SC.bonusPoints(S,Pl);
 T.apply(S,{kind:'schro',name:'Stranger'});
 t(Pl.enigma===true&&Pl.bc.includes('Boarder')&&Pl.bc.includes('Colonel')&&!Pl.bc.includes('Stranger'),'Enigma: los demás quedan como Bonus Characters: '+Pl.bc);
 t(S.chars.Stranger.uncannyOn===false,'Enigma: pierde Uncanny');void bonus0;}
console.log(bad?'test_powers: '+bad+' fallos':'test_powers OK');process.exitCode=bad?1:0;
