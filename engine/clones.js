// Maintenance Clones: 3 independent pieces (Fuel Cells, Kitchen, Quarters). One Character card; the "current" piece lives in c.at/c.items/...,
// the others in c.pieces[i]. Activation picks one live Unescaped piece (only that piece acts) and swaps it in.
const F=['at','items','data','state','contaminated','escaped','mesosphere'];
const snap=c=>{const o={};for(const k of F)o[k]=JSON.parse(JSON.stringify(c[k]===undefined?null:c[k]));return o;};
function setup(S,c,starts,items){c.pieces=starts.map((at,i)=>i===0?null:{at,items:(items||[]).slice(),data:[],state:'live',contaminated:false,escaped:false,mesosphere:null});c.cur=0;c.pieces[0]=snap(c);}
function isClone(c){return !!(c&&c.pieces);}
function store(c){c.pieces[c.cur]=snap(c);}
function swapTo(c,i){if(!isClone(c)||c.cur===i)return;store(c);const p=c.pieces[i];for(const k of F)c[k]=p[k]===null&&k==='mesosphere'?null:JSON.parse(JSON.stringify(p[k]));c.cur=i;}
// piece indices that may be Activated: live & not escaped & not in Mesosphere
function livePieces(c){store(c);return c.pieces.map((p,i)=>i).filter(i=>{const p=c.pieces[i];return p.state==='live'&&!p.escaped&&!p.mesosphere;});}
function eachPiece(c,fn){if(!isClone(c))return fn(c,0);const keep=c.cur;for(let i=0;i<c.pieces.length;i++){swapTo(c,i);fn(c,i);}swapTo(c,keep);store(c);}
function escapedCount(c){store(c);return c.pieces.filter(p=>p.escaped||p.mesosphere).length;}
module.exports={setup,isClone,store,swapTo,livePieces,eachPiece,escapedCount};
