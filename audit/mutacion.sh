#!/bin/bash
# Mutación: rompe el motor a propósito (copia en /tmp/mut) y comprueba que oráculo #1 u #2 lo detecta.
# Uso: sh audit/mutacion.sh   (desde la raíz del proyecto)
rm -rf /tmp/mut; mkdir -p /tmp/mut; tar --exclude=node_modules --exclude=ui --exclude=.git -cf - . | (cd /tmp/mut && tar xf -)
[ -d node_modules ] && ln -s "$PWD/node_modules" /tmp/mut/node_modules
cd /tmp/mut/engine || exit 1
kill=0; surv=0
while IFS=$(printf '\t') read -r file from to; do
  [ -z "$file" ] && continue
  cp "$file" "$file.orig"
  python3 - "$file" "$from" "$to" <<'PY'
import sys
f,a,b=sys.argv[1:4];s=open(f).read()
if s.count(a)<1: print("NOAPLICA");sys.exit(3)
open(f,'w').write(s.replace(a,b,1))
PY
  rc=$?
  if [ $rc -ne 0 ]; then echo "?? $file :: $from (no aplica)"; mv "$file.orig" "$file"; continue; fi
  r2=$(timeout 150 node oracle2.js 120 5 2>&1 | grep -c "^VIOLACIONES")
  r1=$(timeout 150 node oracle.js 60 5 2>&1 | grep -c "^VIOLACIONES")
  rt=0; for tf in test_clausulas*.js test_sec2.js test_revive.js test_powers.js test_grey.js test_telepathy.js test_ratitem.js; do timeout 60 node $tf >/dev/null 2>&1 || { rt=1; break; }; done
  if [ "$r1" -gt 0 ] || [ "$r2" -gt 0 ] || [ "$rt" -gt 0 ] ; then echo "MUERTO   o1=$r1 o2=$r2 pruebas=$rt :: $file :: $from -> $to"; kill=$((kill+1)); else echo "SOBREVIVE :: $file :: $from -> $to"; surv=$((surv+1)); fi
  mv "$file.orig" "$file"
done < "${MUTANTES:-../audit/mutantes.txt}"
echo "muertos=$kill sobreviven=$surv"
