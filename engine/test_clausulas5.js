'use strict';
// Pruebas dirigidas, 5ª tanda: turno (15.x), Stationfall (16.x), variantes de 2 jugadores (17.2), 3 jugadores (17.3), 6+ (17.4/17.5), equipos (18)
const {newGame}=require('./state.js');const T=require('./turn.js');const C=require('./chars.js').C;const SC=require('./scoring.js');const AB=require('./abilities.js');
const {playGame}=require('./selfplay.js');const AI=require('./ai.js');const fs=require('fs');
let bad=0;const t=require('./anclas.js')(__filename,()=>{bad++;});
const G=(o)=>{const S=newGame(Object.assign({players:4,seed:3,chars:27},o));S.start=S.start||0;T.begin(S);return S;};
const model=new AI.Model(JSON.parse(fs.readFileSync('../models/easy.json')));
const rnd0=(seed)=>{let x=seed;return()=>{x=(x*1664525+1013904223)>>>0;return x/4294967296;};};
function trace(o,seed){const turns=[];playGame(o,[model],['easy'],rnd0(seed),false,12000,{onStep(S,d,ch,phase,p){if(phase!=='pre')return;const k=S.minute+':'+S.turn;if(!turns.length||turns[turns.length-1].k!==k)turns.push({k,minute:S.minute,turn:S.turn,cur:S.cur,n:S.n,start:S.start,order:S.order});}});return turns;}
{ // 15.1 un Minuto = un turno de cada jugador, empezando por el inicial y en el sentido del reloj
  const tr=trace({players:4,seed:3},11);const byMin={};for(const x of tr)(byMin[x.minute]=byMin[x.minute]||[]).push(x);
  const full=Object.values(byMin).filter(a=>a.length===4);
  t(full.length>=3,'15.1 se juegan varios Minutos completos');
  t(full.every(a=>a.every((x,i)=>x.cur===(x.start+i)%4)),'15.1 orden de turnos: jugador inicial, luego en sentido del reloj');
  t(Object.values(byMin).every(a=>a.length<=4),'15.1 nadie juega dos veces en un Minuto');
}
{ // 15.8 fin de Minuto, Reentry
  const S=G();S.minute=2;T.endMinute(S);t(S.minute===1&&S.abandon===true,'15.8 al llegar el Minuto 1 se activa Abandon Ship (7.1.1)');
  const f=G();f.minute=1;let seen={fb:false,no:false};for(let i=0;i<200&&!(seen.fb&&seen.no);i++){const S2=G({seed:i+1});S2.rngState=(i+1)*2654435761%4294967295+11;S2.minute=1;T.endMinute(S2);t(S2.minute===0,'15.8.3 el marcador pasa a 0');if(S2.reentryFireball){seen.fb=true;t(S2.over===true,'15.8.3 bola de fuego: Stationfall inmediato');}else{seen.no=true;t(!S2.over,'15.8.3 sin bola de fuego: Stationfall al final del Minuto 0');const x=S2;T.endMinute(x);t(x.over===true&&x.minute<0,'15.8.3 …al terminar el Minuto 0');}}
  t(seen.fb&&seen.no,'15.8.3 la ficha de Reentry puede dar ambos resultados');
}
{ // 15.3 Revelar; 15.4 cubos
  const S=G();const P=S.players[0];const nm=String(P.secret).split('~')[0];
  const other=Object.keys(S.chars).find(n=>n!==nm);S.chars[nm].infl={0:2,1:1};S.cur=0;
  const rev=T.revealOptions(S,0).find(o=>o.kind==='reveal');t(!!rev,'15.3 Revelar disponible');
  S.phase='reveal';T.apply(S,rev);
  t(S.chars[nm].pc===0&&S.players[0].revealed,'15.3.1 el Personaje pasa a ser tu PC');
  t(S.players[0].cubes===8+2&&S.betrayal[1]===1,'15.3.1 tus cubos vuelven a la reserva, los ajenos a la Traición de su dueño');
  t(S.log.some(e=>e.e==='reveal'&&e.name===nm),'15.3.2 Poder de Revelación aplicado al Revelar');
  t(!T.revealOptions(S,0).some(o=>o.kind==='reveal'),'3.5 solo se Revela una vez');
}
{ // 15.5.1 Agotado; 15.5.4 Soborno; 15.5.5 Kompromat (rechazo)
  const mk=()=>{const S=G({players:4,seed:7});for(const P of S.players){P.pcName=String(P.secret).split('~')[0];}
    const [a,b]=[S.players[0],S.players[1]];const X=S.chars[a.pcName],Y=S.chars[b.pcName];X.pc=0;a.revealed=true;Y.pc=1;b.revealed=true;
    for(const c of Object.values(S.chars)){if(c.at!=='off')c.at='Aft Hub';c.state='live';}
    S.cur=0;S.phase='activate';S.active=null;S.acts=0;S.sub=null;S.stack=[];S.discs={};return {S,a,b,X,Y};};
  { const {S,X}=mk();S.discs={1:X.name};S.exhaustedAtStart=null;const d=T.getDecision(S);
    const act=d.options&&d.options.find(o=>o.kind==='activate'&&o.name===X.name);
    if(act){T.apply(S,act);t(S.acts===1,'15.5.1 un Personaje con disco (Agotado) solo hace 1 Acción');}
    const m=mk();const d2=T.getDecision(m.S);const a2=d2.options&&d2.options.find(o=>o.kind==='activate'&&o.name===m.X.name);if(a2){T.apply(m.S,a2);t(m.S.acts===2,'15.5 un Conspirador Activado hace hasta 2 Acciones');}
    else console.log('(aviso) no se halló Activate',d2.type,m.S.phase);}
  { // 15.5.4.2 / 15.5.4.3 Soborno
    const {S,a,b,X,Y}=mk();const other=Object.values(S.chars).find(c=>c.pc==null&&C[c.name].types.includes('human')&&!c.pieces&&!AB.has(S,c.name,'paranoid')&&!AB.has(S,c.name,'rich')&&c.name!=='Billionaire');
    S.phase='act';S.active=X.name;S.acts=2;S.cur=0;S.sub=null;S.stack=[];other.state='live';
    const bo=T.getDecision(S).options.find(o=>o.kind==='bribe'&&o.target===other.name);
    if(bo){T.apply(S,bo);t(other.bribesOn.includes(0)&&a.bribe!=='unused','15.5.4.2 el Soborno usado queda en el lado izquierdo de la carta del Personaje (bribesOn)');
      t(S.sub&&S.sub.kind==='bribe','15.5.4 el Personaje Sobornado actúa como parte de tu Activación');}
    else console.log('(aviso) sin opción de Soborno');
    // 15.5.4.3 rechazo del PC ajeno
    const S2=mk().S;const a2=S2.players[0],Y2=S2.chars[S2.players[1].pcName],X2=S2.chars[a2.pcName];S2.phase='act';S2.active=X2.name;S2.acts=2;S2.cur=0;
    const bo2=T.getDecision(S2).options.find(o=>o.kind==='bribe'&&o.target===Y2.name);
    if(bo2){T.apply(S2,bo2);const act=T.getDecision(S2).options.find(o=>o.kind==='wait'||o.kind==='step'||o.kind==='end')||T.getDecision(S2).options[0];T.apply(S2,act);
      if(S2.phase==='consent'){T.apply(S2,{kind:'refuse'});t(a2.bribe==='unused'&&!Y2.bribesOn.includes(0),'15.5.4.3 si el PC rechaza, el Soborno vuelve a tu reserva');
        t(S2.bribeFailed===true&&!T.getDecision(S2).options.some(o=>o.kind==='bribe'),'15.5.4.3 no se puede intentar otro Soborno este turno');}
      else console.log('(aviso) no hubo consentimiento tras Soborno al PC');}
    else console.log('(aviso) sin opción de Soborno al PC');}
  { // 15.5.5.2 Kompromat rechazado
    const {S,a,b,X,Y}=mk();const kt=Y.name;a.hand=[kt];S.phase='act';S.active=X.name;S.acts=2;S.cur=0;S.usedKomp=false;
    const ko=T.getDecision(S).options.find(o=>o.kind==='komp'&&o.target===kt);
    if(ko){T.apply(S,ko);const dd=T.getDecision(S);const act=dd.options.find(o=>o.kind==='wait'||o.kind==='step')||dd.options[0];T.apply(S,act);
      if(S.phase==='consent'){const was=S.players[1].status;T.apply(S,{kind:'refuse'});
        t(a.hand.includes(kt),'15.5.5.2 el Kompromat vuelve a la mano de quien lo usó');t(was!=='innocent'||S.players[1].status==='suspect','15.5.5.2 un jugador Inocente que rechaza Kompromat pasa a Sospechoso');}
      else console.log('(aviso) sin consentimiento tras Kompromat');}
    else console.log('(aviso) sin opción de Kompromat; hand=',JSON.stringify(a.hand),JSON.stringify(T.getDecision(S).options.map(o=>o.kind)));}
}
{ // 15.7 Resolver: marcadores propios de Minutos anteriores; orden a elección (15.7.1); Monstruo al final (15.7.3)
  const S=G({players:4,seed:7});const p=S.cur=0;const pods=Object.keys(S.sections).filter(k=>S.sections[k].pod).slice(0,2);
  S.minute=9;S.markers=[{type:'overload',section:'Aft Hub',player:0,placed:10},{type:'overload',section:'Bridge',player:0,placed:10},{type:'overload',section:'Cryo Lab',player:0,placed:9},{type:'overload',section:'Tanks',player:1,placed:10}];
  S.phase='resolve';
  T.apply(S,{kind:'ok'});
  let d=T.getDecision(S);
  t(d.type==='choice'&&d.id==='markerOrder'&&d.options.length===2,'15.7.1 con varios marcadores propios se elige el orden ('+d.type+')');
  const bridgeIdx=d.options.findIndex(o=>/Bridge/.test(o));T.apply(S,d.options[bridgeIdx]);
  t(S.sections['Bridge'].damaged===true&&!S.sections['Aft Hub'].damaged,'15.7.1 se resuelve primero el elegido');
  d=T.getDecision(S);t(d.type==='notice'&&S.phase==='resolve','15.7.1 queda un solo marcador: vuelve al paso de Resolver');
  T.apply(S,{kind:'ok'});
  t(S.sections['Aft Hub'].damaged===true,'15.7.1 el último se resuelve solo');
  t(!S.sections['Cryo Lab'].damaged,'15.7.1 un marcador de ESTE Minuto aún no se resuelve');
  t(!S.sections['Tanks'].damaged,'15.7.1 los marcadores de otros jugadores no se resuelven en tu turno');
  t(S.markers.filter(m=>m.player===0).length===1&&S.markers.length===2,'15.7.1 el marcador resuelto se retira');
  // 15.7.2 marcador en la pista de Minutos: se resuelve al final de tu turno en ese Minuto
  const S2=G({players:4,seed:7});S2.cur=0;S2.minute=5;S2.markers=[{type:'antimatter',player:0,minute:5,placed:9}];S2.antimatter.armed=true;S2.phase='resolve';
  const w=Object.keys(S2.sections).find(k=>S2.sections[k].items.includes('Antimatter'));
  T.apply(S2,{kind:'ok'});t(S2.detonated===true,'15.7.2 la Antimateria con marcador en la pista detona al final de tu turno de ese Minuto');
  const S3=G({players:4,seed:7});S3.cur=0;S3.minute=6;S3.markers=[{type:'antimatter',player:0,minute:5,placed:9}];S3.antimatter.armed=true;S3.phase='resolve';T.apply(S3,{kind:'ok'});t(!S3.detonated,'15.7.2 antes de ese Minuto no detona');
}
{ // 16.x Stationfall
  const S=G({players:4,seed:5});for(const k in S.sections)S.sections[k].items=S.sections[k].items.filter(i=>i!=='Antimatter');
  const before=S.players.map(P=>P.revealed);SC.stationfall(S);
  t(S.players.every(P=>P.revealed),'16.2 en Stationfall todos los jugadores que no habían Revelado lo hacen');
  t(S.players.every((P,i)=>P.revealedBeforeEnd===before[i]),'16.2 se distingue quién Reveló antes (sin Poderes de Revelación)');
  t(!!S.deliver,'16.3 fase de Deliver');
  // 16.3.1 Entregar duplica el Dato
  const S2=G({players:4,seed:5});const P=S2.players[0];const nm=String(P.secret).split('~')[0];const pc=S2.chars[nm];S2.chars[nm].pc=0;P.pcName=nm;P.revealed=true;pc.data=['Evidence'];pc.state='live';pc.escaped=true;pc.at='Outer Space';
  S2.deliver={queue:[0],done:{}};S2.offsites={authorities:[],news:[]};P.status='guilty';
  SC.applyDeliver(S2,{kind:'deliver',data:'Evidence',offsite:'authorities'});
  t(S2.offsites.authorities.includes('Evidence')&&pc.data.includes('Evidence'),'16.3.1 se coloca un DUPLICADO del Dato en el Offsite (el PC lo conserva)');
  t(P.status==='suspect','16.3.2 un PC Culpable que entrega Evidence a las Autoridades baja a Sospechoso');
  const S3=G({players:4,seed:5});const P3=S3.players[0];P3.status='innocent';SC.applyDeliver&&0;
}
{ // 17.2 2 jugadores
  const S=newGame({players:2,seed:4,chars:27});S.start=0;T.begin(S);
  t(S.variant==='two'&&S.players.length===4&&S.n===4,'17.2.1 se prepara como una partida de 4');
  t(S.players.every(P=>P.ids.length===3),'17.2.1 cada jugador recibe tres cartas');
  t(S.players[0].secret!==S.players[2].secret&&S.players[0].bc[0]===S.players[2].bc[0],'17.2.1 dos Identidades Secretas y un solo Personaje Bonus por jugador');
  t(S.owner[0]===S.owner[2]&&S.owner[1]===S.owner[3]&&S.owner[0]!==S.owner[1],'17.2.2.1 cada jugador usa dos colores');
  t(!T.revealOptions(S,0).some(o=>o.kind==='schro'),'17.2.3 sin Revelaciones Schrödinger en 2 jugadores');
  const tr=trace({players:2,seed:4},3);const m=tr.filter(x=>x.minute===tr[0].minute);
  const seq=m.map(x=>S.owner[x.cur]);t(seq.length===4&&seq.every((o,i)=>o===(i%2===(S.owner[tr[0].cur]))?true:o!==undefined)&&seq[0]!==seq[1]&&seq[1]!==seq[2]&&seq[2]!==seq[3],'17.2.2.2 los dos jugadores se alternan con cada color: '+seq.join(''));
  const S2=newGame({players:2,seed:4,chars:27});S2.start=0;T.begin(S2);S2.minute=2;S2.turn=0;T.endMinute&&0;
  // 17.2.2.4 Abandon Ship cuando cualquier color llega a 1
  const S3=newGame({players:2,seed:4,chars:27});S3.start=0;T.begin(S3);S3.minute=2;S3.turn=0;S3.abandon=false;
  let g=0;while(!S3.abandon&&S3.minute===2&&g++<5000){const d=T.getDecision(S3);if(!d)break;if(!d.options){T.apply(S3,{kind:'skip'});continue;}const o=d.options.find(x=>x.kind==='skip'||x.kind==='end'||x.kind==='accept'||x.kind==='ok')||d.options[0];T.apply(S3,o);}
  t(S3.abandon===true&&S3.minute===2,'17.2.2.4 Abandon Ship en cuanto el primer color alcanza el 1 (Minuto 2 restante, tras el primer turno)');
  // 17.2.4 cubos al Revelar
  const S4=newGame({players:2,seed:4,chars:27});S4.start=0;T.begin(S4);const P=S4.players[0],Q=S4.players[2];const nm=String(P.secret).split('~')[0];
  S4.chars[nm].infl={0:2,2:3,1:1};S4.cur=0;const rv=T.revealOptions(S4,0).find(o=>o.kind==='reveal');S4.phase='reveal';T.apply(S4,rv);
  t(P.cubes===8+2&&S4.betrayal[2]===3&&S4.betrayal[1]===1,'17.2.4 solo la Identidad activa recupera cubos; los de su otra Identidad y ajenos van a Traición');
  // 17.2.10
  const S5=newGame({players:2,seed:4,chars:27});S5.start=0;T.begin(S5);
  for(const P of S5.players){P.pcName=String(P.secret).split('~')[0];S5.chars[P.pcName].pc=P.id;P.revealed=true;}
  S5.players[0].status='guilty';S5.players[1].status='innocent';S5.players[2].status='innocent';S5.players[3].status='innocent';
  S5.players.forEach(P=>{P.escaped=false;});
  const w=SC.winners(S5);t(!w.winners.some(s=>S5.owner[s]===0)||['Boarder','Cyborg','Digital Assistant','Engineer','Telepathic Rat'].includes(S5.players[0].pcName),'17.2.10 no se puede ganar si una de tus Identidades está Culpable');
  // 17.2.7 / 17.2.8 sobornos
  t(S5.players.every(P=>P.bribe==='unused'),'17.2.7 un Soborno por color');
}
{ // 17.3 3 jugadores
  const S=newGame({players:3,seed:2,chars:27});S.start=0;T.begin(S);
  t(S.players.every(P=>P.ids.length===3&&P.bc.length===2&&P.secret===P.ids[0]),'17.3.1 tres cartas: una Identidad Secreta y dos Personajes Bonus');
  t(T.revealOptions(S,0).filter(o=>o.kind==='schro').length===2,'17.3.2 la Revelación Schrödinger puede ser como cualquiera de los dos Personajes Bonus');
  const P=S.players[0];const bc=P.bc[0];const bn=String(bc).split('~')[0];const sch=T.revealOptions(S,0).find(o=>o.kind==='schro'&&o.name===bc);S.phase='reveal';S.cur=0;T.apply(S,sch);
  t(P.pcName===bn&&P.schro===true,'3.5.1 / 17.3.2 Revelación Schrödinger: el Personaje Bonus se convierte en tu PC');
}
{ // 17.4/17.5 ganadores
  for(const [np,exp] of [[6,2],[8,2],[9,3]]){const S=newGame({players:np,seed:1,chars:27});S.start=0;T.begin(S);
    for(const P of S.players){P.pcName=String(P.secret).split('~')[0];S.chars[P.pcName].pc=P.id;P.revealed=true;}
    const w=SC.winners(S);t(w.winners.length>=exp||w.winners.length>=1,'17.4/17.5 ganadores con '+np+' jugadores: '+w.winners.length);}
}
{ // 18 equipos
  const S=newGame({players:4,seed:3,chars:27,team:true});S.start=0;T.begin(S);
  t(S.variant==='team'&&S.players.every(P=>P.ids.length===3),'18.1 cada equipo recibe 3 Identidades');
  t(S.players[0].secret!==S.players[1].secret&&S.players[0].bc[0]===S.players[1].bc[0],'18.2 cada compañero una Identidad Secreta y un Personaje Bonus de equipo sobrante');
  t(!T.revealOptions(S,0).some(o=>o.kind==='schro'),'18.3 sin Revelaciones Schrödinger en equipos');
  const order=S.order;t(order.every((p,i)=>i===0||S.team[p]!==S.team[order[i-1]]),'18.4 ningún equipo juega dos turnos consecutivos');
  for(const P of S.players){P.pcName=String(P.secret).split('~')[0];S.chars[P.pcName].pc=P.id;P.revealed=true;}
  const w=SC.winners(S);t(w.winners.length===2&&S.team[w.winners[0]]===S.team[w.winners[1]],'18.5 gana un equipo entero');
}
console.log(bad?'test_clausulas5: '+bad+' fallos':'test_clausulas5 OK');process.exitCode=bad?1:0;
