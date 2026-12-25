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

## Auditoría profunda #2 — oráculo independiente `engine/oracle2.js` (2026-12-25)
Modelo sombra escrito solo desde el texto del reglamento y el Dossier (no importa `turn.js` ni `actions.js`). Compara el estado exacto tras cada acción básica y el CONJUNTO de opciones ofrecido (ilegales ofrecidas / legales no ofrecidas): Step, Pick Up, Drop, Give, Throw, Attack, Rob, Revive, Sabotage, Delete y, desde esta ronda, las Acciones de Sección y de Consola (13.x/14.x). Uso: `node oracle2.js [partidas] [semilla] [jugadores]`. Última ronda: 0 violaciones en semillas 3, 7, 8, 21, 34, 55, 90 (300–500 partidas cada una).
Los LÍMITES (l1–l14) y las DUDAS (d1–d7, cada una con prueba que pasa y una pregunta para una persona) están DENTRO del propio oráculo y se imprimen en cada ejecución.

**Fallos reales del motor encontrados y corregidos** (cada uno con prueba de regresión en `run_all_tests.sh`):
1. Telepatía de la Rata no implementada (actuaba como sí misma) → `test_telepathy.js`.
2. Sobornos grises de Billionaire (uso y puntuación) no implementados → `test_grey.js`.
3. Talk Them Through It (Troubleshooter), Fine Print (Legal) y Enigma (Stranger) no implementados → `test_powers.js`.
4. La Rata como Objeto poseíble (Pick Up/Give/Throw/Drop, My Precious) → `engine/itemchars.js`, `test_ratitem.js`.
5. Airlock: faltaban Throw y Drag (13.13.1) → `test_ratitem.js`.
6. Revive nunca funcionaba con Nanogel2 (ficha de preparación), y no respetaba 12.11.2 → `test_revive.js`.
7. Rob del Badge de Inspector bloqueado por Armored si llevaba Bludgeon → `test_revive.js`.
8. Shapeshift Switch (Consort): los Peligros (6.1) se evaluaban antes de intercambiar las Posesiones (un Helmet cambiado de manos no contaba) y la Contaminación de Bio Lab disparaba los Peligros a mitad del intercambio. Hallado por el oráculo #1 (semilla 34), corregido → `test_clausulas3.js`.
9. Dos falsos positivos del modelo corregidos en el oráculo (Transmit no se limita por 9.2; NDA no prohíbe Transmit, solo Copy/Delete/Deliver/Robbed).

**Mutación del motor** (`audit/mutacion.sh` + `audit/mutantes.txt`, tabulador como separador): 14 mutantes. Matan el oráculo #2: Drop/Throw/Pick Up de Integral, Armored, Give sin capacidad (con más partidas). Matan `test_sec2.js` (nacido de esta mutación): Pod sin Abandon Ship, Pod vacío, Jammers con energía no normal, Blackout y Consola. Sobreviven y quedan declarados: Autopreservación 11.2 (exenta por diseño en el oráculo), Gun contra Personaje-Objeto (duda d4), Revive 12.11.2 (solo `test_revive.js`).

**Índice frase a frase** (`audit/audit_indice_reglas.js`, `audit/indice_reglas.json`): 571 frases del Reference Manual con huella sha1 y 6 primeras palabras (sin texto completo), estados cubierta / no_normativa / hueco, anclas a aserciones de los oráculos y a pruebas, comprobación de que las pruebas citadas existen y pasan, detección de cambio de reglamento y autoprueba de 8 corrupciones (8/8 detectadas). Se añadieron `test_clausulas.js`, `test_clausulas2.js` y `test_clausulas3.js` (pruebas dirigidas por frase para 13.x, 7.x, 8.x, 9.x, 15.x, 4–6, 12.x). Cobertura actual: ver la salida del índice; los HUECOS restantes (preparación 1–2, variantes 17, Stationfall 18, partes de 3–5, 11, 15, 16) están declarados dentro del oráculo (límite l13) y NO están verificados.

**Prueba visual** (`audit/visual_movil.py`): Chrome headless 390×844 y 844×390, 400 acciones aleatorias cada una: 0 ventanas fuera de pantalla, sin scroll horizontal, 0 errores de consola. No medido: dispositivo real, gestos táctiles, rendimiento 3D con WebGL real. Las ventanas modales de Stationfall no son arrastrables (la norma de arrastre se pidió para Warhammer: The Old World).

**No verificado / límites honestos**: tablero y tablas de preparación transcritos de imágenes (compartidos por motor y oráculo); datos de personajes salvo las 24 agendas (comparadas a mano con el Dossier); habilidades por personaje solo parcialmente modeladas; Copy/Robdata, Drones/Clones, Polizón fuera del tablero; puntuación 16.x solo por el oráculo #1; el reglamento de la expansión nunca se proporcionó; no hay registros de partidas reales del usuario.

### Ronda de cierre de huecos (2026-12-25, tarde)
Objetivo del usuario: exactitud 100 % frase a frase. Resultado del índice (`audit/audit_indice_reglas.js`): 571 frases; 262 no normativas (223 por heurística + 39 clasificadas a mano en `audit/clasificacion_manual.json`, cada una con motivo: definiciones, convenciones, remisiones); 309 normativas, **306 con ancla** (246 por ID exacto, 60 por cláusula madre) y **3 HUECOS** (2.1.1, 2.2.5, 2.2.6: gráfico de Personajes por jugadores y colocación de fichas, solo en imagen).
Nuevas pruebas por frase: `test_clausulas4.js` (preparación, jugadores, Secciones, Peligros, Antimateria en Mesosfera, Autopreservación), `test_clausulas5.js` (turno 15.x, Soborno/Kompromat/rechazo, Reentry, Stationfall 16.x, 2 jugadores 17.2, 3 jugadores 17.3, equipos 18), `test_clausulas6.js` (definiciones comprobables, energía).
**Fallo real del motor encontrado y corregido:** 15.7.1 «si hay varios marcadores, puedes elegir el orden»: el motor los resolvía en orden fijo. Ahora sale una ventana de elección (`markerOrder`) y se vuelve al paso de Resolver hasta acabar; el Monstruo actúa después (15.7.3).
**Honestidad sobre «100 %»:** una ancla significa que una prueba/aserción cita esa cláusula, no que cada frase tenga su aserción propia: 232 frases dependen de pruebas que citan más de 6 frases. No se puede afirmar exactitud absoluta: quedan los límites l1–l14 del oráculo (tablero e imágenes, datos de personajes salvo agendas, expansión sin reglamento, sin partidas reales, sin dispositivo real) y las 7 dudas de interpretación que requieren a una persona con el juego.

## Ronda «por el principio»: una aserción propia por frase (2026-12-25)
- `engine/anclas.js` registra cada aserción superada cuyo mensaje empieza por un ID de cláusula; `audit/audit_indice_reglas.js` ejecuta todas las pruebas y distingue: aserción propia que pasa (nivel fuerte) / mención de ID / cláusula madre.
- Nuevas pruebas por frase: `test_clausulas7` a `test_clausulas12` (capítulos 2–7, 8–11, 12–13, 15–17).
- Resultado: **306 de 309** frases normativas con aserción propia que pasa (antes 174 de 309; 232 dependían de pruebas amplias). Quedan 3 huecos declarados: 2.1.1, 2.2.5, 2.2.6 (solo imágenes, límite l2).
- Fallo real hallado y corregido: `damage()` no impedía Dañar Outer Space (5.1.7.2); ahora devuelve false (regresión en `test_clausulas7`). `turn.resolve` se exporta para probar 15.7.3 (orden marcadores → Monstruo).
- Aserciones flojas que escribí (tautologías, `||true`) las eliminé o endurecí antes de contarlas.
- Límite honesto (también dentro del oráculo): una aserción propia comprueba la parte comprobable de su frase con el motor real, escrito por la misma autora; no sustituye a oracle.js/oracle2.js, y no cubre lo que depende de imágenes ni de las 7 dudas de interpretación.
- Regresión: `run_all_tests.sh` ALL OK; oracle.js y oracle2.js sin violaciones (semillas 3, 8, 21, 34, 55 × 200 partidas); autoprueba del índice 8/8.

## Re-verificación (2026-12-25, tarde)
- Pruebas por frase + regresión: ALL OK. Índice: 306/309 con aserción propia, 0 ampliamente ancladas, 3 huecos de imágenes (2.1.1, 2.2.5, 2.2.6). Autoprueba del índice 8/8.
- Mutación (arnés ampliado: ahora cuenta también las pruebas por frase, no solo los oráculos): 7 mutantes, 5 muertos, 2 supervivientes clasificados: (a) Gun contra Personaje-Item (duda d4, declarada en oracle2); (b) quitar la guarda de Jammers en `sectionactions.js` línea 135: equivalente, porque la línea 100 impone la misma regla (7.2.1.1) antes.
- Prueba visual 390×844 y 844×390: 0 ventanas fuera de pantalla, 0 errores de consola. No medido: dispositivo real, gestos táctiles, rendimiento 3D. Las ventanas de Stationfall no se arrastran (esa norma era de Warhammer).
- Partidas reales: no se aportó ningún registro; no se ha comparado nada.

## Dudas de interpretación: contraste con fuentes (2026-12-25)
- Búsqueda de FAQ/erratas oficiales (RulesPal FAQ de terceros: solo lista preguntas, sin respuestas; BGG; VASSAL): **no hay respuesta oficial publicada** para ninguna de las 7 dudas. Siguen siendo preguntas para una persona con el juego y, idealmente, el diseñador.
- Cotejo con el texto literal del Reglamento y el Dossier: d2, d3, d5, d6 y d7 son coherentes con el motor (texto citado dentro del oráculo; d7 no cambia ningún resultado).
- **d1 corregida en el motor:** 7.2.2.1 solo desactiva las Acciones de *Sección* en Blackout; las de Consola (11.6, cap. 14) siguen disponibles (Hazard Suppression y apagar Inhibidores; encender sigue prohibido sin energía normal, 7.2.1.1). Antes el motor las desactivaba. Prueba actualizada en `test_sec2.js`, oracle2 alineado.
- Regresión tras el cambio: ALL OK; oracle.js y oracle2.js sin violaciones (semillas 3, 8, 21, 34, 55 × 200).

## IA por autoaprendizaje y funciones de interfaz (2026-12-25, tarde)
- Diagnóstico: las políticas aprendidas eran casi deterministas y pasivas (medio: renegociar/saltar; difícil: 0 acciones reales). Entrenamiento con currículo (activación forzada 0.9→0.5, rasgos LOOK, liga) → nuevos modelos `easy` (10 acciones/partida) y `medium` (1.1); `hard` se mantiene (pasivo, el mejor puntuando). Orden de fuerza: 9% < 23.5% < 37.3% de victorias.
- Herramientas: `audit/ia_autoaprendizaje.js` (variación por semilla), `engine/eval_actividad.js` (actividad y victorias).
- Límite (también en oracle2.js, `l-ia`): ataque/forzar rival/sacrificio/defensa de objetivos sin aprendizaje con propósito demostrado; actuar no rinde contra pasivos con esta puntuación.
- Interfaz verificada en navegador headless (390×844, 844×390): repetición del turno rival ×1/×½, cámara guiada con velocidad, deshacer con 🎲, visor con desplegable de los 3 PDF + buscador; PDFs reales descargables también en la build `art`. Sin errores de consola. No medido: dispositivo real.

## Liga de autojuego (2026-12-25, noche)
- `engine/league.js` (reanudable): aprendiz contra un pool que crece con sus versiones anteriores + rivales fijos (hard pasivo, greedy, modelos activos); REINFORCE con base móvil + bonus de entropía (ENT) + mejora por búsqueda (EIFRAC, política hacia la distribución de rollouts; nivel interno `search` en ai.js). 15 rondas (~2000 partidas): sin mejora sobre el medio actual (12,5% vs 17,5% de victorias frente a 3 difíciles; ~1,3 acciones/partida). No adoptado; declarado como límite en `l-ia`.

- Liga larga (36 rondas ≈ 5000 partidas) + control de 300 partidas vs 3 difíciles: aprendiz 16,7% victorias / 0,97 pts / 1,0 acciones; medio actual 18,0% / 1,06 / 1,1. Sin mejora → detenido según el criterio previo; no se adoptó. Siguen vigentes los modelos fácil/medio/difícil anteriores.

## Recompensa moldeada (2026-12-25, noche)
- Moldeo solo de entrenamiento (no cambia reglas ni puntuación): league.js con SHAPE (ventaja inmediata relativa de cada acción, también acreditada a la decisión de activar) y exploración FORCEACT: sin efecto medible (~1 acción/partida, activación 0,5/12.8).
- `engine/bc.js` (clonación de conducta sobre un jugador que elige por Δ puntuación relativa; 3617 muestras, 8 épocas): medio ahora activa 7,1/12,8 oportunidades, variación con la semilla 90-98% en activar/renegociar, victorias 25,0% (antes 23,5%); acciones reales por partida ~1 (act:end domina). Adoptado como `models/medium`.
- CORRECCIÓN: la cifra «fácil ≈10 acciones/partida» informada antes se midió con FORCEACT=0.9 en la evaluación; sin forzar, fácil y medio hacían ~1.
