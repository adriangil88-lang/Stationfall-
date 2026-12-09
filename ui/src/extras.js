// Extras: synthesized audio (no assets), haptics, accessibility, guided tour. Everything here is optional and offline.
export const DEFAULTS={sound:true,music:false,vSfx:0.7,vMus:0.35,haptic:true,cb:false,big:0,reduce:false,tourDone:false};
let ctx=null,master=null,mus=null,O=null;
const sym=['●','▲','■','◆','★','✚','⬟','⬢','✦'];
export const cbSym=p=>(O&&O.cb?sym[p%9]+' ':'');
export function bind(opt){O=opt;applyA11y();}
function ac(){if(!ctx){try{ctx=new (window.AudioContext||window.webkitAudioContext)();master=ctx.createGain();master.connect(ctx.destination);}catch(e){return null;}}
  if(ctx.state==='suspended')ctx.resume();return ctx;}
function tone(f,d,type='sine',g=0.2,at=0,to=null){const c=ac();if(!c)return;const o=c.createOscillator(),v=c.createGain();o.type=type;const t=c.currentTime+at;
  o.frequency.setValueAtTime(f,t);if(to)o.frequency.exponentialRampToValueAtTime(to,t+d);
  v.gain.setValueAtTime(0.0001,t);v.gain.exponentialRampToValueAtTime(g*(O?O.vSfx:0.7),t+0.01);v.gain.exponentialRampToValueAtTime(0.0001,t+d);
  o.connect(v);v.connect(master);o.start(t);o.stop(t+d+0.02);}
function noise(d,g=0.15,at=0,hp=800){const c=ac();if(!c)return;const n=Math.floor(c.sampleRate*d),b=c.createBuffer(1,n,c.sampleRate),a=b.getChannelData(0);for(let i=0;i<n;i++)a[i]=(Math.random()*2-1)*(1-i/n);
  const s=c.createBufferSource();s.buffer=b;const f=c.createBiquadFilter();f.type='highpass';f.frequency.value=hp;const v=c.createGain();v.gain.value=g*(O?O.vSfx:0.7);s.connect(f);f.connect(v);v.connect(master);s.start(c.currentTime+at);}
export function sfx(name){
  if(!O||!O.sound)return;
  switch(name){
    case 'tap':tone(880,0.05,'triangle',0.12);break;
    case 'pop':tone(520,0.09,'sine',0.14,0,760);break;
    case 'move':tone(150,0.16,'sine',0.3,0,70);noise(0.06,0.08,0,2500);break;
    case 'turn':[523,659,784].forEach((f,i)=>tone(f,0.16,'triangle',0.16,i*0.09));break;
    case 'error':tone(150,0.22,'sawtooth',0.12,0,110);break;
    case 'reveal':tone(300,0.5,'sawtooth',0.1,0,900);tone(450,0.5,'triangle',0.08,0.05,1350);break;
    case 'dice':for(let i=0;i<5;i++)noise(0.05,0.18,i*0.07,1500+i*300);break;
    case 'alarm':for(let i=0;i<3;i++)tone(i%2?440:660,0.18,'square',0.09,i*0.2);break;
    case 'win':[523,659,784,1047].forEach((f,i)=>tone(f,0.28,'triangle',0.18,i*0.12));break;
    case 'end':[392,330,262].forEach((f,i)=>tone(f,0.3,'sine',0.16,i*0.15));break;
  }
}
// iOS Safari has no navigator.vibrate; a hidden <input switch> gives a light haptic tick on iOS 17.4+.
let hap=null;
export function buzz(ms=15){
  if(!O||!O.haptic)return;
  try{if(navigator.vibrate){navigator.vibrate(ms);return;}}catch(e){}
  try{if(!hap){const l=document.createElement('label');l.style.cssText='position:fixed;left:-99px;top:-99px;opacity:0;pointer-events:none';const i=document.createElement('input');i.type='checkbox';i.setAttribute('switch','');l.append(i);document.body.append(l);hap=l;}hap.click();}catch(e){}
}
export function setMusic(on){
  if(!on){if(mus){try{mus.stop();}catch(e){}mus=null;}return;}
  const c=ac();if(!c||mus)return;
  const g=c.createGain();g.gain.value=0.0001;g.connect(master);g.gain.exponentialRampToValueAtTime(Math.max(0.0002,0.12*(O?O.vMus:0.35)),c.currentTime+3);
  const lp=c.createBiquadFilter();lp.type='lowpass';lp.frequency.value=380;lp.connect(g);
  const os=[55,82.4,110.2,164.8].map((f,i)=>{const o=c.createOscillator();o.type=i%2?'triangle':'sine';o.frequency.value=f;o.detune.value=(i-1.5)*6;const og=c.createGain();og.gain.value=i<2?0.5:0.22;o.connect(og);og.connect(lp);o.start();return o;});
  const lfo=c.createOscillator(),lg=c.createGain();lfo.frequency.value=0.07;lg.gain.value=140;lfo.connect(lg);lg.connect(lp.frequency);lfo.start();
  mus={gain:g,stop(){const t=c.currentTime;g.gain.cancelScheduledValues(t);g.gain.setTargetAtTime(0.0001,t,0.4);setTimeout(()=>{os.forEach(o=>{try{o.stop();}catch(e){}});try{lfo.stop();}catch(e){}},1800);}};
}
export function musicVol(){if(mus&&ctx)mus.gain.gain.setTargetAtTime(Math.max(0.0002,0.12*O.vMus),ctx.currentTime,0.1);}
export function applyA11y(){
  if(!O)return;
  document.documentElement.style.fontSize=[16,19,22][O.big||0]+'px';
  document.body.classList.toggle('big',(O.big||0)>0);document.body.classList.toggle('cb',!!O.cb);document.body.classList.toggle('reduce',!!O.reduce);
  if(O.music&&O.sound)setMusic(true);else setMusic(false);
}
// Options UI block (appended to the Options modal)
export function optionsBlock(el,save,after){
  const b=el('div',{class:'xopts'});
  const chk=(k,t,cb)=>b.append(el('label',{},el('input',{type:'checkbox',...(O[k]?{checked:''}:{}),onchange:e=>{O[k]=e.target.checked;save();applyA11y();if(cb)cb();if(after)after();}}),' '+t));
  const rng=(k,t,cb)=>b.append(el('label',{},t+' ',el('input',{type:'range',min:0,max:1,step:0.05,value:O[k],oninput:e=>{O[k]=+e.target.value;save();if(cb)cb();},onchange:()=>sfx('pop')})));
  b.append(el('h4',{},'Sonido y tacto'));
  chk('sound','Sonidos');rng('vSfx','Volumen de efectos');chk('music','Música ambiental');rng('vMus','Volumen de música',musicVol);chk('haptic','Vibración / respuesta háptica');
  b.append(el('h4',{},'Accesibilidad'));
  chk('cb','Modo daltónico (símbolos junto a cada jugador)');chk('reduce','Reducir movimiento (sin deslizamiento ni vuelos de cámara)');
  b.append(el('label',{},'Tamaño de texto: ',(()=>{const s=el('select',{onchange:e=>{O.big=+e.target.value;save();applyA11y();}});[['Normal',0],['Grande',1],['Muy grande',2]].forEach(([t,v])=>s.append(el('option',{value:v,...((O.big||0)===v?{selected:''}:{})},t)));return s;})()));
  return b;
}
// Guided tour: explains the screen and the turn flow; only points to the rules PDFs for exact rules text.
const TOUR=[
 ['Bienvenido a bordo','Esta guía de 1 minuto te enseña cómo se maneja la pantalla. Las reglas exactas están en <b>📖 Reglas / PDFs</b> (con buscador). Puedes repetir la guía desde ⚙ Opciones.'],
 ['El mapa','Arrastra para mover la cámara y pellizca para acercar. <b>Un toque</b> en una casilla muestra su nombre; <b>doble toque</b> lista todas las unidades que hay. Las casillas iluminadas son las que puedes elegir ahora.'],
 ['Barra superior','Arriba ves el minuto, el estado de la nave (energía, cámaras, inhibidores, Proyecto X) y, debajo, una ficha por jugador con su estado (Inocente / Sospechoso / CULPABLE), cubos y traición. El jugador con turno está resaltado.'],
 ['Tus decisiones','Cada vez que te toca decidir aparece una ventana o la barra inferior con las opciones posibles. <b>El juego solo ofrece lo que es legal</b>: si algo no aparece, no se puede hacer en ese momento. En horizontal, las opciones salen en un desplegable.'],
 ['Cartas y personajes','Doble toque en una carta para ampliarla. <b>🔒 Mi info</b> muestra tu identidad secreta y tus personajes de bonificación; <b>👥 Personajes</b> lista a todos con sus cubos y dónde están.'],
 ['El turno de la IA','La cámara te lleva a donde actúa cada IA, con una etiqueta de la acción y su recorrido. Puedes cambiar la velocidad (⏱ ×1 / ×½) y revisar el último turno rival con <b>🎞 Ver turno rival</b>.'],
 ['Deshacer y guardar','<b>↶ Deshacer</b> te devuelve a cualquier punto de tu turno (las acciones con 🎲 se vuelven a sortear). La partida se autoguarda; en ⚙ Opciones puedes guardar a mano o activar «Confirmar mis acciones».'],
 ['Listo','Consejo: si tienes dudas, abre <b>📖 Reglas / PDFs</b> y busca la palabra. ¡Buena partida!']
];
export function tour(modal,el,force){
  if(!force&&O.tourDone)return Promise.resolve();
  return (async()=>{
    for(let i=0;i<TOUR.length;i++){
      const [t,h]=TOUR[i];
      const r=await modal({title:`${t} (${i+1}/${TOUR.length})`,html:h,buttons:[{label:'Saltar guía',value:'skip'},{label:i<TOUR.length-1?'Siguiente ▶':'Empezar',value:'next',cls:'ok'}]});
      if(r==='skip')break;
    }
    O.tourDone=true;
  })();
}
