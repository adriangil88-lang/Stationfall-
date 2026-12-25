'use strict';
// Oráculo de índice frase a frase (Reference Manual de Stationfall).
// Uso: node audit/audit_indice_reglas.js [--build] [ruta_reglamento.txt]
//  --build  regenera audit/indice_reglas.json (huellas + estado + anclas). Sin --build COMPRUEBA.
// No guarda texto completo del reglamento: solo sha1 + 6 primeras palabras.
const fs=require('fs'),cp=require('child_process'),crypto=require('crypto'),path=require('path');
const ROOT=path.join(__dirname,'..'),ENG=path.join(ROOT,'engine'),IDX=path.join(__dirname,'indice_reglas.json');
const BUILD=process.argv.includes('--build');
const TXT=process.argv.find(a=>/\.txt$/.test(a))||'/tmp/rules/1ea573a551.txt';
const sha=s=>crypto.createHash('sha1').update(s.toLowerCase().replace(/[^a-z0-9]/g,'')).digest('hex').slice(0,12);
const split=t=>t.split(/(?<=[.!?])\s+(?=[A-Z“"(])/).filter(s=>s.length>3);
let errs=[];const err=m=>{errs.push(m);console.log('  ✗',m);};
function extract(){
  const tmp='/tmp/clauses_now.json';
  cp.execFileSync('python3',[path.join(__dirname,'extract_rules.py'),TXT,tmp],{stdio:'pipe'});
  const out=[];for(const c of JSON.parse(fs.readFileSync(tmp))){split(c.text).forEach((s,i)=>out.push({id:c.id,n:i+1,sha:sha(s),w:s.split(/\s+/).slice(0,6).join(' '),len:s.length}));}
  return out;
}
// Anclas: etiquetas de aserciones de los oráculos + pruebas que citan el ID
const ASR=new Map();   // id exacto -> aserciones que PASAN y empiezan por ese ID (nivel más fuerte)
function labels(){
  try{fs.writeFileSync('/tmp/an_idx.jsonl','');for(const f of fs.readdirSync(ENG).filter(f=>/^test_.*\.js$/.test(f)))cp.spawnSync('node',[f],{cwd:ENG,env:Object.assign({},process.env,{ANCLAS_OUT:'/tmp/an_idx.jsonl'})});
    for(const l of fs.readFileSync('/tmp/an_idx.jsonl','utf8').split('\n').filter(Boolean)){const o=JSON.parse(l);if(!ASR.has(o.id))ASR.set(o.id,new Set());ASR.get(o.id).add('ASERT '+o.f+'#'+o.m);}}catch(e){}

  const L=new Map();   // id -> Set(etiqueta)
  const add=(id,l)=>{if(!L.has(id))L.set(id,new Set());L.get(id).add(l);};
  for(const [f,args] of [['oracle.js',['30','5']],['oracle2.js',['60','3']],['audit.js',['20']]]){
    let o='';try{o=cp.execFileSync('node',[f,...args],{cwd:ENG,stdio:'pipe',maxBuffer:1<<26}).toString();}catch(e){o=(e.stdout||'').toString();}
    for(const ln of o.split('\n')){const m=ln.match(/^\s+(\S.*?)\s{2,}\d+/)||ln.match(/^\s+(\S.*?)\s+✗/);if(!m)continue;
      for(const id of m[1].match(/\b\d+(?:\.\d+)+\b/g)||[])add(id,f+'#'+m[1].slice(0,60));}
  }
  for(const f of fs.readdirSync(ENG).filter(f=>/^test_.*\.js$/.test(f))){const s=fs.readFileSync(path.join(ENG,f),'utf8');
    for(const id of new Set(s.match(/\b\d+(?:\.\d+)+\b/g)||[]))add(id,f);}
  return L;
}
const NONNORM=/^(note|tip|example|tips?:|see |figure)/i;
const MAN=fs.existsSync(path.join(__dirname,'clasificacion_manual.json'))?JSON.parse(fs.readFileSync(path.join(__dirname,'clasificacion_manual.json'),'utf8')):{};
function classify(s,anc){
  const mk=s.id+'.'+s.n;if(MAN[mk]&&MAN[mk].motivo&&MAN[mk].estado==='no_normativa')return {estado:'no_normativa',anclas:[],manual:true};
  if(s.len<=40||NONNORM.test(s.w))return {estado:'no_normativa',anclas:[]};
  const as=[...(ASR.get(s.id)||[])];
  if(as.length)return {estado:'cubierta',anclas:as.slice(0,3),asercion:true};   // nivel 1: aserción que pasa con ese ID
  const a=[...(anc.get(s.id)||[])];       // nivel 2: etiqueta/prueba que menciona ese ID
  if(a.length)return {estado:'cubierta',anclas:a.slice(0,4)};
  // amplia: etiquetas de un ID ancestro (13.2 cubre 13.2.1)
  let p=s.id.split('.');while(p.length>1){p.pop();const b=[...(anc.get(p.join('.'))||[])];if(b.length)return {estado:'cubierta',anclas:b.slice(0,3),amplia:true};}
  return {estado:'hueco',anclas:[]};
}
function check(idx,live,anc,fresh){
  const rep=[];
  const key=s=>s.id+'#'+s.n+'#'+s.sha;
  const idxK=new Set(idx.map(key));
  if(live){for(const s of live)if(!idxK.has(key(s)))rep.push('frase nueva o cambiada sin clasificar: '+s.id+'.'+s.n+' «'+s.w+'…»');
    const liveK=new Set(live.map(key));for(const s of idx)if(!liveK.has(key(s)))rep.push('frase del índice que ya no está en el reglamento: '+s.id+'.'+s.n);}
  {const seen=new Set();for(const s of idx){const k=s.id+'#'+s.n;if(seen.has(k))rep.push('frase duplicada en el índice: '+k);seen.add(k);}}
  for(const s of idx){
    if(!['cubierta','no_normativa','hueco'].includes(s.estado))rep.push('estado inválido '+s.id+'.'+s.n);
    for(const a of s.anclas||[]){if(/^test_/.test(a)&&!fs.existsSync(path.join(ENG,a)))rep.push('prueba citada inexistente: '+a+' ('+s.id+')');
      if(/^ASERT /.test(a)){const ok=ASR.has(s.id)&&ASR.get(s.id).has(a);if(!ok)rep.push('aserción citada ya no pasa/existe: '+a.slice(0,70));}
      else if(fresh&&!/^test_/.test(a)){const id=s.id.split('.');const ok=[...fresh.keys()].some(k=>[...fresh.get(k)].includes(a));if(!ok)rep.push('ancla citada ya no existe: '+a);}}
    if(s.estado==='cubierta'&&!(s.anclas&&s.anclas.length))rep.push('cubierta sin ancla: '+s.id+'.'+s.n);
  }
  return rep;
}
const haveTxt=fs.existsSync(TXT);let live=null;
if(haveTxt)live=extract();else console.log('(aviso) no hay texto del reglamento en '+TXT+': no se detecta cambio de reglamento');
const anc=labels();
if(BUILD){
  if(!live){console.log('Necesito el texto del reglamento para --build');process.exit(2);}
  const idx=live.map(s=>Object.assign({id:s.id,n:s.n,sha:s.sha,w:s.w,len:s.len},classify(s,anc)));
  fs.writeFileSync(IDX,JSON.stringify(idx));console.log('índice escrito:',idx.length,'frases');
}
const idx=JSON.parse(fs.readFileSync(IDX,'utf8'));
// Pruebas citadas deben pasar
const tests=[...new Set(idx.flatMap(s=>(s.anclas||[]).map(a=>/^test_/.test(a)?a:(a.match(/^ASERT (test_[\w]+\.js)#/)||[])[1]).filter(Boolean)))];
for(const t of tests){const r=cp.spawnSync('node',[t],{cwd:ENG});if(r.status!==0)err('la prueba citada no pasa: '+t);}
// Comprobación principal
const fails=check(idx,live,anc,anc);fails.forEach(err);
// Autoprueba: 8 corrupciones deben detectarse
const corr=[
 ['borrar una frase',i=>i.slice(1)],
 ['cambiar huella',i=>{i=i.map(x=>({...x}));i[3].sha='deadbeef0000';return i;}],
 ['estado inválido',i=>{i=i.map(x=>({...x}));i[5].estado='quizá';return i;}],
 ['cubierta sin ancla',i=>{i=i.map(x=>({...x}));const k=i.findIndex(x=>x.estado==='cubierta');i[k].anclas=[];return i;}],
 ['prueba inexistente',i=>{i=i.map(x=>({...x}));const k=i.findIndex(x=>x.estado==='cubierta');i[k].anclas=['test_no_existe.js'];return i;}],
 ['frase añadida',i=>i.concat([{id:'99.9',n:1,sha:'000000000000',w:'x',len:99,estado:'hueco',anclas:[]}])],
 ['duplicar frase',i=>i.concat([i[0]])],
 ['ancla fantasma',i=>{i=i.map(x=>({...x}));const k=i.findIndex(x=>x.estado==='cubierta');i[k].anclas=['oracle.js#etiqueta que no existe'];return i;}],
];
let det=0;for(const [nom,f] of corr){const r=check(f(idx),live,anc,anc);const ok=r.length>0||(!live&&['borrar una frase'].includes(nom)===false&&false);
  // sin texto del reglamento no se detectan cambios por huella: se declara
  const needsTxt=['cambiar huella','borrar una frase','frase añadida'].includes(nom);
  if(needsTxt&&!live){console.log('  (autoprueba "'+nom+'" omitida: no hay texto del reglamento)');continue;}
  if(ok)det++;else err('autoprueba: la corrupción «'+nom+'» NO se detecta');}
// Estadísticas y límites (dentro del propio oráculo)
const norm=idx.filter(s=>s.estado!=='no_normativa'),cub=norm.filter(s=>s.estado==='cubierta'),hue=norm.filter(s=>s.estado==='hueco');
const anc1=cub.filter(s=>!s.amplia),broad=cub.filter(s=>s.amplia);
const use={};for(const s of cub)for(const a of s.anclas)use[a]=(use[a]||0)+1;const wide=Object.keys(use).filter(a=>use[a]>6);
const depBroad=cub.filter(s=>s.anclas.every(a=>wide.includes(a)));
console.log(`\nÍNDICE: ${idx.length} frases · normativas ${norm.length} · no normativas ${idx.length-norm.length}`);
const asr=cub.filter(s=>s.asercion);console.log(`  con ASERCIÓN que pasa y lleva su ID (nivel fuerte): ${asr.length} de ${norm.length}; solo mención de ID en prueba/etiqueta: ${cub.length-asr.length-broad.length}; por cláusula madre: ${broad.length}`);
console.log(`  cubiertas ${cub.length} (ancla propia exacta ${anc1.length}, por cláusula ancestro ${broad.length}) · HUECOS ${hue.length}`);
console.log(`  dependen solo de anclas amplias (>6 frases): ${depBroad.length}`);
console.log(`  autoprueba: ${det}/${corr.length-(live?0:3)} corrupciones detectadas`);
const LIMITES=[
 `HUECOS: ${hue.length} frases normativas sin ancla en ningún oráculo ni prueba (ver "estado":"hueco" en audit/indice_reglas.json). Se listan por ID abajo; no están verificadas.`,
 `AMPLIAS: ${broad.length} frases cuentan como cubiertas solo por una etiqueta de la cláusula madre, no de su ID exacto; ${depBroad.length} dependen de pruebas citadas por más de 6 frases.`,
 'Las 306 anclas exactas son aserciones que PASAN y empiezan por el ID de la frase (registradas por engine/anclas.js); cada una comprueba la parte comprobable de la frase con el motor real, escrita por la misma autora que el motor: no es independiente (para eso están oracle.js/oracle2.js), y lo que una frase dice de imágenes o de decisiones de una persona queda fuera. Una "ancla" prueba que alguna aserción menciona el ID, no que la frase se cumpla entera: el índice mide cobertura, no corrección.',
 `La clasificación no_normativa es heurística (frases ≤40 caracteres o Note/Tip/Example) más ${Object.keys(MAN).length} clasificadas A MANO (audit/clasificacion_manual.json, cada una con su motivo): son definiciones, convenciones o remisiones; conviene que una persona las revise.`,
 'Sin el texto del reglamento (PDF extraído) no se detecta cambio de reglamento ni se ejecutan 3 autopruebas.',
 'Solo se indexa el Reference Manual; Launch Manual, Dossier (agendas verificadas a mano) y FAQ no tienen índice frase a frase.',
];
console.log('LÍMITES declarados en el oráculo de índice:');LIMITES.forEach(l=>console.log('  · '+l));
if(process.env.COLA){const q=[...new Set(norm.filter(s=>!s.asercion).map(s=>s.id))];console.log('COLA (sin aserción propia, en orden):',q.join(' '));}
const byId={};for(const s of hue)byId[s.id]=(byId[s.id]||0)+1;console.log('HUECOS por cláusula:',Object.keys(byId).join(' '));
if(!errs.length&&!hue.length)console.log('ÍNDICE OK');else console.log(errs.length?`ÍNDICE: ${errs.length} ERRORES`:'ÍNDICE: estructura OK (hay huecos declarados)');
process.exitCode=errs.length?1:0;
