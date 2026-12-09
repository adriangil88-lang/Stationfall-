const {newGame}=require('./state.js');const T=require('./turn.js');const SC=require('./scoring.js');
let bad=0,dm=0;
for(let seed=1;seed<=60;seed++){
const S=newGame({players:5,seed,chars:27});S.start=0;T.begin(S);let n=0;const pick=a=>a[Math.floor(Math.random()*a.length)];
while(!S.over&&n<8000){const d=T.getDecision(S);let ch;
 if(d.type==='reveal')ch=pick(d.options);
 else if(d.type==='influence')ch=d.targets.length&&Math.random()<.7?{name:pick(d.targets),n:1+Math.floor(Math.random()*2)}:null;
 else if(d.type==='choice'||d.type==='notice'){ch=d.options?pick(d.options):null;}
 else if(d.type==='activate'||d.type==='act'||d.type==='consent'||d.type==='revealact'){ch=pick(d.options);if(ch.act==='DataMine')dm++;}else ch=null;
 T.apply(S,ch);n++;}
SC.stationfall(S);let g;while((g=SC.getDeliver(S)))SC.applyDeliver(S,pick(g.options));SC.winners(S);if(!S.over||n>=8000){bad++;console.log('PROBLEM',seed);}
}
console.log('bad',bad,'dataMine',dm);
