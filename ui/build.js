const fs=require('fs'),path=require('path'),esbuild=require('esbuild');
const mode=process.argv[2]||'art'; // art = adequate quality (artifact), max = full quality
const A=path.join(__dirname,'assets');
const names=fs.readdirSync(A+'/cards').map(f=>f.replace('.jpg',''));
const PUB=mode==='pub';const PD=path.join(__dirname,'dist/pub');if(PUB){fs.rmSync(PD,{recursive:true,force:true});fs.mkdirSync(PD,{recursive:true});}
const b64=(p,m)=>{if(PUB&&m.startsWith('image/')){const rel='a/'+path.relative(A,p).replace(/[^A-Za-z0-9._-]/g,'_');fs.mkdirSync(path.join(PD,'a'),{recursive:true});fs.copyFileSync(p,path.join(PD,rel));return rel;}return `data:${m};base64,`+fs.readFileSync(p).toString('base64');};
let g='export const CARDS={},PORTRAITS={};\n';
for(const n of names){
  g+=`CARDS[${JSON.stringify(n)}]=${JSON.stringify(mode==='max'?b64(`${A}/full/${n}.png`,'image/png'):b64(`${A}/cards/${n}.jpg`,'image/jpeg'))};\n`;
  g+=`PORTRAITS[${JSON.stringify(n)}]=${JSON.stringify(b64(`${A}/portraits/${n}.jpg`,'image/jpeg'))};\n`;}
g+=`export const BOARD=${JSON.stringify(mode==='max'?b64(`${A}/full/board.jpg`,'image/jpeg'):b64(`${A}/board.jpg`,'image/jpeg'))};\n`;
fs.writeFileSync(path.join(__dirname,'src/assets_gen.js'),g);
// ---- PDF documents (pages pre-rendered; words with boxes for search) ----
{const meta=JSON.parse(fs.readFileSync(path.join(A,'docs/meta.json'),'utf8'));let d='export const DOCS=[\n';
 for(const m of meta){const dir=path.join(A,'docs',(mode==='max'?'max_':'art_')+m.id);const files=fs.readdirSync(dir).sort();
  const pages=m.pages.map((p,i)=>`{w:${p.w},h:${p.h},img:${JSON.stringify(b64(path.join(dir,files[i]),'image/jpeg'))},words:${JSON.stringify(p.words)}}`);
  const pdf=(mode==='max'||mode==='art')?JSON.stringify(b64(`${A}/docs/pdf/${m.id}.pdf`,'application/pdf')):'null';
  d+=`{id:${JSON.stringify(m.id)},title:${JSON.stringify(m.title)},pdf:${pdf},pages:[${pages.join(',')}]},\n`;}
 d+='];\n';fs.writeFileSync(path.join(__dirname,'src/docs_gen.js'),d);}
const r=esbuild.buildSync({entryPoints:[path.join(__dirname,'src/main.js')],bundle:true,minify:true,write:false,format:'iife',target:['es2020'],loader:{'.json':'json'},logLevel:'warning'});
let js=r.outputFiles[0].text.replace(/<\/script/gi,'<\\/script');
const html=fs.readFileSync(path.join(__dirname,'template.html'),'utf8').replace('/*APP*/',()=>js);
const out=PUB?path.join(PD,'index.html'):path.join(__dirname,mode==='max'?'dist/stationfall_max.html':'dist/stationfall.html');
fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,html);
if(PUB){const files=['./','index.html',...fs.readdirSync(path.join(PD,'a')).map(f=>'a/'+f)];
 const sizes={};let total=0;for(const f of files){const p=path.join(PD,f==='./'?'index.html':f);const n=fs.statSync(p).size;sizes[f]=n;if(f!=='./')total+=n;}
 const icons=['icon-192.png','icon-512.png'];for(const f of icons){fs.copyFileSync(path.join(__dirname,'pwa',f),path.join(PD,f));}
 fs.writeFileSync(path.join(PD,'sw.js'),`const V='sf-${Date.now()}',F=${JSON.stringify(files)},SZ=${JSON.stringify(sizes)},TOTAL=${total};
const bc=new BroadcastChannel('sf');let st={done:0,n:F.length,bytes:0,total:TOTAL,ready:false,v:V};
const say=()=>{try{bc.postMessage(st)}catch(e){}};
bc.onmessage=e=>{if(e.data&&e.data.q==='status')say();};
async function load(c){let i=0;const w=async()=>{while(i<F.length){const f=F[i++];const u=f==='./'?'./':f;
 for(let t=0;t<3;t++){try{const r=await fetch(u,{cache:'reload'});if(!r.ok)throw 0;await c.put(u,r.clone());break;}catch(x){if(t===2)throw x;}}
 st.done++;st.bytes+=SZ[f]||0;say();}};await Promise.all([w(),w(),w(),w(),w(),w()]);st.ready=true;say();}
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>load(c)).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>{st.done=F.length;st.bytes=TOTAL;st.ready=true;say();return self.clients.claim();}));});
self.addEventListener('fetch',e=>{e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request)));});`);
 fs.writeFileSync(path.join(PD,'manifest.webmanifest'),JSON.stringify({name:'Stationfall',short_name:'Stationfall',start_url:'./',scope:'./',display:'standalone',background_color:'#05070d',theme_color:'#05070d',icons:[{src:'icon-192.png',sizes:'192x192',type:'image/png',purpose:'any'},{src:'icon-512.png',sizes:'512x512',type:'image/png',purpose:'any'}]}));}
