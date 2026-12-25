'use strict';
// Mide (1) cuánto ACTÚA cada modelo (mover, atacar, usar secciones…) y (2) su tasa de victoria en mesas mixtas.
// node eval_actividad.js modeloA.json[:nivel] [modeloB.json[:nivel]] [partidas]
const fs=require('fs');const AI=require('./ai.js');const {playGame,mulberry}=require('./selfplay.js');
const sp=s=>{const [f,l]=s.split(':');return {m:new AI.Model(JSON.parse(fs.readFileSync(f))),l:l||'medium',n:f};};
const A=sp(process.argv[2]),B=process.argv[3]&&!/^\d+$/.test(process.argv[3])?sp(process.argv[3]):null;const G=+(process.argv[B?4:3])||120;
const rnd=mulberry(4242);const st={A:{w:0,n:0,sc:0,act:0,dec:0,kinds:{}},B:{w:0,n:0,sc:0,act:0,dec:0,kinds:{}}};
for(let g=0;g<G;g++){
  const seats=B?[A,B,B,B]:[A,A,A,A];const rot=g%4;const order=seats.map((_,i)=>seats[(i+rot)%4]);const tag=order.map(x=>x===A?'A':'B');
  const {S,res}=playGame({players:4,seed:9000+g},order.map(x=>x.m),order.map(x=>x.l),rnd,false,12000,{onStep(S,d,ch,ph){if(ph!=='pre'||d.type==='notice')return;const t=tag[S.variant==='two'?S.owner[d.player]:d.player];const o=st[t];o.dec++;
    if(d.type==='act'||d.type==='revealact'){const k=ch&&ch.kind?ch.kind:'null';o.kinds[k]=(o.kinds[k]||0)+1;if(k!=='wait'&&k!=='end')o.act++;}}});
  tag.forEach((t,i)=>{st[t].n++;st[t].sc+=res.results[i].total;if(res.winners.includes(i))st[t].w++;});
}
for(const t of ['A','B'])if(st[t].n){const o=st[t];console.log(t,'victorias',(100*o.w/o.n).toFixed(1)+'%','puntos medios',(o.sc/o.n).toFixed(2),'| acciones reales por partida',(o.act/o.n).toFixed(1),'| decisiones/partida',(o.dec/o.n).toFixed(0));
  console.log('   ',Object.entries(o.kinds).sort((a,b)=>b[1]-a[1]).slice(0,10).map(([k,v])=>k+'='+(v/o.n).toFixed(1)).join(' '));}
