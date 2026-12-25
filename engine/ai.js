'use strict';
// Self-learning AI: log-linear softmax policy over hashed-token features of (state, decision, option), trained by self-play (REINFORCE).
// Every optional decision (reveal/skip, influence, activate/renegotiate, each Action kind, steps/retreats, attacks/sacrifices, bribes/Kompromat,
// Console/Section actions, Deliver Data...) is scored by the same learned model, and the choice is SAMPLED (softmax), never a fixed rule.
const {BOARD}=require('./core.js');
const base=n=>String(n).split('~')[0];
const POD_NAMES=()=>Object.keys(BOARD.sections).filter(k=>/Pod|Alcatraz|Houdini|McQueen|Hail Mary|Shuttle/i.test(k));
let distCache=null;
function podDist(S,sec){ // BFS distance (corridors+vents) from sec to nearest Pod/Airlock side
  try{const P=require('./projx.js');const d=P.dist(S,sec,{vent:true,locks:true});let m=9;for(const k of Object.keys(d)){if(S.sections[k]&&S.sections[k].pod&&d[k]<m)m=d[k];}return m;}catch(e){return 9;}
}
const mb=m=>m>9?'m>9':m>5?'m6-9':m>2?'m3-5':m>0?'m1-2':'m0';
const cb=n=>n>=6?'c6+':n>=3?'c3-5':n>=1?'c1-2':'c0';
function me(S,p){const P=S.players[p];return P.revealed?P.pcName:base(P.secret);}
function ctx(S,p,d){
  const P=S.players[p],id=me(S,p);
  return {id,rev:P.revealed?'rev':'hid',st:P.status,mb:mb(S.minute),cb:cb(P.cubes),ty:d.type+(d.id?':'+d.id:''),ab:S.abandon?'ab':'noab',pw:S.power||'?'};
}
function optTokens(S,p,d,o,cx){
  const T=[];
  if(typeof o==='string'||typeof o==='number'){T.push('o='+o);return T;}
  const kv=[];
  for(const k of Object.keys(o)){const v=o[k];if(v&&typeof v==='object')continue;kv.push(k+'='+v);}
  const kind=o.kind||'', act=o.act||o.id||'';
  const head=kind+(act?':'+act:'');
  T.push('h='+head);
  for(const x of kv)T.push(x);
  for(const k of ['to','target','name','item','data','from','offsite','with','piece','drone','dir','pod'])if(o[k]!=null)T.push(head+'|'+k+'='+o[k]);
  // spatial / strategic context for movement
  const actor=d.actor||S.active;
  if(o.to&&S.sections[o.to]){
    const sec=S.sections[o.to];
    T.push(head+'|dest.hazard='+!!sec.hazard);T.push(head+'|dest.dark='+!!sec.dark);T.push(head+'|dest.dmg='+!!sec.damaged);
    T.push(head+'|dest.items='+Math.min(3,sec.items.length));
    const c=S.chars[actor];
    if(c&&S.sections[c.at]){
      const dd=podDist(S,o.to),d0=podDist(S,c.at);
      T.push(head+'|podDelta='+Math.sign(d0-dd));T.push(head+'|podDist='+Math.min(5,dd)+'|'+cx.mb);
      let live=0,down=0;for(const x of Object.values(S.chars))if(x.at===o.to&&!x.mesosphere){if(x.state==='live')live++;else if(x.state==='down')down++;}
      T.push(head+'|dest.live='+Math.min(3,live));T.push(head+'|dest.down='+Math.min(2,down));
    }
  }
  // targets: who are they relative to me
  const tn=o.target&&S.chars[o.target]?o.target:(o.name&&S.chars[o.name]?o.name:null);
  if(tn){const c=S.chars[tn],P=S.players[p];
    T.push(head+'|t.mine='+(c.pc===p||c.pc2===p?'pc':(P.bc&&P.bc.map(base).includes(tn)?'bc':(c.infl[p]?'infl':'other'))));
    T.push(head+'|t.state='+c.state);T.push(head+'|t.pcOther='+(c.pc!=null&&c.pc!==p));
    T.push(head+'|t.myc='+Math.min(3,c.infl[p]||0));
    let top=0;for(const q in c.infl)if(+q!==p)top=Math.max(top,c.infl[q]);T.push(head+'|t.rivalc='+Math.min(3,top));
    const a=S.chars[actor];if(a)T.push(head+'|t.coloc='+(a.at===c.at));
  }
  if(o.n!=null)T.push(head+'|n='+o.n);
  if(kind==='secret'){T.push('secret|np='+o.np+'|'+o.name);T.push('secret|'+o.name);}
  // crosses with identity & timing (agenda-aware, learned)
  const base0=T.slice();
  for(const t of base0){T.push('id:'+cx.id+'|'+t);T.push(cx.mb+'|'+t);T.push(cx.st+'|'+t);T.push(cx.ty+'|'+t);}
  return T;
}
// one-step lookahead: change in my hypothetical final score (if Stationfall happened now) caused by the option; learned weights decide how much it matters
const LOOK=!(typeof process!=='undefined'&&process.env&&process.env.NOLOOK); // rasgos de «mirar adelante» activos por defecto (los modelos easy/medium se entrenaron con ellos)
function hyp(S,p){const S2=JSON.parse(JSON.stringify(S));const SC=require('./scoring.js');SC.stationfall(S2);SC.autoDeliver(S2);const r=S2.players.map(P=>SC.score(S2,P.id).total);let o=0;for(let i=0;i<r.length;i++)if(i!==p)o+=r[i];return r[p]-o/Math.max(1,r.length-1);}
const bk=x=>x<=-3?'-3':x<=-1?'-1..-3':x<0?'-':x===0?'0':x<=1?'+1':x<=3?'+1..3':'+3';
function lookTokens(S,p,d,opts){
  const out=opts.map(()=>null);if(!LOOK||d.type!=='act'||opts.length>36)return out;
  let b;try{b=hyp(S,p);}catch(e){return out;}
  const T=require('./turn.js');
  opts.forEach((o,i)=>{try{const S2=JSON.parse(JSON.stringify(S));T.apply(S2,o);const a=hyp(S2,p);const dl=Math.round((a-b)*2)/2;out[i]=bk(dl);}catch(e){}});
  return out;
}
function featurize(S,p,d,opts){const cx=ctx(S,p,d);const lk=lookTokens(S,p,d,opts);return opts.map((o,i)=>{const t=optTokens(S,p,d,o,cx);if(lk[i]!=null){const h=(o.kind||'')+(o.act||o.id?':'+(o.act||o.id):'');t.push('dp='+lk[i]);t.push(h+'|dp='+lk[i]);t.push('id:'+cx.id+'|dp='+lk[i]);t.push(cx.mb+'|dp='+lk[i]);t.push('id:'+cx.id+'|'+h+'|dp='+lk[i]);}return t;});}
// normalise any decision into a list of candidate choices
function candidates(d){
  if(d.type==='influence'){const c=[null];const mx=Math.min(d.max||0,3);for(const t of d.targets||[])for(let n=1;n<=mx;n++)c.push({name:t,n});return {list:c,opts:c.map(x=>x?{kind:'influence',name:x.name,n:x.n}:{kind:'noinfluence'})};}
  const list=d.options||[];return {list,opts:list};
}
class Model{
  constructor(w){this.w=w||{};}
  score(toks){let s=0;const w=this.w;for(const t of toks){const v=w[t];if(v)s+=v;}return s;}
  toJSON(){const o={};for(const k in this.w){const v=Math.round(this.w[k]*1000)/1000;if(v)o[k]=v;}return o;}
}
// level -> sampling parameters (training level = how much the model has learned is chosen by the weights file)
const LEVELS={easy:{T:1.6,eps:0.25,scale:1},medium:{T:1.0,eps:0.08,scale:1},hard:{T:0.8,eps:0.0,scale:1}};
function softmax(xs,T){const m=Math.max(...xs);const e=xs.map(x=>Math.exp((x-m)/T));const z=e.reduce((a,b)=>a+b,0);return e.map(x=>x/z);}
// Rival de entrenamiento 'greedy' (no es un nivel jugable): elige la acción que más sube su puntuación esperada si el juego acabara ahora.
function hypScore(S,p){const SC=require('./scoring.js');const S2=JSON.parse(JSON.stringify(S));SC.stationfall(S2);SC.autoDeliver(S2);return SC.score(S2,p).total;}
function greedyChoose(S,d,model,rnd){
  const p=d.player;
  if(d.type==='activate'){const a=(d.options||[]).filter(o=>o.kind==='activate');if(a.length&&rnd()<0.8)return a[Math.floor(rnd()*a.length)];return null;}
  if(d.type==='act'&&(d.options||[]).length>1){const T=require('./turn.js');const opts=d.options.filter(o=>o.kind!=='end'&&o.kind!=='wait');const base=hypScore(S,p);let best=-1e9,bl=[];
    for(const o of opts){let v;try{const S2=JSON.parse(JSON.stringify(S));T.apply(S2,o);v=hypScore(S2,p)-base;}catch(e){continue;}
      if(v>best+1e-9){best=v;bl=[o];}else if(Math.abs(v-best)<1e-9)bl.push(o);}
    if(best>0.01)return bl[Math.floor(rnd()*bl.length)];
    return d.options.find(o=>o.kind==='end')||d.options.find(o=>o.kind==='wait')||d.options[0];}
  return null;
}
function choose(S,d,model,level,rnd,traj){
  const p=d.player;
  if(typeof process!=='undefined'&&process.env&&process.env.FORCEACT&&p===0&&d.type==='activate'&&level==='medium'&&(d.options||[]).some(o=>o.kind==='activate')&&Math.random()<+process.env.FORCEACT){ // solo entrenamiento: exploración en «activar»; se registra en la trayectoria para que el aprendizaje vea el resultado
    const {list,opts}=candidates(d);const ix=list.map((o,k)=>o&&o.kind==='activate'?k:-1).filter(k=>k>=0);const k=ix[Math.floor(Math.random()*ix.length)];
    if(traj&&list.length>1){const feats=featurize(S,p,d,opts);traj.push({p,feats,pr:softmax(feats.map(f=>model.score(f)),1),i:k});}
    return list[k];}
  if(level==='search'){const SRm=require('./search.js');const r=SRm.chooseSearch(S,d,model,'medium',rnd,{rollouts:+process.env.EIR||4,topK:3,beta:12},traj);if(r!==null&&r!==undefined)return r;level='medium';}   // solo entrenamiento: mejora por búsqueda (expert iteration)
  if(level==='greedy'){const g=greedyChoose(S,d,model,rnd);if(g)return g;level='medium';}let {list,opts}=candidates(d);
  // A declared Bribe/Kompromat cannot be "cancelled" by the AI just to repeat it (that is a free-action loop): drop 'end' there when something else is possible.
  if(d.type==='act'&&S.sub&&(S.sub.kind==='bribe'||S.sub.kind==='komp')&&list.length>1&&list.some(o=>o.kind!=='end')){const k=list.map((o,i)=>o.kind==='end'?-1:i).filter(i=>i>=0);list=k.map(i=>list[i]);opts=k.map(i=>opts[i]);}
  if(!list.length)return null;
  if(list.length===1)return list[0];
  const L=LEVELS[level]||LEVELS.medium;
  const feats=featurize(S,p,d,opts),sc=feats.map(f=>model.score(f));
  const pr=softmax(sc,L.T);
  let i;
  if(rnd()<L.eps)i=Math.floor(rnd()*list.length);
  else{let r=rnd(),acc=0;i=list.length-1;for(let k=0;k<pr.length;k++){acc+=pr[k];if(r<=acc){i=k;break;}}}
  if(traj)traj.push({p,feats,pr:softmax(sc,1),i});   // training uses T=1 policy
  return list[i];
}
// Secret Identity selection is also a learned decision (variant-less games): softmax over the player's candidate identities.
function pickSecret(S,p,model,level,rnd,traj){
  const P=S.players[p];if(S.variant||!P.ids||P.ids.length<2)return null;
  const d={type:'secret',player:p,options:P.ids.map(n=>({kind:'secret',name:n,np:S.n}))};
  const ch=choose(S,d,model,level,rnd,traj);
  if(ch){P.secret=ch.name;P.bc=P.ids.filter(x=>x!==ch.name);}
  return ch;
}
module.exports={pickSecret,Model,choose,featurize,candidates,LEVELS,softmax,me};
