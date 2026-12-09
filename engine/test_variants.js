const {newGame}=require('./state.js');const T=require('./turn.js');const SC=require('./scoring.js');
let bad=0;
for(const [pl,team] of [[2,false],[3,false],[4,true],[6,true],[8,true],[6,false],[9,false]])for(let seed=1;seed<=12;seed++){
const S=newGame({players:pl,team,seed});S.start=0;T.begin(S);let n=0;const pick=a=>a[Math.floor(Math.random()*a.length)];
while(!S.over&&n<9000){const d=T.getDecision(S);let ch;
 if(d.type==='reveal')ch=pick(d.options);
 else if(d.type==='influence')ch=d.targets.length&&Math.random()<.7?{name:pick(d.targets),n:1+Math.floor(Math.random()*2)}:null;
 else if(d.type==='choice'||d.type==='notice'){ch=d.options?pick(d.options):null;}
 else if(d.type==='activate'||d.type==='act'||d.type==='consent'||d.type==='revealact')ch=pick(d.options);else ch=null;
 T.apply(S,ch);n++;}
SC.stationfall(S);let g;while((g=SC.getDeliver(S)))SC.applyDeliver(S,pick(g.options));const w=SC.winners(S);
if(!S.over||n>=9000||!w.winners.length){bad++;console.log('PROBLEM',pl,team,seed,n);}
}
console.log('bad',bad);
