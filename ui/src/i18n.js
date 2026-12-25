const SEC=s=>s;
const K={step:'Moverse',pickup:'Recoger',drop:'Soltar',give:'Dar',throw:'Lanzar',attack:'Atacar',rob:'Robar',sabotage:'Sabotear',revive:'Reanimar',breach:'Forzar (Breach)',copy:'Copiar datos',delete:'Borrar datos',robdata:'Robar datos',wait:'Esperar',bribe:'Sobornar',komp:'Kompromat',end:'Terminar',activate:'Activar',renegotiate:'Renegociar',accept:'Aceptar',refuse:'Rechazar',reveal:'Revelar',schro:'Revelar (Schrödinger)',skip:'No revelar',ok:'OK'};
const ACT={Manufacture:'Fabricar',Airlock:'Esclusa',HazardSuppression:'Supresión de peligro',RemoteControl:'Control remoto (Dron)',DataMine:'Minería de datos',Jammers:'Inhibidores',Lockdown:'Cierre (Lockdown)',Meditate:'Meditar',Decontaminate:'Descontaminar',Cameras:'Cámaras',SectionLaunch:'Lanzar cápsula',TimedLaunch:'Lanzamiento temporizado',Transmit:'Transmitir',Grip:'Garra de carga',AbandonShip:'Abandonar la nave',ReleaseProjectX:'Liberar Project X',SelfDestruct:'Autodestrucción',BridgeLaunch:'Lanzar desde el Puente',EjectAntimatter:'Expulsar Antimateria',Repair:'Reparar',RocketWingsLaunch:'Lanzar Rocket Wings',DeathRay:'Rayo de la muerte',DirectSwarm:'Controlar Enjambre',MarkTarget:'Marcar objetivo'};
const AB={telepathy:'Telepatía: actúa con un Humano',hardcopy:'Copia física (NDA)',empBurst:'Pulso EMP',disassembleSection:'Desmontarse: reparar Sección',disassembleRobot:'Desmontarse: reparar Robot',nerveGas:'Gas nervioso',lawyerUp:'Abogado (Lawyer Up)',processServer:'Notificación judicial',infect:'Infectar',mossStep:'Mover Fang Moss',mossEat:'Fang Moss come',investigatorMake:'Investigador: fabricar',investigatorPick:'Investigador: recoger',juryRepairSection:'Jury Rig: reparar Sección',juryRepairRobot:'Jury Rig: reparar Robot',forceful:'Presencia contundente',wormtongue:'Lengua de serpiente',emergencyRevive:'Reanimación de emergencia',feedMe:'¡Aliméntame!',tradecraft:'Oficio (Tradecraft)',rootAccess:'Acceso root'};
export function descOpt(o){
  if(o==null)return '—';if(typeof o==='string'){if(o.startsWith('drag:')){const [s,n]=o.slice(5).split('|');return 'Mover (arrastrando a '+n+') → '+s;}return o;}
  let t=K[o.kind]||o.kind;
  switch(o.kind){
   case 'step':t='Moverse a '+SEC(o.to)+(o.drag?' (arrastrando a '+o.drag+')':'')+(o.free?' · gratis':'');break;
   case 'section':t=(ACT[o.act]||o.act)+(o.to!=null&&typeof o.to==='string'?' → '+o.to:'')+(o.target?' · '+o.target:'')+(o.data?' · '+o.data:'')+(o.item?' · '+o.item:'')+(o.offsite?' → '+o.offsite:'')+(o.section?' · '+o.section:'')+(o.act==='Airlock'&&o.dir==='throw'?' (lanzar)':'')+(o.drag?' (arrastra a '+o.drag+')':'')+(o.free?' · gratis':'');break;
   case 'ability':t=(AB[o.id]||o.id)+(o.target!=null?' · '+o.target:'')+(o.to?' → '+o.to:'')+(o.drop?' (suelta '+o.drop+')':'');break;
   case 'pickup':t='Recoger '+(o.item||'');if(o.free)t+=' · gratis';break;
   case 'drop':t='Soltar '+(o.item||'');if(o.free)t+=' · gratis';break;
   case 'give':t='Dar '+(o.item||o.data||'')+' a '+(o.to||o.target||'');break;
   case 'throw':t='Lanzar '+(o.item||'')+' a '+(o.to||'');break;
   case 'attack':t='Atacar a '+o.target+(o.with?' ('+o.with+')':'');break;
   case 'rob':t='Robar a '+o.target+(o.with?' ('+o.with+')':'');break;
   case 'copy':t='Copiar '+o.data+' a '+o.to;break;
   case 'delete':t='Borrar '+o.data;break;
   case 'robdata':t='Robar datos a '+(o.target||'')+(o.data?' ('+o.data+')':'');break;
   case 'bribe':t=(o.grey?'Soborno gris (Billionaire) a ':'Sobornar a ')+o.target;break;
   case 'komp':t='Usar Kompromat de '+o.target;break;
   case 'activate':t='Activar '+o.name+(o.at?' ('+o.at+')':'');break;
   case 'reveal':t='Revelar identidad: '+String(o.name).split('~')[0];break;
   case 'schro':t='Revelar como '+String(o.name).split('~')[0];break;
   case 'sabotage':t='Sabotear la Sección';break;
   case 'revive':t='Reanimar a '+(o.target||'');break;
   case 'breach':t='Forzar hacia '+(o.to||'');break;
  }
  return t;
}
export const TXT={
 minute:'Minuto',power:{normal:'Energía normal',backup:'Energía de reserva',blackout:'APAGÓN'},
};
