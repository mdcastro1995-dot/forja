# Forja

App de gimnasio (PWA) con un coach de IA en forma de chat, publicada en https://mdcastro1995-dot.github.io/forja/ desde el repo `mdcastro1995-dot/forja` (GitHub Pages, rama `main`).

## Código

- El código fuente está en `src/`:
  - `p1_head.html` = estilos y estructura.
  - `p2_core.js` = utilidades, biblioteca de ejercicios, estado y guardado local; `p3_logic.js` = estadísticas y respaldo; `p4_ui.js` = íconos, hojas y gráficos.
  - `p5_coach.js` = el coach: semana guardada, qué toca hoy, datos que se le pasan a Claude (`coachStable` + `coachData`, cacheados), la charla (`askCoach`, streaming) y las tarjetas que puede devolver dentro de `<ui>[…]</ui>` (choices, workout, week, chart, stats, exercise, ask, note).
  - `p6_screens.js` = pantallas (Hoy = anillos de la semana + rutina de hoy + barra del coach; Semana; Datos), el chat a pantalla completa (`ChatScreen`) y las hojas. Todo Preact + htm, sin compilador.
  - Estilo: oscuro siempre (tipo Apple Fitness), naranja `--accent` para días/acción y lima `--lime` para series/progreso.
  - `tecnica.json` = técnica de cada ejercicio (3 puntos, imagen de free-exercise-db en `fdb`, búsqueda de YouTube en `yt`); `build.sh` lo inyecta como `TEC`.
- **Nunca edites `app.js` ni `index.html` a mano**: se generan con `./src/build.sh`, que además actualiza la versión de caché de `sw.js` para que el iPhone baje la versión nueva.
- Para publicar: `./src/build.sh`, probar que cargue (servidor local `forja-local` en `.claude/launch.json`, puerto 8765), commit y push a `main`.

## Datos

- Desde el rediseño, los datos viven solo en el iPhone (localStorage, clave `forja.cache` = `{profile, body, workouts}`). No hay nube.
- Respaldo: Ajustes → "Guardar respaldo" (JSON `{app: "forja", profile, body, workouts}`) e "Importar respaldo" (suma sin duplicar).
- Formato:
  - `profile` → `coach {week, notes [{id, text, d}]}`, `settings {equipment}`, `height` (cm), `measures [{d, waist}]`, `custom` (ejercicios propios), `injury {area, side, since, status}`. Puede traer campos viejos sin uso (`routines`, `exNotes`, `program`).
  - `coach.week` → `{id, start "AAAA-MM-DD" (lunes), title, notes, days: [{id, wd (0 = lunes), name, focus, ex: [{id, sets, reps, kg | null, rest, tip}]}]}`. Armada sábado o domingo, arranca el lunes siguiente.
  - La charla con el coach está aparte, en localStorage `forja.chat` (no va en el respaldo).
  - `body` → `entries [{d: "AAAA-MM-DD", kg}]`
  - `workouts[]` → `{id, name, plan: {week, day} (si vino del botón "Hecho"), start (ms), end, dur (s), ex: [{id, n, sets: [{t: "n"|"w"|"d"|"f", w (kg), r, m, d, s}]}], note, vol, nsets}`
- Supabase (ver CLAUDE.local.md) quedó como archivo de la versión vieja: solo para sacar un respaldo de lo que había, con `--read-only`.
- `shell.js` (se edita a mano, no se genera) maneja la clave de Anthropic, el streaming del coach (`sample.stream`: Claude Opus 5.5, effort low para charlar y medium para armar la semana, system cacheado) y las descargas.

## Reglas

- Antes de cualquier cambio en los datos, mostrame qué vas a modificar y esperá mi OK.
- Nunca borres datos sin preguntar.
- No guardes claves en archivos del repo.

@CLAUDE.local.md
