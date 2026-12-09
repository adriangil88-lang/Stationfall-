'use strict';
// Stationfall engine core — rules from Reference Manual (canonical). Section numbers in comments.
const BOARD=require('../data/board.json');
const clone=o=>JSON.parse(JSON.stringify(o));
const key=(a,b)=>a<b?a+'|'+b:b+'|'+a;

// Minute-marker start by player count (board header + Launch Manual: 4p=13)
const START_MINUTE={1:13,2:12,3:15,4:13,5:12,6:11,7:11,8:10,9:10};

function adjacency(extraCorr=[]){
  const corr={},vent={};
  const add=(m,a,b)=>{(m[a]=m[a]||[]).push(b);(m[b]=m[b]||[]).push(a);};
  for(const [a,b] of BOARD.corridors.concat(extraCorr)) add(corr,a,b);
  for(const [a,b] of BOARD.vents) add(vent,a,b);
  return {corr,vent};
}

const _adjCache={};
function adjacencyFor(S){ // board adjacency + character-added corridors (Panic Pod, Medevac Pod, Shred Room, Cargo Claw...)
  const ex=(S&&S.extraCorr)||[];if(!ex.length)return _adjacencyBase||(_adjacencyBase=adjacency());
  const k=JSON.stringify(ex);return _adjCache[k]||(_adjCache[k]=adjacency(ex));
}
let _adjacencyBase=null;
class Game{
  constructor(){ this.S=null; this.log=[]; this.rng=null; }
}
module.exports={adjacencyFor,BOARD,clone,key,START_MINUTE,adjacency,Game};
