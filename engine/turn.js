'use strict';
const A0=require('./actions.js');
// Sequence of Play (Reference Manual 15). Decision-based engine.
//   getDecision(S) -> {player,type,options|spec}   apply(S,choice)
const {rng}=require('./state.js');
const A=require('./actions.js'),SA=require('./sectionactions.js'),Y=require('./systems.js');
const R=S=>{const r=rng(S.rngState);const v=r();S.rngState=Math.floor(v*4294967295)+1;return v;};
const live=c=>c.state==='live';
const unavailable=c=>c.state==='escaped'||c.state==='annihilated'||!!c.mesosphere;

// 4.3 Conspirators
function isConsp(S,c,p){
  if(!live(c)&&!(c.state==='down'&&c.pc===p&&require('./abilities.js').has(S,c.name,'selfRepair')&&!(A0.isType(c.name,'human')&&!A0.helmeted(S,c.name)&&S.sections[c.at]&&S.sections[c.at].hazard)))return false; // 12.11.2: cannot Revive a Human who would immediately be Down again // Self-Repair: Cyborg may be Activated while Down
  if(unavailable(c))return false;
  if(c.pc===p||c.pc2===p)return true;                         // 4.3.2
  { const lg=S.chars['Legal']; if(lg&&lg.pc===p&&c.pc==null&&c.pc2==null&&(c.data||[]).includes('NDA')&&(A0.isType(c.name,'human')||A0.isType(c.name,'robot')))return true; }   // Dossier Legal — Fine Print: «You may Activate NPCs Possessing NDA»
  const mine=c.infl[p]||0;if(!mine)return false;
  for(const q in c.infl)if(+q!==p&&c.infl[q]>mine)return false; // 4.3.1: no other player's cubes EXCEED yours
  return true;
}
function conspirators(S,p){return Object.values(S.chars).filter(c=>isConsp(S,c,p));}
const pcOf=(S,p)=>Object.values(S.chars).find(c=>c.pc===p||c.pc2===p)||null;
const base=n=>String(n).split('~')[0];

function begin(S){S.phase='reveal';S.cur=S.order?S.order[(S.start+S.turn)%S.n]:(S.start+S.turn)%S.n;S.acts=0;S.active=null;S.usedKomp=false;S.dragged=false;S.bribeFailed=false;S.mossUsed=false;S.forcefulUsed=false;S.taken=0;S.sub=null;S.stack=[];}

// 15.3 Reveal
function doReveal(S,p,kind){
  const P=S.players[p];
  const nm=kind==='schro'?kind.bc:null;
}
function revealAs(S,p,idname,schro){
  const P=S.players[p],name=base(idname),c=S.chars[name];
  if(name==='Doctor')P.doctorId=/~Hyde/.test(idname)?'hyde':'jekyll';
  if(c.pc!=null&&name==='Doctor'){c.pc2=p;} else c.pc=p;   // Split: Doctor may be the PC of two players
  c.revealed=true;P.revealed=true;P.pcName=name;if(schro)P.schro=true;
  if(schro&&name==='Stranger'){P.enigma=true;c.uncannyOn=false;P.bc=P.bc.filter(b=>base(b)!=='Stranger').concat([P.secret]);}   // Dossier Stranger — Enigma: Schrödinger Reveal como Stranger: no se descartan cartas (quedan como Bonus Characters) y se pierde Uncanny
  // 15.3.1 retrieve own cubes, move others to Betrayal
  P.cubes+=(c.infl[p]||0);
  for(const q in c.infl)if(+q!==p){S.betrayal[q]=(S.betrayal[q]||0)+c.infl[q];}
  if(name==='Medical'){for(const q in c.infl)if(+q!==p)S.medTracker=(S.medTracker||0)+c.infl[q];}
  c.infl={};
  S.log.push({e:'reveal',p,name,schro});
  require('./effects.js').triggerReveal(S,p,name);
}
function revealBC(S,p,idname){const P=S.players[p],name=base(idname);P.bc=P.bc.filter(b=>b!==idname);const c=S.chars[name];if(name==='Doctor')P.doctorId=/~Hyde/.test(idname)?'hyde':'jekyll';if(c.pc!=null&&name==='Doctor')c.pc2=p;else c.pc=p;c.revealed=true;S.log.push({e:'homeworkReveal',p,name});require('./effects.js').triggerReveal(S,p,name);}
function revealOptions(S,p){
  const P=S.players[p];if(P.revealed)return[{kind:'skip'}];
  const o=[{kind:'skip'},{kind:'reveal',name:P.secret}];
  if(!S.variant)for(const b of P.bc)o.push({kind:'schro',name:b});   // 17.2.3 / 18.3: no Schrödinger Reveals in 2-player and team games
  return o;
}
// 15.4 Influence targets
function influenceTargets(S,p){
  const AB=require('./abilities.js');
  return Object.values(S.chars).filter(c=>c.state==='live'&&!unavailable(c)&&c.pc==null&&c.at!=='off')
   .filter(c=>!AB.has(S,c.name,'remoteControl'))                       // Drones: cannot be Influenced
   .filter(c=>!AB.has(S,c.name,'paranoid')||Object.values(S.chars).some(o=>o.name!==c.name&&o.at===c.at&&isConsp(S,o,p))) // Paranoid: needs a Colocated Conspirator
   .filter(c=>!AB.has(S,c.name,'helpful1')||(c.infl[p]||0)<1)         // Helpful: max 1 cube per player
   .filter(c=>!AB.has(S,c.name,'loyal')||S.players[p].cubes+(c.infl[p]||0)>=Object.values(c.infl).reduce((x,y)=>x+y,0)+1) // Loyal: hay que poder colocar ≥1 cubo más de los que había
   .map(c=>c.name);
}
// 15.5 Activate
function exhausted(S,name){
  const n=Object.values(S.discs).filter(x=>x===name).length;
  const need=(require('./chars.js').C[name].ab.includes('uncanny')&&S.chars[name].uncannyOn!==false)?2:1;
  return n>=need;
}
const exhaustedNow=(S,name)=>Object.values(S.discs).filter(x=>x===name).length>=1;
function activateOptions(S,p){
  const AB=require('./abilities.js');
  const o=conspirators(S,p).filter(c=>!AB.has(S,c.name,'remoteControl')&&!(AB.has(S,c.name,'dying')&&exhaustedNow(S,c.name))).map(c=>({kind:'activate',name:c.name}));
  const CL=require('./clones.js');
  for(let i=o.length-1;i>=0;i--){const c=S.chars[o[i].name];if(CL.isClone(c)){const lp=CL.livePieces(c);const rep=lp.map(k=>({kind:'activate',name:c.name,piece:k,at:c.pieces[k].at}));o.splice(i,1,...rep);}}
  o.push({kind:'renegotiate'});return o;
}
function actionsFor(S,p,name){
  if(require('./abilities.js').has(S,name,'ai'))return S.power==='blackout'?[]:SA.consoleActions(S); // AI: only Console actions (Blackout prevents them)
  if(require('./abilities.js').has(S,name,'telepathy'))return [];   // Dossier Telepathic Rat — Telepathy: «May only perform Telepathy Actions» (actúa a través de un Humano Colocated, ver ability 'telepathy')
  const abil=require('./abilities.js').abilFor(S,name);
  let out=A.basicActions(S,name,abil).concat(SA.sectionActions(S,name,abil));
  { const rat=S.chars['Telepathic Rat']; if(rat&&rat.pc!=null&&S.cur!==rat.pc)   // Dossier Rat — My Precious: otros jugadores no pueden Throw, Airlock ni Drop al Rat (sí Give)
      out=out.filter(x=>!((x.kind==='throw'||x.kind==='drop')&&x.item==='Telepathic Rat')&&!(x.kind==='section'&&x.act==='Airlock'&&x.item==='Telepathic Rat')); }
  return out;
}
const AB0=(n,t)=>require('./chars.js').C[n]&&require('./chars.js').C[n].types.includes(t);
const CH=()=>require('./chars.js').C;
const canBribe=(S,p,name)=>{const c=S.chars[name];return c&&c.state==='live'&&!unavailable(c)&&c.pc!==p&&!CH()[name].ab.includes('paranoid')&&!CH()[name].ab.includes('rich')&&!CH()[name].ab.includes('remoteControl')&&S.players[p].bribe==='unused'&&!S.bribeFailed&&!S.sub&&S.phase==='act';};
function actOptions(S,p){
  const a=actionsFor(S,p,S.active).filter(x=>!((S.telepathyHost||(S.sub&&S.sub.kind==='telepathy'))&&x.kind==='section'&&x.act==='RemoteControl')&&!(S.sub&&S.sub.kind==='forceful'&&x.kind==='section')&&!(S.sub&&S.sub.kind==='remote'&&x.kind==='section'&&['RemoteControl','DirectSwarm','MarkTarget','Lockdown'].includes(x.act))),out=[];
  const T=CH()[S.active].types;
  for(const x of a){
    if((x.kind==='pickup'||x.kind==='drop')&&(T.includes('human')||T.includes('robot'))&&!S.sub&&!S.freeUsed&&!require('./abilities.js').has(S,S.active,'dying'))out.push(Object.assign({},x,{free:true})); // 15.5.3 once per activation
    if(S.acts>0||S.sub)out.push(x); // paid actions
  }
  if(!S.sub&&!S.freeUsed){
    const AB=require('./abilities.js');
    if(AB.has(S,S.active,'scientist'))for(const x of a)if(x.kind==='section')out.push(Object.assign({},x,{free:true}));          // Free Section Action instead of Free Pick Up/Drop
    if(AB.has(S,S.active,'zeroBorn'))for(const x of a)if(x.kind==='step'&&((require('./core.js').BOARD.sections[x.to]||{}).g===0))out.push(Object.assign({},x,{free:true}));
    if(AB.has(S,S.active,'zeroBorn'))for(const x of a)if(x.kind==='section'&&x.act==='Airlock'&&x.dir!=='eject'&&x.dir!=='throw'&&((require('./core.js').BOARD.sections[x.to]||{}).g===0))out.push(Object.assign({},x,{free:true}));
  }
  { const AB=require('./abilities.js'),c=S.chars[S.active];
    const ES=require('./effects.js');
    if(AB.has(S,S.active,'emergencyResponse')){
      for(const o of Object.values(S.chars))if(o.name!==c.name&&o.at===c.at&&o.state==='down'&&AB.isType(o.name,'human')){
        const hz=S.sections[c.at].hazard&&!A.helmeted(S,o.name);if(!hz&&S.acts>0)out.push({kind:'ability',id:'emergencyRevive',target:o.name});}
      for(const x of a)if(x.kind==='step'&&Object.values(S.chars).some(o=>o.state==='down'&&AB.isType(o.name,'human')&&o.at===x.to))out.push(Object.assign({},x,{free:'chain'})); // Free Step/Airlock into Section with Down Human, chainable
    }
    if(AB.has(S,S.active,'juryRig')&&S.acts>0){
      if(S.sections[c.at].damaged)out.push({kind:'ability',id:'juryRepairSection'});
      for(const o of Object.values(S.chars))if(o.name!==c.name&&o.at===c.at&&o.state==='down'&&AB.isType(o.name,'robot'))out.push({kind:'ability',id:'juryRepairRobot',target:o.name});}
    if(AB.has(S,S.active,'processServer')&&S.acts>0)out.push({kind:'ability',id:'processServer'});
    if(AB.has(S,S.active,'lawyerUp')&&S.acts>0)for(const P of S.players){const pc=P.pcName&&S.chars[P.pcName];if(pc&&pc.at===c.at&&(P.status==='innocent'||P.status==='guilty')&&pc.state!=='annihilated')out.push({kind:'ability',id:'lawyerUp',target:P.id});}
    if(AB.has(S,S.active,'hardcopy')&&S.chars[S.active].pc!=null){/* any Colocated Character may Manufacture NDA: handled via 'hardcopy' action for others */}
    for(const lg of ['Legal'])if(S.chars[lg]&&S.chars[lg].pc!=null&&S.chars[lg].state==='live'&&S.chars[lg].at===c.at&&c.name!==lg&&!c.data.includes('NDA')&&S.acts>0&&require('./chars.js').C[c.name]&&!AB.isType(c.name,'item')&&!AB.isType(c.name,'data'))out.push({kind:'ability',id:'hardcopy'});
    if(AB.has(S,S.active,'disassemble')&&S.acts>0){if(S.sections[c.at].damaged)out.push({kind:'ability',id:'disassembleSection'});for(const o of Object.values(S.chars))if(o.name!==c.name&&o.at===c.at&&o.state==='down'&&AB.isType(o.name,'robot'))out.push({kind:'ability',id:'disassembleRobot',target:o.name});}
    if(AB.has(S,S.active,'hacker')&&!S.freeUsed&&!S.sub)for(const x of SA.consoleActions(S))out.push(Object.assign({},x,{free:true}));
    if(AB.has(S,S.active,'hacker')&&!S.jammers&&S.acts>0)for(const x of SA.consoleActions(S))out.push(x);
    if(AB.has(S,S.active,'investigator')&&!S.freeUsed&&!S.sub){
      for(const adj of (require('./core.js').adjacencyFor(S).corr[c.at]||[]))for(const it of S.sections[adj].items)if(it.startsWith('K:'))out.push({kind:'ability',id:'investigatorPick',item:it,from:adj,free:true});
      for(const adj of (require('./core.js').adjacencyFor(S).corr[c.at]||[])){if(adj==='Bio Lab'&&!c.data.includes('XSecret'))out.push({kind:'ability',id:'investigatorMake',data:'XSecret',free:true});if(adj==='Security Station'&&!c.data.includes('Evidence'))out.push({kind:'ability',id:'investigatorMake',data:'Evidence',free:true});}}
    if(c.items.includes('Fang Moss')&&S.acts>0)for(const o of Object.values(S.chars))if(o.name!==c.name&&o.at===c.at&&o.state==='down'&&AB.isType(o.name,'human')&&!o.mesosphere)out.push({kind:'ability',id:'feedMe',target:o.name});
    if(S.active==='Station Chief'&&AB.has(S,'Station Chief','forcefulPresence')&&S.chars['Station Chief'].pc===p&&!S.taken&&!S.sub&&!S.forcefulUsed)
      for(const o of Object.values(S.chars))if(o.name!==c.name&&o.pc==null&&o.state==='live'&&!unavailable(o)&&o.at!=='off'&&(o.at===c.at||AB.has(S,o.name,'officer')))out.push({kind:'ability',id:'forceful',target:o.name});
    if(S.active==='Digital Assistant'&&AB.has(S,'Digital Assistant','rootAccess')&&S.chars['Digital Assistant'].pc===p&&S.acts>0&&!S.sub)
      for(const o of Object.values(S.chars))if(o.data.includes('Digital Assistant')&&A.isType(o.name,'robot')&&o.state==='live'&&!unavailable(o)&&o.at!=='off')out.push({kind:'ability',id:'rootAccess',target:o.name});
    if(AB.has(S,S.active,'telepathy')&&S.acts>0&&(!S.sub||(S.sub.kind==='komp'&&!S.telepathyHost)))   // Dossier Telepathic Rat — Telepathy: una Acción con un Humano Colocated sin casco (ignora 11.2)
      for(const o of Object.values(S.chars))if(o.name!==c.name&&!o.pieces&&o.at===c.at&&o.state==='live'&&!o.mesosphere&&A.isType(o.name,'human')&&!A.helmeted(S,o.name)&&!unavailable(o)&&o.at!=='off')out.push({kind:'ability',id:'telepathy',target:o.name});
    if(S.active==='Exile'&&AB.has(S,'Exile','tradecraft')&&S.chars['Exile'].pc===p&&S.acts>0&&S.players[p].hand.length>=2&&!S.sub){
      const used=Object.values(S.chars).filter(o=>o.pc==null&&(o.kompUsed||[]).length&&!o.mesosphere);for(const o of used)out.push({kind:'ability',id:'tradecraft',target:o.name});}
    if(AB.has(S,S.active,'empBurst')&&S.acts>0&&S.chars[S.active].at!=='Outer Space')out.push({kind:'ability',id:'empBurst'});
    if(AB.has(S,S.active,'nerveGas')&&S.acts>0){ out.push({kind:'ability',id:'nerveGas',to:c.at}); for(const st of A.steps(S,S.active))if(!st.locked)out.push({kind:'ability',id:'nerveGas',to:st.to}); }
    if(AB.has(S,S.active,'infect')&&S.acts>0)for(const o of Object.values(S.chars))if(o.name!==c.name&&o.at===c.at&&(AB.isType(o.name,'human')||AB.isType(o.name,'robot'))&&!o.contaminated&&o.state!=='annihilated'){const AX=require('./actions.js');o.contaminated=true;const full=o.items.length>AX.itemLimit(S,o.name);o.contaminated=false;
      const ds=full?[...new Set(o.items.filter(i=>!i.endsWith('!')))]:[null];for(const it of ds)out.push(it?{kind:'ability',id:'infect',target:o.name,drop:it}:{kind:'ability',id:'infect',target:o.name});}
  }
  if(S.active&&require('./abilities.js').has(S,S.active,'wormtongue')){
    const c=S.chars[S.active];
    for(const o of Object.values(S.chars))if(o.name!==c.name&&o.at===c.at&&require('./effects.js').humanLike(o.name)&&o.state!=='annihilated'&&S.acts>0&&!S.sub)for(const q in o.infl)out.push({kind:'ability',id:'wormtongue',target:o.name,from:+q});
  }
  { // Creatropism (Botanist PC, during their Activation phase): Fang Moss not Possessed by a Live Character may Free Step or Annihilate a Down Colocated Human
    const bot=S.chars['Botanist'];
    if(bot&&bot.pc===p&&!S.mossUsed&&!S.sub){
      const holder=Object.values(S.chars).find(o=>o.items.includes('Fang Moss'));
      if(!holder||holder.state!=='live'){
        const where=holder?holder.at:Object.keys(S.sections).find(k=>S.sections[k].items.includes('Fang Moss'));
        if(where&&!holder){
          for(const to of (require('./core.js').adjacencyFor(S).corr[where]||[]))if(!S.sections[where].locked[to]&&!S.sections[to].locked[where])out.push({kind:'ability',id:'mossStep',to,from:where});
          for(const o of Object.values(S.chars))if(o.at===where&&o.state==='down'&&AB0(o.name,'human')&&!o.mesosphere)out.push({kind:'ability',id:'mossEat',target:o.name,from:where});}
      }}
  }
  if(!S.sub){
    for(const c of Object.values(S.chars))if(canBribe(S,p,c.name))out.push({kind:'bribe',target:c.name});
    { // Dossier Billionaire — Rich: «When Activated, you may use a grey Bribe instead of your own» (Grey Bribes can only be used while still on Billionaire's card)
      const bl=S.chars['Billionaire'];
      if(bl&&bl.pc===p&&S.active==='Billionaire'&&bl.grey>0&&S.phase==='act'&&!S.bribeFailed)
        for(const c of Object.values(S.chars))if(c.name!=='Billionaire'&&c.state==='live'&&!unavailable(c)&&!CH()[c.name].ab.includes('paranoid')&&!CH()[c.name].ab.includes('rich')&&!CH()[c.name].ab.includes('remoteControl')&&c.pc!==p)out.push({kind:'bribe',target:c.name,grey:true}); }
    if(!S.usedKomp)for(const k of S.players[p].hand){const c=S.chars[k];if(c&&!unavailable(c)&&(c.state==='live'||(c.state==='down'&&require('./abilities.js').has(S,k,'vengeful'))))out.push({kind:'komp',target:k});}
  }
  out.push({kind:'end'});return out;
}
function getDecision(S){
  if(S.over)return null;
  const p=S.cur;
  const q=require('./effects.js').serve(S);
  if(q)return {player:q.player,type:q.kind,id:q.id,text:q.text,options:q.options||[{kind:'ok'}],data:q.data};
  if(S.revealAct){const r=S.revealAct;if(r.queue&&r.queue.length)require('./clones.js').swapTo(S.chars[r.name],r.queue[0]);return {player:r.p,type:'revealact',actor:r.name,options:actionsFor(S,r.p,r.name).concat([{kind:'end'}])};}
  switch(S.phase){
   case 'reveal': return {player:p,type:'reveal',optional:true,options:revealOptions(S,p)};
   case 'influence': return {player:p,type:'influence',optional:true,targets:influenceTargets(S,p),max:S.players[p].cubes};
   case 'activate': return {player:p,type:'activate',options:activateOptions(S,p)};
   case 'act': return {player:p,type:'act',actor:S.active,remaining:S.acts,sub:S.sub||null,options:actOptions(S,p)};
   case 'consent': return {player:S.pending.owner,type:'consent',by:p,kind:S.pending.kind,target:S.pending.target,action:S.pending.action,options:[{kind:'accept'},{kind:'refuse'}]};
   case 'resolve': return {player:p,type:'notice',text:'resolve'};
  }
}
function toPhase(S,ph){S.phase=ph;}
function syncHands(S){ // 17.2.6: Kompromat goes to the single player and can be used in either colour's turn
  const snap=S.handSnap||(S.handSnap=S.players.map(P=>JSON.stringify(P.hand)));
  for(const o of [0,1]){const a=o,b=o+2;const ja=JSON.stringify(S.players[a].hand),jb=JSON.stringify(S.players[b].hand);
    if(ja!==snap[a]&&jb===snap[b])S.players[b].hand=JSON.parse(ja);
    else if(jb!==snap[b]&&ja===snap[a])S.players[a].hand=JSON.parse(jb);
    else if(ja!==jb){/* both changed: keep the active seat's */const act=S.cur===a||S.cur===b?S.cur:a;const src=S.players[act].hand;S.players[act===a?b:a].hand=JSON.parse(JSON.stringify(src));}}
  S.handSnap=S.players.map(P=>JSON.stringify(P.hand));
}
function apply(S,ch){const r=apply0(S,ch);require('./itemchars.js').sync(S);if(S.variant==='two')syncHands(S);return r;}
function apply0(S,ch){
  const p=S.cur;
  if(require('./effects.js').serve(S)){return require('./effects.js').resolve(S,ch);}
  if(S.revealAct){const r=S.revealAct;
    const nextPiece=()=>{if(r.queue&&r.queue.length>1){r.queue.shift();S.revealAct=r;}else S.revealAct=null;};
    if(!ch||ch.kind==='end'){nextPiece();return S;}
    S.revealAct=null;S.active=r.name;perform(S,r.p,ch);
    if(r.queue&&r.queue.length>1){r.queue.shift();if(S.chars[r.name].state!=='annihilated')S.revealAct=r;}
    return S;}
  switch(S.phase){
   case 'reveal':
     if(ch&&ch.kind==='reveal')revealAs(S,p,ch.name,false);
     else if(ch&&ch.kind==='schro'){const P=S.players[p];revealAs(S,p,ch.name,true);}
     toPhase(S,'influence');return S;
   case 'influence':{
     if(ch&&ch.name&&ch.n>0){const P=S.players[p],c=S.chars[ch.name];let n=Math.min(ch.n,P.cubes);
       const AB=require('./abilities.js');
       if(AB.has(S,ch.name,'helpful1'))n=Math.min(n,1-(c.infl[p]||0));
       if(AB.has(S,ch.name,'loyal')){ // Loyal: return all cubes on the card, then place at least 1 more than were previously here
         const prev=Object.values(c.infl).reduce((a,b)=>a+b,0);
         if(n<prev+1)n=Math.min(prev+1,P.cubes+(c.infl[p]||0));
         for(const q in c.infl){S.players[+q].cubes+=c.infl[q];} c.infl={};n=Math.min(n,P.cubes);}
       if(n>0){P.cubes-=n;c.infl[p]=(c.infl[p]||0)+n;}S.log.push({e:'influence',p,name:ch.name,n});}
     toPhase(S,'activate');
     S.exhaustedAtStart=Object.assign({},S.discs); // 15.5.1 snapshot before disc placement
     return S;}
   case 'activate':
     if(ch.kind==='renegotiate'){ // 15.6
       delete S.discs[p];
       if(ch.retrieve){const c=S.chars[ch.retrieve];if(c&&c.infl[p]&&c.state!=='escaped'&&c.state!=='annihilated'){c.infl[p]--;S.players[p].cubes++;if(!c.infl[p])delete c.infl[p];}}
       toPhase(S,'resolve');return S;}
     {const was=Object.values(S.discs).filter(x=>x===ch.name).length;
      const need=require('./chars.js').C[ch.name].ab.includes('uncanny')?2:1;
      const ex=was>=need;
      if(ch.piece!=null)require('./clones.js').swapTo(S.chars[ch.name],ch.piece);
      S.discs[p]=ch.name;S.active=ch.name;S.acts=ex?1:2;
      if(S.chars[ch.name].state==='down'){S.chars[ch.name].state='live';S.acts-=1;S.log.push({e:'selfRepair',name:ch.name});} // first action: Revive Cyborg
      S.taken=0;S.freeUsed=false;S.sub=null;S.stack=[];toPhase(S,'act');
      S.log.push({e:'activate',p,name:ch.name,exhausted:ex});}
     return S;
   case 'act': return applyAct(S,p,ch);
   case 'consent': return applyConsent(S,ch);
   case 'resolve': if(resolve(S,p)===false)return S;nextPlayer(S);return S;   // 15.7.1: con varios marcadores se pregunta el orden y se vuelve a este paso
  }
}
function perform(S,p,ch){
  S.taken=(S.taken||0)+1;
  try{return perform0(S,p,ch);}finally{Y.checkAntimatter(S,p);}
}
function perform0(S,p,ch){
  if(ch.kind==='ability'){
    const aA=S.chars[S.active];
    if(ch.id==='forceful'){return;}  // handled in applyAct (opens a free Basic Action with an NPC)
    if(ch.id==='tradecraft'){require('./effects.js').push(S,{kind:'choice',id:'tradecraft',player:p,text:'Tradecraft: confirm target Kompromat',options:[ch.target],data:{step:0}});return;}
    if(ch.id==='feedMe'){const t=S.chars[ch.target];S.sections[aA.at].items.push(...t.items.filter(i=>!i.endsWith('!')));t.items=t.items.filter(i=>i.endsWith('!'));t.state='annihilated';S.fangMossKills=(S.fangMossKills||0)+1;return;}
    if(ch.id==='mossStep'){const a=S.sections[ch.from].items,i=a.indexOf('Fang Moss');a.splice(i,1);S.sections[ch.to].items.push('Fang Moss');S.mossUsed=true;return;}
    if(ch.id==='mossEat'){const t=S.chars[ch.target];S.sections[ch.from].items.push(...t.items.filter(i=>!i.endsWith('!')));t.items=t.items.filter(i=>i.endsWith('!'));t.state='annihilated';S.fangMossKills=(S.fangMossKills||0)+1;S.mossUsed=true;return;}
    if(ch.id==='juryRepairSection'){Y.repair(S,aA.at);return;}
    if(ch.id==='juryRepairRobot'){S.chars[ch.target].state='live';return;}
    if(ch.id==='processServer'){for(const o of Object.values(S.chars))if(o.at===aA.at&&!o.mesosphere&&(A.isType(o.name,'human')||A.isType(o.name,'robot'))&&!o.data.includes('NDA')&&o.state!=='annihilated')o.data.push('NDA');return;}
    if(ch.id==='lawyerUp'){S.players[ch.target].status='suspect';return;}
    if(ch.id==='hardcopy'){aA.data.push('NDA');return;}
    if(ch.id==='disassembleSection'){aA.state='down';Y.repair(S,aA.at);return;}
    if(ch.id==='disassembleRobot'){aA.state='down';S.chars[ch.target].state='live';return;}
    if(ch.id==='investigatorPick'){const i=S.sections[ch.from].items.indexOf(ch.item);S.sections[ch.from].items.splice(i,1);S.players[p].hand.push(ch.item.slice(2));return;}
    if(ch.id==='investigatorMake'){aA.data.push(ch.data);return;}
    if(ch.id==='empBurst'){ // Damage Operative's Section, Down all Robots in it, Delete all Colocated Data
      const at=S.chars[S.active].at;Y.damage(S,at);
      for(const o of Object.values(S.chars))if(o.at===at&&!o.mesosphere&&o.state!=='annihilated'){ if(A.isType(o.name,'robot')&&o.state==='live')o.state='down'; o.data=[]; }
      return;}
    if(ch.id==='nerveGas'){const t=S.sections[ch.to];if(t.hazard!=='fire'||true){if(t.hazard==='fire')t.hazard='asphyxiation';else t.hazard='asphyxiation';}Y.applyHazards(S);return;} if(ch.id==='emergencyRevive'){S.chars[ch.target].state='live';S.medTracker=(S.medTracker||0)+1;S.log.push({e:'emergencyRevive',target:ch.target});return;} if(ch.id==='infect'){A.contaminate(S,ch.target,ch.drop);return;} if(ch.id==='wormtongue'){const o=S.chars[ch.target];o.infl[ch.from]--;if(!o.infl[ch.from])delete o.infl[ch.from];S.betrayal[ch.from]=(S.betrayal[ch.from]||0)+1;S.log.push({e:'wormtongue',target:ch.target,from:ch.from});} return; }
  if(ch.kind==='section')SA.applySection(S,S.active,ch,p);else A.applyBasic(S,S.active,ch,p);
  Y.applyHazards(S);
}
function popSub(S){ // return to the Activated Character
  const sb=S.sub;
  if(sb&&sb.kind==='komp'&&S.chars['Exile']&&S.chars['Exile'].pc===S.cur&&require('./abilities.js').has(S,'Exile','bloodFromAStone')&&S.chars[sb.target].pc==null){ // Blood From a Stone: after Kompromat on an NPC, return it to your hand
    const c=S.chars[sb.target];c.kompUsed=(c.kompUsed||[]).filter(x=>x!==S.cur);S.players[S.cur].hand.push(sb.target);}
  const st=S.stack.pop();S.active=st.active;S.acts=st.acts;S.sub=null;S.pending=null;S.phase='act';
  S.selfPresOff=false;S.telepathyHost=null;
  if(st.spent&&S.acts<=0)S.phase='resolve';
}
function applyAct(S,p,ch){
  if(ch.kind==='end'){
    if(S.sub&&(S.sub.kind==='forceful'||S.sub.kind==='remote'||S.sub.kind==='root'||S.sub.kind==='telepathy')){popSub(S);return S;}
    if(S.sub){ // cancelling a declared Bribe/Kompromat before acting: token returned
      const sub=S.sub; if(sub.kind==='bribe'){if(!sub.grey)S.players[p].bribe='unused';} else {S.players[p].hand.push(sub.target);S.usedKomp=false;const c=S.chars[sub.target];c.kompUsed=(c.kompUsed||[]).filter(x=>x!==p);}
      if(sub.kind==='bribe'){const c=S.chars[sub.target];if(sub.grey){const k=c.bribesOn.indexOf('G');if(k>=0)c.bribesOn.splice(k,1);S.chars['Billionaire'].grey++;}else c.bribesOn=(c.bribesOn||[]).filter(x=>x!==p);}
      popSub(S);return S;}
    S.phase='resolve';return S;}
  if(ch.kind==='ability'&&ch.id==='rootAccess'){ // Root Access: an Action with a Robot Possessing Digital Assistant (ignores Self-Preservation)
    S.stack.push({active:S.active,acts:S.acts-1,spent:true});S.sub={kind:'root',target:ch.target};S.selfPresOff=true;S.active=ch.target;S.acts=1;return S;}
  if(ch.kind==='ability'&&ch.id==='telepathy'){ // Telepathy: la Acción la realiza el Humano; el Rat gasta una Acción; se ignora Self-Preservation
    S.selfPresOff=true;
    if(S.sub){S.telepathyHost=ch.target;S.active=ch.target;S.acts=1;S.log.push({e:'telepathy',p,target:ch.target});return S;}   // vía Kompromat: sigue el sub-estado, consentimiento del dueño del Rat
    S.stack.push({active:S.active,acts:S.acts-1,spent:true});S.sub={kind:'telepathy',target:ch.target};S.active=ch.target;S.acts=1;S.log.push({e:'telepathy',p,target:ch.target});return S;}
  if(ch.kind==='ability'&&ch.id==='forceful'){ // Forceful Presence: Free Basic Action with an NPC (no Section/Console Actions)
    S.stack=S.stack||[];S.stack.push({active:S.active,acts:S.acts});S.forcefulUsed=true;
    S.sub={kind:'forceful',target:ch.target};S.active=ch.target;S.acts=1;S.log.push({e:'forceful',p,target:ch.target});return S;}
  if(ch.kind==='section'&&ch.act==='RemoteControl'){ // Console Action spends this Action; one Action with the chosen Live Drone follows
    require('./clones.js').swapTo(S.chars['Drones'],ch.drone);
    const left=S.acts-(ch.free?0:1);S.stack=S.stack||[];S.stack.push({active:S.active,acts:left,spent:true});
    if(ch.free)S.freeUsed=true;
    S.sub={kind:'remote'};S.active='Drones';S.acts=1;S.log.push({e:'remote',p,drone:ch.drone});return S;}
  if(ch.kind==='bribe'||ch.kind==='komp'){
    S.stack=S.stack||[];S.stack.push({active:S.active,acts:S.acts});
    const c=S.chars[ch.target];
    if(ch.kind==='bribe'&&ch.grey){S.chars['Billionaire'].grey--;c.bribesOn=(c.bribesOn||[]).concat('G');}   // grey Bribe (Billionaire)
    else if(ch.kind==='bribe'){S.players[p].bribe='used';c.bribesOn=(c.bribesOn||[]).concat(p);}   // 15.5.4.2
    else{const i=S.players[p].hand.indexOf(ch.target);S.players[p].hand.splice(i,1);c.kompUsed=(c.kompUsed||[]).concat(p);S.usedKomp=true;} // 15.5.5.1
    if(ch.kind==='komp'&&require('./abilities.js').has(S,ch.target,'vengeful')){ // Vengeful: Kompromat gives a Bludgeon and Revives her (even if Down)
      require('./effects.js').grant(S,p,ch.target,'Bludgeon');if(c.state==='down')c.state='live';}
    S.sub={kind:ch.kind,target:ch.target,grey:!!ch.grey};S.active=ch.target;S.acts=1;S.log.push({e:ch.kind,p,target:ch.target,grey:!!ch.grey});return S;}
  // an Action
  const consTarget=S.sub&&S.telepathyHost&&S.sub.kind==='komp'?S.sub.target:S.active;   // vía Telepathy bajo Kompromat el consentimiento es del dueño del Rat
  if(S.sub&&S.sub.kind!=='telepathy'&&S.chars[consTarget].pc!=null&&S.chars[consTarget].pc!==p&&S.chars[consTarget].pc2!==p){
    const ac=S.chars[consTarget];
    if(ac.pc2!=null){ // Doctor with two PCs: the acting player chooses which of the two accepts or refuses
      require('./effects.js').push(S,{kind:'choice',id:'doctorOwner',player:p,text:'Doctor has two players: choose who accepts or refuses',options:[ac.pc,ac.pc2],data:{action:ch,kind:S.sub.kind,target:S.active}});return S;}
    S.pending={owner:ac.pc,kind:S.sub.kind,target:ac.name,action:ch};S.phase='consent';return S;}
  doAction(S,p,ch);return S;
}
function doAction(S,p,ch){
  perform(S,p,ch);
  if(ch.free==='chain')return;
  if(ch.free){S.freeUsed=true;return;}
  if(S.sub){popSub(S);return;}
  S.acts--;if(S.acts<=0&&!S.sub)S.phase='resolve';
}
function applyConsent(S,ch){
  const p=S.cur,pend=S.pending;
  if(ch.kind==='accept'){S.phase='act';const a=pend.action;S.pending=null;doAction(S,p,a);return S;}
  // refused: Bribe -> token returns, no more Bribe attempts this turn (15.5.4.3). Kompromat -> returns to hand; Innocent player becomes Suspect (15.5.5.2)
  const sub=S.sub,c=S.chars[sub.target];
  if(sub.kind==='bribe'&&sub.grey){const k=c.bribesOn.indexOf('G');if(k>=0)c.bribesOn.splice(k,1);S.chars['Billionaire'].grey++;S.bribeFailed=true;}   // grey Bribe vuelve a la carta de Billionaire (15.5.4.3)
  else if(sub.kind==='bribe'){S.players[p].bribe='unused';c.bribesOn=c.bribesOn.filter(x=>x!==p);S.bribeFailed=true;}
  else{S.players[p].hand.push(sub.target);c.kompUsed=(c.kompUsed||[]).filter(x=>x!==p);S.usedKomp=true;SA.becomeSuspect(S,pend.owner);if(c.pc2!=null)SA.becomeSuspect(S,c.pc===pend.owner?c.pc2:c.pc);} // Doctor: both players become Suspect // returned to the hand of the refused player
  S.log.push({e:'refused',kind:sub.kind,target:sub.target});
  popSub(S);return S;
}
// 15.7 Resolve
function markerLabel(m){return m.type+(m.section?' '+m.section:'')+(m.pod?' '+m.pod:'')+(m.minute!=null?' @'+m.minute:'');}
function resolve(S,p){
  // 15.7: Resolve own time markers placed in a previous Minute; Minute-track markers resolve at the end of your turn in that Minute
  const due=S.markers.filter(m=>m.player===p&&(m.type==='antimatter'?S.minute<=m.minute:m.placed!==S.minute));
  if(due.length>1){ // 15.7.1 «If there are multiple markers Resolving, you may choose the order.»
    const labels=due.map((m,i)=>i+': '+markerLabel(m));
    require('./effects.js').push(S,{kind:'choice',id:'markerOrder',player:p,text:'Resolve a time marker (you choose the order)',options:labels,data:{p,ids:due.map(m=>S.markers.indexOf(m))}});
    return false;}
  for(const m of due){resolveMarker(S,m);S.markers.splice(S.markers.indexOf(m),1);if(S.over)return true;}
  if(S.projx.released&&S.projx.card)require('./projx.js').monsterTurn(S,p);   // 15.7.3 después de resolver los demás eventos
  return true;
}
function resolveMarker(S,m){
  if(m.type==='launch')SA.launchPod(S,m.pod);
  else if(m.type==='antimatter')Y.detonate(S);
  else if(m.type==='overload'||m.type==='missile'){ // Damage that Section (Missile also Downs all Colocated Characters)
    const sec=m.section;
    if(m.type==='missile')for(const c of Object.values(S.chars))if(c.at===sec&&!c.mesosphere&&c.state!=='annihilated'&&c.state==='live')c.state='down';
    if(S.sections[sec].pod&&!S.sections[sec].launched&&m.pending)SA.launchPod; // (unlaunched Pod launched before resolve is Annihilated: see sections check)
    if(S.sections[sec].launched){ /* Pod launched before the marker resolved: Annihilated */ SA.annihilatePod(S,sec); }
    else Y.damage(S,sec);
  }
}
function endMinute(S){
  S.minute-=1;S.turn=0;
  if(S.minute===1)Y.abandonShip(S);
  if(S.minute===0){S.reentryFireball=R(S)<1/3;if(S.reentryFireball)S.over=true;}
  if(S.minute<0)S.over=true;
}
function nextPlayer(S){
  S.turn++;
  if(S.variant==='two'&&S.minute===2&&S.turn===1&&!S.abandon)Y.abandonShip(S);   // 17.2.2.4: Abandon Ship as soon as any colour's marker reaches 1
  if(S.turn>=S.n)endMinute(S);
  if(!S.over)begin(S);
}
function start(S){S.start=S.start||0;S.turn=0;begin(S);}
module.exports={resolve,resolveMarker,revealBC,begin:start,getDecision,apply,conspirators,isConsp,pcOf,endMinute,revealOptions};
