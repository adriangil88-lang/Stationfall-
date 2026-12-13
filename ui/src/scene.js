import * as THREE from 'three';
import {IMG_W,IMG_H,POS,TYPE_COLOR} from './data.js';
const PC=['#e6194b','#3cb44b','#ffe119','#4363d8','#f58231','#911eb4','#46f0f0','#f032e6','#bcf60c'];
const U=100; // 1 unit = 100 board-view px
export const W=IMG_W/U,H=IMG_H/U;
export const toWorld=(p)=>new THREE.Vector3(p[0]/U-W/2,0,p[1]/U-H/2);
export class View{
  constructor(canvas,boardUrl,portraitOf,onTap){
    this.canvas=canvas;this.onTap=onTap;this.portraitOf=portraitOf;
    const r=this.r=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,preserveDrawingBuffer:false});
    r.setPixelRatio(Math.min(2,window.devicePixelRatio||1));r.setClearColor(0x05070d);
    r.shadowMap.enabled=true;
    const sc=this.scene=new THREE.Scene();
    this.cam=new THREE.PerspectiveCamera(42,1,0.1,200);
    this.target=new THREE.Vector3(0,0,0);this.yaw=0;this.pitch=0.95;this.dist=17;
    sc.add(new THREE.AmbientLight(0xffffff,0.85));
    const dl=new THREE.DirectionalLight(0xffffff,0.8);dl.position.set(-6,14,8);dl.castShadow=true;dl.shadow.mapSize.set(1024,1024);
    Object.assign(dl.shadow.camera,{left:-8,right:8,top:12,bottom:-12,near:1,far:40});sc.add(dl);
    const tex=new THREE.TextureLoader().load(boardUrl);tex.anisotropy=8;tex.colorSpace=THREE.SRGBColorSpace;
    const bm=this.board=new THREE.Mesh(new THREE.PlaneGeometry(W,H),new THREE.MeshStandardMaterial({map:tex,roughness:0.9}));
    bm.rotation.x=-Math.PI/2;bm.receiveShadow=true;sc.add(bm);
    // mesa: tablero con grosor sobre una mesa de madera, con luz ambiental cálida y focos
    {const cv=document.createElement('canvas');cv.width=512;cv.height=512;const g=cv.getContext('2d');g.fillStyle='#3a2616';g.fillRect(0,0,512,512);
      for(let i=0;i<260;i++){g.strokeStyle='rgba('+(20+Math.random()*40|0)+','+(10+Math.random()*20|0)+',5,'+(.15+Math.random()*.25)+')';g.lineWidth=1+Math.random()*3;g.beginPath();const y=Math.random()*512;g.moveTo(0,y);g.bezierCurveTo(170,y+(Math.random()*14-7),340,y+(Math.random()*14-7),512,y+(Math.random()*10-5));g.stroke();}
      const tt=new THREE.CanvasTexture(cv);tt.wrapS=tt.wrapT=THREE.RepeatWrapping;tt.repeat.set(6,6);tt.colorSpace=THREE.SRGBColorSpace;
      const table=new THREE.Mesh(new THREE.PlaneGeometry(90,90),new THREE.MeshStandardMaterial({map:tt,roughness:0.75,metalness:0.05}));table.rotation.x=-Math.PI/2;table.position.y=-0.16;table.receiveShadow=true;sc.add(table);
      const slab=new THREE.Mesh(new THREE.BoxGeometry(W+0.25,0.16,H+0.25),new THREE.MeshStandardMaterial({color:0x10131c,roughness:0.6}));slab.position.y=-0.081;slab.receiveShadow=true;slab.castShadow=true;sc.add(slab);
      const warm=new THREE.PointLight(0xffc98a,0.5,60);warm.position.set(-12,10,14);sc.add(warm);const cool=new THREE.PointLight(0x7fb2ff,0.35,60);cool.position.set(10,8,-16);sc.add(cool);
      sc.fog=new THREE.Fog(0x0a0c12,40,90);r.setClearColor(0x0a0c12);}

    this.pawns=new THREE.Group();sc.add(this.pawns);this.marks=new THREE.Group();sc.add(this.marks);this.labels=new THREE.Group();sc.add(this.labels);
    this.texCache={};this.ray=new THREE.Raycaster();this.hits=[];
    this._ctl();this.resize();window.addEventListener('resize',()=>this.resize());
    const loop=()=>{if(!window.__noRender)this.render();requestAnimationFrame(loop);};loop();
  }
  resize(){const w=this.canvas.clientWidth||window.innerWidth,h=this.canvas.clientHeight||window.innerHeight;this.r.setSize(w,h,false);this.cam.aspect=w/h;this.cam.updateProjectionMatrix();}
  render(){const now=performance.now(),dt=Math.min(.1,(now-(this._t||now))/1000);this._t=now;
    if(this.goal){const k=1-Math.pow(0.02,dt*(this.fspeed||1));this.target.lerp(this.goal,k);if(this.gdist)this.dist+=(this.gdist-this.dist)*k;if(this.target.distanceTo(this.goal)<0.02)this.goal=null;}
    const c=this.cam,t=this.target;c.position.set(t.x+this.dist*Math.sin(this.yaw)*Math.cos(this.pitch),t.y+this.dist*Math.sin(this.pitch),t.z+this.dist*Math.cos(this.yaw)*Math.cos(this.pitch));c.lookAt(t);
    const tm=performance.now()/1000;for(const m of this.marks.children)if(m.userData.pulse)m.scale.setScalar(1+0.12*Math.sin(tm*5));
    for(const g of this.pawns.children){const an=g.userData.anim;if(!an)continue;let k=(performance.now()-an.t0)/an.ms;
      if(k>=1){g.position.copy(an.to);g.userData.anim=null;if(this.prevPos)this.prevPos[g.userData.key]=an.to.clone();continue;}
      const e=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;g.position.lerpVectors(an.from,an.to,e);g.position.y=Math.sin(Math.PI*k)*0.45;if(this.prevPos)this.prevPos[g.userData.key]=g.position.clone().setY(0);}
    this.billboard();this.r.render(this.scene,c);}
  setHidden(h){this.hidden=!!h;for(const g of [this.pawns,this.marks,this.labels,this.glob])if(g)g.visible=!this.hidden;}
  _ctl(){
    const cv=this.canvas;let pts=new Map(),moved=0,start=null,last=null,pinch=0;
    const down=e=>{cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,{x:e.clientX,y:e.clientY,b:e.button});if(pts.size===1){moved=0;start={x:e.clientX,y:e.clientY};}last={x:e.clientX,y:e.clientY};};
    const move=e=>{if(!pts.has(e.pointerId))return;const p=pts.get(e.pointerId);const dx=e.clientX-p.x,dy=e.clientY-p.y;
      if(pts.size===1){moved+=Math.abs(dx)+Math.abs(dy);if(p.b===2||e.shiftKey){this._pan(dx,dy);}else{this.yaw-=dx*0.006;this.pitch=Math.max(0.25,Math.min(1.5,this.pitch+dy*0.005));}}
      else if(pts.size===2){const a=[...pts.values()];const o=a.find(q=>q!==p);const d0=Math.hypot(p.x-o.x,p.y-o.y),d1=Math.hypot(e.clientX-o.x,e.clientY-o.y);this.dist=Math.max(4,Math.min(30,this.dist*d0/d1));this._pan(dx/2,dy/2);moved+=10;}
      p.x=e.clientX;p.y=e.clientY;};
    const up=e=>{const p=pts.get(e.pointerId);pts.delete(e.pointerId);if(p&&pts.size===0&&moved<8&&start)this._tap(e.clientX,e.clientY);};
    cv.addEventListener('pointerdown',down);cv.addEventListener('pointermove',move);cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',e=>pts.delete(e.pointerId));
    cv.addEventListener('wheel',e=>{e.preventDefault();this.dist=Math.max(4,Math.min(30,this.dist*(1+e.deltaY*0.001)));},{passive:false});
    cv.addEventListener('contextmenu',e=>e.preventDefault());
  }
  _pan(dx,dy){const s=this.dist*0.0018;const cy=Math.cos(this.yaw),sy=Math.sin(this.yaw);this.target.x-=(dx*cy+dy*sy*0.9)*s*-1;this.target.z-=(-dx*sy+dy*cy*0.9)*s*-1;this.target.x=Math.max(-W/2,Math.min(W/2,this.target.x));this.target.z=Math.max(-H/2,Math.min(H/2,this.target.z));}
  _tap(x,y){const rc=this.canvas.getBoundingClientRect();const nx=((x-rc.left)/rc.width)*2-1,ny=-((y-rc.top)/rc.height)*2+1;
    this.ray.setFromCamera({x:nx,y:ny},this.cam);const pl=new THREE.Plane(new THREE.Vector3(0,1,0),0);const pt=new THREE.Vector3();
    if(!this.ray.ray.intersectPlane(pl,pt))return;
    let best=null,bd=1e9;for(const k of Object.keys(POS)){const w=toWorld(POS[k]);const d=Math.hypot(w.x-pt.x,w.z-pt.z);if(d<bd){bd=d;best=k;}}
    if(bd<(best==='off'||best==='meso'?1.6:0.95))this.onTap(best);}
  flyTo(sec,dist,speed){const w=toWorld(POS[sec]||[IMG_W/2,IMG_H/2]);this.goal=new THREE.Vector3(w.x,0,w.z);this.gdist=dist||null;this.fspeed=speed||1;}
  focus(sec){this.goal=null;const w=toWorld(POS[sec]||[IMG_W/2,IMG_H/2]);this.target.set(w.x,0,w.z);}
  tex(url){if(!this.texCache[url]){const t=new THREE.TextureLoader().load(url);t.colorSpace=THREE.SRGBColorSpace;this.texCache[url]=t;}return this.texCache[url];}
  labelTex(text,color='#fff',bg='rgba(10,14,25,.75)',size=48){const c=document.createElement('canvas');const g=c.getContext('2d');g.font=`bold ${size}px sans-serif`;const w=Math.ceil(g.measureText(text).width)+24;c.width=w;c.height=size+18;g.font=`bold ${size}px sans-serif`;g.fillStyle=bg;g.fillRect(0,0,c.width,c.height);g.fillStyle=color;g.textBaseline='middle';g.fillText(text,12,c.height/2+2);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return {t,w:c.width,h:c.height};}
  clear(g){while(g.children.length){const o=g.children.pop();if(o.material&&o.material.map&&o.material.map.isCanvasTexture)o.material.map.dispose();if(o.geometry)o.geometry.dispose();}}
  // pieces: [{id,name,sec,state,type,idx,n,label,selectable}] placed on stacks per section
  drawPieces(pieces,secInfo,highlights,rival){
    this.clear(this.pawns);this.clear(this.marks);this.clear(this.labels);const newPos={};const moved=new Set(rival&&rival.moves?rival.moves.map(m=>m.name):[]);
    const by={};for(const p of pieces)(by[p.sec]=by[p.sec]||[]).push(p);
    for(const sec of Object.keys(by)){const base=toWorld(POS[sec]||POS.off);const arr=by[sec];const n=arr.length;
      arr.forEach((p,i)=>{
        const ang=(i/Math.max(1,n))*Math.PI*2+0.4,rad=n>1?0.42+0.05*n:0;
        const pos=new THREE.Vector3(base.x+Math.cos(ang)*rad,0,base.z+Math.sin(ang)*rad);
        const g=new THREE.Group();g.position.copy(pos);const key=p.name+'#'+(p.idx||0);g.userData.key=key;newPos[key]=pos.clone();
        const old=this.prevPos&&this.prevPos[key];if(old&&old.distanceTo(pos)>0.05&&!window.__noRender){g.userData.anim={from:old.clone(),to:pos.clone(),t0:performance.now(),ms:this.slideMs||650};g.position.copy(old);}
        if(moved.has(p.name)){const rr=new THREE.Mesh(new THREE.TorusGeometry(0.46,0.05,8,36),new THREE.MeshBasicMaterial({color:0xff9a2e}));rr.rotation.x=Math.PI/2;rr.position.y=0.11;rr.userData.pulse=true;g.add(rr);}
        const col=TYPE_COLOR[p.type]||0x888888;
        const disc=new THREE.Mesh(new THREE.CylinderGeometry(0.3,0.34,0.08,24),new THREE.MeshStandardMaterial({color:col,roughness:0.5,metalness:0.2}));disc.position.y=0.04;disc.castShadow=true;g.add(disc);
        const tex=this.tex(this.portraitOf(p.name));
        const ph=0.95,pw=0.4;
        const card=new THREE.Mesh(new THREE.PlaneGeometry(pw*1.5,ph),new THREE.MeshBasicMaterial({map:tex,transparent:true,side:THREE.DoubleSide}));
        card.position.y=0.07+ph/2+0.02;card.userData.billboard=true;
        if(p.state==='down'){card.userData.flat=true;card.rotation.x=-Math.PI/2+0.15;card.position.set(0,0.12,0);card.material.color.set(0xff9a9a);}
        if(p.selectable){const ring=new THREE.Mesh(new THREE.TorusGeometry(0.4,0.04,8,30),new THREE.MeshBasicMaterial({color:0xffe14a}));ring.rotation.x=Math.PI/2;ring.position.y=0.1;ring.userData.pulse=true;this.marks.add(Object.assign(ring,{position:ring.position.clone().add(pos)}));}
        (p.cubes||[]).forEach((q,ci)=>{const cu=new THREE.Mesh(new THREE.BoxGeometry(0.13,0.13,0.13),new THREE.MeshStandardMaterial({color:PC[q%9],roughness:0.4}));cu.position.set(-0.36-0.15*(ci%3),0.075+0.14*Math.floor(ci/3),0.22);cu.castShadow=true;g.add(cu);});
        if(p.carry||p.bad){const L2=this.labelTex((p.bad||'')+' '+(p.carry||''),'#cfe','rgba(10,25,40,.85)',26);const s2=new THREE.Sprite(new THREE.SpriteMaterial({map:L2.t,depthTest:false}));s2.scale.set(L2.w/170,L2.h/170,1);s2.position.set(pos.x,0.3,pos.z+0.4);s2.renderOrder=6;this.labels.add(s2);}
        g.add(card);g.userData.p=p;this.pawns.add(g);
        if(p.label){const L=this.labelTex(p.label,'#fff','rgba(10,14,25,.8)',34);const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:L.t,depthTest:false}));sp.scale.set(L.w/230,L.h/230,1);sp.position.set(pos.x,1.15,pos.z);sp.renderOrder=5;this.labels.add(sp);}
      });}
    this.prevPos=newPos;
    // rival trail: arrows from → to, ring at origin (orange) and destination (green), action labels
    if(rival){for(const m of rival.moves||[]){if(!POS[m.from]||!POS[m.to]||m.from===m.to)continue;const a=toWorld(POS[m.from]),b=toWorld(POS[m.to]);
        const mid=a.clone().lerp(b,.5);mid.y=0.55+a.distanceTo(b)*0.12;a.y=b.y=0.12;
        const curve=new THREE.QuadraticBezierCurve3(a,mid,b);const tube=new THREE.Mesh(new THREE.TubeGeometry(curve,24,0.04,6),new THREE.MeshBasicMaterial({color:0xff9a2e}));this.marks.add(tube);
        const dir=b.clone().sub(curve.getPoint(0.92)).normalize();const cone=new THREE.Mesh(new THREE.ConeGeometry(0.13,0.3,12),new THREE.MeshBasicMaterial({color:0xff9a2e}));cone.position.copy(b);cone.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),dir);this.marks.add(cone);
        const r0=new THREE.Mesh(new THREE.RingGeometry(0.36,0.44,32),new THREE.MeshBasicMaterial({color:0xff9a2e,transparent:true,opacity:.85,side:THREE.DoubleSide}));r0.rotation.x=-Math.PI/2;r0.position.set(a.x,0.05,a.z);this.marks.add(r0);
        const r1=new THREE.Mesh(new THREE.RingGeometry(0.42,0.56,32),new THREE.MeshBasicMaterial({color:0x4aff9e,transparent:true,opacity:.95,side:THREE.DoubleSide}));r1.rotation.x=-Math.PI/2;r1.position.set(b.x,0.05,b.z);r1.userData.pulse=true;this.marks.add(r1);}
      for(const a of rival.acts||[]){if(!POS[a.sec])continue;const base=toWorld(POS[a.sec]);const L=this.labelTex(a.text,'#1a1000','rgba(255,170,60,.92)',30);const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:L.t,depthTest:false}));sp.scale.set(L.w/140,L.h/140,1);sp.position.set(base.x,1.7,base.z);this.labels.add(sp);}}
    // section markers (hazards, damage, items)
    for(const [sec,inf] of Object.entries(secInfo)){const base=toWorld(POS[sec]||POS.off);if(!inf.text)continue;
      const L=this.labelTex(inf.text,'#ffd','rgba(30,10,10,.78)',30);const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:L.t,depthTest:false}));sp.scale.set(L.w/140,L.h/140,1);sp.position.set(base.x,0.12,base.z+0.52);sp.renderOrder=4;this.labels.add(sp);}
    for(const sec of highlights||[]){const base=toWorld(POS[sec]||POS.off);
      const ring=new THREE.Mesh(new THREE.RingGeometry(0.42,0.52,32),new THREE.MeshBasicMaterial({color:0x4aff9e,transparent:true,opacity:0.9,side:THREE.DoubleSide}));ring.rotation.x=-Math.PI/2;ring.position.set(base.x,0.06,base.z);ring.userData.pulse=true;this.marks.add(ring);}
  }
  // fichas globales (energía, cámaras, inhibidores, minuto, abandono, sospecha, traición…): [{at:[x,y] en px de la imagen del tablero, text, color, h}]
  drawGlobals(list){
    if(!this.glob){this.glob=new THREE.Group();this.scene.add(this.glob);}this.clear(this.glob);
    const K=IMG_W/1536;
    for(const t of list){const w=toWorld([t.at[0]*K,t.at[1]*K]);const y=(t.y||0);
      const m=new THREE.Mesh(t.cube?new THREE.BoxGeometry(0.2,0.2,0.2):new THREE.CylinderGeometry(t.r||0.2,t.r||0.2,0.07,24),new THREE.MeshStandardMaterial({color:t.color||'#ddd',roughness:0.35,metalness:0.25,emissive:t.glow?new THREE.Color(t.color):0x000000,emissiveIntensity:t.glow?0.35:0}));
      m.position.set(w.x,0.05+y+(t.cube?0.1:0),w.z);m.castShadow=true;this.glob.add(m);
      if(t.text){const L=this.labelTex(t.text,'#fff','rgba(10,14,25,.82)',t.size||26);const sp=new THREE.Sprite(new THREE.SpriteMaterial({map:L.t,depthTest:false}));sp.scale.set(L.w/190,L.h/190,1);sp.position.set(w.x,0.38+y,w.z);sp.renderOrder=7;this.glob.add(sp);}}
    this.glob.visible=!this.hidden;
  }
  billboard(){for(const g of this.pawns.children)for(const c of g.children)if(c.userData.billboard&&!c.userData.flat){c.rotation.y=this.yaw;}}
}
