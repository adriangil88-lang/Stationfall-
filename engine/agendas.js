'use strict';
// Agenda scoring per Character (Character Dossier, transcribed). Each fn(S,P,pc,x)->{total,detail[]}.
// x: {escaped(c),colocated(a,b),where(c)}.  Helper predicates below.
const {C}=require('./chars.js');
const U={
 has:(c,it)=>c.items.some(i=>i.replace('!','')===it),
 hasData:(c,d)=>c.data.includes(d),
 humanLike:(c)=>C[c.name]&&(C[c.name].types.includes('human')||c.name==='Astrochimp'),
 isRobot:(c)=>C[c.name]&&C[c.name].types.includes('robot'),
 // an Item is "Escaped" if in Mesosphere / on an Escaped Character / in an Offsite (S.escItems)
 itemEsc:(S,it)=>(S.escItems||[]).includes(it),
 liveColoc:(S,x,pc)=>Object.values(S.chars).some(o=>o.name!==pc.name&&o.state==='live'&&(U.humanLike(o)||U.isRobot(o))&&x.colocated(pc,o)),
 offsiteHas:(S,d)=>S.offsites&&(S.offsites.authorities.includes(d)||S.offsites.news.includes(d)),
};
function mk(rows){let t=0;const d=[];for(const [pts,why,ok] of rows)if(ok){t+=pts;d.push([pts,why]);}return {total:t,detail:d};}
const A={
 'Astrochimp':(S,P,pc,x)=>{const e=x.escaped(pc);return mk([[3,'Escapes',e],[2,'Briefcase',e&&U.has(pc,'Briefcase')],[2,'Artifact',e&&U.has(pc,'Artifact')],[2,'Gun',e&&U.has(pc,'Gun')]]);},
 'Billionaire':(S,P,pc,x)=>{const e=x.escaped(pc);const f=S.chars.Fletcher||{};const fe=(S.escItems||[]).includes('Fletcher');
   return mk([[4,'Escapes',e],[1,'alone',e&&!U.liveColoc(S,x,pc)],[2,'Fletcher Escapes',fe],[1,'Fletcher colocated when escaping',fe&&e&&S.fletcherWithBillionaire]]);},
 'Boarder':(S,P,pc,x)=>{const e=x.escaped(pc);const bc=U.has(pc,'Briefcase')||(S.sections['Outer Space'].items.includes('Briefcase'));
   const hum=Object.values(S.chars).filter(o=>o.state==='live'&&U.humanLike(o)&&o.at==='Outer Space').length;
   return mk([[2,'Escapes',e],[4,'Briefcase',e&&bc],[hum,'Live Humans in Outer Space',e&&hum>0]]);},
 'Botanist':(S,P,pc,x)=>{const e=x.escaped(pc);return mk([[2*(S.fangMossKills||0),'Humans annihilated by Fang Moss',(S.fangMossKills||0)>0],[2,'Fang Moss Escapes',U.itemEsc(S,'Fang Moss')],[2,'Escapes',e],[1,'Contaminated',e&&pc.contaminated]]);},
 'Colonel':(S,P,pc,x)=>mk([[3,'Escapes',x.escaped(pc)],[2,'Contaminated NPC Escapes',Object.values(S.chars).some(o=>o.pc==null&&o.contaminated&&x.escaped(o))],[2,'Project X released',S.projx.released],[2,'X-Secret Escapes',Object.values(S.chars).some(o=>x.escaped(o)&&o.data.includes('XSecret'))||U.offsiteHas(S,'XSecret')]]),
 'Consort':(S,P,pc,x)=>{const e=x.escaped(pc);return mk([[0,'Escapes',e],[3,'alone',e&&!U.liveColoc(S,x,pc)],[3,'Briefcase',e&&U.has(pc,'Briefcase')],[1,'Identity unrevealed until Stationfall',e&&!P.revealedBeforeEnd]]);},
 'Corpsicle':(S,P,pc,x)=>{const e=x.escaped(pc);return mk([[3,'Escapes',e],[2,'Nanogel',e&&U.has(pc,'Nanogel')||e&&U.has(pc,'Nanogel2')],[2,'X-Secret Escapes',e&&(Object.values(S.chars).some(o=>x.escaped(o)&&o.data.includes('XSecret'))||U.offsiteHas(S,'XSecret'))],[2,'Project X not released',e&&!S.projx.released]]);},
 'Counselor':(S,P,pc,x)=>{
   const mine=P.hand.length;const most=S.players.every(q=>q.id===P.id||q.hand.length<mine);
   const least=S.players.every(q=>q.id===P.id||(S.betrayal[q.id]||0)>(S.betrayal[P.id]||0));
   return mk([[2,'Escapes',x.escaped(pc)],[4,'Artifact Escapes',U.itemEsc(S,'Artifact')],[2,'most Kompromat',most],[1,'least Betrayal',least]]);},
 'Cyborg':(S,P,pc,x)=>{
   const officersDown=Object.values(S.chars).filter(o=>(C[o.name].ab.includes('officer')||(o.pc!=null&&C[o.name].rv.includes('officer')))&&(o.state==='down'||o.state==='annihilated')&&!x.escaped(o)).length;
   const humanPcEsc=Object.values(S.chars).some(o=>o.pc!=null&&U.humanLike(o)&&x.escaped(o));
   const contEsc=Object.values(S.chars).some(o=>o.contaminated&&x.escaped(o));
   return mk([[officersDown,'Officers Down',officersDown>0],[2,'no Human PC Escapes',!humanPcEsc],[2,'no Contamination Escapes',!contEsc],[2,'Project X released',S.projx.released]]);},
 'Daredevil':(S,P,pc,x)=>{const e=x.escaped(pc);
   const onlyH=Object.values(S.chars).filter(o=>U.humanLike(o)&&x.escaped(o)).length===1;
   return mk([[3,'Escapes',e],[2,'only Human to Escape',e&&onlyH],[2,'Artifact or Contaminated',e&&(U.has(pc,'Artifact')||pc.contaminated)],[1,'Project X released',S.projx.released]]);},
 'Digital Assistant':(S,P,pc,x)=>{
   // copies = Characters/Offsites Possessing DigitalAssistant data
   let pts=0;const det=[];let copies=0;
   for(const o of Object.values(S.chars))if(o.data.includes('DigitalAssistant')&&x.escaped(o)){copies++;
     if(U.isRobot(o)){pts+=2;det.push([2,'Escaped Robot with DA']);}else if(U.humanLike(o)){pts+=1;det.push([1,'Escaped Human with DA']);}}
   for(const k of ['authorities','news'])if(S.offsites&&S.offsites[k].includes('DigitalAssistant')){pts+=1;det.push([1,'Offsite has DA']);copies++;}
   if(copies>=2){pts+=2;det.push([2,'two copies Escape']);}
   return {total:pts,detail:det};},
 // Doctor: two Identity cards (Hyde = CRUELTY, Jekyll = SCIENCE); player's chosen identity in P.doctorId
 'Doctor':(S,P,pc,x)=>{const e=x.escaped(pc);
   if(P.doctorId==='jekyll'){const noEv=!U.offsiteHas(S,'Evidence');
     return mk([[1,'Escapes',e],[3,'Contaminated',e&&pc.contaminated],[3,'Artifact',e&&U.has(pc,'Artifact')],[3,'No Evidence at News/Authorities',noEv]]);}
   return mk([[2,'Escapes',e],[3,'Briefcase',e&&U.has(pc,'Briefcase')],[4,'Escaped Live in Pod with Down Human',e&&pc.state==='live'&&!!pc.mesosphere&&Object.values(S.chars).some(o=>o.mesosphere===pc.mesosphere&&o.state==='down'&&U.humanLike(o))]]);},
};

Object.assign(U,{
 dataEsc:(S,x,d)=>Object.values(S.chars).some(o=>o.data.includes(d)&&x.escaped(o))||U.offsiteHas(S,d)||false,
 offHas:(S,off,d)=>!!(S.offsites&&S.offsites[off]&&S.offsites[off].includes(d)),
 onBoard:(S,x,c)=>!x.escaped(c)&&c.at!=='Outer Space'&&c.state!=='annihilated'&&!c.mesosphere,
 itemWith:(S,x,pc,it)=>{ // Colocated with an Item: in same Section or Possessed by a Colocated Character
   const w=x.where(pc);
   if(!pc.mesosphere&&S.sections[pc.at]&&S.sections[pc.at].items.includes(it))return true;
   return Object.values(S.chars).some(o=>o.name!==pc.name&&o.items.includes(it)&&x.where(o)===w&&o.state!=='annihilated')||pc.items.includes(it);},
 pcEscaped:(S,x,f)=>Object.values(S.chars).some(o=>o.pc!=null&&x.escaped(o)&&f(o)),
});
const hasOfficer=(c)=>C[c.name].ab.includes('officer')||(c.pc!=null&&C[c.name].rv.includes('officer'))||false;
Object.assign(A,{
 'Engineer':(S,P,pc,x)=>mk([[3,'Antimatter detonated On Board before Stationfall',!!S.detonatedOnBoardBeforeStationfall],[3,'no Contaminated Escape',!Object.values(S.chars).some(o=>o.contaminated&&x.escaped(o))],[2,'Artifact does not Escape',!U.itemEsc(S,'Artifact')],[1,'Innocent',P.status==='innocent']]), // may win even if Guilty
 'Exile':(S,P,pc,x)=>{const e=x.escaped(pc);const k=P.hand.filter(n=>S.chars[n]&&x.escaped(S.chars[n])).length;
   return mk([[2,'Escapes',e],[2*k,'Kompromat of Escaped Characters',e&&k>0],[3,'Evidence at Exile, not News',e&&U.hasData(pc,'Evidence')&&!U.offHas(S,'news','Evidence')]]);},
 'Inspector':(S,P,pc,x)=>{const e=x.escaped(pc);const a=U.offHas(S,'authorities','Evidence');
   return mk([[2,'Escapes',e],[4,'Briefcase',e&&U.has(pc,'Briefcase')],[1,'Authorities have Evidence',a],[2,'News does not',a&&!U.offHas(S,'news','Evidence')]]);},
 'Legal':(S,P,pc,x)=>{const hs=Object.values(S.chars).filter(o=>U.humanLike(o)&&x.escaped(o));const nda=hs.filter(o=>o.data.includes('NDA')).length;
   const susp=S.players.filter(q=>q.status==='suspect').length;
   return mk([[nda,'Humans Escape with NDA',nda>0],[4,'no Humans Escape or all have NDA',hs.length===0||nda===hs.length],[2,'Evidence does not Escape',!U.dataEsc(S,x,'Evidence')],[susp,'Suspect PCs',susp>0]]);},
 'Maintenance Clones':(S,P,pc,x)=>{const n=(S.clones||[]).filter(c=>c.escaped).length+(x.escaped(pc)?1:0)-((S.clones||[]).length?0:0);
   // Clone pieces tracked in S.clones (each {escaped}); the Character card itself is clone #1 when S.clones absent
   const esc=S.clones?S.clones.filter(c=>c.escaped).length:(x.escaped(pc)?1:0);
   return mk([[1,'a Clone Escapes',esc>=1],[4,'two Clones Escape',esc>=2],[2,'News has Evidence',U.offHas(S,'news','Evidence')]]);},
 'Medical':(S,P,pc,x)=>{const noDown=!Object.values(S.chars).some(o=>U.humanLike(o)&&o.state==='down'&&o.at!=='Outer Space'&&!x.escaped(o)&&o.state!=='annihilated');
   const t=S.medTracker||0;const stars=[1,2,3,4,6,8,11].filter(v=>t>=v).length; /* stars on slots 1,2,3,4,6,8,11+ (card image) */return mk([[2,'no Down Humans On Board',noDown],[stars,'tracker stars',stars>0]]);},
 'Microbiologist':(S,P,pc,x)=>{const cont=Object.values(S.chars).filter(o=>o.contaminated&&x.escaped(o)).length;
   return mk([[2,'Escapes',x.escaped(pc)],[cont,'Contaminated Escape',cont>0],[2,'X-Secret Escapes',U.dataEsc(S,x,'XSecret')]]);},
 'Operative':(S,P,pc,x)=>{const innEsc=S.players.some(q=>q.status==='innocent'&&S.chars[q.pcName]&&x.escaped(S.chars[q.pcName]));
   return mk([[2,'Evidence does not Escape',!U.dataEsc(S,x,'Evidence')],[2,'X-Secret does not Escape',!U.dataEsc(S,x,'XSecret')],[2,'no Innocent PC Escapes',!innEsc],[2,'no Contaminated Escape',!Object.values(S.chars).some(o=>o.contaminated&&x.escaped(o))],[1,'no Robots Escape',!Object.values(S.chars).some(o=>U.isRobot(o)&&x.escaped(o))]]);},
 'Security':(S,P,pc,x)=>{const ch=Object.values(S.chars);
   const fug=ch.filter(o=>o.state==='down'&&U.onBoard(S,x,o)&&(C[o.name].ab.includes('fugitive')||(o.pc!=null&&S.players[o.pc].status!=='innocent'))).length+(S.monsterDown&&S.monsterOnBoard?1:0);
   const dh=ch.filter(o=>o.state==='down'&&U.humanLike(o)&&U.onBoard(S,x,o)&&(U.has(o,'Bludgeon')||U.has(o,'Gun'))).length;
   const b=!U.itemEsc(S,'Briefcase'),a=!U.itemEsc(S,'Artifact');
   return mk([[fug,'Down Fugitive/Monster/non-Innocent PC',fug>0],[dh,'Down Human with Bludgeon/Gun',dh>0],[1,'Briefcase does not Escape',b],[1,'Artifact does not Escape',a],[1,'both do not Escape',a&&b]]);},
 'Station Chief':(S,P,pc,x)=>{const hs=Object.values(S.chars).filter(o=>o.name!==pc.name&&U.humanLike(o)&&x.escaped(o)).length;
   const off=Object.values(S.chars).filter(o=>o.name!==pc.name&&o.pc==null&&hasOfficer(o)&&x.escaped(o)).length;
   return mk([[hs,'other Humans Escape',hs>0],[off,'NPC Officers Escape',off>0],[2,'On Board and Live',pc.state==='live'&&U.onBoard(S,x,pc)]]);},
 'Stowaway':(S,P,pc,x)=>{const e=x.escaped(pc);const onlyEv=U.hasData(pc,'Evidence')&&!Object.values(S.chars).some(o=>o.name!==pc.name&&x.escaped(o)&&o.data.includes('Evidence'));
   return mk([[2,'News has X-Secret',U.offHas(S,'news','XSecret')],[2,'News has Evidence',U.offHas(S,'news','Evidence')],[2,'Escapes',e],[3,'Escape with Evidence and no other Character does',e&&onlyEv]]);},
 'Stranger':(S,P,pc,x)=>{const bonus=require('./scoring.js').bonusPoints(S,P);
   const bcAlive=P.bc.some(b0=>{const b=String(b0).split('~')[0];return S.chars[b]&&S.chars[b].state==='live'&&x.colocated(pc,S.chars[b]);});
   return mk([[1,'Secret Identity not revealed until Stationfall',!P.revealedBeforeEnd],[1,'Possess X-Secret',U.hasData(pc,'XSecret')],[2,'scored Bonus Points',bonus>0],[2,'Live and Colocated with a Bonus Character',pc.state==='live'&&bcAlive]]);},
 'Telepathic Rat':(S,P,pc,x)=>{const dn=Object.values(S.chars).filter(o=>o.name!==pc.name&&o.state==='down'&&(U.humanLike(o)||U.isRobot(o))&&x.colocated(pc,o));
   const k=P.hand.filter(n=>dn.some(o=>o.name===n)).length;
   return mk([[dn.length,'Down Human/Robot Colocated',dn.length>0],[2*k,'Possessed Kompromat of Colocated Down',dn.length>0&&k>0],[2,'Artifact Colocated',U.itemWith(S,x,pc,'Artifact')],[2,'Briefcase Colocated',U.itemWith(S,x,pc,'Briefcase')]]);},
 'Troubleshooter':(S,P,pc,x)=>{const rb=Object.values(S.chars).filter(o=>o.state==='live'&&U.isRobot(o)).length;
   return mk([[2,'Antimatter not Armed',!S.antimatter.armed],[2,'Project X never released',!S.projx.released&&!S.projxEverReleased],[2,'no Damaged Sections',!Object.values(S.sections).some(s=>s.damaged)],[rb,'Live Robots',rb>0]]);},
});
function agenda(S,P,pc,x){const f=A[pc.name];if(!f)return {total:0,detail:[['TODO agenda '+pc.name,0]]};return f(S,P,pc,x);}
module.exports={agenda,A,U};
