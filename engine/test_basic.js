const {newGame}=require('./state.js');const A=require('./actions.js');
const S=newGame({players:4,seed:7});
for(const n of Object.keys(S.chars)){const a=A.basicActions(S,n);console.log(n,S.chars[n].at,a.length,[...new Set(a.map(x=>x.kind))].join(','));}
