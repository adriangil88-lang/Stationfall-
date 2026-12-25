'use strict';
// Basic actions (Reference Manual): Step, Pick Up, Drop, Give, Throw, Down, Repair... (incremental; 'notice' decisions announce auto effects)
const {BOARD,adjacency}=require('./core.js');
const ADJ=adjacency();const AJ=require('./core.js').adjacencyFor;
function steps(S,name){
  const c=S.chars[name],out=[];
  for(const to of (AJ(S).corr[c.at]||[])){
    const lk=S.sections[c.at].locked[to]||S.sections[to].locked[c.at];
    out.push({kind:'step',to,via:'corridor',locked:!!lk});
  }
  return out;
}
function legalSteps(S,name,abil={}){
  const c=S.chars[name];if(c.state!=='live')return[];
  // Locks block Steps through Corridors; Officer passes them (removing them) unless Blackout (12.1.3)
  let o=steps(S,name).filter(s=>!s.locked||abil.officer).map(s=>s.locked?Object.assign({},s,{removeLock:true}):s);
  if(abil.vent)for(const to of (AJ(S).vent[c.at]||[]))o.push({kind:'step',to,via:'vent'});
  // 11.2 Self Preservation: a Human will not Step into a Hazard unhelmeted (100% Down)
  o=o.filter(s=>{const t=S.sections[s.to];if(S.selfPresOff||!t||!t.hazard)return true;
    if(!C[name].types.includes('human'))return true;return helmeted(S,name)||require('./abilities.js').has(S,name,'adrenaline');});
  o=o.filter(s=>{const t=S.sections[s.to];if(!t||!t.pod)return true;const occ=Object.values(S.chars).filter(x=>x.at===s.to&&x.state!=='annihilated'&&(C[x.name].types.includes('human')||C[x.name].types.includes('robot'))).length;return occ<(t.cap||3);}); // 5.5.3 occupancy limit
  // 12.1.2 Dragging: each Colocated Down Character may be Dragged along (once per turn each way)
  const out=[];
  for(const s of o){out.push(s);
    if(!S.dragged)for(const d of Object.values(S.chars))if(d.name!==name&&d.at===c.at&&d.state==='down'&&!d.mesosphere)out.push(Object.assign({},s,{drag:d.name}));}
  return out;
}
function contaminate(S,n,drop){
  const c=S.chars[n];if(c.contaminated)return false;c.contaminated=true;       // never more than 1 Contamination
  if(isTypeEarly(n,'item')||isTypeEarly(n,'data'))return true;
  const lim=itemLimit(S,n);
  if(drop&&c.items.length>lim){const k=c.items.lastIndexOf(drop);if(k>=0&&!drop.endsWith('!')){c.items.splice(k,1);(S.sections[c.at]||{items:[]}).items.push(drop);}}  // Infect: «drop an Item of your choice» (elige quien infecta)
  while(c.items.length>lim){const d=c.items.slice().reverse().find(i=>!i.endsWith('!'));if(!d)break;c.items.splice(c.items.lastIndexOf(d),1);(S.sections[c.at]||{items:[]}).items.push(d);} // Drop is not an Action
  try{require('./systems.js').applyHazards(S);}catch(e){}   // perder el Helmet en un Peligro → Down (6.1)
  S.log.push({e:'contaminated',n});return true;
}
function trapCheck(S,sec,n){ // Claymore: flip each token after a Human, Robot or Monster enters; Down them if it is the trap. No Suspicion/Guilt/Self-Preservation
  for(const t of (S.traps||[]))if(!t.flipped&&t.section===sec){t.flipped=true;S.log.push({e:'trapFlip',section:sec,real:t.real,n});if(t.real&&n){const c=S.chars[n];if(c&&c.state==='live')c.state='down';else if(!c&&S.monster&&S.monster.state==='live'&&S.monster.card!=='Entropy Phantom'&&!(S.monster.card==='Combat Swarm'))S.monster.state='down';}}
}
function enterEffects(S,n){
  const c0=S.chars[n];if(c0&&(isTypeEarly(n,'human')||isTypeEarly(n,'robot')))trapCheck(S,c0.at,n); // Bio Lab: any Character entering is Contaminated (Launch Manual); a Damaged Section's text is disabled
  const c=S.chars[n];
  if(c.at==='Bio Lab'&&!S.sections['Bio Lab'].damaged&&(isTypeEarly(n,'human')||isTypeEarly(n,'robot')))contaminate(S,n);
}
function applyStep(S,name,st){
  const c=S.chars[name];S.log.push({e:'step',name,from:c.at,to:st.to,drag:st.drag});
  if(st.removeLock){delete S.sections[c.at].locked[st.to];delete S.sections[st.to].locked[c.at];}  // Lock removed
  if(st.drag){S.chars[st.drag].at=st.to;S.dragged=true;}
  c.at=st.to;
  enterEffects(S,name);if(st.drag)enterEffects(S,st.drag);
  // carried items travel with the Character (Possession)
  return S;
}
module.exports={trapCheck,steps,legalSteps,applyStep,ADJ,contaminate,enterEffects};

// ---- Basic Actions 12.2-12.12 ----
const {C}=require('./chars.js');
const itemLimit=(S,n)=>((C[n]&&C[n].itemLimit)||3)-(S.chars[n]&&S.chars[n].contaminated&&!isTypeEarly(n,'item')?1:0); // 8.5.1 Contamination takes an Item slot
function isTypeEarly(n,t){return C[n]&&C[n].types.includes(t);}
const isType=(n,t)=>C[n]&&C[n].types.includes(t);
const helmeted=(S,n)=>S.chars[n].items.some(i=>/^Helmet/.test(i));
const has=(S,n,it)=>S.chars[n].items.some(i=>i.replace('!','')===it);
const colocated=(S,n)=>Object.values(S.chars).filter(o=>o.name!==n&&o.at===S.chars[n].at&&o.state!=='escaped'&&o.state!=='annihilated');
const takeItem=(arr,it)=>{const i=arr.indexOf(it);if(i>=0)arr.splice(i,1);return i>=0;};
// Can Characters hold items? Not Data/Item types (Rat cannot Possess) ; Drones etc ok
const canPossess=(S,n)=>!isType(n,'item')&&!isType(n,'data');

const canHoldData=(S,n)=>!isType(n,'item')&&!isType(n,'data');
function basicActions(S,n,abil={}){
  const base=basicActions0(S,n,abil);
  const CL=require('./clones.js');const extra=[];
  for(const X of Object.values(S.chars)){
    if(X.name===n||!CL.isClone(X))continue;
    CL.store(X);const keep=X.cur;const here=S.chars[n].at;
    for(let i=0;i<X.pieces.length;i++){
      if(i===keep)continue;const pc=X.pieces[i];
      if(pc.at!==here||pc.escaped||pc.mesosphere||pc.state==='annihilated')continue;
      CL.swapTo(X,i);
      for(const e of basicActions0(S,n,abil)){if(e.target===X.name||e.to===X.name||e.from===X.name)extra.push(Object.assign({},e,{tp:i}));}
    }
    CL.swapTo(X,keep);CL.store(X);
  }
  return base.concat(extra);
}
function basicActions0(S,n,abil={}){
  const c0=S.chars[n];
  if(c0&&c0.state==='live'&&c0.at==='off'){ // Stowaway: first ever Action must be to Step into any Dark Section
    return Object.keys(S.sections).filter(k=>require('./systems.js').darkNow(S,k)&&k!=='Outer Space'&&!(S.sections[k].pod)).map(to=>({kind:'step',to,via:'start'}));}
  const c=S.chars[n],out=[];if(c.state!=='live'||!S.sections[c.at])return out;
  const sec=S.sections[c.at];
  for(const s of legalSteps(S,n,abil)){out.push(s);}
  if(abil.breach)for(const to of (AJ(S).corr[c.at]||[]))if(S.sections[c.at].locked[to]||S.sections[to].locked[c.at])out.push({kind:'breach',to});
  if(canPossess(S,n)){
    for(const it of new Set(sec.items))if(it.startsWith('K:')||c.items.length<itemLimit(S,n))out.push({kind:'pickup',item:it,from:'section'});
    for(const o of colocated(S,n))if(o.state==='down')for(const it of o.items)if(!it.endsWith('!')&&c.items.length<itemLimit(S,n))out.push({kind:'pickup',item:it,from:o.name});
  }
  for(const it of c.items){
    if(!it.endsWith('!'))out.push({kind:'drop',item:it});
    for(const o of colocated(S,n))if(canPossess(S,o.name)&&o.items.length<itemLimit(S,o.name)&&!it.endsWith('!'))out.push({kind:'give',item:it,to:o.name});
    if(!it.endsWith('!'))for(const s of steps(S,n))if(!s.locked)out.push({kind:'throw',item:it,to:s.to});
  }
  const hasGun=has(S,n,'Gun'),hasBl=has(S,n,'Bludgeon');
  for(const o of colocated(S,n)){
    if(o.state==='live'){
      const AB=require('./abilities.js');
      const lit=!require('./systems.js').darkNow(S,c.at);
      const armored=AB.has(S,o.name,'armored'),fast=AB.has(S,o.name,'fastTalk')&&lit&&isType(n,'human');
      const gunLike=hasGun||AB.has(S,n,'badge');            // Badge: Rob as if Possessing a Gun
      const pk=AB.has(S,n,'peacekeeper')&&!(o.name&&AB.isFugitive(S,o.name))&&!(o.pc!=null&&S.players[o.pc].status!=='innocent'); // Peacekeeper restriction
      if(pk){/* may only Attack Fugitives, Monsters or non-Innocent PCs */}
      else if(hasGun&&!isType(o.name,'item'))out.push({kind:'attack',target:o.name,with:'Gun'});
      else if(hasBl&&!armored&&!fast&&!pk&&(isType(o.name,'robot')||(isType(o.name,'human')&&!helmeted(S,o.name)))&&!(isType(o.name,'item')))out.push({kind:'attack',target:o.name,with:'Bludgeon'});
      if(AB.has(S,n,'brutal')&&hasBl&&!armored&&!fast&&isType(o.name,'human')&&helmeted(S,o.name))out.push({kind:'attack',target:o.name,with:'Bludgeon',brutal:true});
      const robOk=!AB.has(S,o.name,'pride')&&!(armored&&!gunLike&&hasBl); // Pride: cannot be Robbed; Armored: not Robbed by Bludgeon
      if(robOk&&(gunLike||(hasBl&&(isType(o.name,'robot')||(isType(o.name,'human')&&!helmeted(S,o.name))))))out.push({kind:'rob',target:o.name,with:gunLike?'Gun':'Bludgeon'});
    }
    if(o.state==='down'&&c.items.some(i=>/^Nanogel/.test(i))&&(isType(o.name,'human')||isType(o.name,'robot'))){   // 12.11.1: Nanogel (token a 2 o a 1 usos)
      const again=isType(o.name,'human')&&!helmeted(S,o.name)&&sec.hazard&&!require('./abilities.js').has(S,o.name,'adrenaline');   // 12.11.2: no se Revive a un Humano que volvería a quedar Down
      if(!again)out.push({kind:'revive',target:o.name});}
  }
  if((hasGun||hasBl)&&!sec.damaged&&c.at!=='Outer Space'&&!require('./abilities.js').has(S,n,'peacekeeper')&&!(c.at==='Reactor'&&!hasGun&&hasBl&&S.reactorToken))out.push({kind:'sabotage'});
  // 12.6 Copy / 12.7 Delete / 12.9 Rob Data. Characters Possessing NDA may not Copy, Delete, Deliver or be Robbed of Data.
  if(!has(S,n,'NDA_')&&!c.data.includes('NDA')){
    for(const d of c.data){
      const tg=S.players?Object.values(S.chars).filter(o=>o.name!==n&&canHoldData(S,o.name)&&!o.data.includes(d)&&o.state!=='annihilated'&&o.state!=='escaped'&&!o.mesosphere&&S.sections[o.at]&&(o.at===c.at||!S.jammers)):[];
      for(const o of tg)out.push({kind:'copy',data:d,to:o.name});
    }
    if(c.pc!=null)for(const d of c.data)out.push({kind:'delete',data:d});
  }
  for(const o of colocated(S,n))if(o.state==='live'&&(hasGun||has(S,n,'badge')||(hasBl&&(isType(o.name,'robot')||!helmeted(S,o.name))))&&!o.data.includes('NDA')&&canHoldData(S,n))
    for(const d of o.data)if(!c.data.includes(d))out.push({kind:'robdata',target:o.name,data:d});
  out.push({kind:'wait'});
  return out;
}
function applyBasic(S,n,a,p){
  if(a.tp!=null){const CL=require('./clones.js');const nm=a.target||a.to||a.from;const X=S.chars[nm];if(X&&CL.isClone(X)){const keep=X.cur;CL.swapTo(X,a.tp);const b=Object.assign({},a);delete b.tp;applyBasic0(S,n,b,p);CL.swapTo(X,keep);CL.store(X);return;}}
  return applyBasic0(S,n,a,p);
}
function applyBasic0(S,n,a,p){
  const c=S.chars[n],sec=S.sections[c.at];
  switch(a.kind){
   case 'step': return applyStep(S,n,a);
   case 'pickup': {
     const src=a.from==='section'?sec.items:S.chars[a.from].items;
     takeItem(src,a.item);if(a.item.startsWith('K:')){S.players[p==null?S.cur:p].hand.push(a.item.slice(2));}else c.items.push(a.item);break;}
   case 'drop': takeItem(c.items,a.item);sec.items.push(a.item);break;
   case 'give': takeItem(c.items,a.item);S.chars[a.to].items.push(a.item);break;
   case 'throw': takeItem(c.items,a.item);S.sections[a.to].items.push(a.item);break;
   case 'attack': require('./sectionactions.js').downHuman(S,n,a.target,p);
     if(a.brutal){const t=S.chars[a.target],i=t.items.findIndex(x=>/^Helmet/.test(x));if(i>=0)t.items.splice(i,1);const j=c.items.indexOf('Bludgeon');if(j>=0)c.items.splice(j,1);} // Brutal: Annihilate both Bludgeon and Helmet
     break;
   case 'rob': {const t=S.chars[a.target];const cand=t.items.filter(i=>!i.endsWith('!'));
     if(a.item&&cand.includes(a.item)&&c.items.length<itemLimit(S,n)){takeItem(t.items,a.item);c.items.push(a.item);}break;}
   case 'sabotage': require('./systems.js').damage(S,c.at);break; // 5.1.4/7.2: via damage() so Power Status and Vault X update
   case 'revive': {S.chars[a.target].state='live';if(n==='Medical'&&isType(a.target,'human'))S.medTracker=(S.medTracker||0)+1;
     const g2=c.items.indexOf('Nanogel2');if(g2>=0)c.items[g2]='Nanogel';   // 12.11.1: el token pasa de 2 a 1
     else{const g=c.items.findIndex(i=>i==='Nanogel');if(g>=0)c.items.splice(g,1);}   // ya estaba en 1: vuelve al suministro
     break;}
   case 'copy': S.chars[a.to].data.push(a.data);break;
   case 'delete': c.data.splice(c.data.indexOf(a.data),1);break;
   case 'robdata': c.data.push(a.data);break;
   case 'breach': delete S.sections[c.at].locked[a.to];delete S.sections[a.to].locked[c.at];break;
   case 'wait': break;
  }
  S.log.push({e:a.kind,n,a});return S;
}
Object.assign(module.exports,{canHoldData,basicActions,applyBasic,helmeted,has,colocated,itemLimit,isType});
