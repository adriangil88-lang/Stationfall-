'use strict';
// Characters de tipo Item (4.2.1): Telepathic Rat. Dossier: «Character Type: Item» y «Beware of Annihilation or being Possessed by any Character that can potentially Escape».
// Un Item-Character se comporta como un Item (Pick Up 12.2, Drop 12.3, Give 12.4, Throw 12.5, Airlock 13.13): vive como cadena en `items` de un Personaje o de una Sección,
// y su posición/estado como Character se sincroniza con ese lugar (Colocated 5.2, Annihilated 4.6.5.1, Escaped 4.6.6.1).
const {C}=require('./chars.js');
const names=S=>Object.keys(S.chars).filter(n=>C[n]&&C[n].types.includes('item')&&!S.chars[n].pieces);
function sync(S){
  for(const n of names(S)){const c=S.chars[n];if(c.state==='annihilated'||c.state==='escaped')continue;
    let holder=null;for(const h of Object.values(S.chars))if(h.name!==n&&!h.pieces&&h.items&&h.items.includes(n)){holder=h;break;}
    if(!holder)for(const h of Object.values(S.chars))if(h.name!==n&&h.pieces)for(const pc of h.pieces)if(pc.items&&pc.items.includes(n)){holder=Object.assign({name:h.name},pc);}
    if(holder){c.at=holder.at;c.heldBy=holder.name;c.mesosphere=holder.mesosphere||null;c.escaped=!!holder.escaped;c.itemSeen=true;continue;}
    const sn=Object.keys(S.sections).find(k=>(S.sections[k].items||[]).includes(n));
    if(sn){c.at=sn;c.heldBy=null;c.mesosphere=S.sections[sn].launched?sn:null;c.itemSeen=true;continue;}
    if(c.itemSeen){c.state='annihilated';c.heldBy=null;c.items=[];}              // ya no existe en ningún sitio: Annihilated (4.6.5.1)
  }
  return S;
}
module.exports={sync,names};
