'use strict';
// Search-guided self-learning AI ("expert iteration"):
//  - the learned log-linear policy proposes candidate options (priors),
//  - Monte-Carlo rollouts (determinized for the opponents' hidden identities) play each candidate to the end of the game
//    with the same learned policy and measure the result (score difference + win),
//  - the final choice is SAMPLED from softmax(prior logit + beta * value), so optional decisions are never a fixed rule,
//  - (distilling the search result back into the weights is possible with the stored {feats,target} trajectory, not done yet).
const AI=require('./ai.js');const T=require('./turn.js');const SC=require('./scoring.js');
function clone(S){return JSON.parse(JSON.stringify(S));}
function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
// Opponents' unrevealed identities are unknown to me: reshuffle them among all identity names that are not mine.
function determinize(S,p,rnd){
  if(S.variant)return;
  const mine=new Set(S.players[p].ids||[]);
  const pool=[];const slots=[];
  for(const P of S.players){if(P.id===p||P.revealed||!P.ids)continue;P.ids.forEach(n=>{if(!mine.has(n))pool.push(n);});slots.push(P);}
  for(let i=pool.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];}
  let k=0;for(const P of slots){const n=P.ids.length;P.ids=pool.slice(k,k+n);k+=n;if(!P.ids.length)continue;P.secret=P.ids[0];P.bc=P.ids.slice(1);}
}
function finish(S,model,rnd,seatModels){
  let n=0;
  while(!S.over&&n<6000){
    const d=T.getDecision(S);if(!d)break;let ch;
    if(d.type==='notice'){ch=d.options&&d.options.length?d.options[0]:null;}
    else ch=AI.choose(S,d,(seatModels&&seatModels[d.player])||model,'medium',rnd,null);
    T.apply(S,ch);n++;
  }
  SC.stationfall(S);let g;while((g=SC.getDeliver(S))){SC.applyDeliver(S,AI.choose(S,Object.assign({type:'deliver'},g),model,'medium',rnd,null));}
  return SC.winners(S);
}
function value(res,p){const t=res.results.map(r=>r.total);const m=t.reduce((a,b)=>a+b,0)/t.length;return (t[p]-m)/6+(res.winners.includes(p)?1:0);}
// returns {list,sc,vals,post} where post = distribution used to sample
function analyse(S,d,model,level,rnd,cfg){
  const p=d.player;const c=AI.candidates(d);let list=c.list,opts=c.opts;
  if(!list.length)return null;
  const L=AI.LEVELS[level]||AI.LEVELS.medium;
  const feats=AI.featurize(S,p,d,opts),sc=feats.map(f=>model.score(f));
  const R=cfg.rollouts||0,K=Math.min(cfg.topK||6,list.length);
  const vals=new Array(list.length).fill(null);
  if(R>0&&list.length>1){
    const idx=sc.map((s,i)=>[s,i]).sort((a,b)=>b[0]-a[0]).slice(0,K).map(x=>x[1]);
    for(const i of idx){let v=0;
      for(let r=0;r<R;r++){const S2=clone(S);determinize(S2,p,rnd);
        const rr=mulberry(Math.floor(rnd()*1e9));
        try{T.apply(S2,list[i]);v+=value(finish(S2,model,rr),p);}catch(e){v+=0;}}
      vals[i]=v/R;}
    // options not simulated get the mean value (neutral)
    const known=vals.filter(x=>x!=null);const mean=known.reduce((a,b)=>a+b,0)/known.length;
    for(let i=0;i<vals.length;i++)if(vals[i]==null)vals[i]=mean-1; // pruned options: discouraged, never impossible
  }
  const beta=cfg.beta==null?4:cfg.beta;
  const tot=sc.map((s,i)=>s+(vals[i]==null?0:beta*vals[i]));
  const post=AI.softmax(tot,L.T);
  return {list,sc,vals,post,feats,prior:AI.softmax(sc,1)};
}
function chooseSearch(S,d,model,level,rnd,cfg,traj){
  const p=d.player;let {list}=AI.candidates(d);
  if(!list.length)return null;if(list.length===1)return list[0];
  // same anti-loop filter as AI.choose
  if(d.type==='act'&&S.sub&&(S.sub.kind==='bribe'||S.sub.kind==='komp')&&list.some(o=>o.kind!=='end')){const dd=Object.assign({},d,{options:list.filter(o=>o.kind!=='end')});d=dd;}
  const a=analyse(S,d,model,level,rnd,cfg);if(!a)return null;
  const L=AI.LEVELS[level]||AI.LEVELS.medium;let i;
  if(rnd()<L.eps)i=Math.floor(rnd()*a.list.length);
  else{let r=rnd(),acc=0;i=a.list.length-1;for(let k=0;k<a.post.length;k++){acc+=a.post[k];if(r<=acc){i=k;break;}}}
  if(traj)traj.push({p,feats:a.feats,target:a.post,pr:AI.softmax(a.sc,1),i});
  return a.list[i];
}
module.exports={chooseSearch,analyse,determinize,finish,value,clone,mulberry};
