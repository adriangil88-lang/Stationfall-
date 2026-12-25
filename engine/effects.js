'use strict';
// Effect queue: one-time effects (Reveal Powers etc.) that need a player's choice or an announcement.
// S.q = [{kind:'choice'|'notice', id, player, text, options, data}]. turn.getDecision serves S.q[0] first.
const {C}=require('./chars.js');
const AB=require('./abilities.js');
const SA=require('./sectionactions.js');
const A=require('./actions.js');
const push=(S,e)=>{S.q=S.q||[];S.q.push(e);};
const humanLike=n=>C[n]&&(C[n].types.includes('human')||n==='Astrochimp');
const grant=(S,p,n,it)=>{ // gain an Item; if at the Item Limit drop one chosen by the revealing player (first non-Integral as default choice handled by UI later)
  const c=S.chars[n];
  if(c.items.length>=A.itemLimit(S,n)){
    const opts=[...new Set(c.items.filter(i=>!i.endsWith('!')))];
    if(!opts.length)return;
    if(opts.length>1){push(S,{kind:'choice',id:'grantDrop',player:p,text:`Reveal Power: ${n} está en su límite de Objetos. Elige qué Objeto suelta (4.5.3.1) para recibir ${it}`,options:opts,data:{n,it}});return;}
    c.items.splice(c.items.indexOf(opts[0]),1);S.sections[c.at].items.push(opts[0]);}
  c.items.push(it);
};
// ---- Reveal Powers: effects at Reveal (4.4.4, 15.3.2). Each may queue decisions. ----
const onReveal={
  authorizedForce(S,p,n){S.granted=S.granted||{};},
  secretCache(S,p,n){const cands=[n].concat(Object.values(S.chars).filter(o=>o.name!==n&&o.state==='live'&&require('./turn.js').isConsp(S,o,p)).map(o=>o.name)).filter(x=>A.isType(x,'human')||A.isType(x,'robot'));
    push(S,{kind:'choice',id:'secretCache',player:p,text:'Secret Cache: you or one of your Conspirators gains a Helmet',options:cands});},
  overload(S,p,n){const opts=Object.keys(S.sections).filter(k=>k!=='Outer Space'&&!S.sections[k].launched&&!S.sections[k].annihilated);
    push(S,{kind:'choice',id:'overload',player:p,text:'Overload: place a time marker in any Unescaped Section',options:opts});},
  missile(S,p,n){if(S.jammers||S.markers.some(m=>m.type==='missile'))return; // only with Jammers OFF; one inbound Missile at a time
    const opts=Object.keys(S.sections).filter(k=>k!=='Outer Space'&&!S.sections[k].launched&&!S.sections[k].annihilated);
    push(S,{kind:'choice',id:'missile',player:p,text:'Missile: place a time marker on an Unescaped Section',options:opts});},
  extricate(S,p,n){S.pirate=true;},
  claymore(S,p,n){const opts=Object.keys(S.sections).filter(k=>k!=='Outer Space'&&!S.sections[k].launched&&!S.sections[k].annihilated);S.traps=[];
    push(S,{kind:'choice',id:'claymore',player:p,text:'Claymore: place the TRAP token in a Section (you peek: 1 trap + 2 blanks, all face-down)',options:opts,data:{step:0,used:[]}});},
  offshoreShenanigans(S,p,n){const P=S.players[p];P.bribe='unused';for(const c of Object.values(S.chars))if(c.bribesOn)c.bribesOn=c.bribesOn.filter(x=>x!==p);},
  fakeArtifact(S,p,n){ // Artifact moves to Doctor unless Possessed by a PC, even if Annihilated
    const holder=Object.values(S.chars).find(o=>o.items.includes('Artifact'));
    if(holder&&holder.pc!=null)return;
    if(holder)holder.items.splice(holder.items.indexOf('Artifact'),1);
    for(const sec of Object.values(S.sections)){const i=sec.items.indexOf('Artifact');if(i>=0)sec.items.splice(i,1);}
    grant(S,p,n,'Artifact');},
  rootAccess(S,p,n){},
  trojanHorse(S,p,n){const opts=Object.values(S.chars).filter(o=>o.name!==n&&!o.mesosphere&&o.state!=='escaped'&&o.state!=='annihilated'&&(o.data.includes('Evidence')||o.data.includes('XSecret'))&&!o.data.includes('Digital Assistant')&&require('./actions.js').canHoldData(S,o.name)).map(o=>o.name);
    if(opts.length)push(S,{kind:'choice',id:'trojan',player:p,text:'Trojan Horse: Copy Digital Assistant to an Unescaped Character Possessing Evidence or X-Secret',options:opts});},
  haywire(S,p,n){grant(S,p,n,'Bludgeon');},
  hollowPromises(S,p,n){S.chars[n].grey=3;for(const o of Object.values(S.chars))if(o.bribesOn)o.bribesOn=o.bribesOn.filter(x=>x!=='G');   /* Dossier: «gain and/or return all three Grey Bribe tokens» */ push(S,{kind:'notice',id:'info',player:p,text:'Hollow Promises: Billionaire has all three grey Bribes again.'});},
  missionFirst(S,p,n){S.players[p].cubes+=S.betrayal[p]||0;S.betrayal[p]=0;},
  goGoGo(S,p,n){const CL=require('./clones.js'),c=S.chars[n];const q=CL.livePieces(c);if(q.length){CL.swapTo(c,q[0]);S.revealAct={name:n,p,queue:q};}},
  zipGun(S,p,n){grant(S,p,n,'Gun');},
  lastGasp(S,p,n){const c=S.chars[n];if(c.state==='down'&&!(S.sections[c.at]&&S.sections[c.at].hazard&&A.isType(n,'human')&&!A.helmeted(S,n)))c.state='live';
    else if(c.state==='live')S.revealAct={name:n,p};},
  recordedConfessional(S,p,n){const c=S.chars[n];if(c.state!=='live')return;
    const opts=Object.values(S.chars).filter(o=>o.name!==n&&o.at===c.at&&humanLike(o.name)&&!o.mesosphere&&o.state!=='annihilated').map(o=>o.name);
    if(opts.length)push(S,{kind:'choice',id:'confessional',player:p,text:'Recorded Confessional: choose a Colocated Human',options:opts});},
  shapeshiftSwitch(S,p,n){const c=S.chars[n];if(c.state!=='live')return;
    const opts=Object.values(S.chars).filter(o=>o.name!==n&&o.pc==null&&(A.isType(o.name,'human')||A.isType(o.name,'robot'))&&o.state!=='escaped'&&o.state!=='annihilated'&&!o.mesosphere&&S.sections[o.at]).map(o=>o.name);
    if(opts.length)push(S,{kind:'choice',id:'shapeshift',player:p,text:'Shapeshift Switch: swap places with a Human or Robot NPC',options:opts,data:{n}});},
  homework(S,p,n){const P=S.players[p];const opts=P.bc.filter(b=>{const c=S.chars[String(b).split('~')[0]];return c&&(c.pc==null||(c.name==='Doctor'&&c.pc2==null));});
    if(opts.length)push(S,{kind:'choice',id:'homework',player:p,text:'Homework: Reveal your BC and perform one Action with that Character (optional)',options:opts.concat(['(skip)']),data:{n}});},
};
// ---- Resolution of queued choices ----
const handlers=Object.assign({},require('./projx.js').H,{
  lockdown(S,q,ch){const d=q.data,AJ=require('./core.js').adjacencyFor(S);
    const corr=[];for(const a of Object.keys(AJ.corr))for(const b of AJ.corr[a])if(a<b)corr.push(a+'|'+b);
    const locked=k=>{const [a,b]=k.split('|');return !!(S.sections[a].locked[b]||S.sections[b].locked[a]);};
    const setL=(k,v)=>{const [a,b]=k.split('|');if(v){S.sections[a].locked[b]=true;S.sections[b].locked[a]=true;}else{delete S.sections[a].locked[b];delete S.sections[b].locked[a];}};
    if(d.step===0){d.mode=ch;d.step=1;
      const opts=corr.filter(k=>d.mode==='add'?!locked(k):locked(k));
      if(opts.length)push(S,{kind:'choice',id:'lockdown',player:q.player,text:'Lockdown: choose the Corridor',options:opts,data:d});return;}
    if(d.step===1){
      if(d.mode==='add'){setL(ch,true);return;}
      setL(ch,false);
      if(d.mode==='move'){d.step=2;push(S,{kind:'choice',id:'lockdown',player:q.player,text:'Lockdown: place the Lock on a Corridor',options:corr.filter(k=>!locked(k)),data:d});}
      return;}
    if(d.step===2)setL(ch,true);},
  trojan(S,q,ch){S.chars[ch].data.push('Digital Assistant');},
  grantDrop(S,q,ch){const c=S.chars[q.data.n];c.items.splice(c.items.indexOf(ch),1);S.sections[c.at].items.push(ch);c.items.push(q.data.it);},
  doctorOwner(S,q,ch){S.pending={owner:ch,kind:q.data.kind,target:q.data.target,action:q.data.action};S.phase='consent';},
  mimicFrameup(S,q,ch){ if(ch==='(me)')SA.becomeSuspect(S,q.data.actor); else SA.becomeSuspect(S,+ch.split(':')[0]); },
  tradecraft(S,q,ch){const d=q.data;d.step=(d.step||0)+1;
    if(d.step===1){d.target=ch;const hand=S.players[q.player].hand;push(S,{kind:'choice',id:'tradecraft',player:q.player,text:'Tradecraft: discard a Kompromat from your hand (1/2)',options:hand.slice(),data:d});}
    else if(d.step===2){const h=S.players[q.player].hand;h.splice(h.indexOf(ch),1);d.d1=ch;push(S,{kind:'choice',id:'tradecraft',player:q.player,text:'Tradecraft: discard a second Kompromat (2/2)',options:h.slice(),data:d});}
    else{const P=S.players[q.player],h=P.hand;h.splice(h.indexOf(ch),1);const c=S.chars[d.target];const i=c.kompUsed.length?0:-1;if(i>=0){c.kompUsed.shift();P.hand.push(d.target);} }},
  claymore(S,q,ch){const d=q.data;S.traps.push({section:ch,real:d.step===0,flipped:false});d.used.push(ch);d.step++;
    if(d.step<3)push(S,{kind:'choice',id:'claymore',player:q.player,text:'Claymore: place a blank token in a different Section',options:q.options.filter(o=>!d.used.includes(o)),data:d});},
  overload(S,q,ch){S.markers.push({type:'overload',player:q.player,section:ch,placed:S.minute});},
  missile(S,q,ch){S.markers.push({type:'missile',player:q.player,section:ch,placed:S.minute});},
  secretCache(S,q,ch){grant(S,q.player,ch,'Helmet');},
  info(S,q,ch){},
  confessional(S,q,ch){const human=ch;
    for(const P of S.players){if(P.id===q.player||P.status!=='innocent')continue;
      const c=S.chars[human];const mine=c.infl[P.id]||0;
      if(mine&&Object.keys(c.infl).every(k=>+k===P.id||c.infl[k]<=mine))SA.becomeSuspect(S,P.id);}},
  shapeshift(S,q,ch){const a=S.chars[q.data.n],b=S.chars[ch];
    [a.at,b.at]=[b.at,a.at];
    const ia=a.items.filter(i=>!i.endsWith('!')),ib=b.items.filter(i=>!i.endsWith('!'));
    a.items=a.items.filter(i=>i.endsWith('!')).concat(ib);b.items=b.items.filter(i=>i.endsWith('!')).concat(ia);
    // Bribes swap too
    const ba=a.bribesOn||[];a.bribesOn=b.bribesOn||[];b.bribesOn=ba;
    for(const c of [a,b]){const lim=A.itemLimit(S,c.name);while(c.items.length>lim){const d=c.items.find(i=>!i.endsWith('!'));c.items.splice(c.items.indexOf(d),1);S.sections[c.at].items.push(d);}}
    {const AXe=require('./actions.js');AXe.enterEffects(S,a.name);AXe.enterEffects(S,b.name);} // both moved: entry effects, DESPUÉS de intercambiar las Posesiones (contaminar aplica Peligros 6.1 con el Helmet ya cambiado)
    require('./systems.js').applyHazards(S);},   // 6.1 de nuevo tras intercambiar las Posesiones: un Helmet cambiado de manos cuenta (hallazgo oráculo #1 seed 34)
  markerOrder(S,q,ch){const i=Math.max(0,parseInt(String(ch),10)||0),idx=q.data.ids[i],m=S.markers[idx];if(!m)return;const R=require('./turn.js');R.resolveMarker(S,m);S.markers.splice(S.markers.indexOf(m),1);},   // 15.7.1
  homework(S,q,ch){if(ch==='(skip)')return;
    const P=S.players[q.player];const R=require('./turn.js');R.revealBC&&R.revealBC(S,q.player,ch);S.revealAct={name:String(ch).split('~')[0],p:q.player};},
});
function serve(S){return S.q&&S.q.length?S.q[0]:null;}
function resolve(S,ch){const q=S.q.shift();(handlers[q.id]||(()=>{}))(S,q,ch);return S;}
function triggerReveal(S,p,name){
  const d=C[name];for(const id of d.rv){if(onReveal[id])onReveal[id](S,p,name);}
}
module.exports={push,serve,resolve,triggerReveal,onReveal,grant,humanLike};
