// In-game document viewer: the original PDFs rendered page by page (offline), with a document selector and word search (highlighted on the page).
import {DOCS} from './docs_gen.js';
const norm=s=>s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
const el=(t,a={},...k)=>{const e=document.createElement(t);for(const x in a){if(x==='class')e.className=a[x];else if(x.startsWith('on'))e.addEventListener(x.slice(2),a[x]);else e.setAttribute(x,a[x]);}for(const c of k)e.append(c);return e;};
let root=null,cur=0,zoom=1,hits=[],hi=-1,io=null;
const IDX=DOCS.map(d=>d.pages.map(p=>p.words.map(w=>norm(w[0]))));
function search(q,all){
  const toks=norm(q).split(/\s+/).filter(Boolean);const out=[];if(!toks.length)return out;
  const docsToSearch=all?DOCS.map((_,i)=>i):[cur];
  for(const di of docsToSearch)DOCS[di].pages.forEach((pg,pi)=>{const ws=IDX[di][pi];
    for(let i=0;i+toks.length<=ws.length;i++){let ok=true;for(let k=0;k<toks.length;k++){if(!ws[i+k].includes(toks[k])){ok=false;break;}}
      if(ok)out.push({d:di,p:pi,i,n:toks.length});}});
  return out;
}
function snippet(h){const w=DOCS[h.d].pages[h.p].words;const a=Math.max(0,h.i-6),b=Math.min(w.length,h.i+h.n+8);return w.slice(a,b).map(x=>x[0]).join(' ');}
function buildPages(box){
  box.innerHTML='';if(io)io.disconnect();
  const d=DOCS[cur];
  io=new IntersectionObserver(es=>{for(const e of es){const im=e.target.querySelector('img');if(!im)continue;if(e.isIntersecting){if(!im.src)im.src=im.dataset.src;}else if(im.src&&Math.abs(e.boundingClientRect.top)>4000){im.removeAttribute('src');}}},{root:box,rootMargin:'1200px 0px'});
  d.pages.forEach((pg,pi)=>{
    const w=el('div',{class:'dpg','data-p':pi});w.style.aspectRatio=pg.w+'/'+pg.h;
    const im=el('img',{alt:'página '+(pi+1)});im.dataset.src=pg.img;w.append(im,el('div',{class:'dno'},'Pág. '+(pi+1)+' / '+d.pages.length));
    box.append(w);io.observe(w);});
  applyZoom(box);paintHits(box);
}
function applyZoom(box){box.querySelectorAll('.dpg').forEach(p=>{p.style.width=(zoom*100)+'%';});}
function paintHits(box){
  box.querySelectorAll('.hl').forEach(x=>x.remove());
  hits.forEach((h,k)=>{if(h.d!==cur)return;const pg=box.querySelector(`.dpg[data-p="${h.p}"]`);if(!pg)return;const ws=DOCS[h.d].pages[h.p].words;
    for(let j=0;j<h.n;j++){const w=ws[h.i+j];pg.append(el('div',{class:'hl'+(k===hi?' cur':''),style:`left:${w[1]/10}%;top:${w[2]/10}%;width:${w[3]/10}%;height:${w[4]/10}%`}));}});
}
function goto(box,h){
  if(h.d!==cur){cur=h.d;root.querySelector('select').value=cur;buildPages(box);}
  else paintHits(box);
  const pg=box.querySelector(`.dpg[data-p="${h.p}"]`);if(pg){const w=DOCS[h.d].pages[h.p].words[h.i];const y=pg.offsetTop+pg.offsetHeight*(w[2]/1000)-box.clientHeight/3;box.scrollTo({top:Math.max(0,y),behavior:'auto'});
    const im=pg.querySelector('img');if(im&&!im.src)im.src=im.dataset.src;}
}
export function openDocs(opts={}){
  if(root)return;
  root=el('div',{id:'docs'});
  const sel=el('select');DOCS.forEach((d,i)=>sel.append(el('option',{value:i},d.title)));
  const q=el('input',{type:'search',placeholder:'Buscar palabra o frase…',autocomplete:'off',autocapitalize:'off'});
  const all=el('input',{type:'checkbox'});const allL=el('label',{class:'dall'},all,' en todos');
  const cnt=el('span',{class:'dcnt'});const prev=el('button',{class:'tbtn'},'◀'),next=el('button',{class:'tbtn'},'▶');
  const zi=el('button',{class:'tbtn'},'＋'),zo=el('button',{class:'tbtn'},'－');
  const list=el('div',{class:'dlist'});
  const dl=el('button',{class:'tbtn',style:'display:none',onclick:async()=>{const d=DOCS[cur];if(!d.pdf)return;const b=await (await fetch(d.pdf)).blob();const u=URL.createObjectURL(b);const a=el('a',{href:u,download:d.id+'.pdf'});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),20000);}},'⬇ PDF');
  const x=el('button',{class:'tbtn',onclick:close},'✕');
  const bar=el('div',{class:'dbar'},sel,q,allL,prev,next,cnt,zo,zi,dl,x);
  const box=el('div',{class:'dbox'});
  root.append(bar,list,box);document.body.append(root);
  function setDl(){const d=DOCS[cur];dl.style.display=d.pdf?'':'none';}
  function run(){hits=search(q.value,all.checked);hi=hits.length?0:-1;list.innerHTML='';
    cnt.textContent=q.value.trim()?hits.length+' resultado(s)':'';
    hits.slice(0,200).forEach((h,k)=>list.append(el('div',{class:'dhit',onclick:()=>{hi=k;goto(box,h);}},`${DOCS[h.d].title.split(' (')[0]} · p.${h.p+1}: ${snippet(h)}`)));
    list.style.display=hits.length?'block':'none';
    if(hits.length)goto(box,hits[0]);else paintHits(box);}
  q.addEventListener('input',()=>{clearTimeout(q._t);q._t=setTimeout(run,180);});q.addEventListener('keydown',e=>{if(e.key==='Enter'){if(hits.length){hi=(hi+1)%hits.length;goto(box,hits[hi]);}}});
  all.addEventListener('change',run);
  next.onclick=()=>{if(hits.length){hi=(hi+1)%hits.length;goto(box,hits[hi]);}};prev.onclick=()=>{if(hits.length){hi=(hi-1+hits.length)%hits.length;goto(box,hits[hi]);}};
  zi.onclick=()=>{zoom=Math.min(3,zoom+0.25);applyZoom(box);};zo.onclick=()=>{zoom=Math.max(0.5,zoom-0.25);applyZoom(box);};
  sel.addEventListener('change',()=>{cur=+sel.value;hits=hits.filter(h=>h.d===cur);hi=hits.length?0:-1;buildPages(box);setDl();box.scrollTop=0;});
  sel.value=cur;buildPages(box);setDl();
  if(opts.query){q.value=opts.query;run();}
  function close(){if(io)io.disconnect();root.remove();root=null;}
}
