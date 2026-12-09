# Auditoría de reglas mediante partidas de autoaprendizaje

Herramientas (carpeta `engine/`):
- `node audit.js [partidas] [jugadores]` — juega partidas completas (IA fácil/media/difícil o `POLICY=random` para exploración uniforme) y tras CADA paso del motor comprueba invariantes y postcondiciones de reglas.
  Variables: `OPTS='{"players":4,"team":true}'` (variantes), `FORCEPX=1` (fuerza la liberación de Project X con cada carta), `POLICY=random`.
- `node audit_replay.js [partidas]` — determinismo: serializar el estado a JSON a mitad de partida y reanudar debe dar el mismo resultado.
- `AUDIT=1 node train.js N out.json` — las partidas de autoaprendizaje se auditan mientras entrenan.

Comprobaciones: ubicaciones válidas; límite de Ítems (8.5.1); aforo de Pods; conservación de cubos de Influencia/Traición; estados válidos; Peligros válidos; la opción elegida estaba ofrecida; aritmética de puntuación; ganador existente; fin de partida (sin bloqueos); un Caído no actúa; postcondiciones de Recoger/Soltar/Dar/Revivir/Atacar/Sabotear/Moverse (tras resolver consentimiento).

Resultados (última ejecución, sin violaciones ni caídas):
- 600 partidas con IA (4 niveles de jugadores 2–6) + 300 aleatorias + 400 con Project X forzado.
- Variantes: 2 jugadores, equipos 4 y 6, 3, 8 y 9 jugadores: 60 partidas cada una.
- 150 partidas de reanudación determinista: 0 diferencias.
- 150 partidas de entrenamiento auditadas: 0 violaciones.

Falsos positivos descartados al construir el auditor: Secciones añadidas por personajes (Shred Room, Panic Pod), varios Ítems del mismo tipo en un Personaje (son fichas), acciones pendientes de consentimiento (Soborno/Kompromat), empates con varios asientos por equipo.
Límite: el auditor comprueba invariantes y efectos básicos; las reglas de habilidades concretas se contrastaron aparte con el Reference Manual y el Dossier (NOTES.md).

## Comprobaciones etiquetadas por regla del Reference Manual (audit.js, `ruleChecks`)
Cada una se evalúa en cada decisión/paso y el informe final imprime «RULE COVERAGE (comprobadas/fallos)»:
- 4.5.3 límite de Ítems nunca superado · 12.2.2 no se ofrece Recoger si se superaría el límite · 12.4.1/12.4.2 Dar solo a un Personaje colocalizado con espacio · 12.2.4 robar solo a colocalizados · 12.5.1/12.5.2 Lanzar solo por Pasillo sin Cerradura, nunca por Conducto · 12.6.1 Copiar a colocalizado (o Jammers OFF) · 12.8 Atacar solo a colocalizados · 12.11.1/12.11.2 Revivir solo a Caído colocalizado y nunca a un Humano sin casco en un Peligro · 4.6.2/11.1 un Caído no recibe Acciones (Sobornos/Kompromat son Acciones libres del jugador) · 13.13.3 sin Brecha desde el Espacio exterior · 15.5.4.4 no se puede Sobornar al propio PC · 18.3 sin Revelaciones Schrödinger en equipos.
Última ejecución: 300 partidas aleatorias + 300 con IA + variantes 2, 6 por equipos y 9 jugadores, todas con Project X forzado donde procede: 0 violaciones (más de 100.000 comprobaciones de regla).
Reglas del manual (296 numeradas) sin comprobación automática propia: las de habilidades concretas y tablas, que se cotejaron a mano contra el Dossier (NOTES.md). Un auditor automático nunca sustituye a la lectura frase a frase; solo atrapa las que se expresan como invariante.

## Segunda ronda (hallazgos reales corregidos en el motor)
Al añadir invariantes de estado (Hazards, Power Status, Sabotaje, Acciones de Sección, Cyborg) el auditor encontró y se corrigieron:
1. **Sabotear** ponía la Sección Dañada sin recalcular el Power Status (7.2) ni liberar Project X en Vault X → ahora usa `damage()`; y no se puede Sabotear Outer Space (5.1.7.2).
2. **Peligros (6.1) y Maintenance Clones**: solo se aplicaba a la pieza activa; ahora a todas las piezas.
3. **Project X «pull»** y **Shapeshift Switch** movían Personajes sin aplicar efectos de entrada ni Peligros (6.1).
4. **Jammers** podían encenderse con Power Status Backup/Blackout (7.2.1.1).
5. **Airlock** desde una Sección Dañada (5.1.4) y **Self-Repair del Cyborg** revivía a un Humano sin casco en un Peligro (12.11.2).
6. **EMP Burst** del Operative dañaba Outer Space si estaba allí (5.1.7.2).
Comprobaciones nuevas (etiquetadas): 5.1.4, 5.1.7.2, 5.4.3, 6.1, 6.5, 7.1.2, 7.2, 7.2.1.1, 7.2.2.1, 7.3.1, 11.6, 13.1/13.3/13.8/13.12 (Oficial en Puente), 13.2.2, 13.4.2, 13.9.2, 13.10.2, 13.13.3, 13.14.
`OFFICERS=1` coloca Oficiales en el Puente al empezar para ejercitar Abandon Ship, Self-Destruct, Release Project X y Bridge Launch.
Última ejecución: 0 violaciones con IA, aleatorio, variantes 2/3/4/6 por equipos/9 y 100 partidas de reanudación determinista.

## Tercera ronda: puntuación recalculada de forma independiente (capítulo 16)
Tras cada partida con jugadores individuales, `audit.js` recalcula por su cuenta, desde el estado final y sin llamar a `score()`: penalización por cubos de Influencia sobre el límite (16.4.7), Sobornos propios y ajenos con los multiplicadores del Dossier (16.4.6, 17.2.8) y la aritmética del total. También recalcula los ganadores con desempates, la exclusión de Culpables y 1/2/3 ganadores en 2-5, 6-8 y 9 jugadores (16.4.8, 16.4.9, 17.4, 17.5). Resultado: 0 diferencias en miles de comprobaciones.
Corrección del propio auditor: una comprobación (aforo de Pods) leía mal la tabla de personajes y no comprobaba nada en las rondas anteriores; ahora funciona de verdad (aforo de los Pods respetado). Esto cambia el recuento: la ronda 1 declaraba aforo comprobado sin estarlo.
Última ejecución: 0 violaciones con IA, aleatorio con Oficiales y Project X forzados, variantes 2/3/5/6/8/9 y 6 por equipos, y 2.500 partidas de autoaprendizaje auditadas (`AUDIT=1 node train.js`).

## Ronda 4 — comprobaciones por habilidad (Dossier)
Nuevas reglas en `engine/audit.js`, comprobadas en cada decisión ofrecida: Rich y Paranoid no pueden ser sobornados; Armored no es atacado ni robado con Bludgeon; Pride no puede ser robado; Peacekeeper no sabotea y solo ataca a Fugitivos, Monstruos o PJ no Inocentes.
Resultado: 0 violaciones (IA, aleatoria, Officers, 6 jugadores), tests y replay sin fallos. Cobertura real: Armored 52, Pride 80, Peacekeeper 257, Rich/Paranoid 14747 comprobaciones.
Límite: Paranoid-Influence (necesita Conspirador colocado) se registra pero depende de la definición de "Conspirador" y no se ha verificado de forma independiente.

## Ronda del oráculo independiente (`engine/oracle.js`)
Oráculo que NO reutiliza código del motor para calcular lo esperado: compara el estado antes/después de cada paso con las reglas del Reference Manual y del Dossier (`node engine/oracle.js [partidas] [semilla] [jugadores]`; `ONLY=n TRACE=paso` para reproducir; sale con código 1 si hay violaciones).
Cobertura (IDs del manual): 3.1 conservación de cubos · 10.1 estados de Status · 7.2/7.2.1.1/7.2.2.1 Power, Cameras, Jammers, Blackout · 5.1.3 Dark/Lit · 5.1.7.2/6.4 Outer Space · 6.1 Humano sin casco en Peligro Down · 6.5 fuego · 7.1.2/15.8.2 Abandon · 7.3.1 Antimatter · 9.2 Data única · 4.5.3 límite de Ítems · 4.6.5.1 · 8.2 unicidad · 11.1 · 12.1–12.11 (Step, Pick Up, Drop, Give, Throw, Copy, Delete, Attack, Rob, Sabotage, Revive) · 13.x/14.x Acciones de Sección · 15.3–15.6 Reveal/Influence/Activate/Renegotiate · 15.5.4/15.5.5 Bribe/Kompromat · 16.4 puntuación (aritmética, Bribes ×2 Boarder/Consort/Inspector, penalización, culpables, ganadores/empates) · 17.4/17.5 · Dossier: Loyal, Helpful, Paranoid, Mission First (Colonel), Adrenaline (Daredevil), Tunnel Rat.
Ejecutado: >1.500 partidas IA vs IA, semillas varias, 2–9 jugadores, niveles fácil/medio/difícil: 0 violaciones al final.

**Fallos reales del motor encontrados y corregidos**
1. Hazard Suppression se ofrecía y aplicaba en Outer Space (5.1.7.2/6.4).
2. Outer Space figuraba como Lit; el tablero lo marca Dark (afectaba a la Sospecha, 5.1.3).
3. Loyal (Astrochimp, Microbiologist): se podía Influir sin poder colocar «≥1 cubo más» que los presentes; ahora no es objetivo válido.
4. Infect (Microbiologist): el motor soltaba un Ítem automáticamente y no revisaba Peligros (un Humano que perdía el Helmet en el vacío seguía Live). Ahora elige quien Infecta («an Item of your choice») y se aplica el Peligro (6.1).

**Falsos positivos del oráculo (documentados)**: Drones (varias piezas), acciones con Bribe pendientes de consentimiento, Mission First del Colonel, Adrenaline de Daredevil, Dark durante Blackout (es derivado), multiplicadores de Bribes del Dossier.
**Mutación**: 6 reglas rotas a propósito (Outer Space Lit, Loyal sin filtro, Helpful límite 2, Vents sin Tunnel Rat, Bribe sin usar =2, sin penalización 16.4.7): el oráculo detectó las 6.
**No verificado por el oráculo**: datos compartidos con el motor (`board.json`: adyacencias leídas a mano de la imagen, lista «uncertain»; `chars.js`), habilidades por personaje no listadas arriba (Doctor/Hyde/Jekyll bribes, Drones, Clones…), gráficos de inicio (son imágenes), información oculta/online, pruebas en iPhone real, la expansión (sin reglamento).
Rendimiento: 100 partidas ≈ 6 s; sin avisos SLOW.

### Verificación completa posterior (segunda pasada del oráculo)
Barrido: política IA (fácil/media/difícil) con 2, 3, 4, 5, 6, 7, 8 y 9 jugadores, equipos, y `POLICY=random` (exploración uniforme) con 3–8 jugadores: 0 violaciones al final. Tests del proyecto: ALL OK.
Fallos reales adicionales corregidos:
5. Aniquilar (Pod Dañado lanzado, Outer Space por detonación, Mesosphere) dejaba los Ítems en el Personaje Aniquilado (4.6.5.1 los elimina del juego).
6. Un Bludgeon permitía Robar (12.9.1) a Personajes sin casco que no son Humanos ni Robots (p. ej. Telepathic Rat, tipo Item); ahora solo Robot o Humano sin casco.
Falsos positivos añadidos: Hacker/AI (Acciones de Consola desde cualquier Sección), Self-Repair del Cyborg (se activa estando Down), Digital Assistant concede Officer, Timed Launch en Pod Dañado (5.5.4), Recoger/Copiar con piezas múltiples (Drones, Maintenance Clones).
