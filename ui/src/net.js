// Peer-to-peer link (WebRTC DataChannel) with manual code exchange: no game server.
// Lock-step model: both browsers run the same deterministic engine; only decisions (choices) travel.
const ICE=[{urls:'stun:stun.l.google.com:19302'}];
async function pack(obj){const s=JSON.stringify(obj);
  if(typeof CompressionStream!=='undefined'){const cs=new Blob([s]).stream().pipeThrough(new CompressionStream('deflate-raw'));const b=new Uint8Array(await new Response(cs).arrayBuffer());let r='';for(const x of b)r+=String.fromCharCode(x);return 'Z'+btoa(r);}
  return 'R'+btoa(unescape(encodeURIComponent(s)));}
async function unpack(code){code=code.trim();const k=code[0],b=atob(code.slice(1));
  if(k==='Z'){const u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);const ds=new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'));return JSON.parse(await new Response(ds).text());}
  return JSON.parse(decodeURIComponent(escape(b)));}
function gathered(pc,ms=5000){return new Promise(res=>{if(pc.iceGatheringState==='complete')return res();const t=setTimeout(res,ms);pc.addEventListener('icegatheringstatechange',()=>{if(pc.iceGatheringState==='complete'){clearTimeout(t);res();}});});}
export class Link{
  constructor(){this.q=[];this.waiters={};this.onclose=null;this.open=false;this.pc=null;this.dc=null;this.openP=new Promise(r=>{this._open=r;});}
  _wire(dc){this.dc=dc;dc.onopen=()=>{this.open=true;this._open();};dc.onclose=()=>{this.open=false;if(this.onclose)this.onclose();};
    dc.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch(x){return;}this._deliver(m);};}
  _deliver(m){if(this.hook&&this.hook(m))return;const k=m.t+(m.k!=null?':'+m.k:'');if(this.waiters[k]){const w=this.waiters[k];delete this.waiters[k];w(m);}else this.q.push([k,m]);}
  send(m){if(this.dc&&this.open)this.dc.send(JSON.stringify(m));}
  // resolves with the next message of type t (key k optional); messages that arrived earlier are queued
  wait(t,k){const key=t+(k!=null?':'+k:'');const i=this.q.findIndex(x=>x[0]===key);if(i>=0)return Promise.resolve(this.q.splice(i,1)[0][1]);return new Promise(r=>{this.waiters[key]=r;});}
  async host(){const pc=this.pc=new RTCPeerConnection({iceServers:ICE});this._wire(pc.createDataChannel('g'));
    pc.onconnectionstatechange=()=>{if(['failed','closed'].includes(pc.connectionState)&&this.onclose)this.onclose();};
    await pc.setLocalDescription(await pc.createOffer());await gathered(pc);return pack({sdp:pc.localDescription});}
  async accept(answerCode){const o=await unpack(answerCode);await this.pc.setRemoteDescription(o.sdp);return this.openP;}
  async join(offerCode){const pc=this.pc=new RTCPeerConnection({iceServers:ICE});pc.ondatachannel=e=>this._wire(e.channel);
    pc.onconnectionstatechange=()=>{if(['failed','closed'].includes(pc.connectionState)&&this.onclose)this.onclose();};
    const o=await unpack(offerCode);await pc.setRemoteDescription(o.sdp);await pc.setLocalDescription(await pc.createAnswer());await gathered(pc);return pack({sdp:pc.localDescription});}
  close(){try{this.dc&&this.dc.close();this.pc&&this.pc.close();}catch(e){}}
}
export const hash=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(36);};
