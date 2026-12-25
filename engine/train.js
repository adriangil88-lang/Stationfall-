'use strict';
const fs=require('fs');const AI=require('./ai.js');const {playGame,mulberry}=require('./selfplay.js');const SC=require('./scoring.js');
const GAMES=+process.argv[2]||200,OUT=process.argv[3]||'weights.json',CK=(process.argv[4]||'').split(',').filter(Boolean).map(Number);
if(process.env.TEMP)AI.LEVELS.medium.T=+process.env.TEMP;if(process.env.EPS)AI.LEVELS.medium.eps=+process.env.EPS;
const model=new AI.Model(fs.existsSync(OUT)?JSON.parse(fs.readFileSync(OUT)):{});
const FZ=process.env.VS?new AI.Model(JSON.parse(fs.readFileSync(process.env.VS))):null;
const LEAGUE=process.env.LEAGUE?process.env.LEAGUE.split(','):null; // p.ej. LEAGUE=greedy,greedy,hard : niveles de los 3 rivales congelados
const rnd=mulberry(12345+Math.floor(Date.now()%100000));
let base=0,lr=+process.env.LR||0.02,t0=Date.now(),wins=0;
for(let g=1;g<=GAMES;g++){
  const pl=FZ?4:[3,4,4,5,6][Math.floor(rnd()*5)];
  const pots={};const pot=(S)=>{const S2=JSON.parse(JSON.stringify(S));SC.stationfall(S2);SC.autoDeliver(S2);const r=S2.players.map(P=>SC.score(S2,P.id).total);const m=r.reduce((a,b)=>a+b,0)/r.length;return r.map(x=>(x-m)/6);};
  const {S,res,traj}=playGame({players:pl,seed:1+Math.floor(rnd()*1e6),chars:undefined},FZ?[model,FZ,FZ,FZ]:[model],FZ?(LEAGUE?['medium',...LEAGUE.map((x,i)=>LEAGUE[(i+g)%LEAGUE.length])]:['medium','hard','hard','hard']):['medium'],rnd,true,12000,{onStep:process.env.AUDIT?require('./audit.js').check:undefined,onTurn:(S,seat,idx)=>{try{const ph=pot(S);(pots[seat]=pots[seat]||[]).push({idx,v:ph[seat]});}catch(e){}}});
  const tot=res.results.map(r=>r.total);const mean=tot.reduce((a,b)=>a+b,0)/tot.length;
  // reward per seat: relative score + win bonus, penalty for Guilty ineligibility
  const rew=S.players.map((P,i)=>(tot[i]-mean)/6+(res.winners.includes(i)?1:0)-(P.status==='guilty'&&!res.winners.includes(i)?0.3:0));
  const bySeat={};for(const s of traj)(bySeat[s.p]=bySeat[s.p]||[]).push(s);
  for(const p in bySeat){
    if(FZ&&p!=='0')continue;
    const steps=bySeat[p];
    // potential-based shaping: return-to-go over turn boundaries (gamma 0.97) + terminal reward
    const pp=(pots[p]||[]).slice();const finPot=(res.results[p].total-mean)/6,winB=res.winners.includes(+p)?1:0;
    const G=new Array(pp.length+1).fill(0);
    for(let j=pp.length-1;j>=0;j--){const nxt=j+1<pp.length?pp[j+1].v:finPot;let rj=nxt-pp[j].v;if(j===pp.length-1)rj+=winB;G[j]=rj+0.97*G[j+1];}
    const gAt=idx=>{let k=0;for(let j=0;j<pp.length;j++)if(pp[j].idx<=idx)k=j;return G[k]||0;};
    for(const st of steps){
      const idx=traj.indexOf(st);const adv=gAt(idx)-base;const sc=lr*adv/Math.sqrt(steps.length);
      const nf=st.feats.length;
      // grad = phi_chosen - sum_i pi_i phi_i
      const acc={};
      for(const t of st.feats[st.i])acc[t]=(acc[t]||0)+1;
      for(let k=0;k<nf;k++){const pk=st.pr[k];if(pk<1e-6)continue;for(const t of st.feats[k])acc[t]=(acc[t]||0)-pk;}
      for(const t in acc){const v=(model.w[t]||0)+sc*acc[t];model.w[t]=Math.max(-4,Math.min(4,v));}
    }
    base=base*0.98+(pp.length?G[0]:rew[p])*0.02;
  }
  if(res.winners.length)wins++;
  if(g%50===0)console.log('game',g,'tokens',Object.keys(model.w).length,'steps',S.log.length,'t',((Date.now()-t0)/1000)|0,'s');
  if(CK.includes(g))fs.writeFileSync(OUT.replace('.json','_'+g+'.json'),JSON.stringify(model));
}
fs.writeFileSync(OUT,JSON.stringify(model));console.log('saved',OUT,Object.keys(model.w).length);

if(process.env.AUDIT)console.log('AUDIT during training:',JSON.stringify(require('./audit.js').viol)==='{}'?'no violations':JSON.stringify(require('./audit.js').viol));
