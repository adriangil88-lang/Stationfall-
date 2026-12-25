'use strict';
const {newGame}=require('./state.js');const T=require('./turn.js');const SC=require('./scoring.js');
const AI=require('./ai.js');
function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
// play one game. levels: array per real seat (or single). returns {S,res,traj}
function playGame(opts,models,levels,rnd,record,maxSteps=12000,hooks={}){
  const S=newGame(opts);const traj=[];let n=0;
  const seatOwner=p=>S.variant==='two'?S.owner[p]:p;
  if(!hooks.noSecret)for(const P of S.players){const who=seatOwner(P.id);AI.pickSecret(S,P.id,models[who]||models[0],levels[who]||levels[0],rnd,record?traj:null);}
  T.begin(S);
  while(!S.over&&n<maxSteps){
    const d=T.getDecision(S);if(!d)break;
    let ch;
    if(d.type==='reveal'&&hooks.onTurn)hooks.onTurn(S,d.player,traj.length);
    if(d.type==='notice'&&!d.options)ch=null;
    else if(d.type==='notice'){ch=d.options.length?d.options[0]:null;}
    else{const who=seatOwner(d.player);ch=AI.choose(S,d,models[who]||models[0],levels[who]||levels[0],rnd,record?traj:null);}
    const pre=hooks.onStep?hooks.onStep(S,d,ch,'pre',null,traj):null;
    T.apply(S,ch);n++;
    if(hooks.onStep)hooks.onStep(S,d,ch,'post',pre,traj);
  }
  SC.stationfall(S);
  let g;while((g=SC.getDeliver(S))){const who=seatOwner(g.player);const o=AI.choose(S,Object.assign({type:'deliver'},g),models[who]||models[0],levels[who]||levels[0],rnd,record?traj:null);SC.applyDeliver(S,o);}
  const res=SC.winners(S);
  return {S,res,traj,steps:n};
}
module.exports={playGame,mulberry};
