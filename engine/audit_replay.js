'use strict';
// Determinism / serialisation audit: JSON round-trip of the state at a random step must not change the outcome.
const {newGame}=require('./state.js');const T=require('./turn.js');const SC=require('./scoring.js');
function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
let bad=0,N=+process.argv[2]||150;
function run(S,seq,start){let n=start;while(!S.over&&n<5000){const d=T.getDecision(S);if(!d)break;let ch=null;const o=d.options;if(d.type==='influence')ch=d.targets&&d.targets.length&&seq(n)<.6?{name:d.targets[Math.floor(seq(n+.5)*d.targets.length)],n:1}:null;else if(o&&o.length)ch=o[Math.floor(seq(n)*o.length)];T.apply(S,ch);n++;}
 SC.stationfall(S);let g,k=0;while((g=SC.getDeliver(S))&&k++<50)SC.applyDeliver(S,g.options&&g.options[0]);return JSON.stringify(SC.winners(S).results.map(r=>r.total));}
for(let g=0;g<N;g++){const np=[2,3,4,5,6][g%5];const seq0=mulberry(g+1);const seq=n=>{const r=mulberry(g*7919+Math.floor(n*2)+11);return r();};
 const S=newGame({players:np,seed:900+g});T.begin(S);const cut=20+(g*13)%150;let n=0;
 while(!S.over&&n<cut){const d=T.getDecision(S);if(!d)break;let ch=null;const o=d.options;if(d.type==='influence')ch=d.targets&&d.targets.length&&seq(n)<.6?{name:d.targets[Math.floor(seq(n+.5)*d.targets.length)],n:1}:null;else if(o&&o.length)ch=o[Math.floor(seq(n)*o.length)];T.apply(S,ch);n++;}
 const S2=JSON.parse(JSON.stringify(S));
 let a,b;try{a=run(S,seq,n);b=run(S2,seq,n);}catch(e){bad++;console.log('ERR seed',900+g,e.message,process.env.STACK?e.stack.split('\n').slice(0,5).join(' | '):'');continue;}
 if(a!==b){bad++;console.log('MISMATCH seed',900+g,np+'p cut',cut,a,b);}
}
console.log('replay audit games',N,'bad',bad);
