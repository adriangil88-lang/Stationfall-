'use strict';
// Station systems (Reference Manual ch.6-7): hazards, power, Abandon Ship, Antimatter, Jammers, Cameras.
const {BOARD}=require('./core.js');
const A=require('./actions.js');
const POWER=Object.keys(BOARD.sections).filter(s=>BOARD.sections[s].power);

function setupBoard(S){
  for(const [name,d] of Object.entries(BOARD.sections)){
    const sec=S.sections[name];
    sec.hazard=(d.hazard||[]).includes('Asphyxiation')?'asphyxiation':null;
    for(const it of d.setup||[]){
      if(it==='Nanogel2')sec.items.push('Nanogel2');
      else if(it==='Antimatter')sec.items.push('Antimatter');
      else sec.items.push(it);
    }
  }
  S.abandon=false;S.power='normal';S.jammers=true;S.cameras=true;S.markers=[];S.projx={released:false,card:null};
  for(const [a,b] of BOARD.locks_setup.flat?[]:[]){}
  // locks_setup: [[Reactor|Magnetic Containment],[Cryo Lab|Vault X]]
  for(const [a,b] of BOARD.locks_setup){S.sections[a].locked[b]=true;S.sections[b].locked[a]=true;}
  return S;
}
function updatePower(S,note){
  const n=POWER.filter(p=>S.sections[p].damaged).length;
  const prev=S.power;S.power=n>=2?'blackout':n===1?'backup':'normal';
  if(S.power!==prev){
    if(S.power!=='normal'){S.jammers=false;S.cameras=false;}
    if(S.power==='blackout'){ if(!S.abandon)abandonShip(S,{keepLocks:true}); releaseProjX(S); }
    if(prev==='blackout'&&S.power!=='blackout')clearLocks(S);
    note&&note.push({e:'power',from:prev,to:S.power});
  }
}
function clearLocks(S){for(const s of Object.values(S.sections))s.locked={};}
function abandonShip(S,o={}){ if(S.abandon)return; S.abandon=true; if(!o.keepLocks)clearLocks(S); S.log.push({e:'abandonShip'}); }
function releaseProjX(S){ if(S.projx.released)return; S.projx.released=true;S.projxEverReleased=true; S.log.push({e:'projX'}); require('./projx.js').setup(S); }
function damage(S,sec){
  const s=S.sections[sec];if(!s||s.damaged||sec==='Outer Space')return false;   // 5.1.7.2 Outer Space no puede Dañarse
  s.damaged=true; if(sec==='Vault X')releaseProjX(S);
  updatePower(S);return true;
}
function repair(S,sec){const s=S.sections[sec];if(!s.damaged)return false;s.damaged=false;updatePower(S);return true;}
function startFire(S,sec){const s=S.sections[sec];if(s.hazard==='asphyxiation'||sec==='Outer Space')return false;s.hazard='fire';damage(S,sec);return true;}
// 6.1 hazards Down unhelmeted Humans (also Monsters per card)
function applyHazards(S){
  const CL=require('./clones.js');
  for(const c0 of Object.values(S.chars)){
    CL.eachPiece(c0,c=>{ // 6.1 applies to every piece of a multi-piece Character
      if(c.state!=='live'||c.escaped||c.mesosphere)return;const s=S.sections[c.at];if(!s||!s.hazard)return;
      if(A.isType(c.name,'human')&&!A.helmeted(S,c.name)&&!require('./abilities.js').has(S,c.name,'adrenaline')){c.state='down';S.log.push({e:'hazardDown',n:c.name});}
    });
  }
}
function armAntimatter(S,byPlayer){
  if(S.antimatter.armed)return; S.antimatter.armed=true; abandonShip(S);
  S.markers.push({type:'antimatter',player:byPlayer,minute:S.minute-4,placed:S.minute});
}
function darkNow(S,sec){return S.power==='blackout'||S.sections[sec].dark;}
// ---- Antimatter (7.3) ----
function antimatterWhere(S){
  for(const c of Object.values(S.chars)){ if(c.items.includes('Antimatter'))return {type:'char',name:c.name,at:c.mesosphere?'meso':c.at}; }
  for(const [k,sec] of Object.entries(S.sections))if(sec.items.includes('Antimatter'))return {type:'section',at:sec.launched?'meso':k,sec:k};
  return null;
}
// 7.3: moving Antimatter outside Magnetic Containment arms it
function checkAntimatter(S,p){
  if(!S.detonated){const w0=antimatterWhere(S); // 7.3.3: Antimatter that would be Annihilated detonates immediately
    if(w0&&((w0.type==='char'&&S.chars[w0.name].state==='annihilated')||(w0.type==='section'&&S.sections[w0.sec].annihilated))){detonate(S);return;}}
  if(S.antimatter.armed||S.detonated)return;
  const w=antimatterWhere(S);if(w&&w.at!=='Magnetic Containment')armAntimatter(S,p==null?S.cur:p);
}
function detonate(S){ // 7.3.2
  if(S.detonated)return;S.detonated=true;const w=antimatterWhere(S);S.log.push({e:'detonate',w});
  if(!w||(w.at!=='Outer Space'&&w.at!=='meso')){S.detonatedOnBoard=true;if(!S.stationfallStarted)S.detonatedOnBoardBeforeStationfall=true;S.over=true;S.endReason='antimatter';return;}
  if(w.at==='Outer Space'){
    for(const c of Object.values(S.chars))if(c.at==='Outer Space'&&!c.mesosphere){c.state='annihilated';c.items=[];}
    S.sections['Outer Space'].items=[];
    for(const a of Object.keys(BOARD.airlocks))damage(S,a);
  } else { // Mesosphere
    if(w.type==='char'){const c=S.chars[w.name];c.state='annihilated';c.items=[];}
    else {const pod=w.sec;S.sections[pod].annihilated=true;for(const c of Object.values(S.chars))if(c.mesosphere===pod){c.state='annihilated';c.items=[];}S.sections[pod].items=[];}
  }
}
module.exports={antimatterWhere,checkAntimatter,detonate,setupBoard,updatePower,abandonShip,releaseProjX,damage,repair,startFire,applyHazards,armAntimatter,clearLocks,darkNow,POWER};
