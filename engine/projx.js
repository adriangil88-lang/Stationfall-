'use strict';
// Project X (7.6) — 8 cards (Character Dossier pp.31-34). Monster = S.monster {at,state}. All steps keep Self-Preservation rules from the cards.
const {BOARD,adjacency}=require('./core.js');
const ADJ=adjacency();const AJ=require('./core.js').adjacencyFor;
const CARDS=['Carnivorous Bioexperiment','Combat Swarm','Death Ray','Entropy Phantom','Grey Goo','Robotic Assassin','Stable Wormhole','Tentacled Monstrosity'];
const FX=()=>require('./effects.js'),Y=()=>require('./systems.js'),A=()=>require('./actions.js');
const isHuman=n=>BOARD&&require('./chars.js').C[n].types.includes('human');
const isRobot=n=>require('./chars.js').C[n].types.includes('robot');
const onBoard=c=>c.at&&!c.mesosphere&&c.state!=='annihilated'&&c.state!=='escaped'&&c.at!=='off';

// graph distance from `from` to every Section; opts: vent, locks (ignore Locks), 
function neighbours(S,sec,o){
  const out=[];
  for(const to of (AJ(S).corr[sec]||[])){const lk=S.sections[sec].locked[to]||S.sections[to].locked[sec];if(lk&&!o.locks)continue;out.push({to,lock:!!lk});}
  if(o.vent)for(const to of (AJ(S).vent[sec]||[]))out.push({to,vent:true});
  return out;
}
function dist(S,from,o={}){
  const d={[from]:0},q=[from];
  while(q.length){const s=q.shift();for(const n of neighbours(S,s,o))if(!(n.to in d)){d[n.to]=d[s]+1;q.push(n.to);}}
  return d;
}
function stepsToward(S,from,targets,o){ // Sections adjacent to `from` that are one Section closer to the closest target (ties -> several)
  if(!targets.length)return[];
  let best=Infinity,res=[];
  for(const n of neighbours(S,from,o)){
    const d=dist(S,n.to,o);let m=Infinity;for(const t of targets)if(t in d)m=Math.min(m,d[t]);
    if(m<best){best=m;res=[n];}else if(m===best)res.push(n);
  }
  const here=dist(S,from,o);let hm=Infinity;for(const t of targets)if(t in here)hm=Math.min(hm,here[t]);
  return best<hm?res:[];
}
function setup(S){
  const c=S.projx.card;S.projx.faceUp=true;
  const M=(extra)=>{S.monster=Object.assign({at:'Vault X',state:'live',card:c},extra||{});};
  switch(c){
   case 'Carnivorous Bioexperiment':case 'Entropy Phantom':case 'Robotic Assassin':case 'Tentacled Monstrosity':M();
     if(c==='Robotic Assassin')S.projx.markTargetAvailable=true;
     if(c==='Tentacled Monstrosity')S.monster.consumed=[];break;
   case 'Combat Swarm':M();S.projx.directSwarm=true;break;
   case 'Death Ray':S.projx.deathRayAt='Array Control';break;
   case 'Grey Goo':S.projx.goo={spread:0,holder:S.cur};break;
   case 'Stable Wormhole':Y().damage(S,'Reactor');S.projx.wormhole=true;wormholeSweep(S);break;
  }
  S.log.push({e:'projXSetup',card:c});
}
// Stable Wormhole: anything in Vault X Escapes
function wormholeSweep(S){
  if(!S.projx.wormhole)return;
  for(const c of Object.values(S.chars))if(c.at==='Vault X'&&!c.mesosphere&&c.state!=='annihilated'){c.escaped=true;c.escVia='wormhole';}
  S.sections['Vault X'].items.forEach(i=>{(S.escItems=S.escItems||[]).push(i);});
}
// ---- distance helpers over live pieces ----
const liveHumans=S=>Object.values(S.chars).filter(c=>c.state==='live'&&isHuman(c.name)&&onBoard(c));
function monsterTurn(S,p){
  const m=S.monster,card=S.projx.card;if(card==='Stable Wormhole')wormholeSweep(S);
  if(card==='Grey Goo'){ if(S.projx.goo.holder===p)gooTurn(S);return; }
  if(!m||m.state!=='live')return;
  const E=FX();
  const choose=(opts,text)=>{ if(opts.length===1){m.at=opts[0];return;} E.push(S,{kind:'choice',id:'monsterStep',player:p,text,options:opts}); };
  switch(card){
   case 'Carnivorous Bioexperiment':{
     const prey=Object.values(S.chars).filter(c=>c.state==='live'&&isHuman(c.name)&&c.at===m.at&&onBoard(c));
     if(prey.length){ if(prey.length===1)prey[0].state='down'; else E.push(S,{kind:'choice',id:'monsterDown',player:p,text:'Carnivorous Bioexperiment must Down a Live Colocated Human',options:prey.map(x=>x.name)}); return; }
     const targets=liveHumans(S).map(c=>c.at);
     let st=stepsToward(S,m.at,targets,{vent:true}).filter(n=>!(S.sections[n.to].hazard)); // Self-Preservation: will not step into a Hazard
     if(st.length)choose(st.map(n=>n.to),'Carnivorous Bioexperiment steps one Section closer to the closest Live Human');
     break;}
   case 'Entropy Phantom':{
     // cubes on Colocated Characters -> Betrayal
     const withCubes=Object.values(S.chars).filter(c=>c.at===m.at&&onBoard(c)&&Object.keys(c.infl).length);
     for(const o of Object.values(S.chars))if(o.at===m.at)o.data=[]; // Data Colocated is Deleted immediately
     if(withCubes.length){const opts=[];for(const c of withCubes)for(const q in c.infl)opts.push(c.name+'|'+q);
       E.push(S,{kind:'choice',id:'entropyCube',player:p,text:'Entropy Phantom eats memories: move a cube from a Colocated Character to Betrayal',options:opts});return;}
     const w=Y().antimatterWhere(S);
     const tgt=(S.detonated||!w)?'Magnetic Containment':(w.at||'Magnetic Containment');
     const st=stepsToward(S,m.at,[tgt],{vent:true,locks:true});
     if(m.at===tgt||!st.length){ if(m.at===tgt&&w&&!S.detonated){Y().armAntimatter(S,p);m.state='annihilated';} return; }
     choose(st.map(n=>n.to),'Entropy Phantom steps one Section closer to Antimatter');
     if(m.at===tgt&&!S.detonated&&w&&w.at===tgt){Y().armAntimatter(S,p);m.state='annihilated';}
     break;}
   case 'Robotic Assassin':{
     const mk=S.projx.markOn;const mc=mk&&S.chars[mk];
     if(!mc||mc.state!=='live'||!onBoard(mc))return; // mark only on a Live Unescaped Human or Robot
     if(mc.at===m.at){mc.state='down';return;}
     const st=stepsToward(S,m.at,[mc.at],{locks:true});
     if(st.length){ if(st.length===1){applyMonsterMove(S,st[0]);} else E.push(S,{kind:'choice',id:'monsterStep',player:p,text:'Robotic Assassin steps toward the marked target',options:st.map(n=>n.to)});}
     break;}
   case 'Tentacled Monstrosity':{
     const here=Object.values(S.chars).filter(c=>c.at===m.at&&onBoard(c)&&!(m.consumed||[]).includes(c.name));
     const items=S.sections[m.at].items.filter(i=>!i.startsWith('K:'));
     const opts=here.map(c=>c.name).concat(items.map(i=>'item:'+i));
     if(opts.length){E.push(S,{kind:'choice',id:'consume',player:p,text:'Tentacled Monstrosity consumes a Colocated Character or Unpossessed Item',options:opts});return;}
     // else move one adjacent Character or Unpossessed Item here
     const adj=[];for(const n of neighbours(S,m.at,{locks:false})){for(const c of Object.values(S.chars))if(c.at===n.to&&onBoard(c)&&!(m.consumed||[]).includes(c.name))adj.push(c.name);for(const i of S.sections[n.to].items)if(!i.startsWith('K:'))adj.push('item:'+i+'@'+n.to);}
     if(adj.length){E.push(S,{kind:'choice',id:'pull',player:p,text:'Tentacled Monstrosity pulls an adjacent Character or Item into its Section',options:adj});return;}
     const hum=Object.values(S.chars).filter(c=>isHuman(c.name)&&onBoard(c)&&!(m.consumed||[]).includes(c.name)).map(c=>c.at);
     const st=stepsToward(S,m.at,hum,{locks:true});
     if(st.length)choose(st.map(n=>n.to),'Tentacled Monstrosity steps toward the closest unconsumed Human');
     break;}
  }
}
function applyMonsterMove(S,n){const m=S.monster;
  if(n.lock){delete S.sections[m.at].locked[n.to];delete S.sections[n.to].locked[m.at];}
  m.at=n.to;}
function gooTurn(S){
  const g=S.projx.goo,d=dist(S,'Vault X',{locks:true});
  for(const c of Object.values(S.chars))if(onBoard(c)&&c.at in d&&d[c.at]<=g.spread){
    const i=c.items.findIndex(x=>/^Helmet/.test(x));
    if(i>=0)c.items.splice(i,1);else if(c.state==='live'&&(isHuman(c.name)||true))c.state='down';
  }
  if(S.power!=='blackout')g.spread++;
  if(g.spread>=5){S.over=true;S.endReason='goo';}
}
// choices for monsters
const H={
  monsterStep(S,q,ch){S.monster.at=ch;},
  monsterDown(S,q,ch){S.chars[ch].state='down';},
  entropyCube(S,q,ch){const [n,p]=ch.split('|');const c=S.chars[n];c.infl[p]--;if(!c.infl[p])delete c.infl[p];S.betrayal[p]=(S.betrayal[p]||0)+1;},
  consume(S,q,ch){const m=S.monster;
    if(ch.startsWith('item:')){const it=ch.slice(5);const a=S.sections[m.at].items;a.splice(a.indexOf(it),1);m.items=(m.items||[]).concat(it);}
    else{const c=S.chars[ch];m.consumed.push(ch);c.consumedBy='Tentacled Monstrosity';if(isHuman(ch)&&!c.items.some(i=>/^Helmet/.test(i)))c.state='down';}},
  pull(S,q,ch){const m=S.monster;
    if(ch.startsWith('item:')){const [it,from]=ch.slice(5).split('@');const a=S.sections[from].items;a.splice(a.indexOf(it),1);S.sections[m.at].items.push(it);}
    else{S.chars[ch].at=m.at;const AXm=require('./actions.js');AXm.enterEffects(S,ch);require('./systems.js').applyHazards(S);}}, // entering a Section applies its effects; 6.1 Hazards act immediately
  markTarget(S,q,ch){S.projx.markOn=ch;},
};
// Combat Swarm control (Console Action): one Step (up to 2 Sections, Vents ok, no Locks), Attack (as Gun) or Jury Rig. No Suspect.
function swarmOptions(S){
  const m=S.monster,out=[];if(!m||m.state!=='live')return out;
  const d=dist(S,m.at,{vent:true});
  for(const [sec,k] of Object.entries(d))if(k>=1&&k<=2&&sec!=='Outer Space')out.push('step:'+sec);
  const dn=Object.values(S.chars).filter(c=>onBoard(c)&&c.at===m.at&&c.state==='down'&&(isHuman(c.name)||isRobot(c.name))&&!c.mesosphere);
  if(dn.length){const d2=dist(S,m.at,{});for(const [sec,k] of Object.entries(d2))if(k>=1&&k<=2&&sec!=='Outer Space')for(const c of dn)out.push('drag:'+sec+'|'+c.name);} // Step (including Drag): no Vents when Dragging
  for(const c of Object.values(S.chars))if(onBoard(c)&&c.at===m.at&&c.state==='live'&&(isHuman(c.name)||isRobot(c.name)))out.push('attack:'+c.name);
  for(const c of Object.values(S.chars))if(onBoard(c)&&c.at===m.at&&c.state==='down'&&isRobot(c.name))out.push('repair:'+c.name);
  if(S.sections[m.at].damaged)out.push('repair:#'+m.at);
  out.push('none');return out;
}
function swarmControl(S,p){FX().push(S,{kind:'choice',id:'swarmAct',player:p,text:'Combat Swarm: Step (up to 2 Sections), Attack (as Gun) or Jury Rig',options:swarmOptions(S)});}
function swarmApply(S,q,ch){
  const m=S.monster;if(ch==='none')return;const i=ch.indexOf(':'),k=ch.slice(0,i),v=ch.slice(i+1);
  if(k==='drag'){const [sec,nm]=v.split('|');m.at=sec;S.chars[nm].at=sec;if(sec==='Magnetic Containment'&&!S.sections[sec].damaged)m.state='down';try{require('./actions.js').enterEffects(S,nm);}catch(e){}}
  else if(k==='step'){m.at=v;if(v==='Magnetic Containment'&&!S.sections[v].damaged)m.state='down';}
  else if(k==='attack'){S.chars[v].state='down';}
  else if(k==='repair'){if(v[0]==='#')Y().repair(S,v.slice(1));else S.chars[v].state='live';}
}
H.swarmAct=swarmApply;
module.exports={CARDS,setup,monsterTurn,H,dist,stepsToward,wormholeSweep,neighbours,swarmControl,swarmOptions};
