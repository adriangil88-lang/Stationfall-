const fs=require('fs');const AI=require('./ai.js');const {playGame,mulberry}=require('./selfplay.js');
const M={easy:new AI.Model(JSON.parse(fs.readFileSync('../models/easy.pruned.json'))),medium:new AI.Model(JSON.parse(fs.readFileSync('../models/medium.pruned.json'))),hard:new AI.Model(JSON.parse(fs.readFileSync('../models/hard.pruned.json')))};
const rnd=mulberry(777);const lv=['easy','medium','hard','hard'];
const stat={};for(const l of new Set(lv))stat[l]={w:0,sc:0,n:0};let steps=0,G=+process.argv[2]||200,rot=0;
for(let g=0;g<G;g++){
  const order=lv.map((_,i)=>lv[(i+rot)%4]);rot++;
  const {S,res,steps:st}=playGame({players:4,seed:5000+g},order.map(l=>M[l]),order,rnd,false);steps+=st;
  order.forEach((l,i)=>{stat[l].n++;stat[l].sc+=res.results[i].total;if(res.winners.includes(i))stat[l].w++;});
}
for(const l in stat)console.log(l,'win%',(100*stat[l].w/stat[l].n).toFixed(1),'avg score',(stat[l].sc/stat[l].n).toFixed(2),'n',stat[l].n);
console.log('avg decisions/game',(steps/G).toFixed(0));
