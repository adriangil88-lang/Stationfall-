const fs=require('fs');const AI=require('./ai.js');const {playGame,mulberry}=require('./selfplay.js');
const L=n=>new AI.Model(JSON.parse(fs.readFileSync(n)));
const A=L(process.argv[2]),B=L(process.argv[3]);const la=process.argv[4],lb=process.argv[5],G=+process.argv[6]||300;
const rnd=mulberry(4242);let wa=0,wb=0,sa=0,sb=0,na=0,nb=0;
for(let g=0;g<G;g++){const rot=g%2;const ms=[0,1,2,3].map(i=>((i+rot)%2===0)?A:B),ls=[0,1,2,3].map(i=>((i+rot)%2===0)?la:lb);
 const {res}=playGame({players:4,seed:9000+g},ms,ls,rnd,false);
 for(let i=0;i<4;i++){if((i+rot)%2===0){na++;sa+=res.results[i].total;if(res.winners.includes(i))wa++;}else{nb++;sb+=res.results[i].total;if(res.winners.includes(i))wb++;}}}
console.log(process.argv[2],la,'win%',(100*wa/na).toFixed(1),'score',(sa/na).toFixed(2),'|',process.argv[3],lb,'win%',(100*wb/nb).toFixed(1),'score',(sb/nb).toFixed(2));
