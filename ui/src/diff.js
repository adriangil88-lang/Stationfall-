// Describe the automatic consequences of an action BEFORE they occur (preview on a cloned state): used for the "popup + OK" announcements.
const SAME=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function describe(S0,S1,actor){
  const L=[];
  if(S1.minute!==S0.minute&&!S1.over)L.push(`El Minuto avanza: ${S0.minute} → ${S1.minute}.`);
  if(!S0.abandon&&S1.abandon)L.push('¡ABANDONAR LA NAVE! Se retiran todos los Cierres (Locks) y se habilitan las cápsulas.');
  if(!S0.projx.released&&S1.projx.released)L.push(`Project X se libera: ${S1.projx.card}.`);
  if(S0.power!==S1.power)L.push(`Energía: ${S0.power} → ${S1.power}.`);
  if(S0.cameras!==S1.cameras)L.push(`Cámaras ${S1.cameras?'ENCENDIDAS':'APAGADAS'}.`);
  if(S0.jammers!==S1.jammers)L.push(`Inhibidores ${S1.jammers?'ENCENDIDOS':'APAGADOS'}.`);
  for(const k of Object.keys(S1.sections)){const a=S0.sections[k],b=S1.sections[k];if(!a){L.push(`Aparece la Sección ${k}.`);continue;}
    if(a.damaged!==b.damaged)L.push(`${k}: ${b.damaged?'se DAÑA':'se REPARA'}.`);
    if((a.hazard||null)!==(b.hazard||null))L.push(`${k}: peligro ${a.hazard||'ninguno'} → ${b.hazard||'ninguno'}.`);
    if(!a.launched&&b.launched)L.push(`${k}: la cápsula se LANZA.`);
    if(!a.annihilated&&b.annihilated)L.push(`${k}: ANIQUILADA.`);
    if(!SAME(a.locked,b.locked))L.push(`${k}: cambian los Cierres.`);}
  for(const n of Object.keys(S1.chars)){const a=S0.chars[n],b=S1.chars[n];
    if(a.state!==b.state)L.push(`${n}: ${a.state} → ${b.state}.`);
    if(n!==actor&&a.at!==b.at&&!(b.pieces))L.push(`${n} se mueve: ${a.at} → ${b.at}.`);
    if(!a.mesosphere&&b.mesosphere)L.push(`${n} queda en la Mesosfera (cuenta como Escapado).`);
    if(!a.escaped&&b.escaped)L.push(`${n} ESCAPA.`);
    if(!a.contaminated&&b.contaminated)L.push(`${n} se Contamina.`);
    const ca=Object.values(a.infl||{}).reduce((x,y)=>x+y,0),cb=Object.values(b.infl||{}).reduce((x,y)=>x+y,0);
    if(cb<ca&&a.state===b.state)L.push(`${n}: cubos de Influencia pasan a Traición.`);}
  S1.players.forEach((P,i)=>{const Q=S0.players[i];if(Q.status!==P.status)L.push(`Jugador ${i+1}: ${Q.status} → ${P.status}.`);
    const bb=(S1.betrayal[i]||0)-(S0.betrayal[i]||0);if(bb>0)L.push(`Jugador ${i+1}: +${bb} cubo(s) en la caja de Traición.`);});
  if(S0.monster&&S1.monster&&(S0.monster.at!==S1.monster.at||S0.monster.state!==S1.monster.state))L.push(`Monstruo: ${S0.monster.at} (${S0.monster.state}) → ${S1.monster.at} (${S1.monster.state}).`);
  if(S0.markers.length!==S1.markers.length)L.push('Se resuelven marcadores de tiempo.');
  if(!S0.detonated&&S1.detonated)L.push('¡La ANTIMATERIA detona!');
  if(S1.reentryFireball)L.push('¡Bola de fuego en la reentrada! La partida termina.');
  if(S1.over&&!S0.over&&!S1.reentryFireball)L.push('Fin de la partida: se procede a Stationfall.');
  return L;
}
export function needsTable(S0,S1){
  return S1.reentryFireball!==undefined&&S0.minute===1&&S1.minute===0?{title:'Tabla de Reentrada',rows:[['Resultado 1 o 2 (2 de 3)','La nave entra sin incidentes'],['Resultado 3 (1 de 3)','Bola de fuego: fin de la partida']],hit:S1.reentryFireball?'Resultado 3':'Resultado 1 o 2'}:null;
}
