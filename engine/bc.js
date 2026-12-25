'use strict';
// Clonación de conducta moldeada: el aprendiz imita a un jugador que elige por ventaja inmediata (Δ puntuación hipotética de sí mismo frente a los rivales),
// i.e. la recompensa de entrenamiento «moldeada» (defender/atacar objetivos, forzar al rival). Solo ENTRENAMIENTO; el juego y sus reglas no cambian.
//  uso: node bc.js collect <partidas> <semilla> <out.json>   |   node bc.js train <data.json> <modelo_in> <modelo_out> [epocas] [lr]
const fs=require('fs');const AI=require('./ai.js');const {playGame,mulberry}=require('./selfplay.js');
const [,,cmd,a1,a2,a3,a4,a5]=process.argv;
if(cmd==='collect'){
  const N=+a1,seed=+a2,out=a3;const data=fs.existsSync(out)?JSON.parse(fs.readFileSync(out)):[];const hard=new AI.Model(JSON.parse(fs.readFileSync('../models/hard.json')));
  const r=mulberry(seed);const t0=Date.now();
  for(let g=0;g<N&&Date.now()-t0<500000;g++){
    playGame({players:4,seed:seed*1000+g},[hard,hard,hard,hard],['greedy','hard','hard','hard'],r,false,12000,{onStep:(S,d,ch,ph)=>{
      if(ph!=='pre'||d.player!==0||(d.type!=='activate'&&d.type!=='act'))return;
      const c=AI.candidates(d);if(c.list.length<2)return;let i=c.list.indexOf(ch);if(i<0&&ch===null)i=c.list.findIndex(o=>o==null);if(i<0)return;
      data.push({f:AI.featurize(S,0,d,c.opts),i});}});
  }
  fs.writeFileSync(out,JSON.stringify(data));console.log('muestras',data.length,'act',data.filter(x=>x.f.length>0).length);
}else if(cmd==='train'){
  const data=JSON.parse(fs.readFileSync(a1));const m=new AI.Model(JSON.parse(fs.readFileSync(a2)));const E=+a4||6,lr=+a5||0.05;const rnd=mulberry(3);
  for(let e=0;e<E;e++){let loss=0;for(let k=data.length-1;k>0;k--){const j=Math.floor(rnd()*(k+1));[data[k],data[j]]=[data[j],data[k]];}
    for(const s of data){const sc=s.f.map(f=>m.score(f)),pr=AI.softmax(sc,1);loss-=Math.log(Math.max(1e-9,pr[s.i]));
      const acc={};for(const t of s.f[s.i])acc[t]=(acc[t]||0)+1;for(let k=0;k<pr.length;k++)for(const t of s.f[k])acc[t]=(acc[t]||0)-pr[k];
      for(const t in acc)m.w[t]=Math.max(-4,Math.min(4,(m.w[t]||0)+lr*acc[t]));}
    console.log('época',e+1,'pérdida media',(loss/data.length).toFixed(3));}
  fs.writeFileSync(a3,JSON.stringify(m));
}
