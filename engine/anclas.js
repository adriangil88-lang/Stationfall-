'use strict';
// Registro de aserciones ancladas: t(cond,msg) → si pasa y msg empieza por IDs de cláusula (p.ej. "13.2.1 …" o "13.1/13.3.2 …"), se anota en ANCLAS_OUT (JSON lines).
const fs=require('fs');
module.exports=function(file,onFail){
  const out=process.env.ANCLAS_OUT;
  return (c,m)=>{
    if(!c){onFail();console.log('FALLO',m);return;}
    if(out){const ids=(String(m).match(/^\s*(?:\(?)((?:\d+(?:\.\d+)+)(?:\s*[\/,y]\s*\d+(?:\.\d+)+)*)/)||[])[1];
      if(ids)for(const id of ids.split(/\s*[\/,y]\s*/))fs.appendFileSync(out,JSON.stringify({id:id.trim(),f:require('path').basename(file),m:String(m).slice(0,80)})+'\n');}
  };
};
