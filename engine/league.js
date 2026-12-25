'use strict';
// Liga de autojuego con coevolución + entropía + mejora por búsqueda (expert iteration).
//  uso: node league.js <rondas> <partidas_por_ronda> [dir=/tmp/league]   (reanudable: guarda pool y aprendiz en dir)
//  - el aprendiz juega en el asiento 0 contra 3 rivales sacados de un POOL que crece con versiones anteriores suyas
//    (más rivales fijos: hard pasivo, 'greedy', modelo activo) => pasar deja de ser óptimo en cuanto alguien explota la pasividad
//  - REINFORCE con ventaja (potencial = puntuación hipotética + victoria) + bonus de ENTROPÍA (la variación sale del objetivo)
//  - una fracción de partidas (EI) se juega con búsqueda por simulación y la política se acerca a su distribución (cross-entropy)
const fs=require('fs'),path=require('path');const AI=require('./ai.js');const {playGame,mulberry}=require('./selfplay.js');const SC=require('./scoring.js');
const ROUNDS=+process.argv[2]||1,GPR=+process.argv[3]||300,DIR=process.argv[4]||'/tmp/league';
const SHAPE=+process.env.SHAPE||0; // recompensa de entrenamiento (solo entrenamiento, NO cambia las reglas): ventaja relativa inmediata que produce cada acción (defender/atacar objetivos, forzar al rival)
const FORCE=process.env.FORCEACT;delete process.env.FORCEACT; // exploración solo durante el entrenamiento del aprendiz (asiento 0), nunca en la evaluación
const BETA=+process.env.ENT||0.08,LR=+process.env.LR||0.02,EIF=+(process.env.EIFRAC||0.08),EILR=+process.env.EILR||0.05,CAP=10;
fs.mkdirSync(DIR,{recursive:true});
const M=f=>new AI.Model(JSON.parse(fs.readFileSync(f)));
const stF=path.join(DIR,'state.json');
let st=fs.existsSync(stF)?JSON.parse(fs.readFileSync(stF)):{round:0,pool:[],log:[]};
if(!st.pool.length){ // semilla del pool
  st.pool=[{f:'../models/hard.json',lv:'hard',n:'hard'},{f:'../models/hard.json',lv:'greedy',n:'greedy'},{f:'../models/medium.json',lv:'medium',n:'medium0'},{f:'../models/easy.json',lv:'medium',n:'easy0'}];
  fs.copyFileSync('../models/medium.json',path.join(DIR,'learner.json'));
}
const learner=M(path.join(DIR,'learner.json'));
const cache={};const poolModel=e=>cache[e.f]||(cache[e.f]=M(e.f));
const rnd=mulberry(777+st.round*1000+(Date.now()%1000));
let base=0;
const pot=(S)=>{const S2=JSON.parse(JSON.stringify(S));SC.stationfall(S2);SC.autoDeliver(S2);const r=S2.players.map(P=>SC.score(S2,P.id).total);const m=r.reduce((a,b)=>a+b,0)/r.length;return r.map(x=>(x-m)/6);};
const rel=S=>{const S2=JSON.parse(JSON.stringify(S));SC.stationfall(S2);SC.autoDeliver(S2);const r=S2.players.map(P=>SC.score(S2,P.id).total);let o=0;for(let i=1;i<r.length;i++)o+=r[i];return (r[0]-o/(r.length-1))/6;};
let lastAct=-1; // índice (en la trayectoria) de la última decisión de ACTIVAR del aprendiz: recibe también el crédito de lo que desbloquea
const shapeHook=(S,d,ch,ph,pre,traj)=>{
  if(!SHAPE||d.player!==0)return null;
  if(d.type==='activate'&&ph==='pre'){lastAct=traj.length-1;return null;}
  if(d.type!=='act'||!ch||ch.kind==='end'||ch.kind==='wait')return null;
  if(ph==='pre')return {b:rel(S),n:traj.length-1,la:lastAct};
  const v=rel(S)-pre.b;const st=traj[pre.n];if(st&&st.p===0)st.shape=(st.shape||0)+v;
  const sa=traj[pre.la];if(sa&&sa.p===0)sa.shape=(sa.shape||0)+v;return null;};
function game(opp,lvLearner,record,seat0=true){
  const ms=[learner,...opp.map(poolModel)],lv=[lvLearner,...opp.map(e=>e.lv)];
  return playGame({players:4,seed:1+Math.floor(rnd()*1e6)},ms,lv,rnd,record,12000,{onStep:shapeHook});
}
function sample(){const o=[];for(let i=0;i<3;i++)o.push(st.pool[Math.floor(rnd()*st.pool.length)]);return o;}
function learn(S,res,traj,ei){
  const tot=res.results.map(r=>r.total),mean=tot.reduce((a,b)=>a+b,0)/tot.length;
  const steps=traj.filter(s=>s.p===0);if(!steps.length)return;
  const finPot=(tot[0]-mean)/6,winB=res.winners.includes(0)?1:0;
  const G=finPot+winB-0.0; // retorno terminal normalizado (el potencial intermedio ya no se guarda en esta versión: se usa ventaja terminal con base móvil)
  const adv=G-base;base=base*0.98+G*0.02;
  const sc=LR*adv/Math.sqrt(steps.length);
  for(const s of steps){
    const nf=s.feats.length,acc={};const pr=s.pr;
    // REINFORCE
    const cc=sc+(s.shape?LR*SHAPE*s.shape/Math.sqrt(steps.length):0);
    for(const t of s.feats[s.i])acc[t]=(acc[t]||0)+cc;
    for(let k=0;k<nf;k++){const pk=pr[k];if(pk<1e-6)continue;for(const t of s.feats[k])acc[t]=(acc[t]||0)-cc*pk;}
    // entropía: dH/dz_k = -p_k (log p_k + H)
    let H=0;for(let k=0;k<nf;k++)if(pr[k]>1e-9)H-=pr[k]*Math.log(pr[k]);
    const e=BETA*LR/Math.sqrt(steps.length);
    for(let k=0;k<nf;k++){const pk=pr[k];if(pk<1e-9)continue;const g=-pk*(Math.log(pk)+H);for(const t of s.feats[k])acc[t]=(acc[t]||0)+e*g;}
    // mejora por búsqueda: acercar la política a la distribución objetivo de la búsqueda
    if(ei&&s.target){const c=EILR/Math.sqrt(steps.length);for(let k=0;k<nf;k++){const d=s.target[k]-pr[k];for(const t of s.feats[k])acc[t]=(acc[t]||0)+c*d;}}
    for(const t in acc){learner.w[t]=Math.max(-4,Math.min(4,(learner.w[t]||0)+acc[t]));}
  }
}
function evaluate(model,n){ // aprendiz (nivel medio) contra 3 rivales del pool; mide victorias, puntos y acciones reales
  let w=0,pts=0,acts=0,var0=0;const r2=mulberry(4242);
  for(let g=0;g<n;g++){
    const opp=[st.pool[g%st.pool.length],st.pool[(g+1)%st.pool.length],st.pool[(g+2)%st.pool.length]];
    let a=0;const {res}=playGame({players:4,seed:9000+g},[model,...opp.map(poolModel)],['medium',...opp.map(e=>e.lv)],r2,false,12000,{onStep:(S,d,ch,ph)=>{if(ph==='pre'&&d.player===0&&d.type==='act'&&ch&&ch.kind!=='end'&&ch.kind!=='wait')a++;}});
    if(res.winners.includes(0))w++;pts+=res.results[0].total;acts+=a;
  }
  return {win:+(100*w/n).toFixed(1),pts:+(pts/n).toFixed(2),acts:+(acts/n).toFixed(1)};
}
for(let r=0;r<ROUNDS;r++){
  const t0=Date.now();let ent=0;
  for(let g=0;g<GPR;g++){
    const ei=rnd()<EIF;if(FORCE)process.env.FORCEACT=FORCE;const {S,res,traj}=game(sample(),ei?'search':'medium',true);delete process.env.FORCEACT;
    learn(S,res,traj,ei);
  }
  st.round++;
  const snap=path.join(DIR,'snap_'+st.round+'.json');fs.writeFileSync(snap,JSON.stringify(learner));
  fs.writeFileSync(path.join(DIR,'learner.json'),JSON.stringify(learner));
  const ev=evaluate(learner,60);
  st.log.push({round:st.round,...ev,tokens:Object.keys(learner.w).length,sec:((Date.now()-t0)/1000)|0});
  st.pool.push({f:snap,lv:'medium',n:'r'+st.round});
  // el pool conserva los 4 fijos + las últimas CAP versiones
  const fixed=st.pool.filter(e=>!/^r\d+$/.test(e.n)),vers=st.pool.filter(e=>/^r\d+$/.test(e.n)).slice(-CAP);st.pool=[...fixed,...vers];
  fs.writeFileSync(stF,JSON.stringify(st));
  console.log('ronda',st.round,JSON.stringify(st.log[st.log.length-1]));
}
