'use strict';
const fs=require('fs');const AI=require('./ai.js');const T=require('./turn.js');const SC=require('./scoring.js');const {newGame}=require('./state.js');
const Sr=require('./search.js');
const M=f=>new AI.Model(JSON.parse(fs.readFileSync(f)));
const model=M(process.env.MODEL||'models/hard.json');
const R=+process.env.R||4,BETA=process.env.BETA==null?4:+process.env.BETA,G=+process.argv[2]||60,K=+process.env.K||6;
function play(seed,searchSeat,cfg){
  const rnd=Sr.mulberry(seed*7+1);const S=newGame({players:4,seed});
  for(const P of S.players)AI.pickSecret(S,P.id,model,'hard',rnd,null);
  T.begin(S);let n=0;
  while(!S.over&&n<6000){const d=T.getDecision(S);if(!d)break;let ch;
    if(d.type==='notice')ch=d.options&&d.options.length?d.options[0]:null;
    else if(d.player===searchSeat&&cfg)ch=Sr.chooseSearch(S,d,model,'hard',rnd,cfg,null);
    else ch=AI.choose(S,d,model,'hard',rnd,null);
    T.apply(S,ch);n++;}
  SC.stationfall(S);let g;while((g=SC.getDeliver(S)))SC.applyDeliver(S,AI.choose(S,Object.assign({type:'deliver'},g),model,'hard',rnd,null));
  return SC.winners(S);
}
let t=Date.now();const st={base:{s:0,w:0,n:0},srch:{s:0,w:0,n:0}};
for(let g=0;g<G;g++){const seat=g%4;
  for(const [k,cfg] of [['base',null],['srch',{rollouts:R,topK:K,beta:BETA}]]){const r=play(9000+g,seat,cfg);st[k].s+=r.results[seat].total;st[k].n++;if(r.winners.includes(seat))st[k].w++;}}
for(const k in st)console.log(k,'win%',(100*st[k].w/st[k].n).toFixed(1),'score',(st[k].s/st[k].n).toFixed(2),'n',st[k].n);
console.log('sec',((Date.now()-t)/1000).toFixed(1));
