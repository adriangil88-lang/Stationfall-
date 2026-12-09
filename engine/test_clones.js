const {newGame}=require('./state.js');const T=require('./turn.js');const SC=require('./scoring.js');const CL=require('./clones.js');
let bad=0,used=0,gg=0;
for(let seed=1;seed<=40;seed++){
const S=newGame({players:6,seed,chars:27});S.start=0;T.begin(S);let n=0;const pick=a=>a[Math.floor(Math.random()*a.length)];
const c=S.chars['Maintenance Clones'];if(!c){bad++;continue;}
while(!S.over&&n<8000){const d=T.getDecision(S);let ch;
 if(d.type==='reveal')ch=pick(d.options);
 else if(d.type==='influence')ch=d.targets.length&&Math.random()<.7?{name:pick(d.targets),n:1+Math.floor(Math.random()*2)}:null;
 else if(d.type==='choice'||d.type==='notice'){ch=d.options?pick(d.options):null;}
 else if(d.type==='activate'||d.type==='act'||d.type==='consent'||d.type==='revealact'){ch=pick(d.options);if(ch.piece>0)used++;}else ch=null;
 if(d.type==='revealact'&&S.revealAct&&S.revealAct.queue)gg++;
 T.apply(S,ch);n++;}
SC.stationfall(S);SC.winners(S);if(!S.over||n>=8000){bad++;console.log('PROBLEM',seed);}
}
console.log('bad',bad,'pieceActivations',used,'gogogo steps',gg);
