'use strict';
// Persistent abilities / Reveal Powers resolution helpers (Dossier). id strings match chars.js `ab` / `rv`.
const {C}=require('./chars.js');
function has(S,n,id){
  const d=C[n];if(!d)return false;const c=S.chars[n];
  if(id==='peacekeeper'&&c&&c.pc!=null&&d.rv.includes('authorizedForce'))return false; // Authorized Force: lose Peacekeeper
  if(d.ab.includes(id))return true;
  if(c&&c.pc!=null&&d.rv.includes(id))return true;       // Reveal Powers only once the Character is a PC
  if(S.granted&&S.granted[n]&&S.granted[n].includes(id))return true; // e.g. Bots
  if((id==='juryRig'||id==='tunnelRat')&&talkThroughIt(S,n))return true;
  return false;
}
// Dossier Troubleshooter — Talk Them Through It (Reveal Power): «During your turn, if Troubleshooter is Live, your Conspirators move and act as though they have Jury Rig and Tunnel Rat.»
function talkThroughIt(S,n){
  const tb=S.chars['Troubleshooter'];if(!tb||tb.pc==null||S.cur!==tb.pc||tb.state!=='live'||tb.mesosphere||tb.escaped)return false;
  const c=S.chars[n];if(!c||n==='Troubleshooter')return false;
  return S.active===n&&require('./turn.js').isConsp(S,c,tb.pc);
}
const isType=(n,t)=>C[n]&&C[n].types.includes(t);
// Officer 4.4: Step (or be Dragged) through Locks if not Blackout
function mayPassLocks(S,n){return has(S,n,'officer')&&S.power!=='blackout'||(S.officerGrant||[]).includes(n);}
// Breach as an Action: own ability, or Humans/Robots during Blackout (7.2.2.2)
function mayBreach(S,n){return has(S,n,'breach')||(S.power==='blackout'&&(isType(n,'human')||isType(n,'robot')))||(S.botActivated===n);}
function canVent(S,n){return has(S,n,'tunnelRat')||(S.granted&&S.granted[n]&&S.granted[n].includes('tunnelRat'));}
function isFugitive(S,n){return has(S,n,'fugitive');}
function abilFor(S,n){return {vent:canVent(S,n),officer:mayPassLocks(S,n),breach:mayBreach(S,n),juryRig:has(S,n,'juryRig'),scientist:has(S,n,'scientist'),zeroBorn:has(S,n,'zeroBorn')};}
module.exports={has,mayPassLocks,mayBreach,canVent,isFugitive,abilFor,isType};
