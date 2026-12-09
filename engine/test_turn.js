const {newGame}=require('./state.js');const T=require('./turn.js');const SC=require('./scoring.js');
let kinds={};
for(let seed=1;seed<=30;seed++){
const S=newGame({players:3+seed%4,seed});S.start=seed%S.n;T.begin(S);let n=0;const pick=a=>a[Math.floor(Math.random()*a.length)];
while(!S.over&&n<8000){const d=T.getDecision(S);let ch;
 if(d.type==='reveal')ch=pick(d.options);
 else if(d.type==='influence')ch=d.targets.length&&Math.random()<.7?{name:pick(d.targets),n:1+Math.floor(Math.random()*2)}:null;
 else if(d.type==='choice'||d.type==='notice'){ch=d.options?d.options[Math.floor(Math.random()*d.options.length)]:null;}
 else if(d.type==='activate'||d.type==='act'||d.type==='consent'||d.type==='revealact'){ch=pick(d.options);kinds[ch.kind]=(kinds[ch.kind]||0)+1;}else ch=null;
 T.apply(S,ch);n++;}
SC.stationfall(S);const w=SC.winners(S);
if(!S.over||n>=8000)console.log('PROBLEM seed',seed,n);
}
console.log(kinds);
