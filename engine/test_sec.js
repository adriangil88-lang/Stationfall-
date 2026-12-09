const {newGame}=require('./state.js');const SA=require('./sectionactions.js');
const S=newGame({players:4,seed:3});
for(const n of Object.keys(S.chars)){console.log(n,S.chars[n].at,SA.sectionActions(S,n).map(a=>a.act).join(','));}
S.chars.Engineer.at='Bridge';console.log(SA.sectionActions(S,'Engineer').map(a=>a.act));
