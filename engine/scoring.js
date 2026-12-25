'use strict';
// Stationfall (ch.16): reveal, deliver data, scoring. Agenda rules live in agendas.js (one function per Character).
const {C}=require('./chars.js');
const AG=require('./agendas.js');
const SA=require('./sectionactions.js');

function escaped(S,c){return c.state==='escaped'||!!c.mesosphere||c.escaped;}   // 16.4.1
function unescapedLive(S,c){return c.state==='live'&&!escaped(S,c);}
// 16.4.2 Annihilated count as Down; Colocated: same Section; Mesosphere only same Pod (16.4.3); Annihilated colocated with nothing (4.6.5.3)
function where(S,c){ if(c.mesosphere)return 'meso:'+c.mesosphere; return c.at; }
function colocated(S,a,b){ if(a.state==='annihilated'&&!S.scoreAnnihilatedDown)return false; return where(S,a)===where(S,b)&&a.state!=='annihilated'&&b.state!=='annihilated'; }

const ESCAPABLE_ITEMS=['Artifact','Briefcase','Fang Moss','Fletcher','Nanogel','Nanogel2','Gun','Antimatter'];
// Compute who/what Escapes (16.4.1): Mesosphere, Rescue/Pirate Ship (Outer Space), Point Break, Rocket Wings, wormhole; Items on Escaped Characters / in launched Pods
function prepareEscapes(S){
  const AB=require('./abilities.js');
  const ship=!S.rescueShip||S.shipAnnihilated?null:(S.pirate?'pirate':'rescue'); // Rescue Ship exists only with Boarder in the game
  const CL=require('./clones.js');
  const perPiece=(c,i)=>{
    if(c.state==='annihilated'||c.mesosphere)return;
    if(c.at==='Outer Space'&&ship){
      if(ship==='rescue'&&require('./chars.js').C[c.name].types.includes('human'))c.escaped=true;          // Rescue Ship (front): any Human in Outer Space Escapes
      if(ship==='pirate'&&c.items.includes('Briefcase'))c.escaped=true;                                   // Pirate Ship (back): Character Possessing Briefcase
    }
  };
  for(const c of Object.values(S.chars))CL.eachPiece(c,perPiece);
  for(const c of Object.values(S.chars))if(CL.isClone(c)){CL.store(c);S.clones=c.pieces.map(p=>({escaped:!!(p.escaped||p.mesosphere)}));}
  // Point Break: Live, Helmet, Colocated with Rocket Wings at Stationfall
  const dd=S.chars.Daredevil;
  if(dd&&dd.pc!=null&&dd.state==='live'&&dd.items.some(i=>/^Helmet/.test(i))&&require('./agendas.js').U.itemWith(S,{where:c=>c.mesosphere?'meso:'+c.mesosphere:c.at},dd,'Rocket Wings'))dd.escaped=true;
  S.escItems=S.escItems||[];
  for(const c of Object.values(S.chars))CL.eachPiece(c,(c)=>{ if(c.escaped||c.mesosphere)for(const i of c.items)S.escItems.push(i.replace('!','')); });
  for(const [k,sec] of Object.entries(S.sections))if(sec.launched)for(const i of sec.items)S.escItems.push(i);
  if(S.offsites)for(const k of ['authorities','news'])(S.offsites[k]||[]); // Data in Offsites counts as Escaped (handled in agendas)
  if(S.rescue&&S.rescue.briefcaseOuter)S.escItems.push('Briefcase');
  S.escItems=[...new Set(S.escItems)];
  require('./itemchars.js').sync(S);   // Item-Characters (Rat): Escaped si su portador/Pod Escapó
}
function stationfall(S){
  S.stationfallStarted=true;
  const Y=require('./systems.js');
  // 16.1/7.3: armed Antimatter detonates at Stationfall if not already
  if(S.antimatter.armed&&!S.detonated)Y.detonate(S);
  prepareEscapes(S);
  // 16.2 Reveal (no reveal powers)
  for(const P of S.players)P.revealedBeforeEnd=P.revealed;
  for(const P of S.players)if(!P.revealed){
    const sec=String(P.secret).split('~')[0];const c=S.chars[sec];if(sec==='Boarder')S.pirate=true;if(sec==='Doctor'){P.doctorId=/~Hyde/.test(P.secret)?'hyde':'jekyll';if(c.pc!=null)c.pc2=P.id;else c.pc=P.id;}else c.pc=P.id;c.revealed=true;P.revealed=true;P.pcName=sec;
    P.cubes+=(c.infl[P.id]||0);for(const q in c.infl)if(+q!==P.id)S.betrayal[q]=(S.betrayal[q]||0)+c.infl[q];c.infl={};
  }
  // 16.3 Deliver Data: in player order, each Escaped PC (Live or Down) may Deliver Possessed Data to any number of Offsites
  S.deliver={queue:S.players.map((P,i)=>(P.start!=null?0:0,(S.start+i)%S.n)).filter(p=>{const pc=S.chars[S.players[p].pcName];return pc&&escaped(S,pc)&&pc.data.length;}),done:{}};
  return S;
}
// 16.3 decision API: getDeliver(S) -> {player,options}|null ; applyDeliver(S,choice)  choice={kind:'deliver',data,offsite}|{kind:'done'}
function getDeliver(S){
  const d=S.deliver;if(!d)return null;
  while(d.queue.length){const p=d.queue[0],pc=S.chars[S.players[p].pcName];
    const ann=S.annihilatedOffsites||[];const opts=[];
    for(const dt of pc.data)for(const off of ['authorities','news']){
      if(ann.includes(off))continue;
      if(d.done[p+'|'+dt+'|'+off])continue;
      opts.push({kind:'deliver',data:dt,offsite:off});}
    if(!opts.length){d.queue.shift();continue;}
    opts.push({kind:'done'});return {player:p,type:'deliver',options:opts};}
  return null;
}
function applyDeliver(S,ch){
  const d=S.deliver,p=d.queue[0],P=S.players[p];
  if(!ch||ch.kind==='done'){d.queue.shift();return S;}
  S.offsites=S.offsites||{authorities:[],news:[]};d.done[p+'|'+ch.data+'|'+ch.offsite]=1;
  if(!S.offsites[ch.offsite].includes(ch.data))S.offsites[ch.offsite].push(ch.data);
  if(ch.data==='Evidence'&&ch.offsite==='authorities'&&P.status==='guilty')P.status='suspect';   // 16.3.2
  return S;
}
function autoDeliver(S){let d;while((d=getDeliver(S))){const o=d.options.find(x=>x.kind==='deliver')||d.options[0];applyDeliver(S,o);}S.deliver=null;}
function bonusPoints(S,P){
  let pts=0;
  if(P.schro&&!P.enigma)return 0;   // 3.5.1 (Dossier Stranger — Enigma conserva los Bonus Characters)
  for(const bid of P.bc){const b=String(bid).split('~')[0],bc=S.chars[b],d=C[b];if(!bc)continue;
    const [kind,n]=d.bonus||[];
    if(kind==='friend'&&b==='Maintenance Clones'&&S.clones){const e=S.clones.filter(x=>x.escaped).length;pts+=e*n+(e===S.clones.length?1:0);}
    else if(kind==='friend'&&escaped(S,bc))pts+=n;
    if(kind==='grudge'&&(bc.state==='down'||bc.state==='annihilated')&&!escaped(S,bc))pts+=n;}
  return pts;
}
function influenceLimit(S,P){return C[P.pcName].infl;}
function outsidePool(S,P){
  let n=0;for(const c of Object.values(S.chars))n+=(c.infl[P.id]||0);n+=(S.betrayal[P.id]||0);return n;
}
function score(S,p){
  const P=S.players[p],pc=S.chars[P.pcName];
  const prim=AG.agenda(S,P,pc,{escaped:c=>escaped(S,c),colocated:(a,b)=>colocated(S,a,b),where:c=>where(S,c)});
  const bonus=P.bcOwner===false?0:bonusPoints(S,P);   // shared Bonus Character scores once per player/team (17.2.1, 18.2)
  let bribes=0; if(P.bribe==='unused')bribes+=1;
  const mult={Boarder:2,Consort:2,Inspector:2,Billionaire:0}[P.pcName]; // 'scores double'/'doesn't score Bribes' (Dossier)
  const hyde=P.pcName==='Doctor'&&P.doctorId!=='jekyll';
  const m=mult!=null?mult:(hyde?2:1);
  if(P.pcName==='Billionaire')bribes=0;
  const blEsc=!!(S.chars.Billionaire&&escaped(S,S.chars.Billionaire));   // Dossier Billionaire: «Grey Bribes only score if Billionaire Escapes»
  bribes+=m*(pc.bribesOn||[]).filter(q=>q==='G'?blEsc:(q!==p&&!(S.variant==='two'&&S.owner[q]===S.owner[p]))).length;       // 16.4.6.2 (17.2.8: not Bribes from your own other colour)
  const pen=Math.max(0,outsidePool(S,P)-influenceLimit(S,P)); // 16.4.7
  return {p,primary:prim.total,detail:prim.detail,bonus,bribes,penalty:pen,total:prim.total+bonus+bribes-pen};
}
function winners(S){
  if(S.deliver)autoDeliver(S);   // UI/AI may have resolved 16.3 already
  const res=S.players.map(P=>score(S,P.id));
  const GUILTY_OK=['Boarder','Cyborg','Digital Assistant','Engineer','Telepathic Rat']; // 'can win even if Guilty' (Dossier)
  // groups: individual player / 2-player owner (17.2.9) / team (18.5)
  const gid=p=>S.variant==='two'?S.owner[p]:S.variant==='team'?S.team[p]:p;
  const groups={};for(const r of res){const g=gid(r.p);(groups[g]=groups[g]||{g,seats:[],total:0,betrayal:0,cubes:0}).seats.push(r.p);}
  for(const G of Object.values(groups))for(const p of G.seats){G.total+=res[p].total;G.betrayal+=(S.betrayal[p]||0);G.cubes+=S.players[p].cubes;}
  const guiltyBad=G=>G.seats.some(p=>S.players[p].status==='guilty'&&!GUILTY_OK.includes(S.players[p].pcName)); // 17.2.10
  const elig=Object.values(groups).filter(G=>!guiltyBad(G));
  const nGroups=Object.keys(groups).length;
  const nWin=S.variant==='team'?1:S.realPlayers>=9?3:S.realPlayers>=6?2:1;                              // 17.4/17.5; team: winning team
  elig.sort((a,b)=>b.total-a.total||a.betrayal-b.betrayal||b.cubes-a.cubes);                              // 16.4.9
  const top=elig.slice(0,nWin);
  // 16.4.9: if still tied after both tiebreakers, share the victory
  const ties=elig.filter(G=>G.total===top[0].total&&G.betrayal===top[0].betrayal&&G.cubes===top[0].cubes);
  const win=nWin===1?ties:top;
  return {results:res,groups:Object.values(groups),winners:[].concat(...win.map(G=>G.seats))};
}
module.exports={getDeliver,applyDeliver,autoDeliver,prepareEscapes,stationfall,score,winners,escaped,colocated,bonusPoints};
