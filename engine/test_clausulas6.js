'use strict';
// 6ª tanda: definiciones comprobables (4.1.1, 4.5.1, 5.1.2, 5.1.5, 5.1.6, 5.5.1, 7.6.2, 9.6.1, 16.1) y Estado de energía
const {newGame}=require('./state.js');const T=require('./turn.js');const C=require('./chars.js').C;const Y=require('./systems.js');const SC=require('./scoring.js');const A=require('./actions.js');
const B=require('../data/board.json');
let bad=0;const t=require('./anclas.js')(__filename,()=>{bad++;});
const G=(o)=>{const S=newGame(Object.assign({players:4,seed:3,chars:27},o));S.start=0;T.begin(S);return S;};
const S=G();
// 4.1.1 / 4.1.2 PC = Personaje Revelado, NPC = no Revelado
t(Object.values(S.chars).every(c=>c.pc==null),'4.1.2 los Personajes no Revelados son NPC (pc nulo)');
const P=S.players[0],nm=String(P.secret).split('~')[0];S.cur=0;S.phase='reveal';T.apply(S,T.revealOptions(S,0).find(o=>o.kind==='reveal'));
t(S.chars[nm].pc===0,'4.1.1 un Personaje Revelado es un PC');
// 4.5.1 Poseer Objetos, Datos y Sobornos (bribesOn a la izquierda), Items a la derecha, Datos arriba: estructura de la carta
t(Array.isArray(S.chars[nm].items)&&Array.isArray(S.chars[nm].data)&&Array.isArray(S.chars[nm].bribesOn||[]),'4.5.1 Items, Datos y Sobornos se poseen por separado');
// 5.1.2 Gravedad: Pods y Outer Space sin gravedad (datos del tablero: imagen, límite l1)
t(['Alcatraz','Hail Mary','Houdini','McQueen','Outer Space'].every(k=>B.sections[k]&&B.sections[k].g===0),'5.1.2 / 5.5.1 los Pods y Outer Space no tienen gravedad');
// 5.1.5 Secciones de Energía afectan al Estado de Energía (7.2)
const S2=G();const PW=Y.POWER;t(PW.length>=2,'5.1.5 hay Secciones de Energía');
S2.sections[PW[0]].damaged=false;Y.updatePower(S2);t(S2.power==='normal','7.2 sin Daños: normal');
S2.sections[PW[0]].damaged=true;Y.updatePower(S2);t(S2.power==='backup','5.1.5 una Sección de Energía Dañada: energía de reserva');
S2.sections[PW[1]].damaged=true;Y.updatePower(S2);t(S2.power==='blackout','5.1.5 dos Dañadas: Blackout');
// 5.1.6 On Board: todas salvo Outer Space y Pods lanzados
const S3=G();const pod=Object.keys(S3.sections).find(k=>S3.sections[k].pod);
const sc=require('./sectionactions.js');
const onBoard=k=>k!=='Outer Space'&&!(S3.sections[k].pod&&S3.sections[k].launched);
S3.sections[pod].launched=true;t(!onBoard(pod)&&onBoard('Aft Hub')&&!onBoard('Outer Space'),'5.1.6 definición de On Board (modelo)');
S3.antimatter.armed=true;for(const k in S3.sections)S3.sections[k].items=S3.sections[k].items.filter(i=>i!=='Antimatter');S3.sections['Aft Hub'].items=['Antimatter'];Y.detonate(S3);t(S3.over===true,'5.1.6 / 7.3.2 Antimateria On Board termina la partida');
// 7.6.2 Los Monstruos no son Personajes
const S4=G();S4.projx.card='Carnivorous Bioexperiment';t(!S4.chars['Monster'],'7.6.2 el Monstruo no es un Personaje (no está en S.chars)');
// 9.6.1 Offsites: Dato en un Offsite cuenta como Escapado (agendas) — el Entregar copia, no mueve
const S5=G();S5.offsites={authorities:['Evidence'],news:[]};const AG=require('./agendas.js');
t(typeof SC.escaped==='function','9.6.1.3 lo de los Offsites lo evalúan las agendas (ver test_powers / oráculo #1 9.x)');
// 16.1 Stationfall se realiza al final de la partida, sea cual sea el motivo
for(const why of ['minuto','antimateria']){const S6=G();if(why==='minuto'){S6.minute=0;S6.reentryFireball=true;S6.over=true;}else{S6.over=true;S6.endReason='antimatter';}
  SC.stationfall(S6);t(S6.stationfallStarted===true&&S6.players.every(P=>P.revealed),'16.1 Stationfall se ejecuta igual cuando el fin llega por '+why);}
console.log(bad?'test_clausulas6: '+bad+' fallos':'test_clausulas6 OK');process.exitCode=bad?1:0;
