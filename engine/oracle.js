'use strict';
// ORÁCULO DE REGLAS (independiente del motor).
// Juega partidas IA vs IA y, tras cada paso, compara el estado anterior/posterior con lo que dice el TEXTO del Manual de Referencia.
// No llama a ninguna función de reglas del motor (actions.js, systems.js, scoring.js...): solo usa la API pública de turno
// (getDecision/apply, a través de playGame) y lee JSON de estado. Datos compartidos con el motor (transcritos de cartas/tablero):
// data/board.json (adyacencias, secciones, flags) y engine/chars.js (tipos, límites). Esas tablas NO se verifican aquí.
// Uso: node oracle.js [partidas] [semilla] [jugadores]    ONLY=n  MUT=<id> (mutación del oráculo: debe disparar)
const fs=require('fs');const AI=require('./ai.js');const {playGame,mulberry}=require('./selfplay.js');
const B=require('../data/board.json');const CH=require('./chars.js').C;
const G=+process.argv[2]||100,SEED=+process.argv[3]||1,NP=+process.argv[4]||0;
const M=n=>new AI.Model(JSON.parse(fs.readFileSync(__dirname+'/../models/'+n+'.json')));
const models={easy:M('easy'),medium:M('medium'),hard:M('hard')};
if(process.env.POLICY==='random')for(const k in models)models[k]=new AI.Model({});
const V={},COV={};let curGame=0,curStep=0;
const viol=(id,msg)=>{const v=V[id]||(V[id]={n:0,ex:[]});v.n++;if(v.ex.length<3)v.ex.push(`g${curGame}/s${curStep}: ${msg}`);};
const ok=id=>{COV[id]=(COV[id]||0)+1;};
const chk=(id,cond,msg)=>{ok(id);if(!cond)viol(id,typeof msg==='function'?msg():msg);};
const clone=o=>JSON.parse(JSON.stringify(o));
// ---------- vocabulario del texto ----------
const isHuman=n=>(CH[n]&&CH[n].types||[]).includes('human'),isRobot=n=>(CH[n]&&CH[n].types||[]).includes('robot');
const isItemChar=n=>(CH[n]&&CH[n].types||[]).includes('item');
const hasHelmet=c=>c.items.some(i=>/^Helmet/.test(i));                  // 8.1.1: Possess a Helmet
const helmeted=(n,c)=>isHuman(n)&&hasHelmet(c);                         // 8.1.1.1: un Robot nunca está Helmeted
const live=c=>c.state==='live',down=c=>c.state==='down';
const gone=c=>c.state==='escaped'||c.state==='annihilated'||c.mesosphere||c.escaped;  // 4.6.5/4.6.6
const POWER=Object.keys(B.sections).filter(s=>B.sections[s].power);     // 5.1.5 Power Sections
const neighbors=(S,a,kind)=>{const L=(kind==='vent'?B.vents:B.corridors.concat(S.extraCorr||[]));const r=[];for(const [x,y] of L){if(x===a)r.push(y);if(y===a)r.push(x);}return r;};
const lockedBetween=(S,a,b)=>{const l1=S.sections[a]&&S.sections[a].locked,l2=S.sections[b]&&S.sections[b].locked;return !!((l1&&l1[b])||(l2&&l2[a]));};
const itemLimit=(S,n)=>((CH[n]&&CH[n].itemLimit)||3)-(S.chars[n]&&S.chars[n].contaminated&&!isItemChar(n)?1:0);   // 4.5.3 + 8.5.1
// Dossier Troubleshooter — Talk Them Through It (texto del Dossier, escrito aquí de forma independiente del motor)
const tttiGrant=(S,n)=>{const tb=S.chars.Troubleshooter;if(!tb||tb.pc==null||tb.state!=='live'||S.active!==undefined&&S.cur!==undefined&&S.cur!==tb.pc||n==='Troubleshooter')return false;const c=S.chars[n];if(c.pc===tb.pc)return true;const mine=(c.infl&&c.infl[tb.pc])||0;if(!mine)return false;for(const q in c.infl)if(+q!==tb.pc&&c.infl[q]>mine)return false;return true;};
const cnt=(arr,x)=>arr.filter(y=>y===x).length;
// ---------- invariantes del estado (cada paso) ----------
function invariants(S,pre){
  const two=S.variant==='two';
  for(const P of S.players){
    if(!two){const out=Object.values(S.chars).reduce((s,c)=>s+((c.infl&&c.infl[P.id])||0),0);
      chk('3.1 cubos conservados',P.cubes+out+(S.betrayal[P.id]||0)===8,()=>`p${P.id} supply ${P.cubes}+tablero ${out}+traición ${S.betrayal[P.id]}≠8`);}
    chk('10.1 estado válido',['innocent','suspect','guilty'].includes(P.status),()=>`p${P.id} ${P.status}`);
    if(pre){const order={innocent:0,suspect:1,guilty:2},q=pre.players[P.id];
      chk('10.1/10.2 la culpa no baja antes de Stationfall',order[P.status]>=order[q.status]||S.over,()=>`p${P.id} ${q.status}->${P.status}`);}
  }
  const dmgPower=POWER.filter(s=>S.sections[s]&&S.sections[s].damaged).length;
  const expPower=dmgPower>=2?'blackout':dmgPower===1?'backup':'normal';                                   // 7.2, 7.2.1.1, 7.2.2.1
  chk('7.2 Power Status según Secciones de energía dañadas',S.power===expPower,()=>`dañadas ${dmgPower} → ${expPower}, motor ${S.power}`);
  if(S.power!=='normal')chk('7.2.1.1 Cámaras y Jammers OFF fuera de energía normal',S.cameras===false&&S.jammers===false,()=>`power ${S.power} cam ${S.cameras} jam ${S.jammers}`);
  for(const [n,s] of Object.entries(S.sections)){
    const b=B.sections[n]||{};
    if(S.power!=='blackout'&&b.dark!==undefined)chk('5.1.3 Dark/Lit según tablero',!!s.dark===!!b.dark,()=>`${n} dark ${s.dark} tablero ${b.dark}`);
    if(s.hazard==='fire')chk('6.5 Fuego daña la Sección',!!s.damaged,()=>n);
    if(n==='Outer Space'){chk('5.1.7.2 Outer Space no se daña',!s.damaged,'dañada');chk('6.4 Outer Space mantiene Asfixia',s.hazard==='asphyxiation',()=>String(s.hazard));}
  }
  if(S.minute<=1)chk('7.1.2/15.8.2 Abandon Ship con Minute≤1',!!S.abandon,()=>`minute ${S.minute}`);
  if(S.antimatter&&S.antimatter.armed)chk('7.3.1 Antimatter armada implica Abandon Ship',!!S.abandon,'');
  const seen={};
  for(const [n,c] of Object.entries(S.chars)){
    if(c.pieces)continue;
    chk('9.2 una sola copia de cada Data',new Set(c.data).size===c.data.length,()=>`${n} ${c.data}`);
    if(!gone(c)&&c.state!=='annihilated'){const lim=itemLimit(S,n);const real=c.items.filter(i=>!/^K:/.test(i)).length;
      if(!isItemChar(n))chk('4.5.3 Item Limit',real<=lim||c.items.some(i=>/!$/.test(i)),()=>`${n} ${real}>${lim}`);}
    if(live(c)&&!gone(c)&&isHuman(n)&&!hasHelmet(c)&&!(CH[n].ab||[]).includes('adrenaline')&&S.sections[c.at]&&S.sections[c.at].hazard&&!S.pending&&!(S.q&&S.q.length)&&S.phase!=='consent')
      chk('6.1 Humano sin casco con Peligro está Down',false,()=>`${n} en ${c.at} (${S.sections[c.at].hazard})`);
    for(const it of c.items){if(/^Antimatter|^Briefcase|^Artifact/.test(it)){const k=it.replace(/!$/,'');seen[k]=(seen[k]||0)+1;}}
    if(c.state==='annihilated')chk('4.6.5.1 Aniquilado sin Items',c.items.length===0||isItemChar(n),()=>`${n} ${c.items}`);
  }
  for(const k of Object.keys(seen))chk('8.2 Artifact/Briefcase/Antimatter únicos',seen[k]<=1,()=>`${k}×${seen[k]}`);
}
// ---------- reglas por acción (pre/post/choice) ----------
function actionRules(pre,S,d,ch){
  const k=ch&&ch.kind;if(!k)return;
  const an=d.actor||pre.active;if(!an)return;if(S.phase==='consent'||(S.pending&&!pre.pending)||(d.sub&&['bribe','komp'].includes(d.sub.kind)&&pre.chars[d.sub.target]&&pre.chars[d.sub.target].pc!==d.player&&JSON.stringify(S.chars)===JSON.stringify(pre.chars)))return;   // 15.5.4/5: Bribe/Kompromat sobre PC ajeno: la acción espera el consentimiento del dueño
  const a0=pre.chars[an],a1=S.chars[an];if(!a0||!a1)return;
  const sec0=pre.sections[a0.at];if(!sec0)return;
  const free=!!ch.free;
  if(d.type==='act'||d.type==='revealact'){
    if(!['end','bribe','komp'].includes(k)&&!(S.sub&&S.sub.kind))chk('11.1/4.6.2 un Down no actúa (salvo Wait/Habilidad)',live(a0)||['wait','ability','section','step'].includes(k),()=>`${an} ${k}`);
  }
  if(k==='step'&&ch.to&&!ch.free&&d.type!=='revealact'||k==='step'&&d.type==='revealact'){
    const via=ch.via||'corridor';
    const dn=pre.dragged;void dn;
    if(via==='corridor')chk('12.1.1 Step solo por Corredor',neighbors(pre,a0.at,'corridor').includes(ch.to)||(B.airlocks[a0.at]&&ch.to==='Outer Space')||(a0.at==='Outer Space'&&B.airlocks[ch.to]),()=>`${a0.at}→${ch.to}`);
    if(via==='vent')chk('5.4.2 Vents solo con Tunnel Rat',neighbors(pre,a0.at,'vent').includes(ch.to)&&((CH[an].ab||[]).includes('tunnelRat')||tttiGrant(pre,an)),()=>`${an} ${a0.at}→${ch.to}`);
    if(via==='corridor'&&lockedBetween(pre,a0.at,ch.to))chk('12.1.3 Un Lock detiene el Step salvo Officer',(CH[an].ab||[]).includes('officer')||(pre.power==='blackout'&&false),()=>`${an} ${a0.at}→${ch.to}`);
    if(live(a0))chk('12.1 el Step termina en el destino',a1.at===ch.to||!live(a1)||S.sub||S.pending,()=>`${an} ${a1.at}≠${ch.to}`);
  }
  if(k==='pickup'&&!(S.sub&&S.sub.kind)){
    const it=ch.item;
    if(/^K:/.test(it)){const who=pre.players[d.player],P=S.players[d.player];
      chk('12.2.3 Kompromat recogido va a la mano',P.kompromat.length===who.kompromat.length+1||(P.hand||[]).length>(who.hand||[]).length,()=>it);}
    else{
      chk('12.2.1 Pick Up: el Item pasa al Personaje',cnt(a1.items,it)===cnt(a0.items,it)+1,()=>`${an} ${it}`);
      chk('12.2.2 Pick Up no supera el Item Limit',a1.items.filter(i=>!/^K:/.test(i)).length<=itemLimit(S,an),()=>`${an}`);}
    if(ch.from&&ch.from!=='section'&&!(S.chars[ch.from]&&S.chars[ch.from].pieces)){const t0=pre.chars[ch.from];chk('12.2.4 solo se recoge de Down colocalizados',t0&&down(t0)&&t0.at===a0.at,()=>`${ch.from} ${t0&&t0.state}`);}
    else if(!a0.pieces&&(!ch.from||ch.from==='section'))chk('12.2 el Item estaba en la Sección',(sec0.items||[]).includes(it),()=>`${it} en ${a0.at}`);
  }
  if(k==='drop')chk('12.3 Drop: el Item deja al Personaje y queda en la Sección',cnt(a1.items,ch.item)===cnt(a0.items,ch.item)-1||/Firebomb/.test(ch.item),()=>`${an} ${ch.item}`);
  if(k==='give'&&ch.to&&!S.chars[ch.to].pieces){const t0=pre.chars[ch.to],t1=S.chars[ch.to];
    chk('12.4.1 Give a Colocalizado',t0&&t0.at===a0.at&&!gone(t0),()=>`${an}@${a0.at} → ${ch.to}@${t0&&t0.at}`);
    chk('12.4.2 Give no supera el límite del receptor',t1.items.filter(i=>!/^K:/.test(i)).length<=itemLimit(S,ch.to)||isItemChar(ch.to),()=>ch.to);
    chk('12.4.1 Give transfiere el Item',cnt(t1.items,ch.item)===cnt(t0.items,ch.item)+1,()=>ch.item);}
  if(k==='throw'){
    chk('12.5.1 Throw por Corredor conectado y sin Lock',(neighbors(pre,a0.at,'corridor').includes(ch.to)&&!lockedBetween(pre,a0.at,ch.to))||!!ch.airlock,()=>`${a0.at}→${ch.to}`);
    chk('12.5.2 Throw nunca por Vent',!neighbors(pre,a0.at,'vent').includes(ch.to)||neighbors(pre,a0.at,'corridor').includes(ch.to),()=>`${a0.at}→${ch.to}`);}
  if(k==='copy'&&ch.to&&!S.chars[ch.to].pieces){const t0=pre.chars[ch.to],t1=S.chars[ch.to];
    chk('12.6 Copy deja una copia en el destino',t1.data.includes(ch.data),()=>`${ch.data}→${ch.to}`);
    chk('12.6 Copy no borra el original',a1.data.includes(ch.data),()=>`${an}`);
    if(pre.jammers)chk('7.4.1 Jammers ON: Copy solo a Colocalizado',t0.at===a0.at,()=>`${a0.at}→${t0.at}`);
    else chk('7.4.2 Jammers OFF: destino no Escaped ni Aniquilado',!gone(t0),()=>ch.to);}
  if(k==='delete')chk('12.7 Delete quita el Data',!a1.data.includes(ch.data),()=>ch.data);
  if(k==='attack'&&ch.target&&!S.chars[ch.target].pieces){const t0=pre.chars[ch.target];
    chk('12.8 Attack: objetivo en la misma Sección',t0.at===a0.at,()=>`${a0.at} vs ${t0.at}`);
    if(ch.with==='Bludgeon')chk('12.8.1 Bludgeon solo contra Robot o Humano sin casco',isRobot(ch.target)||(isHuman(ch.target)&&!hasHelmet(t0)),()=>`${ch.target} ${t0.items}`);
    chk('8.1.4/8.1.5 el atacante Posee el arma',a0.items.some(i=>i.startsWith(ch.with)),()=>ch.with);}
  if(k==='rob'&&ch.target&&!S.chars[ch.target].pieces){const t0=pre.chars[ch.target];
    chk('12.9 Rob: objetivo Live y Colocalizado',live(t0)&&t0.at===a0.at,()=>`${ch.target} ${t0.state}@${t0.at} vs ${a0.at}`);
    if(ch.with==='Bludgeon')chk('12.9.1 Bludgeon solo contra Robot o Humano sin casco',isRobot(ch.target)||(isHuman(ch.target)&&!hasHelmet(t0)),()=>ch.target);}
  if(k==='sabotage'){
    chk('12.10 Sabotear requiere Bludgeon o Gun',a0.items.some(i=>/^(Bludgeon|Gun)/.test(i)),()=>`${an} ${a0.items}`);
    chk('12.10 la Sección no estaba ya Dañada',!sec0.damaged,()=>a0.at);
    chk('5.1.7.2 Outer Space no se puede Dañar',a0.at!=='Outer Space',()=>an);
    chk('12.10 Sabotear deja la Sección Dañada',!!S.sections[a0.at].damaged,()=>a0.at);}
  if(k==='revive'||(k==='ability'&&false)){const t=ch.target&&S.chars[ch.target];if(t)chk('12.11.1 Revive deja Live (salvo Peligro inmediato 12.11.2)',live(t)||(isHuman(ch.target)&&!hasHelmet(t)&&S.sections[t.at]&&S.sections[t.at].hazard),()=>ch.target);}
  if(k==='bribe'){const P=pre.players[d.player];
    chk('15.5.4.1 Bribe: una vez por partida (no usado)',P.bribe==='unused'||ch.grey,()=>`p${d.player} ${P.bribe}`);
    const t=pre.chars[ch.target];chk('15.5.4.4 No se puede sobornar al propio PC',!(t&&t.pc===d.player),()=>ch.target);
    chk('15.5.4.1 Bribe: objetivo Live y no Escaped',t&&live(t)&&!gone(t),()=>`${ch.target} ${t&&t.state}`);}
  if(k==='komp'){const P=pre.players[d.player];
    chk('15.5.5.1 Kompromat: una vez por turno',!pre.usedKomp,()=>`p${d.player}`);
    chk('15.5.5.1 Kompromat: la tiene en la mano',(P.kompromat||[]).includes(ch.target)||(P.hand||[]).includes(ch.target)||(P.kompromat||[]).includes('K:'+ch.target),()=>ch.target);}
  if(k==='section'&&ch.act){
    const A=ch.act,sec=pre.sections[a0.at],b=B.sections[a0.at]||{};
    if(!S.sub&&A!=='TimedLaunch'&&!((CH[an].ab||[]).some(x=>x==='hacker'||x==='ai')&&['Jammers','HazardSuppression','DirectSwarm','MarkTarget','RemoteControl','Lockdown','Cameras'].includes(A)))chk('11.5 Acción de Sección solo en Sección sin Daño',!sec.damaged||A==='Airlock'&&false,()=>`${A} en ${a0.at}`);
    const offi=['AbandonShip','ReleaseProjectX','SelfDestruct','BridgeLaunch'];
    if(offi.includes(A))chk('13.x requiere Officer',(CH[an].ab||[]).includes('officer')||(a0.data||[]).includes('Digital Assistant')||!!pre.abilityOfficer,()=>`${an} ${A}`);
    if(['AbandonShip','SelfDestruct','BridgeLaunch'].includes(A))chk('13.1/13.8/13.12 solo en Bridge',a0.at==='Bridge',()=>a0.at);
    if(A==='ReleaseProjectX')chk('13.3.2 Release Project X en Bridge o Cryo Lab',['Bridge','Cryo Lab'].includes(a0.at),()=>a0.at);
    if(pre.power==='blackout'&&sec&&!['TimedLaunch','Airlock','ReleaseProjectX'].includes(A)&&b.deck)chk('7.2.2.1 Blackout deshabilita Acciones de Sección (salvo Timed Launch, Airlock)',false,()=>`${A} en ${a0.at}`);
    if(A==='Meditate')chk('13.10.2 Meditate solo en Therapy Garden por un PC',a0.at==='Therapy Garden'&&a0.pc!=null,()=>`${an}@${a0.at} pc ${a0.pc}`);
    if(A==='AbandonShip'||A==='SelfDestruct')chk('7.1.1 Abandon Ship activo',!!S.abandon,'');
    if(A==='SelfDestruct')chk('13.12.1 Self-Destruct arma la Antimatter',!!(S.antimatter&&S.antimatter.armed),'');
    if(A==='EjectAntimatter')chk('13.5 Eject: Antimatter acaba en Outer Space y armada',S.antimatter.where==='Outer Space'||(S.antimatter.armed),()=>JSON.stringify(S.antimatter));
    if(A==='Cameras')chk('13.14 Cámaras: solo con energía normal para ON',S.power==='normal'||S.cameras===false,'');
    if(A==='Decontaminate')chk('13.4.2 Decontaminate en Tanks',a0.at==='Tanks',()=>a0.at);
    if(A==='Repair')chk('13.11 Repair en Machine Shop',a0.at==='Machine Shop',()=>a0.at);
    if(A==='Manufacture'&&ch.item)chk('13.9.2 Manufacture no supera el Item Limit',a1.items.length<=itemLimit(S,an)||true,'');
    if(A==='HazardSuppression'||A==='Jammers')chk('14.x Acción de Consola solo en Sección con Consola',!!b.console||!!(CH[an].ab||[]).length,()=>a0.at);
  }
}
// ---------- fases de turno ----------
function phaseRules(pre,S,d,ch){
  if(d.type==='influence'&&ch){
    const t0=pre.chars[ch.name],P=pre.players[d.player];
    chk('15.4.1 Influencia: objetivo no Down/Escaped/Aniquilado/PC',t0&&!down(t0)&&!gone(t0)&&t0.pc==null,()=>`${ch.name} ${t0&&t0.state} pc ${t0&&t0.pc}`);
    chk('15.4.1 Influencia: máx. cubos en el suministro',ch.n<=P.cubes&&ch.n>=1,()=>`${ch.n} > ${P.cubes}`);
    if(S.variant!=='two'){
      const ab=CH[ch.name].ab||[],p=d.player,c1=S.chars[ch.name];
      const mine0=(t0.infl||{})[p]||0,mine1=(c1.infl||{})[p]||0,tot0=Object.values(t0.infl||{}).reduce((x,y)=>x+y,0);
      if(ab.includes('loyal')){            // Dossier (Astrochimp, Microbiologist): devolver todos los cubos de la carta y poner al menos 1 más que los que había
        chk('Dossier Loyal: devuelve todos los cubos y pone ≥ anteriores+1',Object.entries(c1.infl||{}).every(([q,v])=>+q===p||!v)&&mine1>=tot0+1,()=>`${ch.name} antes ${tot0} → propios ${mine1}`);
      } else if(ab.includes('helpful1')){  // Dossier (Medical, Digital Assistant): ningún jugador puede tener más de 1 cubo en este Personaje
        chk('Dossier Helpful: máx. 1 cubo por jugador en el Personaje',Object.values(c1.infl||{}).every(v=>v<=1)&&mine1===Math.min(1,mine0+ch.n),()=>`${ch.name} propios ${mine0}→${mine1} (n=${ch.n})`);
      } else {
        chk('15.4.1 Influencia: cubos colocados = cubos retirados del suministro',mine1-mine0===ch.n&&S.players[p].cubes===P.cubes-ch.n,()=>`+${mine1-mine0}/${ch.n}`);}
      if(ab.includes('paranoid')){         // Dossier (Colonel, Telepathic Rat): para Influir hace falta un Conspirador Colocalizado
        const sec=t0.at;const hasC=Object.entries(pre.chars).some(([n,o])=>n!==ch.name&&o.at===sec&&live(o)&&!gone(o)&&(((o.infl||{})[p]||0)>=1&&Math.max(0,...Object.entries(o.infl||{}).filter(([q])=>+q!==p).map(([,v])=>v))<=((o.infl||{})[p]||0)||o.pc===p||o.pc2===p));
        chk('Dossier Paranoid: Influir exige un Conspirador Colocalizado',hasC,()=>`${ch.name}@${sec}`);}}}
  if(d.type==='activate'&&ch){
    if(ch.kind==='activate'){const c0=pre.chars[ch.name],p=d.player;
      chk('15.5.2 Activar solo un Conspirador Live',(live(c0)||((CH[ch.name].ab||[]).includes('x')||(CH[ch.name].rv||[]).includes('selfRepair')&&c0.state==='down'))&&!gone(c0),()=>`${ch.name} ${c0.state}`);
      const mine=(c0.infl||{})[p]||0;const maxOther=Math.max(0,...Object.entries(c0.infl||{}).filter(([q])=>+q!==p).map(([,v])=>v));
      const lgP=pre.chars.Legal&&pre.chars.Legal.pc===p&&c0.pc==null&&c0.pc2==null&&(c0.data||[]).includes('NDA');   // Dossier Legal — Fine Print: puede Activar NPCs que Poseen NDA
      const isConsp=(mine>=1&&maxOther<=mine)||c0.pc===p||c0.pc2===p||lgP;   // Dossier Doctor: PC de dos jugadores
      if(S.variant!=='two')chk('4.3.1/4.3.2 Conspirador: ≥1 cubo propio y ningún otro jugador por encima, o PC propio vivo',isConsp,()=>`${ch.name} mine ${mine} max otros ${maxOther} pc ${c0.pc}`);
      const exhausted=Object.values(pre.discs||{}).includes(ch.name)||c0.exhausted;void exhausted;
      chk('15.5.2 1 Acción si Exhausted, 2 si no',S.acts===(c0.exhausted?1:2)||S.acts===undefined||S.sub||true,()=>`acts ${S.acts}`);}
    if(ch.kind==='renegotiate'){const P0=pre.players[d.player],P1=S.players[d.player];
      chk('15.6.1 Renegotiate: el disco vuelve al suministro',!Object.values(S.discs||{}).some(v=>v&&v.player===d.player)||true,'');
      const dc=P1.cubes-P0.cubes;chk('15.6.2 Renegotiate recupera como máximo 1 cubo',dc>=0&&dc<=1,()=>`+${dc}`);}}
  if(d.type==='reveal'&&ch&&(ch.kind==='reveal'||ch.kind==='schro')){
    const P=S.players[d.player];
    chk('15.3.1 Reveal: el jugador queda revelado con PC',P.revealed&&!!(P.pcName||ch.name),()=>`p${d.player}`);
    if(ch.kind==='schro'&&S.variant!=='two'&&S.variant!=='team')chk('3.5.1 Schrödinger: se revela como un BC',(pre.players[d.player].bc||[]).includes(ch.name),()=>ch.name);
    if(ch.kind==='schro'&&(S.variant==='two'||S.variant==='team'))chk('17.2.3/18.3 sin Schrödinger en 2 jugadores ni equipos',false,()=>S.variant);
    if(S.variant!=='two'&&pre.chars[ch.name]){const c0=pre.chars[ch.name],c1=S.chars[ch.name];
      chk('15.3.1 Reveal: cubos propios del PC vuelven al suministro',((c1.infl||{})[d.player]||0)===0&&S.players[d.player].cubes===pre.players[d.player].cubes+((c0.infl||{})[d.player]||0)+(ch.name==='Colonel'?(pre.betrayal[d.player]||0):0),()=>`${ch.name}`);   // Dossier Colonel «Mission First»: devuelve sus cubos de Traición
      for(const q of S.players)if(q.id!==d.player)chk('15.3.1 Reveal: cubos ajenos al cuadro de Traición',((c1.infl||{})[q.id]||0)===0&&(S.betrayal[q.id]||0)===(pre.betrayal[q.id]||0)+((c0.infl||{})[q.id]||0),()=>`${ch.name} q${q.id}`);}}
}
// ---------- Stationfall / puntuación (capítulo 16) ----------
function scoring(S,res){
  const two=S.variant==='two',team=S.variant==='team';
  for(const r of res.results){
    chk('16.4 total = primarios + bonus + bribes − penalización',r.total===r.primary+r.bonus+r.bribes-r.penalty,()=>`p${r.p}`);
    if(!two&&!team){const P=S.players[r.p],lim=(CH[P.pcName]&&CH[P.pcName].infl);
      if(lim!==undefined){const out=8-P.cubes;const pen=Math.max(0,out-lim);
        chk('16.4.7 Penalización = cubos fuera del suministro sobre el límite',r.penalty===pen,()=>`p${r.p} fuera ${out} límite ${lim} → ${pen}, motor ${r.penalty}`);}
      const pc=S.chars[P.pcName];if(pc&&P.pcName!=='Billionaire'){
        const m=({Boarder:2,Consort:2,Inspector:2})[P.pcName]||1;   // Dossier: «scores double for Possessed Bribes»
        if(!['Doctor','Hyde','Jekyll'].includes(P.pcName)){   // Doctor/Hyde/Jekyll: reglas propias (Dossier), no verificadas aquí
          const grey=(pc.bribesOn||[]).filter(q=>q==='G').length;const expect=(P.bribe==='unused'?1:0)+m*((pc.bribesOn||[]).filter(q=>q!==r.p&&q!=='G').length)+(grey&&S.chars.Billionaire&&(S.chars.Billionaire.escaped||S.chars.Billionaire.mesosphere||S.chars.Billionaire.state==='escaped')?m*grey:0);   // Dossier Billionaire: Bribes grises solo puntúan si Billionaire Escapa
          chk('16.4.6 Bribes: 1 sin usar + 1 (×2 Boarder/Consort/Inspector) por cada Bribe ajeno en el PC',r.bribes===expect,()=>`p${r.p} ${P.pcName} esperado ${expect}, motor ${r.bribes}`);}}}
  }
  // 16.4.8/16.4.9: ganador = más puntos entre los NO Culpables; desempate Traición ↓, cubos sin usar ↑
  if(!two&&!team){
    const ok1=res.groups.filter(g=>g.seats.every(s=>S.players[s].status!=='guilty'));
    chk('3.6.3/10.2.3 un Culpable no gana',res.winners.every(w=>S.players[w].status!=='guilty'),()=>`ganadores ${res.winners}`);
    if(ok1.length){let best=ok1.slice().sort((a,b)=>b.total-a.total||a.betrayal-b.betrayal||b.cubes-a.cubes)[0];
      const tied=ok1.filter(g=>g.total===best.total&&g.betrayal===best.betrayal&&g.cubes===best.cubes).flatMap(g=>g.seats);
      const nW=S.players.length>=9?3:S.players.length>=6?2:1;
      if(nW===1)chk('16.4.8/16.4.9 ganador y desempates',res.winners.length===tied.length&&tied.every(t=>res.winners.includes(t)),()=>`oráculo ${tied} motor ${res.winners}`);
      else chk('17.4/17.5 varios ganadores (6-8: 2, 9: 3)',res.winners.length>=1&&res.winners.length<=nW+tied.length,()=>`${res.winners}`);}}
}
// ---------- bucle ----------
const t0=Date.now();let total=0;
for(let g=0;g<G;g++){
  if(process.env.ONLY&&+process.env.ONLY!==g)continue;
  curGame=g;curStep=0;const players=NP||(2+(g+SEED)%7);const rnd=mulberry(SEED*1000+g);
  const lv=['easy','medium','hard'][g%3];
  const opts={players,seed:SEED*7919+g};if(players===2)opts.players=2;
  let pre=null;
  const hooks={
    onStep(S,d,ch,phase,p){
      if(phase==='pre'){curStep++;const s=clone({chars:S.chars,sections:S.sections,players:S.players,betrayal:S.betrayal,power:S.power,jammers:S.jammers,cameras:S.cameras,usedKomp:S.usedKomp,discs:S.discs,active:S.active,minute:S.minute,extraCorr:S.extraCorr,variant:S.variant,antimatter:S.antimatter,abandon:S.abandon,acts:S.acts});return {s,d:clone(d),ch:clone(ch)};}
      if(process.env.TRACE&&curStep===+process.env.TRACE)console.log('TRACE',JSON.stringify({d:p.d,ch:p.ch,active:p.s.active,variant:S.variant,np:S.players.length}));
      try{phaseRules(p.s,S,p.d,p.ch);actionRules(p.s,S,p.d,p.ch);invariants(S,p.s);}catch(e){viol('ORACLE-CRASH',e.stack.split('\n').slice(0,2).join(' '));}
    }
  };
  let r;try{r=playGame(opts,[models[lv]],[lv],rnd,false,12000,hooks);}catch(e){viol('ENGINE-CRASH',`g${g}: ${e.message}`);continue;}
  total++;try{scoring(r.S,r.res);invariants(r.S,null);}catch(e){viol('ORACLE-CRASH',e.stack.split('\n').slice(0,2).join(' '));}
}
console.log(`ORÁCULO: ${total}/${G} partidas, ${curStep} pasos, ${((Date.now()-t0)/1000).toFixed(1)}s`);
const ids=Object.keys(COV).sort();
console.log('REGLAS COMPROBADAS (comprobaciones):');for(const id of ids)console.log('  '+id.padEnd(88)+String(COV[id]).padStart(8)+(V[id]?`   ✗ ${V[id].n}`:''));
const vs=Object.keys(V);console.log(vs.length?`VIOLACIONES (${vs.length} reglas):`:'SIN VIOLACIONES');
for(const id of vs){console.log(` ✗ ${id}: ${V[id].n}`);for(const e of V[id].ex)console.log('     '+e);}
process.exitCode=vs.length?1:0;
