const {newGame}=require('./state.js');const T=require('./turn.js');const Y=require('./systems.js');const PX=require('./projx.js');
const pick=a=>a[Math.floor(Math.random()*a.length)];
let bad=0;
for(const card of PX.CARDS){for(let seed=1;seed<=6;seed++){
  const S=newGame({players:4,seed});S.projx.card=card;S.start=0;T.begin(S);
  // release early at game start via Vault X damage
  Y.damage(S,'Vault X');
  if(card==='Robotic Assassin'){S.projx.markOn=Object.values(S.chars).find(c=>c.state==='live'&&c.at!=='off').name;}
  let n=0;
  try{while(!S.over&&n<4000){const d=T.getDecision(S);let ch;
   if(d.type==='reveal')ch=pick(d.options);
   else if(d.type==='influence')ch=d.targets.length&&Math.random()<.7?{name:pick(d.targets),n:1}:null;
   else if(d.options)ch=pick(d.options);else ch=null;
   T.apply(S,ch);n++;}}
  catch(e){bad++;console.log('ERR',card,seed,e.stack.split('\n').slice(0,3).join(' | '));break;}
  if(!S.over)console.log('NOT OVER',card,seed);
}}
console.log('done bad',bad);
