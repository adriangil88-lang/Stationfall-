const {newGame}=require('./state.js');const Y=require('./systems.js');
const S=newGame({players:4,seed:3});
console.log(S.sections['Reactor'].items,S.sections['Reactor'].locked);
Y.damage(S,'Reactor');console.log(S.power,S.jammers);Y.damage(S,'Fuel Cells');console.log(S.power,S.abandon,S.projx.released);
Y.repair(S,'Fuel Cells');console.log(S.power,Object.keys(S.sections['Reactor'].locked).length);
