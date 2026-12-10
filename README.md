# Jugar ahora (GitHub Pages)
`index.html` en la raíz es la versión jugable (calidad adecuada, funciona sin conexión como PWA): abre https://adriangil88-lang.github.io/Stationfall-/ en iPhone/iPad/Edge y usa «Añadir a pantalla de inicio». Se regenera con `cd ui && node build.js pub` y copiando `ui/dist/pub/` a la raíz. Los `ui/dist/*.html` de abajo no se suben al repo (se generan con `node build.js art|max`).

# Stationfall digital (3D) — motor de reglas + IA con autoaprendizaje

Digitalización del mod de Steam "Stationfall Official Scripted NEW" (juego base) según el Reference Manual, el Character Dossier y el Launch Manual.

## Qué hay
- `ui/dist/stationfall_max.html` — versión de máxima calidad (imágenes originales del mod a resolución completa). Un único archivo, funciona sin conexión (iPad/iPhone/Edge).
- `ui/dist/stationfall.html` — versión de calidad adecuada (más ligera; es la que se subiría como artefacto).
- `engine/` — motor de reglas en JavaScript puro (decisiones `getDecision/apply`, estado serializable, RNG con semilla). Pruebas: `node test_turn.js`, `test_projx.js`, `test_clones.js`, `test_doctor.js`, `test_drones.js`, `test_shred.js`, `test_variants.js`.
- `engine/ai.js`, `selfplay.js`, `train.js`, `eval*.js` — IA de autoaprendizaje (política softmax log-lineal sobre rasgos hash de (estado, decisión, opción), entrenada por auto-juego con REINFORCE y recompensa por potencial). Todas las decisiones opcionales se muestrean de la política aprendida (revelar o no, influencia, a quién activar, cada acción, movimientos/retiradas, ataques/sacrificios, sobornos y Kompromat, entrega de datos…), nunca reglas fijas.
- `models/` — pesos entrenados (`easy|medium|hard.json` completos y `*.pruned.json` usados en la app).
- `data/board.json` — grafo del tablero (36 Secciones, pasillos, conductos, cierres, esclusas, Kompromat).
- `ui/src`, `ui/build.js` — código de la interfaz 3D (three.js) y construcción (`npm i three esbuild; node build.js art|max`).
- `NOTES.md` — notas de trabajo y lista de incertidumbres.

## Niveles de IA (torneo 4 jugadores, 1 fácil + 1 media + 2 difíciles)
Fácil ≈ 6 % de victorias por asiento, media ≈ 30 %, difícil ≈ 38 % (25 % sería el azar).

## Cobertura
Reglas base completas: preparación, 27 personajes (habilidades y poderes de revelación), Project X (8 cartas), Antimateria, cápsulas y variantes, marcadores de tiempo, Sospecha/Culpa, Entrega de Datos (16.3), puntuación, empates, variantes de 2 jugadores (4 colores), 3 jugadores, 6–9 jugadores y por equipos.

## Pendiente / supuestos
- **Expansión: no incluida** (no se ha facilitado su reglamento; solo existe un gancho en el motor).
- Pendientes menores: apuntar a las piezas no activas de los Maintenance Clones, el "Drag" del Enjambre, y la verificación visual de algunas conexiones de tablero marcadas como inciertas.
- Supuesto: en juego por equipos un equipo no puede ganar si algún miembro es Culpable (el reglamento no lo especifica).
- Las coordenadas de las fichas sobre la imagen del tablero son una estimación manual.

## Novedades (ronda 5)
- IA: la elección de Identidad Secreta también sale del autoaprendizaje (variantes sin equipos/2 jugadores); todas las demás decisiones ya pasaban por el modelo.
- Botón ⏱ de velocidad (×1 / ×½) para la IA, la cámara guiada y la repetición.
- Cámara guiada en el turno de la IA (origen → destino) con aviso de su acción.
- 🎞 Ver turno rival: repite lo que hizo el rival en su turno anterior a ×1 o ×½.
- ↶ Deshacer: vuelve a cualquier punto de tu turno; las acciones con 🎲 (aleatorias) se vuelven a sortear al rehacerlas.
- 📖 Reglas / PDFs: Manual de Referencia, Dossier de Personajes y Cartas de Identidad/Bot Script (los 3 PDFs del mod), con desplegable, buscador (resalta palabras) y descarga del PDF original (build max).

## Novedades (ronda 6)
- 🫥/👁 Ocultar-mostrar fichas; ⚙ Opciones: «Confirmar mis acciones» (desactivado por defecto; resumen con Confirmar/Cancelar, también en 2 jugadores), resaltado del rival, deslizamiento de fichas.
- Rival resaltado: fichas movidas (anillo naranja), flechas de recorrido, origen/destino y etiqueta de acción; también durante «Ver turno rival».
- Doble toque: carta → zoom; casilla del mapa → desglose de unidades (un toque solo muestra el nombre).
- Deslizamiento animado de fichas; pantalla de inicio con partidas guardadas (autoguardado + 4 manuales).
- Horizontal en móvil: mapa a pantalla completa y desplegable de acciones; iPad/PC: panel lateral.
- 🌐 Online sin servidor (WebRTC, código de conexión manual, motor determinista en lock-step).
- IA: corregido un bucle (declarar y cancelar Soborno gratis); modelos reentrenados (ver NOTES).

## Novedades (ronda 7)
- IA difícil con búsqueda: `engine/search.js` simula partidas completas por cada opción candidata (con las identidades de los rivales barajadas, sin hacer trampas) y sortea la decisión según política aprendida + resultado simulado. Medición (60 partidas, mismas semillas): score medio 2,57 → 2,93-3,07 y victorias 21,7 % → 23,3 % (la mejora de victorias está dentro del ruido; la de puntuación es modesta). Fácil y media no usan búsqueda. `node engine/eval_search.js 60` repite la medición.
- Sonido sintetizado (efectos y música ambiental, volumen por categoría) y háptica (vibración; en iPhone usa el truco del interruptor, solo iOS 17.4+).
- Accesibilidad: modo daltónico (símbolos), tamaño de texto (3 niveles), reducir movimiento, zonas táctiles de 44 px.
- Guía inicial de 8 pasos (repetible desde ⚙ Opciones), aviso al tocar una casilla no válida, botón 🎯 Ir a la acción, registro con filtro.
- `engine/run_all_tests.sh`: pruebas de reglas + auditoría + repetición (todas pasan).

## Modo sin conexión
- Toda la partida contra IA funciona sin internet (no hay llamadas externas; solo el modo online usa STUN). Los HTML de `ui/dist/` son de un único archivo: guárdalos en el dispositivo y ábrelos desde Archivos.
- `ui/dist/pub/` (build `node build.js pub`): versión con imágenes como archivos + `sw.js` (service worker) y manifiesto; servida por http(s) se cachea sola y se puede añadir a la pantalla de inicio. Comprobado: recarga sin red y la partida arranca.
- El visor de artefactos no permite service workers ni WebRTC: allí hace falta conexión para abrirlo y el modo online no está disponible.
