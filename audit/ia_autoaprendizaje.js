'use strict';
// Auditoría de la IA: ¿todas las decisiones opcionales salen del modelo aprendido (muestreo), o hay reglas fijas?
// Para cada decisión con ≥2 opciones en partidas reales de la IA, se repite 12 veces desde el MISMO estado con semillas distintas:
// si la IA siempre eligiera lo mismo (regla fija / argmax), distintas=1. Se agrupa por tipo de decisión y por clase de opción.
// Uso: node audit/ia_autoaprendizaje.js [partidas] [semilla] [nivel: easy|medium|hard]
const path=require('path'),fs=require('fs');const E=path.join(__dirname,'../engine');
const AI=require(E+'/ai.js'),SP=require(E+'/selfplay.js'),SR=require(E+'/search.js');
const games=+process.argv[2]||6,seed=+process.argv[3]||11,level=process.argv[4]||'medium';
const model=new AI.Model(JSON.parse(fs.readFileSync(path.join(__dirname,'../models/'+level+'.json'))));
const rnd=SP.mulberry(seed);const agg={},kinds={};
function pick(S,d,k){const r=SP.mulberry(1000+k*7919);const S2=JSON.parse(JSON.stringify(S));
  return level==='hard'?SR.chooseSearch(S2,d,model,'hard',r,{rollouts:4,topK:3,beta:12},null):AI.choose(S2,d,model,level,r,null);}
const key=c=>c==null?'(ninguna)':JSON.stringify(c);
const cls=(d,c)=>d.type+':'+(c&&c.kind?c.kind+(c.act?'/'+c.act:''):(c==null?'ninguna':'?'));
let decisions=0,multi=0;
for(let g=0;g<games;g++){
  SP.playGame({players:[3,4,5,6][g%4],seed:seed+g,chars:27},[model],[level],rnd,false,3000,{onStep(S,d,ch,ph){
    if(ph!=='pre')return;decisions++;
    const n=d.type==='influence'?(d.targets||[]).length+1:(d.options||[]).length;
    if(n<2||d.type==='notice')return;
    multi++;if(multi%3)return;                          // muestreo: 1 de cada 3 decisiones
    const seen=new Set();for(let k=0;k<12;k++)seen.add(key(pick(S,d,k)));
    const c=cls(d,ch);const a=agg[c]||(agg[c]={n:0,varied:0,sum:0,opts:0});a.n++;a.sum+=seen.size;a.opts+=n;if(seen.size>1)a.varied++;
  }});
}
const rows=Object.entries(agg).filter(([,a])=>a.n>=3).sort((x,y)=>y[1].n-x[1].n);
console.log(`IA nivel ${level}: ${decisions} decisiones, ${multi} con ≥2 opciones, ${rows.reduce((s,[,a])=>s+a.n,0)} muestreadas (12 repeticiones cada una desde el mismo estado)`);
console.log('clase de decisión/opción elegida'.padEnd(34)+'n'.padStart(5)+'  %con variación  media de opciones distintas elegidas');
let fixed=[];
for(const [c,a] of rows){const pc=Math.round(100*a.varied/a.n);console.log(c.padEnd(34)+String(a.n).padStart(5)+'  '+(pc+'%').padStart(8)+'      '+(a.sum/a.n).toFixed(2)+' / '+(a.opts/a.n).toFixed(1)+' ofrecidas');if(pc<20)fixed.push(c+' ('+pc+'%)');}
console.log(fixed.length?'POCA VARIACIÓN (<20% de las decisiones cambian con la semilla), revisar si es regla fija o política muy segura: '+fixed.join(', '):'Ninguna clase con decisión casi fija.');
