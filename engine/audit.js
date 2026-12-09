'use strict';
// Rules audit: self-play games with invariant checks after every engine step. usage: node audit.js [games] [players]
const fs=require('fs');const AI=require('./ai.js');const {playGame,mulberry}=require('./selfplay.js');
const C=require('./chars.js');const CH=C.C;const B=require('../data/board.json');
const MAIN=require.main===module;const G=MAIN?(+process.argv[2]||200):0,NP=MAIN?(+process.argv[3]||0):0;
const M=n=>new AI.Model(JSON.parse(fs.readFileSync('../models/'+n+'.json')));
const models={easy:M('easy'),medium:M('medium'),hard:M('hard')};
if(process.env.POLICY==='random'){for(const k of Object.keys(models))models[k]=new AI.Model({});}
const viol={},cover={};const note=(k,ex)=>{(viol[k]=viol[k]||{n:0,ex:ex}).n++;};
const HAZ=[null,'fire','asphyxiation','radiation',undefined,false];
let secNames=new Set();
function check(S,d,ch,phase,pre){
  secNames=new Set(Object.keys(S.sections));
  if(phase==='pre'&&process.env.FORCEPX&&!S._px){S._px=1;const PXm=require('./projx.js');S.projx.card=PXm.CARDS[(S.seed|0)%PXm.CARDS.length];try{require('./systems.js').damage(S,'Vault X');}catch(e){}if(S.projx.card==='Robotic Assassin')S.projx.markOn=Object.values(S.chars).find(c=>c.state==='live'&&c.at!=='off').name;}
  if(phase==='pre'&&process.env.OFFICERS&&!S._of){S._of=1;const AB0=require('./abilities.js');let k=0;for(const c of Object.values(S.chars))if(AB0.has(S,c.name,'officer')&&c.state==='live'&&((S.seed|0)+k++)%2===0)c.at='Bridge';}
  if(phase==='pre'){const snap={minute:S.minute,items:{}};if(d&&d.type==='act'&&ch&&ch.kind&&S.active){const a=S.chars[S.active];snap.a={name:a.name,at:a.at,items:a.items.slice(),data:a.data.slice(),state:a.state,secItems:S.sections[a.at]?S.sections[a.at].items.slice():[],secDamaged:S.sections[a.at]&&S.sections[a.at].damaged};const t=ch.target||ch.to||ch.from;const tc=t&&S.chars[t];if(tc)snap.t={name:t,at:tc.at,items:tc.items.slice(),state:tc.state};}for(const c of Object.values(S.chars)){const eachP=c.pieces?c.pieces.map(p=>p):[c];for(const p of (c.pieces?(require('./clones.js').store(c),c.pieces):[c]))for(const it of p.items||[])snap.items[it]=(snap.items[it]||0)+1;}return snap;}
  if(S.minute>pre.minute)note('minute increased',S.minute);
  if(pre&&pre.a&&ch&&ch.kind&&!S.pending&&S.phase!=='consent'&&!(S.q&&S.q.length)&&!['bribe','komp'].includes(ch.kind)){const a=S.chars[pre.a.name],k=ch.kind,cnt=(arr,x)=>arr.filter(i=>i===x).length;
    if(k==='pickup'&&ch.from==='section'&&!(a.items.length===pre.a.items.length+1&&cnt(a.items,ch.item)===cnt(pre.a.items,ch.item)+1)&&!/^K:/.test(ch.item))note('pickup did not add item',ch.item);
    if(k==='pickup'&&ch.from==='section'&&!/^K:/.test(ch.item)&&S.sections[pre.a.at]&&cnt(S.sections[pre.a.at].items,ch.item)!==cnt(pre.a.secItems,ch.item)-1)note('pickup did not remove from section',ch.item);
    if(k==='drop'&&cnt(a.items,ch.item)!==cnt(pre.a.items,ch.item)-1)note('drop did not remove item',ch.item);
    if(k==='give'&&S.chars[ch.to]&&!S.chars[ch.to].pieces&&cnt(S.chars[ch.to].items,ch.item)!==cnt(pre.t.items,ch.item)+1)note('give did not transfer',ch.item);
    if(k==='revive'&&S.chars[ch.target].state!=='live')note('revive left target not live',ch.target);
    if(k==='attack'&&!S.chars[ch.target].pieces&&S.chars[ch.target].state==='live'&&!['Rat'].includes(ch.target))note('attack left target live',ch.target+' by '+pre.a.name);
    if(k==='sabotage'&&!S.sections[pre.a.at].damaged&&!pre.a.secDamaged)note('sabotage did not damage',pre.a.at);
    if(k==='step'&&a.at===pre.a.at&&a.state==='live'&&!ch.to)note('step no movement',pre.a.name);
    if(k==='step'&&ch.to&&a.at!==ch.to&&a.state==='live'&&a.at!=='Outer Space')note('step ended elsewhere than target',pre.a.name+' '+a.at+' vs '+ch.to);
    if(pre.a.state==='down'&&!['wait','end','step','ability','skip','ok','section'].includes(k))note('Down char took action '+k,pre.a.name);
  }

  if(ch&&d&&d.type==='action'&&S.active){const a=S.chars[S.active];}
  for(const c of Object.values(S.chars)){
    const ps=c.pieces?(require('./clones.js').store(c),c.pieces):[c];
    for(const p of ps){
      const lim=((CH[c.name]&&CH[c.name].itemLimit)||(c.pieces?2:3));
      if(!['annihilated','escaped'].includes(p.state)&&p.at&&!secNames.has(p.at)&&!['Outer Space','off'].includes(p.at))note('bad location '+p.at,c.name);
      if(p.items&&p.items.length>lim+1)note('item limit exceeded',c.name+':'+p.items.length+'/'+lim);
      if(p.state==='escaped'&&p.at!=='Outer Space'&&p.at!=='off'&&!p.escaped&&!p.mesosphere&&p.state!=='escaped')note('escape inconsistent',c.name);
      if(p.state==='annihilated'&&p.items&&p.items.length&&!c.pieces)note('annihilated holds items',c.name);
      if(typeof p.contaminated!=='boolean'&&p.contaminated!=null)note('contaminated not bool',c.name);
    }
    if(!['live','down','annihilated','escaped'].includes(c.state))note('bad state '+c.state,c.name);
    let tot=0;for(const k in c.infl)tot+=c.infl[k];
    if(tot<0)note('negative influence',c.name);
  }
  // cube conservation per player
  for(const P of S.players){let on=0;for(const c of Object.values(S.chars))on+=(c.infl&&c.infl[P.id])||0;const bet=(S.betrayal&&S.betrayal[P.id])||0;
    const tot=P.cubes+on+bet+(P.bribe==='unused'?0:0);
    if(!P.__t)P.__t=tot;else if(Math.abs(tot-P.__t)>0)note('cube count changed',P.id+':'+P.__t+'->'+tot);}
  for(const [n,sec] of Object.entries(S.sections)){if(sec.pod){let k=0;for(const c of Object.values(S.chars)){const ps=c.pieces?c.pieces:[c];for(const p of ps)if(p.at===n&&!['annihilated','escaped'].includes(p.state)&&((CH[c.name.split('~')[0]]||{types:[]}).types.some(t=>t==='human'||t==='robot')))k++;}if(k>(sec.cap||3))note('pod over capacity '+n,k+'>'+(sec.cap||3));}}
  if(S.acts<0)note('negative actions',S.acts);
  if(S.sections)for(const [n,s] of Object.entries(S.sections)){if(s.hazard&&!['fire','asphyxiation','radiation','vacuum','contamination'].includes(s.hazard))note('unknown hazard '+s.hazard,n);}
  if(S.antimatter&&typeof S.antimatter==='object'&&S.antimatter.pos!=null&&(S.antimatter.pos<0))note('antimatter pos neg','');
  const ids=new Set(),pcs=Object.values(S.chars).filter(c=>c.pc!=null).map(c=>c.pc+':'+c.name);
  // action legality: chosen action must be in offered options
  if(d&&d.options&&ch&&typeof ch==='object'&&!d.options.includes(ch)&&!d.options.some(o=>JSON.stringify(o)===JSON.stringify(ch)))note('chosen option not offered',d.type);
  if(d&&d.id)cover['q:'+d.id]=(cover['q:'+d.id]||0)+1;
  cover[d&&d.type]=(cover[d&&d.type]||0)+1;
  if(d&&ch&&ch.kind)cover['act:'+ch.kind+(ch.id?':'+ch.id:'')+(ch.act?'~'+ch.act:'')]=(cover['act:'+ch.kind+(ch.id?':'+ch.id:'')+(ch.act?'~'+ch.act:'')]||0)+1;
}

// ---- rule-tagged checks (Reference Manual numbering) ----
const AX=require('./actions.js'),CLm=require('./clones.js');
const RC={};const R=(id,ok,ex)=>{RC[id]=RC[id]||{tested:0,fail:0};RC[id].tested++;if(!ok){RC[id].fail++;note('RULE '+id,ex);}};
const lim=(S,n)=>AX.itemLimit(S,n);

const BRD=require('../data/board.json');const POWERS=Object.keys(BRD.sections).filter(k=>BRD.sections[k].power);
const corr=new Set();for(const [a,b] of BRD.corridors){corr.add(a+'|'+b);corr.add(b+'|'+a);}
const ventOnly=new Set();for(const [a,b] of BRD.vents){if(!corr.has(a+'|'+b)){ventOnly.add(a+'|'+b);ventOnly.add(b+'|'+a);}}
function stateRules(S,phase){
  if(phase!=='post'||(S.q&&S.q.length)||S.pending)return;
  const nd=POWERS.filter(p=>S.sections[p]&&S.sections[p].damaged).length;
  R('7.2 power status',S.power===(nd>=2?'blackout':nd===1?'backup':'normal'),S.power+' dam='+nd);
  R('7.2.1.1 cameras/jammers OFF off normal power',S.power==='normal'||(!S.cameras&&!S.jammers),S.power+' cam='+S.cameras+' jam='+S.jammers);
  R('7.2.2.1 blackout triggers Abandon Ship',S.power!=='blackout'||S.abandon,'');
  R('7.1.2 Minute 1 triggers Abandon Ship',S.minute>1||S.abandon,'minute '+S.minute);
  R('5.1.7.2 Outer Space never damaged',!(S.sections['Outer Space']&&S.sections['Outer Space'].damaged),'');
  for(const [n,sec] of Object.entries(S.sections)){
    if(sec.hazard==='fire')R('6.5 fire damages its Section',sec.damaged,n);
    for(const k of Object.keys(sec.locked||{}))if(sec.locked[k])R('5.4.3 vents cannot be Locked',!ventOnly.has(n+'|'+k),n+'-'+k);
  }
  R('7.3.1 armed Antimatter triggers Abandon Ship',!S.antimatter||!S.antimatter.armed||S.abandon,'');
  if(S.abandon&&S.power!=='blackout'){}
  for(const c of Object.values(S.chars)){const nm=c.name.split('~')[0];const ps=c.pieces?(CLm.store(c),c.pieces):[c];
    for(const p of ps){if(p.state!=='live'||!S.sections[p.at]||p.mesosphere||p.escaped)continue;const hz=S.sections[p.at].hazard;if(!hz||!AX.isType(nm,'human'))continue;
      const hel=(p.items||[]).some(i=>/^Helmet/.test(i));R('6.1 Unhelmeted Humans at a Hazard are Down',hel||require('./abilities.js').has(S,c.name,'adrenaline'),nm+' @'+p.at+' '+hz);}}
}
function ruleChecks(S,d,ch,phase,pre){
  stateRules(S,phase);

  // ---- ability-linked checks (Character Dossier) ----
  if(phase==='pre'&&d&&d.options){const AB=require('./abilities.js');const act=d.type==='act'&&S.active?S.chars[S.active]:null;
    for(const o of d.options){if(!o||typeof o!=='object')continue;
      if(o.kind==='bribe'&&o.target){R('Dossier Rich: cannot be Bribed',!AB.has(S,o.target.split('~')[0],'rich'),o.target);R('Dossier Paranoid: cannot be Bribed',!AB.has(S,o.target.split('~')[0],'paranoid'),o.target);}
      if((o.kind==='attack'||o.kind==='rob')&&o.with==='Bludgeon'&&o.target)R('Dossier Armored: not Attacked/Robbed with Bludgeon',!AB.has(S,o.target.split('~')[0],'armored'),o.target);
      if(o.kind==='rob'&&o.target)R('Dossier Pride: cannot be Robbed',!AB.has(S,o.target.split('~')[0],'pride'),o.target);
      if(act&&o.kind==='sabotage'&&o.tp==null)R('Dossier Peacekeeper: may not Sabotage',!AB.has(S,act.name,'peacekeeper'),act.name);
      if(act&&o.kind==='attack'&&AB.has(S,act.name,'peacekeeper')&&o.target&&S.chars[o.target]&&o.tp==null){const t=S.chars[o.target];const tn=t.name.split('~')[0];const pcT=t.pc!=null;const P=pcT?S.players[t.pc]:null;
        R('Dossier Peacekeeper: only Attack Fugitives, Monsters or non-Innocent PCs',AB.has(S,tn,'fugitive')||AX.isType(tn,'monster')||(P&&P.status!=='innocent'),act.name+'->'+tn);}
    }
    if(d.type==='influence'&&d.targets){const pl=S.players[d.player];for(const t of d.targets){const tn=t.split('~')[0];
      if(AB.has(S,tn,'paranoid')){const co=Object.values(S.chars).some(c=>c.at===S.chars[t].at&&c.state!=='annihilated'&&((c.infl&&c.infl[d.player])>0||c.pc===d.player||c.pc2===d.player));R('Dossier Paranoid: Influence needs a Colocated Conspirator',co,t+' for player '+d.player);}}}
  }
  if(phase==='pre'&&d&&d.options&&d.type==='act'&&S.active){
    const a=S.chars[S.active];if(!a)return;
    for(const o of d.options){if(!o||!o.kind||o.tp!=null)continue;
      if(o.kind==='pickup'&&o.from==='section'&&!/^K/.test(o.item)&&o.item!=='Kompromat')R('12.2.2',a.items.length<lim(S,a.name)||o.swap||o.drop,a.name+' '+a.items.length+'/'+lim(S,a.name));
      if(o.kind==='give'&&S.chars[o.to])R('12.4.2',S.chars[o.to].items.length<lim(S,o.to),o.to+' full');
      if(o.kind==='give'&&S.chars[o.to])R('12.4.1',S.chars[o.to].at===a.at,'give not colocated');
      if(o.kind==='throw'){const ok=(S.sections[a.at]&&AX.legalSteps?true:true);const adj=(AX.ADJ&&AX.ADJ[a.at])||null;R('12.5.1/12.5.2',!adj||adj.some(e=>(e.to||e)===o.to&&e.via!=='vent'&&!e.locked),a.at+'->'+o.to);}
      if(o.kind==='revive'&&S.chars[o.target]){const t=S.chars[o.target];const hum=AX.isType(t.name.split('~')[0],'human');const hz=S.sections[t.at]&&S.sections[t.at].hazard;R('12.11.2',!(hum&&!AX.helmeted(S,t.name)&&hz),t.name+' in '+hz);R('12.11.1',t.state==='down'&&t.at===a.at,t.name);}
      if(o.kind==='rob'||o.kind==='robdata'){const t=S.chars[o.target];R('12.2.4',t&&t.at===a.at,'steal not colocated');}
      if(o.kind==='section'&&S.sections[a.at]){const secd=S.sections[a.at],bd=BRD.sections[a.at]||{};const AB=require('./abilities.js');
        const consoleAct=['HazardSuppression','Jammers'].includes(o.act);
        if(consoleAct){const ok=(bd.console&&!secd.damaged)||AB.has(S,a.name,'hacker')||(S.sub&&S.sub.kind==='remote')||(S.stack&&S.stack.length)||a.name==='Digital Assistant';R('11.6 Console Actions need an undamaged Console Section',ok,a.name+' @'+a.at+' '+o.act);}
        else if(!['RemoteControl','DirectSwarm','Lockdown','DataMine','MarkTarget','DeathRay'].includes(o.act)&&!(S.sub&&S.sub.kind==='remote')){R('5.1.4 Damaged Section Actions disabled',!secd.damaged||o.act==='TimedLaunch',a.name+' @'+a.at+' '+o.act);R('7.2.2.1 Blackout disables Section Actions',S.power!=='blackout'||['TimedLaunch','Airlock'].includes(o.act),o.act);}
        if(o.act==='Meditate')R('13.10.2 Meditate in Therapy Garden by a PC',a.at==='Therapy Garden'&&a.pc!=null,a.name);
        if(o.act==='Repair')R('13.11 Repair in Machine Shop on Colocated Down Robot',a.at==='Machine Shop',a.at);
        if(o.act==='Transmit')R('13.2.2 Transmit in Array Control',a.at==='Array Control',a.at);
        if(o.act==='Decontaminate')R('13.4.2 Decontaminate in Tanks',a.at==='Tanks',a.at);
        if(o.act==='Cameras')R('13.14 Cameras in Security Station',a.at==='Security Station',a.at);
        if(['AbandonShip','ReleaseProjX','SelfDestruct','BridgeLaunch'].includes(o.act)){const off=require('./abilities.js').has(S,a.name,'officer')||(S.officerGrant||[]).includes(a.name);const okSec=o.act==='ReleaseProjX'?['Bridge','Cryo Lab'].includes(a.at):a.at==='Bridge';R('13.1/13.3/13.8/13.12 Officer action needs Officer in Bridge (Cryo Lab for Release)',off&&okSec,a.name+' '+a.at+' '+o.act);}
        if(o.act==='BridgeLaunch')R('13.8.1 Bridge Launch needs Abandon Ship',S.abandon,'');
        if(o.act==='Manufacture'&&o.item)R('13.9.2 Manufacture blocked at Item Limit',a.items.length<lim(S,a.name),a.name+' '+a.items.length);
        if(o.act==='Airlock')R('13.13.3 no Airlock from Outer Space into Damaged Section',!(a.at==='Outer Space'&&o.to&&S.sections[o.to]&&S.sections[o.to].damaged),a.at+'->'+o.to);
      }
      if(o.kind==='attack'){const t=S.chars[o.target];R('12.8 attack colocated',t&&t.at===a.at,o.target);}
      if(o.kind==='copy'&&S.chars[o.to]&&!S.jammersOff)R('12.6.1',S.chars[o.to].at===a.at||S.jammers===false,o.to);
    }
    R('4.6.2/11.1',a.state!=='down'||d.options.every(o=>!o||['wait','end','ok','ability','section','skip','bribe','komp','reveal','schro','renegotiate','accept','refuse'].includes(o.kind)||o.piece!=null),'down char offered '+JSON.stringify(d.options.filter(o=>o&&!['wait','end','ok','ability','section','skip','bribe','komp','reveal','schro','renegotiate','accept','refuse'].includes(o.kind)&&o.piece==null).slice(0,3))+' '+a.name);
    R('13.13.3',a.at!=='Outer Space'||d.options.every(o=>!o||o.kind!=='breach'),'');
  }
  if(d&&d.options&&d.type!=='act'){for(const o of d.options)if(o&&o.kind==='bribe'){const P=S.players[d.player];const t=S.chars[o.target];if(t&&P&&!P.revealed)R('15.5.4.4',!(t.pc===d.player||t.pc2===d.player),'bribe own PC '+o.target);}}
  if(phase==='post'){
    for(const c of Object.values(S.chars)){const nm=c.name.split('~')[0];
      R('4.5.3',c.items.length<=lim(S,c.name),c.name+' '+c.items.length+'/'+lim(S,c.name));
    }
    if(S.variant==='team'||S.variant==='two')R('18.3',!(S.revealAct&&S.revealAct.schro),'');
    if(S.over&&S.final){}
  }
}

const check0=check;function checkAll(S,d,ch,ph,pre){const r=check0(S,d,ch,ph,pre);ruleChecks(S,d,ch,ph,pre);return r;}
module.exports={check:checkAll,viol,RC};
const rnd=mulberry(777);const lv=['easy','medium','hard'];let stuck=0,sumSteps=0,wins={},tie=0,bad=0,crash=0,ends={};
for(let g=0;g<G;g++){
  const np=NP||[2,3,4,4,4,5,6][g%7];const level=lv[g%3];
  try{
    const {S,res,steps}=playGame(Object.assign({players:np,seed:50000+g},JSON.parse(process.env.OPTS||'{}')),[models[level]],[level],rnd,false,12000,{onStep:checkAll});
    for(const e of S.log)if(e&&e.e)cover['log:'+e.e]=(cover['log:'+e.e]||0)+1;
    sumSteps+=steps;if(steps>=12000){stuck++;note('hit step cap',np+'p seed '+(50000+g));}
    if(!S.over)note('game not over',np+'p seed '+(50000+g));
    if(!res.winners||!res.winners.length)note('no winner','seed '+(50000+g));
    if(res.winners&&res.winners.length>1)tie++;
    for(const r of res.results){if(r.total!==r.primary+r.bonus+r.bribes-r.penalty)note('score arithmetic',r.p);if(!isFinite(r.total))note('score NaN',r.p);}

    // independent re-computation of Bonus / Bribes / Penalty / Winners (16.4.5-16.4.9)
    {const SCm=require('./scoring.js'),CHm=require('./chars.js');const CHH=CHm.C;
     for(const P of S.players){const r=res.results[P.id];const pc=S.chars[P.pcName];
       let outside=0;for(const c of Object.values(S.chars))outside+=(c.infl[P.id]||0);outside+=(S.betrayal[P.id]||0);
       const pen=Math.max(0,outside-CHH[P.pcName].infl);R('16.4.7 penalty',r.penalty===pen,P.pcName+' '+r.penalty+' vs '+pen);
       let b=0;if(P.bribe==='unused'&&P.pcName!=='Billionaire')b++;
       const mult={Boarder:2,Consort:2,Inspector:2,Billionaire:0}[P.pcName]??((P.pcName==='Doctor'&&P.doctorId!=='jekyll')?2:1);
       const on=(pc.bribesOn||[]).filter(q=>q!==P.id&&!(S.variant==='two'&&S.owner[q]===S.owner[P.id])).length;b+=mult*on;
       R('16.4.6 bribes',r.bribes===b,P.pcName+' '+r.bribes+' vs '+b);
       R('16.4 total arithmetic',r.total===r.primary+r.bonus+r.bribes-r.penalty,'');}
     if(!S.variant){const OKG=['Boarder','Cyborg','Digital Assistant','Engineer','Telepathic Rat'];
       const el=S.players.filter(P=>P.status!=='guilty'||OKG.includes(P.pcName)).map(P=>({id:P.id,t:res.results[P.id].total,be:S.betrayal[P.id]||0,cu:P.cubes}));
       el.sort((x,y)=>y.t-x.t||x.be-y.be||y.cu-x.cu);const nW=S.realPlayers>=9?3:S.realPlayers>=6?2:1;let exp;
       if(nW===1&&el.length){const t=el[0];exp=el.filter(x=>x.t===t.t&&x.be===t.be&&x.cu===t.cu).map(x=>x.id);}else exp=el.slice(0,nW).map(x=>x.id);
       R('16.4.8/16.4.9/17.4/17.5 winners',JSON.stringify(exp.sort())===JSON.stringify(res.winners.slice().sort()),'exp '+exp+' got '+res.winners);
       R('16.4.8 winner is not Guilty',res.winners.every(w=>S.players[w].status!=='guilty'||OKG.includes(S.players[w].pcName)),'');}
    }
    ends[S.endReason||S.minute]=(ends[S.endReason||S.minute]||0)+1;
  }catch(e){crash++;note('CRASH '+String(e.message).slice(0,80),(e.stack||'').split('\n')[1]||'');}
}
if(MAIN){console.log('games',G,'avg steps',(sumSteps/G)|0,'crashes',crash,'ties',tie,'stuck',stuck);
console.log('VIOLATIONS',Object.keys(viol).length?JSON.stringify(viol,null,1):'none');
console.log('RULE COVERAGE (tested/fail):',Object.keys(RC).sort().map(k=>k+' '+RC[k].tested+'/'+RC[k].fail).join(' | '));
const act=Object.keys(cover).filter(k=>k.startsWith('act:')).length;console.log('distinct action kinds/ids exercised',act);
fs.writeFileSync('/tmp/audit_cover.json',JSON.stringify(cover,null,1));

const FX=require('./effects.js');const hid=Object.keys(FX.handlers||{}).concat(Object.keys(require('./projx.js').H||{}));
console.log('handlers never reached as a decision/notice:',hid.filter(h=>!cover['q:'+h]).join(' '));
console.log('log event kinds seen:',Object.keys(cover).filter(k=>k.startsWith('log:')).length);
}
