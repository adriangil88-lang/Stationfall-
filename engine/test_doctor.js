const {newGame}=require('./state.js');const T=require('./turn.js');const SC=require('./scoring.js');
let bad=0,two=0,own=0;
for(let seed=1;seed<=60;seed++){
const S=newGame({players:6,seed,chars:27});S.start=0;T.begin(S);let n=0;const pick=a=>a[Math.floor(Math.random()*a.length)];
while(!S.over&&n<8000){const d=T.getDecision(S);let ch;
 if(d.type==='reveal')ch=pick(d.options);
 else if(d.type==='influence')ch=d.targets.length&&Math.random()<.7?{name:pick(d.targets),n:1+Math.floor(Math.random()*2)}:null;
 else if(d.type==='choice'||d.type==='notice'){if(d.id==='doctorOwner')own++;ch=d.options?pick(d.options):null;}
 else if(d.type==='activate'||d.type==='act'||d.type==='consent'||d.type==='revealact')ch=pick(d.options);else ch=null;
 T.apply(S,ch);n++;}
if(S.chars.Doctor.pc2!=null)two++;
SC.stationfall(S);SC.winners(S);if(!S.over||n>=8000){bad++;console.log('PROBLEM',seed);}
}
console.log('bad',bad,'twoPC games',two,'ownerChoices',own);
