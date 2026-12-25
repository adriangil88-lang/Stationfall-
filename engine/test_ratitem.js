'use strict';
// Dossier Telepathic Rat — Character Type: Item (posible Pick Up/Give/Throw/Drop), My Precious, Annihilate/Escape como Item; Airlock 13.13.1 (Throw y Drag)
const {newGame}=require('./state.js');const T=require('./turn.js');const SC=require('./scoring.js');const IC=require('./itemchars.js');const A=require('./actions.js');
let bad=0;const t=require('./anclas.js')(__filename,()=>{bad++;});
const mk=()=>{const S=newGame({players:4,seed:3,chars:27});S.start=0;T.begin(S);return S;};
const S=mk(),rat=S.chars['Telepathic Rat'],P=S.cur;
const h=Object.keys(S.chars).find(n=>require('./chars.js').C[n].types.includes('human')&&!S.chars[n].pieces&&n!=='Telepathic Rat');
const H=S.chars[h];H.at='Bio Lab';H.state='live';H.items=[];H.pc=P;S.players[P].pcName=h;S.phase='act';S.active=h;S.acts=3;S.sub=null;S.stack=[];S.freeUsed=true;
let d=T.getDecision(S);
const pk=d.options.find(o=>o.kind==='pickup'&&o.item==='Telepathic Rat');
t(!!pk,'el Rat se puede Pick Up (es un Item)');
T.apply(S,pk);t(H.items.includes('Telepathic Rat')&&rat.heldBy===h&&rat.at==='Bio Lab','el portador lo Posee');
d=T.getDecision(S);const st=d.options.find(o=>o.kind==='step');T.apply(S,st);
t(rat.at===H.at,'el Rat viaja con su portador');
// My Precious: con el Rat revelado, otro jugador no puede Throw/Drop/Airlock; sí Give
rat.pc=(P+1)%4;S.players[(P+1)%4].pcName='Telepathic Rat';
let o=T.getDecision(S).options;
t(!o.some(x=>(x.kind==='drop'||x.kind==='throw')&&x.item==='Telepathic Rat'),'My Precious: no Drop/Throw por otro jugador');
rat.pc=P;o=T.getDecision(S).options;
t(o.some(x=>x.kind==='drop'&&x.item==='Telepathic Rat'),'My Precious: su dueño sí puede Drop');
rat.pc=null;
// Annihilated con su portador / sin lugar
H.items=[];H.state='annihilated';IC.sync(S);t(rat.state==='annihilated','si el Item desaparece, el Rat queda Annihilated');
// Airlock: Throw y Drag (13.13.1)
const S2=mk();const g=Object.keys(S2.chars).find(n=>require('./chars.js').C[n].types.includes('human')&&!S2.chars[n].pieces);const G=S2.chars[g];
const al=Object.keys(require('../data/board.json').airlocks).find(k=>require('../data/board.json').airlocks[k]==='out'||require('../data/board.json').airlocks[k]==='both');
G.at=al;G.state='live';G.items=['Helmet','Gun'];const dn=Object.keys(S2.chars).find(n=>n!==g&&require('./chars.js').C[n].types.includes('human')&&!S2.chars[n].pieces);S2.chars[dn].at=al;S2.chars[dn].state='down';
S2.phase='act';S2.active=g;S2.acts=2;S2.sub=null;S2.stack=[];S2.sections[al].damaged=false;S2.power='normal';S2.dragged=false;
const op=T.getDecision(S2).options.filter(x=>x.kind==='section'&&x.act==='Airlock');
t(op.some(x=>x.dir==='throw'&&x.item==='Gun'&&x.to==='Outer Space'),'Airlock: Throw de un Item a Outer Space');
t(op.some(x=>x.dir==='out'&&x.drag===dn),'Airlock: Step con Drag');
T.apply(S2,op.find(x=>x.dir==='throw'&&x.item==='Gun'));
t(S2.sections['Outer Space'].items.includes('Gun')&&!G.items.includes('Gun'),'el Item arrojado queda en Outer Space');
console.log(bad?'test_ratitem: '+bad+' fallos':'test_ratitem OK');process.exitCode=bad?1:0;
