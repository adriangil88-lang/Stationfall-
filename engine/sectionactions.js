'use strict';
// Section & Console actions (ch.13-14), Data (ch.9), Suspicion & Guilt (ch.10).
const {BOARD,adjacency}=require('./core.js');
const A=require('./actions.js'),Y=require('./systems.js');
const ADJ=adjacency();const AJ=require('./core.js').adjacencyFor;
const hasAbil=(S,n,ab)=>{const {C}=require('./chars.js');return C[n]&&C[n].ab.includes(ab)||(S.chars[n].pc!=null&&C[n]&&C[n].rv.includes(ab));};
const hasDA=(S,c)=>!!(S.chars['Digital Assistant']&&c&&c.data&&c.data.includes('Digital Assistant'));
const isOfficer=(S,n)=>hasAbil(S,n,'officer')||(S.grantOfficer||[]).includes(n)||hasDA(S,S.chars[n]); // DA: Characters Possessing it have Officer for Section actions

// ---- Suspicion ----
function becomeSuspect(S,p){const P=S.players[p];if(P.status==='innocent'){P.status='suspect';S.log.push({e:'suspect',p});}}
// Lit + Cameras ON (10.1.2); Live Streams: with Jammers OFF, Billionaire's and Fletcher's Sections act as Lit with Cameras ON
function witnessed(S,sec){
  if(!Y.darkNow(S,sec)&&S.cameras)return true;
  const AB=require('./abilities.js');
  if(!S.jammers&&S.chars['Billionaire']&&AB.has(S,'Billionaire','liveStreams')){
    if(S.chars['Billionaire'].at===sec)return true;
    const f=Object.entries(S.sections).find(([k,v])=>v.items.includes('Fletcher'));if(f&&f[0]===sec)return true;
    const hf=Object.values(S.chars).find(o=>o.items.includes('Fletcher'));if(hf&&hf.at===sec)return true;}
  return false;
}
function downHuman(S,actor,target,playerActing){ // 10.1.2
  const t=S.chars[target];t.state='down';
  const AB=require('./abilities.js');
  if(AB.isFugitive(S,actor)||AB.isFugitive(S,target))return; // Fugitive: no Suspect for actions with or against
  if(playerActing!=null&&A.isType(target,'human')&&witnessed(S,t.at)){
    // Mimic Frameup: the active player may choose another player who has a Colocated Conspirator to become Suspect instead
    if(AB.has(S,actor,'mimicFrameup')){
      const T=require('./turn.js'),opts=['(me)'];
      for(const P of S.players)if(P.id!==playerActing&&Object.values(S.chars).some(o=>o.at===t.at&&T.isConsp(S,o,P.id)))opts.push(P.id+':'+P.id);
      if(opts.length>1){require('./effects.js').push(S,{kind:'choice',id:'mimicFrameup',player:playerActing,text:'Mimic Frameup: who becomes Suspect?',options:opts,data:{actor:playerActing}});return;}
    }
    becomeSuspect(S,playerActing);}
}
function transmitEvidenceToAuthorities(S,p){ // 10.2.1
  for(const q of S.players)if(q.id!==p&&q.status==='suspect')q.status='guilty';
}
// ---- Pods ----
function podOccupants(S,pod){return Object.values(S.chars).filter(c=>c.at===pod&&c.state!=='annihilated');}
function podMet(S,pod){
  const s=S.sections[pod];if(s.launched||s.annihilated)return false;
  const occ=podOccupants(S,pod);if(!occ.length)return false;
  const AB=require('./abilities.js');
  if(s.variant==='medevac')return occ.some(c=>c.state==='down'&&A.isType(c.name,'human'));            // Medevac: occupied by a Down Human, Abandon Ship not required
  if(!S.abandon&&!occ.some(c=>hasDA(S,c)))return false;                                                    // all other Pods: Abandon Ship (not required if a Character Possesses Digital Assistant)
  if(s.variant==='legal')return occ.filter(c=>c.state==='live').every(c=>c.data.includes('NDA'));        // + all Live Occupants Possess NDA
  if(s.variant==='inspector')return occ.some(c=>c.name==='Inspector'||(c.state==='live'&&AB.has(S,c.name,'juryRig'))); // Inspector Shuttle
  return true;
}
function podFull(S,pod){return podOccupants(S,pod).filter(c=>A.isType(c.name,'human')||A.isType(c.name,'robot')).length>=(S.sections[pod].cap||3);}
function launchPod(S,pod){
  const s=S.sections[pod];if(s.damaged){annihilatePod(S,pod);return;}
  s.launched=true;for(const c of podOccupants(S,pod))c.mesosphere=pod; S.log.push({e:'launch',pod});
}
function annihilatePod(S,pod){S.sections[pod].annihilated=true;for(const c of podOccupants(S,pod)){c.state='annihilated';c.items=[];}}   // 4.6.5.1: sus Ítems también se Aniquilan

const PODS=Object.keys(BOARD.sections).filter(k=>BOARD.sections[k].pod);
const podsOf=S=>Object.keys(S.sections).filter(k=>S.sections[k].pod);

// ---- Section action list for a Character (who is in an undamaged Section) ----
function sectionActions(S,n,abil={}){
  const c=S.chars[n],out=[];if(c.state!=='live')return out;
  const sec=S.sections[c.at];if(!sec)return out;
  const d=BOARD.sections[c.at]||{};
  const human=A.isType(n,'human'),robot=A.isType(n,'robot');
  const blackout=S.power==='blackout';
  const push=(k,x={})=>out.push(Object.assign({kind:'section',act:k},x));
  const allowedB=k=>!blackout||k==='TimedLaunch'||k==='Airlock';
  const undamaged=!sec.damaged;
  if(undamaged&&!blackout){
    const acts=d.act||[];
    if(c.at==='Shred Room'&&c.pc==null||c.at==='Shred Room')for(const [sn,sc] of Object.entries(S.sections))if(sn!=='Outer Space')for(const it of new Set(sc.items))if(/^K:/.test(it))push('DataMine',{from:sn,item:it}); // Shred Room: Pick Up Kompromat from anywhere On Board
    if(c.at==='Mainframe'&&S.chars['Digital Assistant']&&!c.data.includes('Digital Assistant')&&A.isType(n,'data')===false&&A.canHoldData&&A.canHoldData(S,n))push('Manufacture',{data:'Digital Assistant'}); // Mainframe: Manufacture Digital Assistant
    for(const a of acts){
      const base=a.replace(/\(.*\)/,''),req=(a.match(/\((.*)\)/)||[])[1];
      if(req==='Officer'&&!isOfficer(S,n))continue;
      if(req==='PC only'&&c.pc==null)continue;
      switch(base){
       case 'AbandonShip': if(!S.abandon)push('AbandonShip');break;
       case 'ReleaseProjectX': if(!S.projx.released)push('ReleaseProjectX');break;
       case 'SelfDestruct': push('SelfDestruct');break;
       case 'BridgeLaunch': if(S.abandon)push('BridgeLaunch');break;
       case 'Transmit': for(const dt of c.data)for(const off of ['authorities','news'])push('Transmit',{data:dt,offsite:off});break;
       case 'Decontaminate': for(const o of Object.values(S.chars))if(o.at===c.at&&o.contaminated)push('Decontaminate',{target:o.name});break;
       case 'EjectAntimatter': if(sec.items.includes('Antimatter'))push('EjectAntimatter');break;
       case 'Meditate': push('Meditate');break;
       case 'Repair': for(const o of Object.values(S.chars))if(o.at===c.at&&o.state==='down'&&A.isType(o.name,'robot'))push('Repair',{target:o.name});break;
       case 'Cameras': if(Y.POWER.every(p=>!S.sections[p].damaged))push('Cameras',{to:!S.cameras});else if(S.cameras)push('Cameras',{to:false});break;
       case 'ManufactureEvidence': if(!c.data.includes('Evidence'))push('Manufacture',{data:'Evidence'});break;
       case 'ManufactureXSecret': if(!c.data.includes('XSecret'))push('Manufacture',{data:'XSecret'});break;
       case 'ManufactureNanogel': if(c.items.length<A.itemLimit(S,n))push('Manufacture',{item:'Nanogel2'});break;
       case 'ManufactureFirebomb': if(c.items.length<A.itemLimit(S,n))push('Manufacture',{item:'Firebomb'});break;
       case 'ManufactureHelmetBludgeon': if(c.items.length<A.itemLimit(S,n)){push('Manufacture',{item:'Helmet'});push('Manufacture',{item:'Bludgeon'});}break;
       case 'ManufactureGun': if(c.items.length<A.itemLimit(S,n))push('Manufacture',{item:'Gun'});break;
       case 'SectionLaunch': break;
      }
    }
  }
  // 14: Console Actions. 7.2.2.1 solo desactiva las Acciones de SECCIÓN en Blackout (las de Consola, 11.6/14, son otra clase): siguen disponibles
  if(undamaged&&d.console){
    for(const sn of Object.keys(S.sections))if(S.sections[sn].hazard&&sn!=='Outer Space')push('HazardSuppression',{section:sn});
    if(S.jammers||Y.POWER.every(p=>!S.sections[p].damaged))push('Jammers',{to:!S.jammers}); // 7.2.1.1 cannot be turned ON while a Power Section is Damaged
  }
  // Cargo Claw (Troubleshooter): any Character may Grip from the connected Section: Pick Up an Item in Outer Space or Down a Character in Outer Space
  if(S.cargoClaw&&c.at===S.cargoClaw&&undamaged&&!blackout){
    if(A.itemLimit(S,n)>c.items.length)for(const it of new Set(S.sections['Outer Space'].items))if(!it.startsWith('K:'))push('Grip',{item:it});
    for(const o of Object.values(S.chars))if(o.at==='Outer Space'&&o.state==='live'&&!o.mesosphere&&(A.isType(o.name,'human')||A.isType(o.name,'robot')))push('Grip',{target:o.name});
  }
  // Rocket Wings Launch (Daredevil in game): Possess Rocket Wings in Outer Space -> Escape (Humans still need a Helmet)
  if(c.at==='Outer Space'&&S.chars['Daredevil']&&c.items.includes('Rocket Wings')&&(!A.isType(n,'human')||A.helmeted(S,n)))push('RocketWingsLaunch');
  // Death Ray (Project X): any Human or Robot in Array Control; not if Reactor or Array Control Damaged
  if(S.projx&&S.projx.card==='Death Ray'&&S.projx.released&&c.at==='Array Control'&&!S.sections['Reactor'].damaged&&!S.sections['Array Control'].damaged&&(human||robot)&&!blackout){
    for(const off of ['authorities','news'])push('DeathRay',{target:{offsite:off}});
    for(const pod of podsOf(S))if(S.sections[pod].launched&&!S.sections[pod].annihilated)push('DeathRay',{target:{pod}});
    if(S.rescueShip)push('DeathRay',{target:{ship:true}});
  }
  // Section Launch: in a Section connected to an occupied Pod meeting requirement
  if(!blackout&&undamaged)for(const pod of podsOf(S))if((AJ(S).corr[c.at]||[]).includes(pod)&&podMet(S,pod))push('SectionLaunch',{pod});
  // Timed Launch: inside a Pod that met requirement
  if(podsOf(S).includes(c.at)&&podMet(S,c.at))push('TimedLaunch',{pod:c.at});
  // Airlock 13.13
  if(c.at==='Outer Space'||(d.airlock)){
    const dir=BOARD.airlocks[c.at];
    const dragPick=()=>S.dragged?[]:Object.values(S.chars).filter(o=>o.name!==n&&o.at===c.at&&o.state==='down'&&!o.mesosphere&&!o.pieces).map(o=>o.name);   // 13.13.1 / 12.1.2: Drag como parte del Step (una vez por turno)
    const throwable=c.items.filter(i=>!/!$/.test(i));                                                                                                      // 13.13.1 / 12.5.3: Throw por el Airlock (no Integral)
    if(c.at==='Outer Space'){ for(const a of Object.keys(BOARD.airlocks))if(BOARD.airlocks[a]==='both'&&!S.sections[a].damaged){push('Airlock',{dir:'in',to:a});for(const dn of dragPick())push('Airlock',{dir:'in',to:a,drag:dn});for(const it of new Set(throwable))push('Airlock',{dir:'throw',to:a,item:it});} }
    else if((dir==='out'||dir==='both')&&undamaged){push('Airlock',{dir:'out',to:'Outer Space'}); // 5.1.4 a Damaged Section's Action is disabled
      for(const dn of dragPick())push('Airlock',{dir:'out',to:'Outer Space',drag:dn});for(const it of new Set(throwable))push('Airlock',{dir:'throw',to:'Outer Space',item:it});}
    if(d.airlock&&(undamaged||c.at==='Outer Space'))for(const o of Object.values(S.chars))if(o.at===c.at&&o.state==='down'&&o.name!==n)push('Airlock',{dir:'eject',target:o.name});
  }
  return out;
}
function consoleActions(S){
  const out=[];
  for(const sn of Object.keys(S.sections))if(S.sections[sn].hazard&&sn!=='Outer Space')out.push({kind:'section',act:'HazardSuppression',section:sn});
  if(S.power==='normal'||S.jammers)out.push({kind:'section',act:'Jammers',to:!S.jammers});
  const px=S.projx||{};
  if(px.directSwarm&&S.monster&&S.monster.state==='live')out.push({kind:'section',act:'DirectSwarm'});            // Combat Swarm
  if(px.markTargetAvailable&&S.power!=='blackout'||px.markTargetAvailable)for(const c of Object.values(S.chars))if(c.state==='live'&&!c.mesosphere&&c.at!=='off'&&c.state!=='escaped'&&!c.escaped&&(A.isType(c.name,'human')||A.isType(c.name,'robot'))&&px.markOn!==c.name)out.push({kind:'section',act:'MarkTarget',target:c.name}); // Robotic Assassin
  if(S.chars['Drones'])for(const i of require('./clones.js').livePieces(S.chars['Drones']))out.push({kind:'section',act:'RemoteControl',drone:i,at:S.chars['Drones'].pieces[i].at});
  if(S.chars['Digital Assistant']&&!S.abandon)out.push({kind:'section',act:'Lockdown'});
  return out;
}
function applySection(S,n,a,p){
  const c=S.chars[n],sec=S.sections[c.at];
  switch(a.act){
   case 'AbandonShip': Y.abandonShip(S);break;
   case 'ReleaseProjectX': Y.abandonShip(S);Y.releaseProjX(S);break;
   case 'SelfDestruct': Y.armAntimatter(S,p);break;
   case 'BridgeLaunch': for(const pod of podsOf(S))if(podMet(S,pod))launchPod(S,pod);break;
   case 'Transmit': S.offsites=S.offsites||{authorities:[],news:[]};
     if(!S.offsites[a.offsite].includes(a.data))S.offsites[a.offsite].push(a.data);
     if(a.data==='Evidence'&&a.offsite==='authorities')transmitEvidenceToAuthorities(S,p);break;
   case 'Decontaminate': S.chars[a.target].contaminated=false;break;
   case 'EjectAntimatter': {const i=sec.items.indexOf('Antimatter');sec.items.splice(i,1);S.sections['Outer Space'].items.push('Antimatter');Y.armAntimatter(S,p);break;}
   case 'Meditate': {const pl=c.pc;for(const o of Object.values(S.chars)){if(o.infl[pl]&&o.betrayal)o.infl[pl]+=0;}S.betrayal=S.betrayal||{};S.players[pl].cubes+=(S.betrayal[pl]||0);S.betrayal[pl]=0;break;}
   case 'Repair': S.chars[a.target].state='live';break;
   case 'Cameras': S.cameras=a.to;break;
   case 'Manufacture': if(a.data)c.data.push(a.data);else c.items.push(a.item);break;
   case 'HazardSuppression': {const s=S.sections[a.section];if(s.hazard==='fire')s.hazard='asphyxiation';else s.hazard=null;break;}
   case 'Jammers': S.jammers=a.to;break;
   case 'SectionLaunch': launchPod(S,a.pod);break;
   case 'DeathRay': { // fires: Damages Reactor; target Annihilated with everything on it. No Suspicion.
     Y.damage(S,'Reactor');const t=a.target;
     if(t.offsite){S.offsites=S.offsites||{authorities:[],news:[]};S.offsites[t.offsite]=[];S.annihilatedOffsites=(S.annihilatedOffsites||[]).concat(t.offsite);
       if(t.offsite==='authorities')for(const P of S.players)if(P.status==='guilty')P.status='suspect';}  // Guilty players return to Suspect
     else if(t.pod)annihilatePod(S,t.pod);
     else if(t.ship){S.rescueShip=null;S.shipAnnihilated=true;}
     S.projx.rayFired=true;break;}
   case 'Grip': if(a.item){const i=S.sections['Outer Space'].items.indexOf(a.item);S.sections['Outer Space'].items.splice(i,1);c.items.push(a.item);}else S.chars[a.target].state='down';break;
   case 'RocketWingsLaunch': c.escaped=true;break;
   case 'DataMine': {const arr=S.sections[a.from].items;arr.splice(arr.indexOf(a.item),1);S.players[p].hand.push(a.item.slice(2));break;}
   case 'DirectSwarm': require('./projx.js').swarmControl(S,p);break;
   case 'MarkTarget': S.projx.markOn=a.target;break;
   case 'Lockdown': require('./effects.js').push(S,{kind:'choice',id:'lockdown',player:p,text:'Lockdown: add, move or remove a Lock on any Corridor',options:['add','move','remove'],data:{step:0}});break;
   case 'TimedLaunch': S.markers.push({type:'launch',player:p,pod:a.pod,placed:S.minute});break;
   case 'Airlock':
     if(a.dir==='throw'){const k=c.items.indexOf(a.item);if(k>=0){c.items.splice(k,1);S.sections[a.to].items.push(a.item);}}   // 13.13.1 Throw
     else if(a.dir==='out'||a.dir==='in'){const to=a.dir==='out'?'Outer Space':a.to;
       if(a.drag){S.chars[a.drag].at=to;S.dragged=true;}c.at=to;A.enterEffects(S,n);if(a.drag)A.enterEffects(S,a.drag);}
     else if(a.dir==='eject'){S.chars[a.target].at='Outer Space';}
     break;
  }
  S.log.push({e:'section',n,a});return S;
}
Object.assign(module.exports,{podsOf,podFull,consoleActions,sectionActions,applySection,becomeSuspect,downHuman,podMet,launchPod,PODS,isOfficer,hasAbil});
