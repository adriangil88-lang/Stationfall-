'use strict';
// Initial state builder (Reference Manual "Setup"). Pure data, JSON-serialisable, seeded RNG.
const {BOARD,clone,START_MINUTE}=require('./core.js');
const {C}=require('./chars.js');

function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};}
function shuffle(a,r){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}

// Characters drawn per player count: players+? ; Reference Manual setup chart (image) -> TODO verify. Default: players*2+? capped 27.
function charsFor(n){return {2:12,3:12,4:12,5:14,6:15,7:17,8:19,9:20}[n]||12;} // Reference Manual 2.1.1 chart (verified)
const idPerPlayer=n=>n<=3?3:2;   // 3 players: 1 Secret + 2 Bonus (17.3.1)

function setupCharacterTokens(S){
  const has=n=>!!S.chars[n];const sec=k=>S.sections[k];
  S.extraCorr=[];
  const addPod=(name,cap,attach,items,lock,extra)=>{S.sections[name]=Object.assign({damaged:false,locked:{},dark:false,items:items||[],pod:true,cap},extra||{});
    S.extraCorr.push([name,attach]);if(lock){S.sections[name].locked[attach]=true;S.sections[attach].locked[name]=true;}};
  if(has('Billionaire'))sec('Security Station').items.push('Fletcher');
  if(has('Botanist'))sec('Hydroponics').items.push('Fang Moss');
  if(has('Telepathic Rat'))sec('Bio Lab').items.push('Telepathic Rat');   // Item-Character (Dossier): empieza en Bio Lab y se puede Poseer
  if(has('Daredevil'))sec('Physics Lab').items.push('Rocket Wings');
  if(has('Boarder'))S.rescueShip=true;
  if(has('Colonel'))addPod('Panic Pod',3,'Quarters',['Gun'],true);
  if(has('Station Chief'))addPod('Medevac Pod',3,'Forward Airlocks',[],false,{variant:'medevac'});
  if(has('Troubleshooter'))S.cargoClaw='Forward Airlocks';
  if(has('Legal'))for(const k of ['Alcatraz','Houdini','McQueen'])sec(k).variant='legal';
  if(has('Inspector'))sec('Hail Mary').variant='inspector';
  if(has('Counselor')){S.sections['Shred Room']={damaged:false,locked:{},dark:true,items:[]};S.extraCorr.push(['Shred Room','Therapy Garden']);S.sections['Shred Room'].locked['Therapy Garden']=true;S.sections['Therapy Garden'].locked['Shred Room']=true;}
  if(has('Drones')){S.drones=[{id:0,state:'live',at:'Physics Lab'},{id:1,state:'live',at:'Outer Space'}];}
}
function newGame(opts={}){
  const real=opts.players||4, seed=opts.seed||1, r=rng(seed);
  const two=real===2, team=!!opts.team&&real>=4&&real%2===0;      // 17.2 (2 players: 4 colours/seats) / 18 (teams of 2)
  const n=two?4:real;
  const S={seed,n,variant:two?'two':team?'team':null,realPlayers:real,minute:START_MINUTE[real]||13,phase:'reveal',turn:0,over:false,
    sections:{},chars:{},players:[],reentry:0,antimatter:{armed:false,where:null},
    log:[],rngState:seed,variants:opts.variants||{},expansion:null};
  for(const [name,d] of Object.entries(BOARD.sections)){
    S.sections[name]={damaged:false,locked:{},dark:!!d.dark,items:[]};
  }
  S.sections['Outer Space']={damaged:false,locked:{},dark:true,items:[]};
  const names=shuffle(Object.keys(C),r).slice(0,opts.chars||charsFor(n));
  names.forEach((nm,i)=>{
    const c=C[nm];
    S.chars[nm]={name:nm,at:c.start,state:c.startsDown?'down':'live',revealed:false,pc:null,
      infl:{},grey:(c.greyBribes||0),cubesBetrayal:0,items:[...(c.items||[])],data:[...(c.data||[])],contaminated:!!c.contaminated,
      exhausted:false,activation:0,order:i};
    if(c.clones)require('./clones.js').setup(S,S.chars[nm],c.clones);
    if(c.starts)require('./clones.js').setup(S,S.chars[nm],c.starts,c.items); // Drones: 2 pieces, each with an Integral Bludgeon
  });
  for(let i=0;i<n;i++)S.players.push({id:i,cubes:8,bribe:'unused',kompromat:[],secret:null,bc:null,status:'innocent',ai:opts.ai&&opts.ai[i]||null});
  require('./systems.js').setupBoard(S);
  // 2.1.2 / 3.4: deal Identity cards (per-player count), choose Secret Identity (default first; UI/AI may re-pick before play), rest = BCs
  const ids0=Object.keys(S.chars).filter(k=>!C[k].noIdentity); // Drones have no Identity card
  if(S.chars.Doctor)ids0.push('Doctor~Hyde'); // Split: two Identity cards (Jekyll=Science, Hyde=Cruelty)
  const pool=shuffle(ids0,r),per=idPerPlayer(real);
  if(two){ // 17.2.1: each player is dealt 3 cards: two Secret Identities (one per colour/seat) + one shared Bonus Character
    S.owner=[0,1,0,1];S.players.forEach(P=>{P.hand=[];P.revealed=false;P.schro=false;P.owner=S.owner[P.id];});
    for(const o of [0,1]){const ids=pool.splice(0,3),seats=[o,o+2];
      seats.forEach((sd,k)=>{const P=S.players[sd];P.ids=ids;P.secret=ids[k];P.bc=[ids[2]];P.bcOwner=(k===0);});}
    S.handSnap=S.players.map(P=>JSON.stringify(P.hand));
  } else if(team){ // 18: teams of 2 share 3 Identity cards: one Secret Identity each + one team Bonus Character
    S.team=[];S.order=[];
    for(let t=0;t<real/2;t++){const ids=pool.splice(0,3);for(const k of [0,1]){const P=S.players[2*t+k];S.team[2*t+k]=t;P.ids=ids;P.secret=ids[k];P.bc=[ids[2]];P.bcOwner=(k===0);P.hand=[];P.revealed=false;P.schro=false;}}
    // 18.4 no team has two consecutive turns: interleave teams
    const tn=real/2;for(let k=0;k<2;k++)for(let t=0;t<tn;t++)S.order.push(2*t+k);
  } else S.players.forEach((P,i)=>{P.ids=pool.splice(0,per);P.secret=P.ids[0];P.bc=P.ids.slice(1);P.hand=[];P.revealed=false;P.schro=false;});
  S.discs={};S.betrayal={};S.players.forEach(P=>{S.betrayal[P.id]=0;});
  // 2.2.3 Kompromat: one per Character, face down, bottom-to-top purple icons then green
  const ks=shuffle(Object.keys(S.chars),r),slots=[];
  for(const s of BOARD.kompromat_purple_order)slots.push(s);
  for(const s of BOARD.kompromat_green_order)slots.push(s);
  ks.forEach((nm,i)=>{const sec=slots[i%slots.length];S.sections[sec].items.push('K:'+nm);});
  setupCharacterTokens(S);
  S.projx.card=shuffle(require('./projx.js').CARDS,r)[0];
  S.start=opts.start!=null?opts.start:Math.floor(r()*n);   // 2.6 random starting player
  S.cur=0;
  return S;
}
module.exports={idPerPlayer,newGame,rng,shuffle};
