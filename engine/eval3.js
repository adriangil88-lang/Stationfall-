const fs=require('fs');const AI=require('./ai.js');const {playGame,mulberry}=require('./selfplay.js');
const L=n=>new AI.Model(JSON.parse(fs.readFileSync(n)));
const a=L('weights_1500.json'),b=L('weights.json'),c=L('weights_5000.json');
class Ens extends AI.Model{constructor(ms){super({});this.ms=ms;}score(t){let s=0;for(const m of this.ms)s+=m.score(t);return s/this.ms.length;}}
const hard=new Ens([a,b,c]);const med=a;
const rnd=mulberry(31337),G=+process.argv[2]||300;let wa=0,wb=0,sa=0,sb=0,na=0,nb=0;
for(let g=0;g<G;g++){const rot=g%2;const ms=[0,1,2,3].map(i=>((i+rot)%2===0)?hard:med),ls=[0,1,2,3].map(i=>((i+rot)%2===0)?'hard':'medium');
 const {res}=playGame({players:4,seed:12000+g},ms,ls,rnd,false);
 for(let i=0;i<4;i++){if((i+rot)%2===0){na++;sa+=res.results[i].total;if(res.winners.includes(i))wa++;}else{nb++;sb+=res.results[i].total;if(res.winners.includes(i))wb++;}}}
console.log('ensemble hard win%',(100*wa/na).toFixed(1),'score',(sa/na).toFixed(2),'| medium win%',(100*wb/nb).toFixed(1),'score',(sb/nb).toFixed(2));
