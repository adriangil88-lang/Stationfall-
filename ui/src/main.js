import {newGame} from '../../engine/state.js';
import T from '../../engine/turn.js';
import SC from '../../engine/scoring.js';
import AI from '../../engine/ai.js';
import SR from '../../engine/search.js';
import CH from '../../engine/chars.js';
import {View} from './scene.js';
import {descOpt} from './i18n.js';
import {describe,needsTable} from './diff.js';
import {PCOLORS,PNAMES,POS} from './data.js';
import {CARDS,PORTRAITS,BOARD} from './assets_gen.js';
import BRD from '../../data/board.json';
import {openDocs} from './docs.js';
import {Link,hash} from './net.js';
import {DEFAULTS,bind,sfx,buzz,applyA11y,optionsBlock,tour,cbSym} from './extras.js';
import easy from '../../models/easy.pruned.json';
import medium from '../../models/medium.pruned.json';
import hard from '../../models/hard.pruned.json';
const {C}=CH;const MODELS={easy:new AI.Model(easy),medium:new AI.Model(medium),hard:new AI.Model(hard)};
const $=(s,r=document)=>r.querySelector(s);
const el=(t,a={},...kids)=>{const e=document.createElement(t);for(const k in a){if(k==='class')e.className=a[k];else if(k==='html')e.innerHTML=a[k];else if(k.startsWith('on'))e.addEventListener(k.slice(2),a[k]);else e.setAttribute(k,a[k]);}for(const c of kids)e.append(c);return e;};
const base=n=>String(n).split('~')[0];
let S=null,view=null,cfg=[],ctl={human:null,curtainFor:null,busy:false},rnd=Math.random,logLines=[],selectCb=null,highlights=[],stackSel=null;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// ---------- speed (x1 / x1/2), replay frames, undo history ----------
let speed=+(localStorage.getItem('sf_speed')||1);if(speed!==0.5)speed=1;
const wait=ms=>sleep(window.__fast?5:ms/speed);                       // AI pacing / replay pacing scale with the chosen speed
let frames=[],rivalLast=[],replaying=false,stopReplay=false,hist=[],histKey='',aiBannerTxt='';
const UNDO=Symbol('undo');
// ---------- options (persist), saves, rival marks ----------
const OPT=Object.assign({confirm:false,rivalHL:true,slide:true},DEFAULTS,(()=>{try{return JSON.parse(localStorage.getItem('sf_opt')||'{}');}catch(e){return {};}})());
const saveOpt=()=>{try{localStorage.setItem('sf_opt',JSON.stringify(OPT));}catch(e){}};
bind(OPT);
document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('button')){sfx('tap');buzz(10);}},true);
let rivalMarks=null,lastPcs={},hidden=false,online=null,gameMeta=null;
const isHumanSeat=p=>{const c=cfg[seatOwner(p)];return !!c&&c.type==='human';};
// ---------- modal system ----------
const modalRoot=()=>$('#modal');
function modal({title,html,body,buttons=[],wide=false,close=false}){
  return new Promise(res=>{
    const root=modalRoot();const box=el('div',{class:'box'+(wide?' wide':'')});
    if(close)box.append(el('button',{class:'x',onclick:()=>{done(null);}},'✕'));
    if(title)box.append(el('h3',{},title));
    if(html)box.append(el('div',{class:'txt',html}));
    if(body)box.append(body);
    const row=el('div',{class:'btns'});for(const b of buttons)row.append(el('button',{class:'btn '+(b.cls||''),onclick:()=>done(b.value)},b.label));
    if(buttons.length)box.append(row);
    const wrap=el('div',{class:'wrap',onpointerdown:e=>e.stopPropagation()},box);
    root.append(wrap);root.classList.add('on');root.classList.remove('peek');sfx('pop');
    function done(v){wrap.remove();if(!root.children.length)root.classList.remove('on');res(v);}
    box._done=done;wrap._done=done;
  });
}
window.addEventListener('DOMContentLoaded',()=>{const b=el('button',{id:'peek',class:'tbtn',onclick:()=>{const r=modalRoot();r.classList.toggle('peek');b.textContent=r.classList.contains('peek')?'🪟 Volver a la ventana':'🗺 Ver tablero';}},'🗺 Ver tablero');document.body.append(b);});
function cardThumb(name,{label,onPick,pickText='Elegir',small}={}){
  const b=base(name);const d=el('div',{class:'cardt'+(small?' sm':'')});
  d.append(el('img',{src:CARDS[b]||''}));
  d.append(el('div',{class:'cap'},label||b));
  if(onPick)d.append(el('button',{class:'btn pick',onclick:onPick},pickText));
  return d;
}
// ---------- state helpers ----------
const seatOwner=p=>S.variant==='two'?S.owner[p]:p;
const myName=p=>cbSym(p)+PNAMES[p%9]+(S.variant==='two'?` (color ${Math.floor(p/2)+1})`:'');
function secretOf(p){const P=S.players[p];return P.revealed?P.pcName:base(P.secret);}
const ICON={Helmet:'🪖',Bludgeon:'🔨',Gun:'🔫',Briefcase:'💼',Artifact:'🏺',Antimatter:'⚛',Nanogel:'🧪',Nanogel2:'🧪',Medkit:'🩹','Fang Moss':'🌿','Digital Assistant':'🤖'};
const itemTxt=i=>{if(/^K:/.test(i))return '🗝'+i.slice(2);const b=i.replace(/!$/,'');return (ICON[b]||'◆')+b+(/!$/.test(i)?'📌':'');};
function globalTokens(){
  const L=[],PCc=PCOLORS;
  // minuto: fichas en la pista (15…2, 1 = Abandono automático, 0 = Reentrada)
  const MX={15:38,14:97,13:160,12:223,11:286,10:348,9:411,8:474,7:537,6:601,5:663,4:727,3:790,2:852,1:898,0:1060};
  if(MX[S.minute]!==undefined)L.push({at:[MX[S.minute],S.minute===0?35:48],color:'#ffd23f',text:'⏱ '+S.minute,glow:1,r:0.16,y:0.02});
  // energía: 0/1/2/3+ Secciones de Energía dañadas
  const dp=Object.keys(BRD.sections).filter(k=>BRD.sections[k].power&&S.sections[k]&&S.sections[k].damaged).length;
  const PX=[65,210,345,445];const pi=S.power==='blackout'?3:S.power==='backup'?(dp>=2?2:1):0;
  L.push({at:[PX[Math.min(3,dp)],150],color:S.power==='blackout'?'#ff3b3b':S.power==='backup'?'#ffb020':'#4aff9e',text:'⚡ '+({normal:'Normal',backup:'Reserva',blackout:'Apagón'})[S.power],glow:1,r:0.17});
  // cámaras / inhibidores: ficha en su casilla ON (verde) u OFF (roja)
  L.push({at:S.cameras?[85,1868]:[208,1868],color:S.cameras?'#3cb44b':'#e6194b',text:'📷 '+(S.cameras?'ON':'OFF'),glow:1,r:0.2});
  L.push({at:S.jammers?[1320,1937]:[1462,1937],color:S.jammers?'#3cb44b':'#e6194b',text:'📡 '+(S.jammers?'ON':'OFF'),glow:1,r:0.2});
  if(S.abandon)L.push({at:[1455,90],color:'#ff3b3b',text:'🚨 ABANDONO',glow:1,r:0.28});
  if(S.antimatter&&S.antimatter.armed)L.push({at:[1455,200],color:'#b84dff',text:'⚛ Antimateria armada',glow:1,r:0.22});
  // pista de sospecha: un disco por jugador en Inocente / Sospechoso / Culpable
  const zone={innocent:2140,suspect:2070,guilty:1990},cnt={};
  S.players.forEach((P,i)=>{const z=P.status||'innocent';const k=cnt[z]=(cnt[z]||0);cnt[z]++;L.push({at:[75+k*48,zone[z]||2140],color:PCc[i%9],text:String(i+1),r:0.15,size:22});});
  // caja de traición: un cubo por punto de traición, color del jugador
  const bi=S.betrayal||{};let n=0;for(const [q,v] of Object.entries(bi))for(let j=0;j<v;j++){L.push({at:[40+(n%6)*28,290+Math.floor(n/6)*28],color:PCc[+q%9],cube:1});n++;}
  // Project X
  if(S.projx&&S.projx.released)L.push({at:[290,2045],color:'#ff6a3d',text:'Project X: '+S.projx.card,size:22,r:0.2});
  return L;
}
function piecesForView(){
  const out=[];
  for(const c of Object.values(S.chars)){
    const push=(o,ix)=>{if(o.state==='annihilated')return;if(o.state==='escaped'||o.escaped)return;
      const sec=o.mesosphere?'meso':(S.sections[o.at]?o.at:'off');
      out.push({idx:ix||0,name:c.name,sec,state:o.state,carry:[].concat((o.items||[]).map(itemTxt),(o.data||[]).map(d=>'💾'+(typeof d==='string'?d:(d&&d.name)||'Data'))).join(' '),cubes:Object.entries(c.infl||{}).flatMap(([q,n])=>Array(n).fill(+q%9)),bad:o.contaminated?'☣':'',type:C[c.name].types[0],label:(c.pieces?c.name.replace('Maintenance ','')+(c.name==='Drones'?'':''):c.name.replace('Telepathic Rat','T.Rat').replace('Digital Assistant','D.Asst').replace('Station Chief','St.Chief').replace('Microbiologist','Microbio.'))});};
    if(c.pieces){T_sync(c);c.pieces.forEach((p,i)=>push(p,i));}else push(c);
    // PC marker
  }
  return out;
}
function T_sync(c){ // store current piece (engine keeps the "current" piece in the card fields)
  if(c.pieces){c.pieces[c.cur]={at:c.at,items:c.items,data:c.data,state:c.state,contaminated:c.contaminated,escaped:c.escaped,mesosphere:c.mesosphere};}
}
function secInfo(){
  const info={};
  for(const [k,s] of Object.entries(S.sections)){
    const t=[];if(s.damaged)t.push('⚠DAÑADA');if(s.hazard)t.push(s.hazard==='fire'?'🔥':'☣');
    if(s.items&&s.items.length)t.push(s.items.map(itemTxt).join(' '));
    if(s.dark||S.power==='blackout')t.push('🌑');const lk=Object.keys(s.locked||{}).filter(x=>s.locked[x]);if(lk.length)t.push('🔒→'+lk.join(','));
    if(s.launched)t.push('LANZADA');
    if(t.length)info[k]={text:t.join(' ')};}
  if(S.monster&&S.monster.state==='live'){const m=info[S.monster.at]||(info[S.monster.at]={text:''});m.text=(m.text+' 👾').trim();}
  return info;
}
function refresh(extraHL){
  if(!S)return;
  const sel=stackSel?stackSel.sections:[];
  view.slideMs=OPT.slide&&!OPT.reduce?650/speed:0;view.drawGlobals(globalTokens());view.drawPieces(piecesForView(),secInfo(),(highlights||[]).concat(sel,extraHL||[]),OPT.rivalHL?rivalMarks:null);view.setHidden(hidden);
  renderHUD();
}
// ---------- HUD ----------
function renderHUD(){
  const m=S.minute;const px=S.projx&&S.projx.released?`Project X: ${S.projx.card}`:'Project X: sin liberar';
  $('#top').innerHTML=`<b>Minuto ${m}</b> · ${S.abandon?'<span class=bad>Abandono de nave</span>':'nave en servicio'} · ${({normal:'Energía normal',backup:'Reserva',blackout:'APAGÓN'})[S.power]||S.power} · Cámaras ${S.cameras?'ON':'OFF'} · Inhibidores ${S.jammers?'ON':'OFF'} · ${px}`;
  const cur=S.cur;const P=S.players[cur];
  const bar=$('#players');bar.innerHTML='';
  S.players.forEach((Q,i)=>{const chip=el('div',{class:'chip'+(i===S.cur?' cur':''),style:`border-color:${PCOLORS[i%9]}`},`${myName(i)}${cfg[seatOwner(i)]&&cfg[seatOwner(i)].type!=='human'?' 🤖':''} · ${({innocent:'Inocente',suspect:'Sospechoso',guilty:'CULPABLE'})[Q.status]||Q.status} · cubos ${Q.cubes} · traición ${S.betrayal[i]||0}`);bar.append(chip);});
}
function showMine(p){
  const P=S.players[p];const body=el('div');
  body.append(el('p',{html:`<b>Identidad secreta:</b> ${base(P.secret)}${P.revealed?' (revelada)':''}<br><b>Personaje(s) de bonificación:</b> ${(P.bc||[]).map(base).join(', ')||'—'}<br><b>Kompromat en mano:</b> ${(P.hand||[]).join(', ')||'—'}<br><b>Soborno:</b> ${P.bribe==='unused'?'sin usar':'usado'}`}));
  const g=el('div',{class:'grid'});for(const n of [P.secret].concat(P.bc||[]))g.append(cardThumb(n,{label:(n===P.secret?'Secreta: ':'Bonus: ')+base(n)}));body.append(g);
  return modal({title:'Tu información secreta',body,buttons:[{label:'Cerrar',value:1}]});
}
async function showChars(){
  const body=el('div',{class:'list'});
  for(const c of Object.values(S.chars)){if(C[c.name].noIdentity&&c.name!=='Drones')continue;
    const inf=Object.entries(c.infl||{}).map(([q,n])=>`${PNAMES[q%9]}:${n}`).join(' ');
    const pc=c.pc!=null?` · PC de ${myName(c.pc)}${c.pc2!=null?' y '+myName(c.pc2):''}`:'';
    const row=el('div',{class:'row',onclick:()=>modal({title:c.name,body:el('div',{},cardThumb(c.name,{})),buttons:[{label:'Cerrar',value:1}]})},el('img',{src:PORTRAITS[c.name]||'',class:'por'}),el('div',{html:`<b>${c.name}</b> — ${c.state}${c.pieces?'':' · '+(c.mesosphere?'Mesosfera':c.at)}${pc}<br><small>${inf?'Cubos: '+inf:'sin cubos'}${(c.items&&c.items.length?' · Objetos: '+c.items.join(','):'')}${(c.data&&c.data.length?' · Datos: '+c.data.join(','):'')}${c.contaminated?' · Contaminado':''}${c.pieces?' · piezas: '+c.pieces.map(p=>p.at).join(' / '):''}</small>`}));
    body.append(row);}
  return modal({title:'Personajes',body,buttons:[{label:'Cerrar',value:1}],wide:true});
}
function showLog(){
  const body=el('div');const inp=el('input',{type:'search',placeholder:'Filtrar el registro (jugador, acción, lugar…)',style:'width:100%;padding:8px;border-radius:8px;border:1px solid #4a6fb5;background:#13224a;color:#fff;font-size:14px'});
  const pre=el('pre',{style:'white-space:pre-wrap;font-size:12px;max-height:55vh;overflow:auto;margin:8px 0 0'});
  const draw=()=>{const q=inp.value.trim().toLowerCase();pre.textContent=logLines.filter(l=>!q||l.toLowerCase().includes(q)).slice(-120).join('\n')||'(sin resultados)';pre.scrollTop=pre.scrollHeight;};
  inp.addEventListener('input',draw);body.append(inp,pre);draw();
  return modal({title:'Registro',body,close:true,wide:true});
}
function setTools(mineSeat){
  const t=$('#tools');t.innerHTML='';
  if(mineSeat!=null)t.append(el('button',{class:'tbtn',onclick:()=>showMine(mineSeat)},'🔒 Mi info'));
  t.append(el('button',{class:'tbtn',onclick:showChars},'👥 Personajes'),el('button',{class:'tbtn',onclick:showLog},'📜 Registro'));
  const sp=el('button',{class:'tbtn',onclick:()=>{speed=speed===1?0.5:1;localStorage.setItem('sf_speed',speed);setTools(mineSeat);paintBanner();}},speed===1?'⏱ Vel. ×1':'⏱ Vel. ×½');t.append(sp);
  if(rivalLast.length)t.append(el('button',{class:'tbtn',onclick:replayRival},'🎞 Ver turno rival'));
  if(mineSeat!=null&&hist.length)t.append(el('button',{class:'tbtn',onclick:undoMenu},'↶ Deshacer'));
  t.append(el('button',{class:'tbtn',onclick:()=>{const c=S&&S.active&&S.chars[S.active];const f=focusSec||(c&&c.at);if(f&&POS[f]){view.flyTo(f,12,OPT.reduce?50:1.3);}else toast('No hay una acción reciente que mostrar.');}},'🎯 Ir a la acción'));
  t.append(el('button',{class:'tbtn',onclick:()=>openDocs()},'📖 Reglas / PDFs'));
  t.append(el('button',{class:'tbtn',onclick:()=>{hidden=!hidden;view.setHidden(hidden);setTools(mineSeat);}},hidden?'👁 Mostrar fichas':'🫥 Ocultar fichas'));
  t.append(el('button',{class:'tbtn',onclick:optionsMenu},'⚙ Opciones'));
}
function log(t){logLines.push(t);const L=$('#log');if(L){L.textContent=logLines.slice(-6).join('\n');}}
// ---------- start ----------
function setupScreen(){
  $('#tools').innerHTML='';$('#bar').innerHTML='';hist=[];frames=[];rivalLast=[];
  const root=$('#setup');root.innerHTML='';
  const n0=+(localStorage.getItem('sf_n')||4);
  const box=el('div',{class:'box wide'});box.append(el('h2',{},'STATIONFALL'),el('p',{class:'sub'},'Versión digital · juego base · IA con autoaprendizaje (fácil / media / difícil)'));
  const sel=el('select',{id:'np'});for(let i=2;i<=9;i++)sel.append(el('option',{value:i,...(i===n0?{selected:''}:{})},i+' jugadores'));
  const team=el('label',{},el('input',{type:'checkbox',id:'team'}),' Juego por equipos (4, 6 u 8 jugadores)');
  const seats=el('div',{id:'seats'});
  function drawSeats(){seats.innerHTML='';const n=+sel.value;for(let i=0;i<n;i++){const s=el('select',{class:'seat'});for(const [v,t] of [['human','Humano'],['easy','IA fácil'],['medium','IA media'],['hard','IA difícil'],...(i>0?[['remote','🌐 Jugador online']]:[])])s.append(el('option',{value:v,...(((i===0&&v==='human')||(i>0&&v==='medium'))?{selected:''}:{})},t));seats.append(el('div',{class:'srow'},el('span',{style:`color:${PCOLORS[i]}`},'● '+PNAMES[i]+' '),s));}}
  sel.addEventListener('change',drawSeats);drawSeats();
  const go=el('button',{class:'btn big',onclick:()=>{localStorage.setItem('sf_n',sel.value);start(+sel.value,$('#team').checked,[...document.querySelectorAll('.seat')].map(s=>({type:s.value})),Math.floor(Math.random()*1e9));}},'Empezar partida');
  const onl=el('button',{class:'btn',onclick:()=>{const sc=[...document.querySelectorAll('.seat')].map(s=>({type:s.value}));if(!sc.some(s=>s.type==='remote')){modal({title:'Partida online',html:'Pon al menos un asiento como «🌐 Jugador online» para crear la partida, o pulsa «Unirme a una partida».',buttons:[{label:'OK',value:1}]});return;}localStorage.setItem('sf_n',sel.value);hostOnline(+sel.value,$('#team').checked,sc);}},'🌐 Crear partida online');
  const join=el('button',{class:'btn',onclick:joinOnline},'🔗 Unirme a una partida online');
  box.append(el('label',{},'Jugadores: ',sel),team,seats,el('div',{class:'btns',style:'justify-content:flex-start'},go,onl,join),el('p',{class:'sub'},'Modo sin conexión: toda la partida contra IA funciona sin internet. Online: conexión directa entre navegadores (WebRTC), sin servidor de partida; hay que intercambiar un código una vez (no disponible en algunos visores incrustados).'));
  box.append(offlinePanel());
  const sv=getSaves();if(sv.length){box.append(el('h3',{},'Partidas guardadas'));for(const s of sv){const row=el('div',{class:'row'},el('span',{style:'flex:1'},`${s.auto?'⟳ Autoguardado':'💾 '+s.name} · ${s.n} jug. · min ${s.minute} · ${new Date(s.t).toLocaleString()}`),
      el('button',{class:'btn',onclick:()=>{start(s.n,s.team,s.cfg,s.seed,null,s.S);}},'Continuar'),el('button',{class:'btn',onclick:()=>{delSave(s.id);setupScreen();}},'🗑'));box.append(row);}}
  box.append(el('p',{class:'sub'},'Aviso: la expansión no está incluida (no se ha facilitado su reglamento).'));
  root.append(box);root.classList.add('on');
}
// ---------- saved games ----------
function getSaves(){try{return JSON.parse(localStorage.getItem('sf_saves')||'[]');}catch(e){return [];}}
function putSaves(a){try{localStorage.setItem('sf_saves',JSON.stringify(a));return true;}catch(e){return false;}}
function delSave(id){putSaves(getSaves().filter(s=>s.id!==id));}
function saveGame(auto,name){if(!S||S.over||!gameMeta||online)return false;
  const rec={id:auto?'auto':'m'+Date.now(),auto,name:name||'',t:Date.now(),n:gameMeta.n,team:gameMeta.team,seed:gameMeta.seed,cfg,minute:S.minute,S:JSON.stringify(S)};
  let a=getSaves().filter(s=>auto?!s.auto:true);if(!auto)a=a.filter(s=>s.auto||true);
  const manual=a.filter(s=>!s.auto).slice(-4),au=auto?[rec]:a.filter(s=>s.auto);
  return putSaves([...au,...(auto?manual:[...manual,rec])]);}
let _as=0;function autosave(){const t=Date.now();if(t-_as<2000)return;_as=t;saveGame(true);}
function optionsMenu(){
  const body=el('div');
  const tg=(key,label)=>{const l=el('label',{},el('input',{type:'checkbox',...(OPT[key]?{checked:''}:{}),onchange:e=>{OPT[key]=e.target.checked;saveOpt();}}),' '+label);body.append(l);};
  tg('confirm','Confirmar mis acciones (resumen con Confirmar / Cancelar antes de ejecutar)');
  tg('rivalHL','Resaltar lo que hace el rival (fichas, recorrido y acción)');
  tg('slide','Deslizamiento animado de fichas');
  body.append(optionsBlock(el,saveOpt,()=>refresh()));
  const row=el('div',{class:'btns',style:'justify-content:flex-start'});
  row.append(el('button',{class:'btn',onclick:()=>{const w=modalRoot().lastChild;w&&w._done&&w._done();tour(modal,el,true).then(()=>saveOpt());}},'🎓 Repetir la guía'));
  if(!online)row.append(el('button',{class:'btn',onclick:()=>{const ok=saveGame(false,'Partida '+new Date().toLocaleTimeString().slice(0,5));modal({title:'Guardar',html:ok?'Partida guardada. La encontrarás en la pantalla de inicio.':'No se pudo guardar (almacenamiento lleno).',buttons:[{label:'OK',value:1}]});}},'💾 Guardar partida'));
  row.append(el('button',{class:'btn',onclick:()=>{if(!online)saveGame(true);location.reload();}},'🏠 Salir al inicio'));
  body.append(row);
  modal({title:'Opciones',body,close:true});
}
async function start(n,team,seatCfg,seed,net,loaded){
  $('#setup').classList.remove('on');
  online=net?{link:net.link,host:net.host,step:0,hashes:{}}:null;
  if(online){online.link.hook=m=>{if(m.t==='sync'){const mine=online.hashes[m.k];if(mine&&mine!==m.h)modal({title:'⚠ Desincronización',html:'Las dos partidas ya no coinciden (paso '+m.k+'). Conviene reiniciar la partida.',buttons:[{label:'OK',value:1}]});else if(!mine)online.hashes[m.k]=m.h;return true;}return false;};
    online.link.onclose=()=>{modal({title:'Conexión perdida',html:'El otro dispositivo se ha desconectado.',buttons:[{label:'Volver al inicio',value:1}]}).then(()=>location.reload());};}
  gameMeta={n,team,seed};cfg=seatCfg;
  if(loaded){S=JSON.parse(loaded);logLines=['Partida cargada.'];syncPcs();rivalMarks=null;frames=[];rivalLast=[];hist=[];refresh();pump();return;}
  S=newGame({players:n,team,seed});
  // Select Secret Identity (human seats choose; AI seats choose by their model at random)
  await pickSecrets();
  for(const P of S.players){const o=seatOwner(P.id),c=cfg[o];if(c&&MODELS[c.type]&&(!online||online.host))AI.pickSecret(S,P.id,MODELS[c.type],c.type,rnd,null);}
  if(online){   // exchange the secret identities chosen on each side (own seats + AI seats if host)
    const mine=S.players.filter(P=>{const c=cfg[seatOwner(P.id)];return c.type==='human'||(online.host&&MODELS[c.type]);});
    online.link.send({t:'sec',k:'all',list:mine.map(P=>({id:P.id,secret:P.secret,bc:P.bc}))});
    const msg=await online.link.wait('sec','all');for(const x of msg.list){S.players[x.id].secret=x.secret;S.players[x.id].bc=x.bc;}}
  T.begin(S);logLines=[];syncPcs();refresh();
  if(!online&&!OPT.tourDone){await tour(modal,el);saveOpt();}
  pump();
}
function syncPcs(){lastPcs={};for(const p of piecesForView())lastPcs[p.name+'#'+p.idx]=p.sec;}
function netSend(d,ch){const i=ch==null?-2:(d.options?d.options.indexOf(ch):-1);online.link.send({t:'ch',k:online.step,i,ch:i===-1?ch:undefined});}
async function netChoice(d){const m=await online.link.wait('ch',online.step);return m.i>=0?d.options[m.i]:(m.i===-2?null:m.ch);}
async function pickSecrets(){
  const seatsDone=new Set();
  for(const P of S.players){
    const o=seatOwner(P.id);const isHuman=cfg[o]&&cfg[o].type==='human';
    if(!isHuman)continue;
    if(S.variant==='two'||S.variant==='team'){ // ids shared between the two seats of an owner/team (3 cards)
      const group=S.variant==='two'?[o,o+2]:[P.id-(P.id%2),P.id-(P.id%2)+1];
      const key=group.join(',');if(seatsDone.has(key))continue;seatsDone.add(key);
      if(S.variant==='team'&&!(cfg[group[0]].type==='human'))continue;
      const ids=S.players[group[0]].ids.slice();
      await curtain(group[0]);
      const a=await chooseCard(`Jugador ${group[0]+1}: elige la Identidad Secreta de ${S.variant==='two'?'tu primer color':'este jugador'}`,ids);
      const rest=ids.filter(x=>x!==a);const b=await chooseCard(`Elige la Identidad Secreta del ${S.variant==='two'?'segundo color':'compañero'}`,rest);
      const bc=rest.filter(x=>x!==b);
      const [s1,s2]=group;S.players[s1].secret=a;S.players[s2].secret=b;S.players[s1].bc=bc;S.players[s2].bc=bc;
      continue;}
    await curtain(P.id);
    const a=await chooseCard(`${myName(P.id)}: elige tu Identidad Secreta (las demás serán Personajes de Bonificación)`,P.ids.slice());
    P.secret=a;P.bc=P.ids.filter(x=>x!==a);
  }
}
function chooseCard(title,ids){
  return new Promise(res=>{const body=el('div',{class:'grid'});let wrap;
    for(const n of ids)body.append(cardThumb(n,{onPick:()=>{wrap._done();res(n);},label:base(n)}));
    modal({title,body,wide:true});wrap=modalRoot().lastChild;});
}
async function curtain(seat){
  const hum=cfg.filter(c=>c.type==='human').length;if(hum<2)return;
  if(ctl.curtainFor===seatOwner(seat))return;ctl.curtainFor=seatOwner(seat);
  await modal({title:'Cambio de jugador',html:`Pasa el dispositivo a <b style="color:${PCOLORS[seat%9]}">${myName(seat)}</b>. Los demás no deben mirar.`,buttons:[{label:'Soy yo — continuar',value:1}]});
}
// ---------- game loop ----------
let _lastTurnKey='';
async function pump(){
  if(ctl.busy)return;ctl.busy=true;
  try{
    while(S&&!S.over){
      const d=T.getDecision(S);if(!d)break;
      const o=seatOwner(d.player),c=cfg[o]||{type:'medium'};
      let ch;
      if(c.type==='human'){ctl.humanTurn=true;await curtain(d.player);if(_lastTurnKey!==S.minute+':'+S.turn+':'+S.cur){_lastTurnKey=S.minute+':'+S.turn+':'+S.cur;sfx('turn');buzz(25);}refresh();$('#bar').innerHTML='';
        const key=S.minute+':'+S.turn+':'+S.cur+':'+o;if(key!==histKey){histKey=key;hist=[];}
        const snap=JSON.stringify(S);if(!online)autosave();ctl.undoP=new Promise(r=>{ctl.undoRes=r;});
        ch=await Promise.race([askHuman(d),ctl.undoP]);
        if(ch===UNDO){continue;}
        ctl.undoRes=null;
        if(ch===undefined)continue;
        if(OPT.confirm&&needsConfirm(d,ch)&&!(await confirmAction(d,ch))){highlights=[];continue;}
        const rngBefore=S.rngState;
        if(!online&&((d.options&&d.options.length>1)||d.type==='influence'))hist.push({snap,label:d.type==='influence'?(ch?`Influencia: ${ch.n} cubo(s) en ${ch.name}`:'No influir'):((d.type==='act'||d.type==='activate'||d.type==='reveal'||d.type==='revealact')?descOpt(ch):'decisión ('+d.type+')'),rngBefore,key,player:d.player,important:d.type==='act'||d.type==='activate'||d.type==='influence'||d.type==='reveal'||d.type==='revealact'});
        if(hist.length>80)hist.shift();
        if(online)netSend(d,ch);
        const hl=hist.length?hist[hist.length-1]:null,hadNew=hl&&hl.snap===snap;
        if(d.type==='act'&&rivalMarks&&frames.length&&frames[frames.length-1].mine===false)rivalMarks=null;
        await commit(d,ch);
        if(hadNew)hl.random=S.rngState!==rngBefore;
        continue;}
      else if(c.type==='remote'){ctl.humanTurn=false;setTools(null);ch=await netChoice(d);await aiNote(d,ch,'remote');}
      else{ctl.humanTurn=false;setTools(null);if(c.type==='hard'&&d.type!=='notice'){await sleep(20);}ch=c.type==='hard'&&d.type!=='notice'?SR.chooseSearch(S,d,MODELS.hard,'hard',rnd,{rollouts:8,topK:4,beta:12},null):AI.choose(S,d,MODELS[c.type],c.type,rnd,null);if(d.type==='notice'&&!d.options)ch=null;if(d.type==='notice'&&d.options&&d.options[0]&&d.options[0].kind==='ok')ch=d.options[0];
        if(online)netSend(d,ch);
        await aiNote(d,ch,c.type);}
      if(ch===undefined)continue;
      await commit(d,ch);
    }
    await finish();
  }finally{ctl.busy=false;}
}
async function aiNote(d,ch,lvl){
  if(d.type==='reveal'||d.type==='activate'||d.type==='act'||d.type==='influence'||d.type==='revealact'){
    const who=myName(d.player);let t;
    if(d.type==='influence')t=ch?`${who}: pone ${ch.n} cubo(s) en ${ch.name}`:`${who}: no influye`;
    else if(d.type==='reveal')t=ch&&ch.kind==='reveal'?`${who} REVELA su identidad: ${base(ch.name)}`:(ch&&ch.kind==='schro'?`${who} revela con Schrödinger: ${base(ch.name)}`:null);
    else t=`${who}: ${descOpt(ch)}`;
    if(t){log(t);aiBannerTxt=t;
      // camera guides the player to where the AI is acting (origin → destination)
      const a=d.actor||(ch&&ch.name&&S.chars[ch.name]?ch.name:S.active);const c0=a&&S.chars[a];
      const src=ch&&ch.kind==='activate'&&c0?c0.at:(c0?c0.at:null);
      const tgt=ch&&ch.target&&S.chars[ch.target]?S.chars[ch.target].at:(d.type==='influence'&&ch&&ch.name&&S.chars[ch.name]?S.chars[ch.name].at:null);
      const dst=ch&&ch.to&&S.sections[ch.to]?ch.to:tgt;
      guideTo(src&&POS[src]?src:null,dst&&POS[dst]?dst:null);
      paintBanner();
      await wait(d.type==='reveal'?1100:(ch&&ch.kind==='step'?650:900));}
  }
}
let guideHL=[];
function guideTo(src,dst){guideHL=[src,dst].filter(Boolean);highlights=guideHL.slice();refresh();const f=dst||src;if(f){focusSec=f;view.flyTo(f,12,OPT.reduce?50:(1/speed>1?0.7:1.3));}}
let focusSec=null;
function paintBanner(){const b=$('#bar');if(!aiBannerTxt||ctl.humanTurn)return;
  b.innerHTML='';b.append(el('div',{class:'bt'},'🤖 '+aiBannerTxt),el('div',{class:'btns'},el('button',{class:'btn',onclick:()=>{speed=1;localStorage.setItem('sf_speed',1);paintBanner();setTools(null);}},speed===1?'● Normal ×1':'Normal ×1'),el('button',{class:'btn',onclick:()=>{speed=0.5;localStorage.setItem('sf_speed',0.5);paintBanner();setTools(null);}},speed===0.5?'● Lento ×½':'Lento ×½')));}
// Announce automatic engine consequences BEFORE they occur (preview on a clone), then commit.
async function commit(d,ch){
  const aName0=d.actor||S.active;const preSec=aName0&&S.chars[aName0]?S.chars[aName0].at:null;
  const S1=JSON.parse(JSON.stringify(S));const prevOver=S.over;
  try{T.apply(S1,ch);}catch(e){console.error(e);}
  const actor=d.actor||S.active;
  let lines=describe(S,S1,actor);
  // the human's/AI's own direct step/pick-up results are not "automatic": filter lines about the actor only when kind is a normal action
  const table=needsTable(S,S1);
  if(table){sfx('dice');buzz(30);await modal({title:table.title,body:tableEl(table),buttons:[{label:'Tirar (OK)',value:1}]});}
  if(lines.length&&!(d.type==='notice'&&d.id==='info')){
    const isAI=cfg[seatOwner(d.player)]&&cfg[seatOwner(d.player)].type!=='human';
    await modal({title:'Efectos automáticos',html:'Va a ocurrir lo siguiente:<ul>'+lines.slice(0,14).map(x=>'<li>'+x+'</li>').join('')+'</ul>'+(lines.length>14?'<small>…y '+(lines.length-14)+' más</small>':''),buttons:[{label:'OK',value:1}]});
  }
  for(const x of lines)log(x);
  T.apply(S,ch);highlights=[];recordFrame(d,ch,lines,preSec);refresh();{const f=frames[frames.length-1];if(f&&f.moves&&f.moves.length){sfx('move');buzz(12);}if(ch&&ch.kind==='reveal')sfx('reveal');}
  if(online){online.step++;if(online.step%20===0){const h=hash(JSON.stringify(S));online.hashes[online.step]=h;online.link.send({t:'sync',k:online.step,h});}}
}
function recordFrame(d,ch,lines,preSec){
  const mine=isHumanSeat(d.player);const pieces=JSON.parse(JSON.stringify(piecesForView())),info=JSON.parse(JSON.stringify(secInfo()));
  // what moved / where something was done (for the rival's highlights)
  const np={};const moves=[];for(const p of pieces){const k=p.name+'#'+p.idx;np[k]=p.sec;if(lastPcs[k]&&lastPcs[k]!==p.sec)moves.push({name:p.name,from:lastPcs[k],to:p.sec});}lastPcs=np;
  const acts=[];if(ch&&(d.type==='act'||d.type==='activate'||d.type==='revealact')&&ch.kind!=='step'&&ch.kind!=='activate'&&preSec)acts.push({sec:preSec,text:descOpt(ch).slice(0,34)});
  if(ch&&ch.kind==='reveal'&&preSec)acts.push({sec:preSec,text:'REVELA '+base(ch.name)});
  const sig=JSON.stringify([pieces,info]);const prev=frames.length?frames[frames.length-1]:null;
  if(prev&&prev.sig===sig&&!lines.length)return;
  const a=d.actor||S.active;const c=a&&S.chars[a];
  const text=(d.type==='act'||d.type==='activate'||d.type==='reveal'||d.type==='revealact'?myName(d.player)+': '+descOpt(ch):(d.type==='influence'?myName(d.player)+': '+(ch?`pone ${ch.n} cubo(s) en ${ch.name}`:'no influye'):''))+(lines.length?(d.type==='act'||d.type==='activate'?' → ':'')+lines.slice(0,3).join(' · '):'');
  const fr={mine,sig,pieces,info,moves,acts,text,focus:(ch&&ch.to&&S.sections[ch.to]?ch.to:(c&&c.at))||null,player:d.player};
  if(!mine&&(!prev||prev.mine)){rivalLast=[];rivalMarks={moves:[],acts:[]};}     // a new rival block starts
  frames.push(fr);if(frames.length>400)frames.shift();
  if(!mine){rivalLast.push(fr);if(!rivalMarks)rivalMarks={moves:[],acts:[]};rivalMarks.moves.push(...moves);rivalMarks.acts.push(...acts);}
}
// replay of what the rival did in their previous turn (x1 or x1/2)
async function replayRival(){
  if(replaying||!rivalLast.length)return;replaying=true;stopReplay=false;
  const bar=$('#bar'),saved=bar.innerHTML,savedSel=selectCb;selectCb=null;
  const ov=el('div',{id:'rp'});document.body.append(ov);
  const paint=()=>{ov.innerHTML='';ov.append(el('b',{},'🎞 Turno del rival'),el('span',{id:'rpt'}),
    el('button',{class:'tbtn',onclick:()=>{speed=speed===1?0.5:1;localStorage.setItem('sf_speed',speed);paint();}},speed===1?'×1':'×½'),el('button',{class:'tbtn',onclick:()=>{stopReplay=true;}},'⏹ Cerrar'));};
  paint();bar.style.display='none';
  for(let i=0;i<rivalLast.length&&!stopReplay;i++){const f=rivalLast[i];
    view.drawPieces(f.pieces,f.info,f.focus?[f.focus]:[],{moves:f.moves,acts:f.acts});view.setHidden(false);if(f.focus)view.flyTo(f.focus,12,1.3);
    const t=$('#rpt');if(t)t.textContent=` ${i+1}/${rivalLast.length} · ${f.text||'…'}`;
    const end=performance.now()+(window.__fast?30:1500/speed);while(performance.now()<end&&!stopReplay)await sleep(60);}
  ov.remove();bar.style.display='';selectCb=savedSel;replaying=false;refresh();
}
// undo within the current turn: go back to the state before any of my decisions this turn
async function undoMenu(){
  if(!hist.length)return;
  const body=el('div',{class:'opts'});let wrap;
  [...hist].map((h,i)=>({h,i})).reverse().forEach(({h,i})=>{if(!h.important&&!h.random)return;
    body.append(el('button',{class:'btn opt',onclick:()=>{wrap._done();doUndo(i);}},'↶ Volver a antes de: '+h.label+(h.random?'  🎲':'')));});
  modal({title:'Deshacer acciones de tu turno',html:'Elige hasta qué punto de tu turno quieres volver. Las acciones marcadas con 🎲 implicaron un resultado aleatorio (tirada, robo, etc.) que pudo beneficiar a un rival: <b>si las rehaces, el resultado puede ser distinto</b>.',body,close:true,wide:true});wrap=modalRoot().lastChild;
}
function doUndo(i){
  const h=hist[i];if(!h)return;
  const rs=modalRoot();rs.innerHTML='';rs.classList.remove('on');
  S=JSON.parse(h.snap);
  S.rngState=(Math.imul(S.rngState^0x9e3779b9,2654435761)+Math.floor(Math.random()*4294967295))>>>0||1;   // re-seed: random outcomes can differ when redone
  hist=hist.slice(0,i);highlights=[];stackSel=null;selectCb=null;$('#bar').innerHTML='';
  logLines.push('↶ Deshecho hasta antes de: '+h.label+(h.random?' (la aleatoriedad se vuelve a sortear)':''));
  // forget rival-visible frames recorded after this point
  refresh();if(ctl.undoRes){const r=ctl.undoRes;ctl.undoRes=null;r(UNDO);}
}
function tableEl(t){const tb=el('table',{class:'tbl'});for(const [a,b] of t.rows)tb.append(el('tr',{class:a.startsWith(t.hit)?'hit':''},el('td',{},a),el('td',{},b)));return tb;}
async function finish(){
  if(!S)return;
  SC.stationfall(S);
  // Deliver Data (16.3)
  let g;while((g=SC.getDeliver(S))){
    const o=seatOwner(g.player),c=cfg[o]||{type:'medium'};let ch;
    if(c.type==='human'){await curtain(g.player);ch=await askList(`${myName(g.player)}: Entregar datos (16.3)`,g.options,'Puedes entregar datos Poseídos a las Offsites (Autoridades / Noticias).');}
    else ch=AI.choose(S,Object.assign({type:'deliver'},g),MODELS[c.type],c.type,rnd,null);
    SC.applyDeliver(S,ch);}
  const res=SC.winners(S);
  const body=el('div',{class:'list'});
  res.results.forEach((r,i)=>{const P=S.players[i];body.append(el('div',{class:'row'+(res.winners.includes(i)?' win':'')},el('div',{html:`<b style="color:${PCOLORS[i%9]}">${myName(i)}</b> — ${P.pcName||'?'} ${P.status==='guilty'?'(CULPABLE)':''}<br>Agenda ${r.primary} · Bonus ${r.bonus} · Sobornos ${r.bribes} · Penalización −${r.penalty} · <b>Total ${r.total}</b><br><small>${(r.detail||[]).join(' · ')}</small>`})));});
  {const mine=res.winners.some(w=>isHumanSeat(w));sfx(mine?'win':'end');buzz(mine?60:30);}
  await modal({title:'Fin de la partida — '+(res.winners.length?'Ganador(es): '+res.winners.map(myName).join(', '):'sin ganador'),body,buttons:[{label:'Nueva partida',value:1}],wide:true});
  S=null;setupScreen();
}
// ---------- human decisions ----------
function askList(title,options,text){
  const body=el('div',{class:'opts'});
  return new Promise(res=>{let wrap;options.forEach(o=>body.append(el('button',{class:'btn opt',onclick:()=>{wrap._done();res(o);}},descOpt(o))));
    modal({title,html:text||'',body,wide:true});wrap=modalRoot().lastChild;});
}
function needsConfirm(d,ch){return ['act','activate','revealact','reveal','influence','consent'].includes(d.type)&&!(d.type==='reveal'&&(!ch||ch.kind==='skip'));}
async function confirmAction(d,ch){
  const t=d.type==='influence'?(ch?`Poner ${ch.n} cubo(s) de Influencia en <b>${ch.name}</b>`:'No poner Influencia'):`<b>${descOpt(ch)}</b>`;
  const v=await modal({title:'Confirmar mi acción',html:`${myName(d.player)}: ${t}`,buttons:[{label:'Cancelar',value:0},{label:'Confirmar',value:1,cls:'ok'}]});
  return v===1;
}
async function askHuman(d){
  ctl.humanTurn=true;setTools(d.player);
  switch(d.type){
   case 'reveal':{
     const opts=d.options;if(opts.length===1)return opts[0];
     const body=el('div',{class:'opts'});return new Promise(res=>{let wrap;
       for(const o of opts)body.append(el('button',{class:'btn opt',onclick:()=>{wrap._done();res(o);}},o.kind==='skip'?'No revelar':descOpt(o)));
       const P=S.players[d.player];modal({title:`${myName(d.player)} · Fase de Revelación (opcional)`,html:`Tu identidad secreta es <b>${base(P.secret)}</b>.`,body});wrap=modalRoot().lastChild;});}
   case 'influence':{
     return new Promise(res=>{let wrap,sel=null,n=1;const max=Math.max(1,d.max);
       const body=el('div');const info=el('div',{class:'txt'},`Cubos disponibles: ${d.max}. Elige un Personaje para poner Influencia (opcional).`);body.append(info);
       const g=el('div',{class:'grid'});const stepper=el('div',{class:'stepper'});
       const upd=()=>{stepper.innerHTML='';stepper.append(el('button',{class:'btn',onclick:()=>{n=Math.max(1,n-1);upd();}},'−'),el('span',{},` ${n} cubo(s) `),el('button',{class:'btn',onclick:()=>{n=Math.min(max,n+1);upd();}},'+'),el('button',{class:'btn ok',onclick:()=>{if(sel){wrap._done();res({name:sel,n});}}},sel?`Poner ${n} en ${sel}`:'(elige personaje)'));};
       for(const t of d.targets){const c=S.chars[t];const mine=c.infl[d.player]||0;g.append(cardThumb(t,{label:`${t}${mine?` (tuyos: ${mine})`:''}`,pickText:'Elegir',onPick:()=>{sel=t;upd();for(const x of g.children)x.classList.toggle('sel',x.firstChild.nextSibling.textContent.startsWith(t));}}));}
       body.append(g,stepper);upd();
       modal({title:`${myName(d.player)} · Influencia`,body,buttons:[{label:'No poner Influencia',value:'none'}],wide:true}).then(v=>{if(v==='none')res(null);});wrap=modalRoot().lastChild;});}
   case 'activate':return askActivate(d);
   case 'act':case 'revealact':return askAct(d);
   case 'consent':{const a=d.action;return askList(`${myName(d.player)}: ¿Aceptas?`,d.options.map(o=>o),`${myName(d.by)} quiere ${d.kind==='bribe'?'sobornar':'usar Kompromat sobre'} tu PC <b>${d.target}</b> para realizar: <b>${descOpt(a)}</b>.<br>Si rechazas un Kompromat y eres Inocente, te vuelves Sospechoso.`);}
   case 'notice':case 'choice':{
     const opts=d.options||[{kind:'ok'}];
     if(opts.length===1&&opts[0].kind==='ok'){await modal({title:'Aviso',html:d.text||'',buttons:[{label:'OK',value:1}]});return opts[0];}
     return askList(d.text||'Elige',opts,'');}
   default:return askList('Decisión',d.options||[]);
  }
}
async function askActivate(d){
  const ren0=d.options.find(o=>o.kind==='renegotiate');
  if(!d.options.some(o=>o.kind==='activate')&&ren0){await modal({title:'Activar',html:`${myName(d.player)}: no tienes ningún Conspirador que activar. Debes <b>Renegociar</b> (recuperar tus cubos de Influencia).`,buttons:[{label:'Renegociar (OK)',value:1}]});return ren0;}
  return new Promise(res=>{
    const P=S.players[d.player];const opts=d.options;const bySec={};
    for(const o of opts)if(o.kind==='activate'){const c=S.chars[o.name];const sec=o.piece!=null?(c.pieces&&c.pieces[o.piece]?c.pieces[o.piece].at:c.at):c.at;(bySec[sec]=bySec[sec]||[]).push(o);}
    const secs=Object.keys(bySec).map(s=>S.sections[s]?s:'off');
    stackSel={sections:secs};refresh();
    selectCb=(sec)=>{const list=(bySec[sec]||[]);if(!list.length)return false;
      if(list.length===1){finish1(list[0]);return true;}
      const body=el('div',{class:'grid'});let w2;for(const o of list)body.append(cardThumb(o.name,{label:o.name+(o.at?' ('+o.at+')':''),onPick:()=>{w2._done();finish1(o);}}));
      modal({title:`Pila en ${sec}`,body,close:true,wide:true});w2=modalRoot().lastChild;return true;};
    function finish1(o){stackSel=null;selectCb=null;$('#bar').innerHTML='';res(o);}
    const bar=$('#bar');bar.innerHTML='';
    bar.append(el('div',{class:'bt'},`${myName(d.player)} · Activar un Conspirador (toca una pila del mapa) o renegociar`));
    const row=el('div',{class:'btns'});
    row.append(el('button',{class:'btn',onclick:()=>{const body=el('div',{class:'grid'});let w2;for(const o of opts.filter(x=>x.kind==='activate'))body.append(cardThumb(o.name,{label:o.name+(o.at?' ('+o.at+')':''),onPick:()=>{w2._done();finish1(o);}}));modal({title:'Conspiradores disponibles',body,close:true,wide:true});w2=modalRoot().lastChild;}},'Ver lista'));
    const ren=opts.find(o=>o.kind==='renegotiate');if(ren)row.append(el('button',{class:'btn',onclick:()=>finish1(ren)},'Renegociar'));
    bar.append(row);
    const first=opts.find(o=>o.kind==='activate');if(first)view.focus(S.chars[first.name].at);
  });
}
async function askAct(d){
  return new Promise(res=>{
    const opts=d.options;const steps={};
    for(const o of opts)if(o.kind==='step'){(steps[o.to]=steps[o.to]||[]).push(o);}
    highlights=Object.keys(steps).filter(s=>POS[s]);stackSel=null;
    const bar=$('#bar');bar.innerHTML='';
    const c=S.chars[d.actor];
    const head=el('div',{class:'bt',html:`${myName(d.player)} · ${d.type==='revealact'?'Acción por Revelación':'Acciones restantes: '+d.remaining}${d.sub?' · '+d.sub.kind:''} — <b>${d.actor}</b> en ${c.at}`});bar.append(head);
    const list=el('div',{class:'alist'});
    const fin=(o)=>{highlights=[];selectCb=null;bar.innerHTML='';res(o);};
    for(const o of opts)list.append(el('button',{class:'btn opt sm'+(o.free?' free':''),onclick:()=>fin(o)},descOpt(o)));
    bar.append(list);
    selectCb=(sec)=>{const l=steps[sec];if(!l)return false;if(l.length===1){fin(l[0]);return true;}
      const body=el('div',{class:'opts'});let w2;for(const o of l)body.append(el('button',{class:'btn opt',onclick:()=>{w2._done();fin(o);}},descOpt(o)));modal({title:'Moverse a '+sec,body,close:true});w2=modalRoot().lastChild;return true;};
    view.focus(c.at);refresh();
  });
}
// ---------- online (WebRTC, manual code exchange) ----------
const flip=c=>c.map(x=>({type:x.type==='human'?'remote':(x.type==='remote'?'human':'remote')}));
function codeBox(code){return el('textarea',{readonly:'',rows:5,style:'width:100%;font-size:11px;background:#09101f;color:#9fe;border:1px solid #31508f',onclick:e=>e.target.select()},code);}
async function copy(t,btn){try{await navigator.clipboard.writeText(t);btn.textContent='✔ Copiado';}catch(e){btn.textContent='Selecciona y copia';}}
async function hostOnline(n,team,sc){
  const link=new Link();let code;
  try{code=await link.host();}catch(e){modal({title:'Online no disponible',html:'Este navegador no permite WebRTC.',buttons:[{label:'OK',value:1}]});return;}
  const body=el('div');const cb=el('button',{class:'btn'},'Copiar código');cb.onclick=()=>copy(code,cb);
  const ans=el('textarea',{rows:5,placeholder:'Pega aquí el código de respuesta del otro jugador',style:'width:100%;font-size:11px;background:#09101f;color:#fff;border:1px solid #31508f'});
  body.append(el('p',{class:'txt'},'1) Envía este código al otro jugador (mensaje, correo…):'),codeBox(code),cb,el('p',{class:'txt'},'2) Cuando te devuelva su código de respuesta, pégalo y pulsa Conectar:'),ans);
  const st=el('div',{class:'txt'});body.append(st);let wrap;
  const go=el('button',{class:'btn ok',onclick:async()=>{st.textContent='Conectando…';try{const p=link.accept(ans.value);await Promise.race([p,new Promise((_,r)=>setTimeout(()=>r(new Error('tiempo')),30000))]);
      wrap._done();const seed=Math.floor(Math.random()*1e9);link.send({t:'init',n,team,seed,cfg:flip(sc)});start(n,team,sc,seed,{link,host:true});}catch(e){st.textContent='No se pudo conectar ('+e.message+'). Revisa el código o inténtalo de nuevo.';}}},'Conectar');
  body.append(el('div',{class:'btns'},go));
  modal({title:'🌐 Crear partida online',body,close:true,wide:true});wrap=modalRoot().lastChild;
}
async function joinOnline(){
  const link=new Link();const body=el('div');const off=el('textarea',{rows:5,placeholder:'Pega aquí el código del anfitrión',style:'width:100%;font-size:11px;background:#09101f;color:#fff;border:1px solid #31508f'});
  const st=el('div',{class:'txt'});let wrap;
  const go=el('button',{class:'btn ok',onclick:async()=>{st.textContent='Generando respuesta…';try{const code=await link.join(off.value);
      body.innerHTML='';const cb=el('button',{class:'btn'},'Copiar código');cb.onclick=()=>copy(code,cb);body.append(el('p',{class:'txt'},'Envía este código de respuesta al anfitrión y espera: la partida empezará sola.'),codeBox(code),cb,st);st.textContent='Esperando al anfitrión…';
      const init=await link.wait('init');wrap._done();start(init.n,init.team,init.cfg,init.seed,{link,host:false});}catch(e){st.textContent='Código no válido o conexión fallida ('+e.message+').';}}},'Unirme');
  body.append(el('p',{class:'txt'},'Pega el código que te ha enviado el anfitrión:'),off,el('div',{class:'btns'},go),st);
  modal({title:'🔗 Unirme a una partida online',body,close:true,wide:true});wrap=modalRoot().lastChild;
}
// ---------- double tap: zoom on cards, unit breakdown on map ----------
let _lt={t:0,el:null},_mt={t:0,sec:null};
function toast(t){let x=$('#toast');if(!x){x=el('div',{id:'toast'});document.body.append(x);}x.textContent=t;x.style.opacity=1;clearTimeout(x._t);x._t=setTimeout(()=>{x.style.opacity=0;},1800);}
document.addEventListener('pointerup',e=>{const im=e.target&&e.target.closest&&e.target.closest('.cardt img,.zoomable');if(!im)return;
  const now=Date.now();if(_lt.el===im&&now-_lt.t<380){_lt={t:0,el:null};zoomImg(im.src);e.preventDefault();return;}_lt={t:now,el:im};},true);
function zoomImg(src){const ov=el('div',{class:'zoomov',onclick:()=>ov.remove()},el('img',{src}),el('button',{class:'x'},'✕'));document.body.append(ov);}
// ---------- boot ----------
function boot(){
  view=new View($('#cv'),BOARD,(n)=>PORTRAITS[base(n)]||PORTRAITS['Astrochimp'],(sec)=>{
    if(selectCb&&selectCb(sec)){_mt={t:0,sec:null};return;}
    if(selectCb){sfx('error');buzz(40);toast('«'+sec+'» no es una opción válida ahora: elige una casilla iluminada.');return;}
    const now=Date.now();const dbl=_mt.sec===sec&&now-_mt.t<450;_mt={t:dbl?0:now,sec};
    if(!dbl){toast(sec+(S&&S.sections[sec]&&S.sections[sec].damaged?' · dañada':'')+'  (toca dos veces para ver las unidades)');return;}
    if(S){const here=[];for(const c of Object.values(S.chars)){const ps=c.pieces?(T_sync(c),c.pieces):[c];for(const p of ps)if(!p.mesosphere&&p.at===sec&&p.state!=='annihilated'&&p.state!=='escaped'&&!p.escaped)here.push(c.name);}
      const sx=S.sections[sec];const info=sx?`<small>${sx.damaged?'Dañada · ':''}${sx.hazard?'Peligro: '+sx.hazard+' · ':''}${sx.dark?'Oscura · ':''}Objetos: ${(sx.items||[]).map(i=>i.replace(/^K:/,'Kompromat ')).join(', ')||'—'}</small>`:'';
      if(here.length||sx){const body=el('div',{class:'grid'});for(const n of [...new Set(here)])body.append(cardThumb(n,{small:true}));modal({title:sec,html:info,body,close:true,wide:true});}}
  });
  // layout class by device size; compact action dropdown (shown by CSS in landscape phones)
  const dev=()=>{const w=Math.max(innerWidth,innerHeight),s=Math.min(innerWidth,innerHeight);document.body.classList.toggle('dev-phone',s<600);document.body.classList.toggle('dev-tablet',s>=600&&s<1000&&w<1500&&'ontouchstart' in window);document.body.classList.toggle('dev-pc',!('ontouchstart' in window)||s>=1000);view.resize();};
  dev();addEventListener('resize',dev);addEventListener('orientationchange',()=>setTimeout(dev,250));
  new MutationObserver(()=>{const bar=$('#bar');const al=bar&&bar.querySelector('.alist');if(!al||bar.querySelector('.compact'))return;const bs=[...al.querySelectorAll('button')];if(!bs.length)return;
    const sel=el('select');bs.forEach((b,i)=>sel.append(el('option',{value:i},b.textContent)));
    al.after(el('div',{class:'compact'},sel,el('button',{class:'btn ok',onclick:()=>bs[+sel.value].click()},'Ejecutar')));}).observe($('#bar'),{childList:true});
  setupScreen();
}

function offlinePanel(){
  const st=el('div',{id:'offstat',style:'margin:6px 0;font-size:14px'},'Comprobando almacenamiento sin conexión…');
  const mb=n=>(n/1048576).toFixed(1);
  const http=/^https?:/.test(location.protocol)&&'serviceWorker' in navigator;
  const paint=d=>{if(!d||d.total===undefined)return;if(d.ready||d.done>=d.n){st.innerHTML='✅ <b>Disponible sin conexión</b> · '+mb(d.total)+' MB guardados en este dispositivo ('+d.n+' archivos).';}
    else{const p=Math.round(100*d.bytes/d.total);st.innerHTML='⬇ Descargando: <b>'+p+' %</b> · '+mb(d.bytes)+' / '+mb(d.total)+' MB ('+d.done+'/'+d.n+')<div style="height:6px;background:#234;border-radius:3px;margin-top:4px"><div style="height:6px;width:'+p+'%;background:#5cf;border-radius:3px"></div></div>';}};
  if(!http)st.textContent='ℹ Para usar sin conexión abre la versión de GitHub Pages (adriangil88-lang.github.io/Stationfall-/); desde este archivo/visor no se puede guardar.';
  else{try{const bc=new BroadcastChannel('sf');bc.onmessage=e=>paint(e.data);const ask=()=>bc.postMessage({q:'status'});
    navigator.serviceWorker.getRegistration().then(r=>{if(!r)navigator.serviceWorker.register('sw.js').catch(()=>{});});navigator.serviceWorker.ready.then(ask);setTimeout(ask,500);setTimeout(ask,2000);
    setTimeout(()=>{if(/Comprobando/.test(st.textContent))st.textContent='Aún no hay descarga en este dispositivo: pulsa «Comprobar descarga» (necesita conexión la primera vez).';},4000);
    st._ask=ask;}catch(e){}}
  const inst=el('button',{id:'instbtn',onclick:async()=>{
    if(window.__dp){window.__dp.prompt();try{await window.__dp.userChoice}catch(e){}return;}
    const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
    alert(ios?'Para instalarla en iPhone/iPad:\n1. Toca el botón Compartir (cuadrado con flecha ⬆︎) de Safari.\n2. Elige «Añadir a pantalla de inicio».\n3. Ábrela desde ese icono: funciona sin conexión.':'Para instalarla en el PC (Edge/Chrome):\nMenú ⋯ → Aplicaciones → «Instalar esta página como aplicación» (o el icono de instalar en la barra de direcciones).');}},'📲 Instalar app');
  const chk=el('button',{onclick:()=>{if(st._ask)st._ask();navigator.serviceWorker&&navigator.serviceWorker.register('sw.js').then(r=>{r.update&&r.update();}).catch(()=>{});setTimeout(()=>st._ask&&st._ask(),600);}},'↻ Comprobar descarga');
  return el('div',{style:'margin-top:10px;padding:10px;border:1px solid #2a4a66;border-radius:10px'},el('b',{},'Uso sin conexión'),st,el('div',{class:'btns',style:'justify-content:flex-start'},inst,chk));
}
window.addEventListener('DOMContentLoaded',boot);
// ---------- offline: service worker cache (when served over http/https) and connection notices ----------
try{if('serviceWorker' in navigator&&/^https?:/.test(location.protocol))navigator.serviceWorker.register('sw.js').catch(()=>{});}catch(e){}
// Indicador de descarga offline (progreso real del Service Worker) + botón de instalar
try{if('BroadcastChannel' in self&&/^https?:/.test(location.protocol)){
  const mb=n=>(n/1048576).toFixed(1);let chip,hideT;
  const show=(txt,done)=>{if(!chip){chip=el('div',{id:'offl',style:'position:fixed;left:8px;bottom:8px;z-index:99;background:#0b1220ee;color:#cfe;border:1px solid #2a4a66;border-radius:10px;padding:6px 10px;font:12px system-ui;max-width:78vw;pointer-events:none'});document.body.append(chip);}
    chip.innerHTML=txt;chip.style.opacity=1;clearTimeout(hideT);if(done)hideT=setTimeout(()=>{chip.style.opacity=.0;},6000);};
  const bc=new BroadcastChannel('sf');
  const onSt=d=>{if(!d||d.total===undefined)return;
    if(d.ready||d.done>=d.n){try{localStorage.setItem('sf-offline','1')}catch(e){}show('✓ Disponible sin conexión · '+mb(d.total)+' MB guardados',true);}
    else{const p=Math.round(100*d.bytes/d.total);show('⬇ Descargando para uso sin conexión: <b>'+p+' %</b> · '+mb(d.bytes)+' / '+mb(d.total)+' MB ('+d.done+'/'+d.n+' archivos)'+'<div style="height:4px;background:#234;border-radius:2px;margin-top:4px"><div style="height:4px;width:'+p+'%;background:#5cf;border-radius:2px"></div></div>',false);}};
  bc.onmessage=e=>onSt(e.data);
  navigator.serviceWorker&&navigator.serviceWorker.ready.then(()=>bc.postMessage({q:'status'}));
  // si ya estaba descargada, se confirma al abrir (también offline)
  setTimeout(()=>bc.postMessage({q:'status'}),800);
  addEventListener('beforeinstallprompt',e=>{e.preventDefault();window.__dp=e;const q=document.querySelector('#instbtn');if(q)q.textContent='📲 Instalar app (listo)';});
}}catch(e){}
addEventListener('offline',()=>toast('Sin conexión: la partida contra IA sigue funcionando (solo el modo online no).'));
addEventListener('online',()=>toast('Conexión recuperada.'));
window.__sf={get S(){return S;},get view(){return view;},get online(){return online;},get rm(){return rivalMarks;},get fr(){return frames;},AI,T,SC};
