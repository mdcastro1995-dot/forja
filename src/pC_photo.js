
/* ========== cargar entrenamiento desde una foto (WOD, pizarra, planilla) ========== */
const KIND_KEYS = ['wr', 'bw', 'time', 'cardio'];
function photoPrompt(s, hint, dictated) {
  const lib = allExercises().map(x => `${x.id} | ${x.n} | ${MUSCLES[x.m]} | ${x.t}`).join('\n');
  const head = dictated
    ? `El atleta dictó por voz (o escribió) lo que entrenó. Hoy es ${DF_LONG.format(Date.now())} (${dayKey(Date.now())}). El texto puede tener errores de dictado ("x" dicho como "por", números en palabras, "kilos", "repes", "por lado"): interpretalo con criterio de gimnasio. Todo lo que menciona como hecho va en "realizado", una entrada por serie (si dice "4 series de 10 con 60", son 4 entradas de 10 reps con 60 kg). Si nombra un día ("ayer", "el lunes"), calculá la fecha; si no, usá la de hoy.\nTEXTO DICTADO:\n"${String(dictated).slice(0, 4000)}"\n`
    : 'Las imágenes son fotos de un entrenamiento de gimnasio: una pizarra con un WOD, una planilla, una hoja escrita a mano o una captura. Leé todo con cuidado (letra manuscrita, abreviaturas como "x", "@", "kg", "AMRAP", "EMOM", "For time", "RM", "%") y transcribilo a datos.\n';
  return head +
    (hint ? `Aclaración del atleta: "${hint.slice(0, 400)}"\n` : '') +
    'Para cada ejercicio elegí el id más parecido de esta lista (id | nombre | músculo | tipo). Si ninguno corresponde de verdad, poné "id": null y completá "musculo" (una de: ' + Object.keys(MUSCLES).join(', ') + ') y "tipo" (wr = peso y reps, bw = peso corporal, time = segundos, cardio = minutos/km).\n' + lib + '\n\n' +
    'Cada actividad distinta es un ejercicio aparte (por ejemplo "caminata" y "fisioterapia" son dos ejercicios, aunque se nombren juntas). Para cardio o actividades sin peso, poné minutos en "min", kilómetros en "km", calorías en "kcal" y, si dice pasos, la cantidad en "pasos".\n' +
    'Si dice cuánto duró el entrenamiento completo ("duró una hora", "estuve 75 minutos"), poné esos minutos en "duracion_min"; si no lo dice, null.\n' +
    'Si la foto trae cargas o repeticiones HECHAS (planilla completada), ponelas en "realizado", una entrada por serie. Si es solo lo planificado, dejá "realizado" vacío. Para formatos como AMRAP/EMOM/For time, describilo en "formato" del bloque y repartí los ejercicios igual. No inventes números que no estén en la foto: si no se ven, null.\n' +
    'Respondé SOLO con JSON:\n{"titulo":"nombre corto","fecha":"AAAA-MM-DD o null","duracion_min":null,"notas":"formato del WOD, rondas, tiempo, observaciones","ejercicios":[{"id":"press_banca","nombre":"texto tal como aparece","musculo":null,"tipo":null,"series":3,"rmin":8,"rmax":10,"descanso":null,"bloque":"A","formato":null,"realizado":[{"kg":60,"reps":10,"seg":null,"min":null,"km":null,"kcal":null,"pasos":null}]}]}';
}
function cleanPhoto(o) {
  if (!o || !Array.isArray(o.ejercicios)) return null;
  const items = o.ejercicios.slice(0, 30).map(e => {
    if (!e) return null;
    const name0 = String(e.nombre || '').trim().slice(0, 60);
    // Si Claude no eligió un id, se busca uno con el mismo nombre (sin tildes ni plurales) antes de crear un ejercicio nuevo.
    const same = !e.id && name0 ? findSameEx(name0) : null;
    const known = e.id && getEx(String(e.id)).missing !== true ? String(e.id) : same ? same.id : null;
    const name = name0 || (known ? getEx(known).n : 'Ejercicio');
    const raw = Array.isArray(e.realizado) ? e.realizado : [];
    // Sin tipo válido: si solo trae minutos, km, pasos o calorías, es cardio.
    const cardioOnly = raw.length && raw.every(x => x && num(x.reps) == null && num(x.kg) == null && num(x.seg) == null) && raw.some(x => x && (num(x.min) != null || num(x.km) != null || num(x.pasos) != null || num(x.kcal) != null));
    const t = known ? getEx(known).t : (KIND_KEYS.includes(e.tipo) ? e.tipo : cardioOnly ? 'cardio' : 'wr');
    const m = known ? getEx(known).m : (MUSCLES[e.musculo] ? e.musculo : t === 'cardio' ? 'cardio' : 'core');
    let steps = 0;
    const done = (Array.isArray(e.realizado) ? e.realizado : []).slice(0, 12).map(x => {
      const o = { w: num(x && x.kg), r: num(x && x.reps), s: num(x && x.seg), m: num(x && x.min), d: num(x && x.km), kcal: num(x && x.kcal) };
      const p = num(x && x.pasos);
      // Pasos sin km: se estiman a 0,75 m por paso, y la nota del ejercicio lo aclara.
      if (p && p > 0) { steps += p; if (o.d == null) o.d = Math.round(p * 0.00075 * 10) / 10; }
      return o;
    }).filter(x => x.w != null || x.r != null || x.s != null || x.m != null || x.d != null || x.kcal != null);
    const def = defRange({ t, k: 'c' });
    const rmin = clamp(Math.round(num(e.rmin) || (done[0] && (done[0].r || done[0].s || done[0].m)) || def.rmin), 1, 300);
    return { key: uid(), id: known, name, t, m, sets: clamp(Math.round(num(e.series) || done.length || 3), 1, 12), rmin, rmax: clamp(Math.round(num(e.rmax) || rmin), rmin, 300), rest: e.descanso ? clamp(Math.round(num(e.descanso) || 90), 20, 360) : null, label: [e.bloque, e.formato].filter(Boolean).join(' · ').slice(0, 40), done, stepsNote: steps ? `${NF1.format(steps)} pasos (km estimados)` : '' };
  }).filter(Boolean);
  if (!items.length) return null;
  const f = typeof o.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(o.fecha) && o.fecha <= dayKey(Date.now()) ? o.fecha : null;
  const dm = num(o.duracion_min);
  return { title: String(o.titulo || 'Entrenamiento de la foto').slice(0, 40), date: f, dur: dm && dm > 0 ? clamp(Math.round(dm), 1, 600) : null, notes: String(o.notas || '').slice(0, 400), items };
}
// Las series que de verdad se guardan: peso y reps, segundos, o minutos/km/calorías en cardio.
function savedSets(it) {
  return it.done.map(x => {
    const o = { t: 'n', w: x.w || 0, r: x.r != null ? Math.round(x.r) : undefined, s: x.s != null ? Math.round(x.s) : undefined, m: x.m != null ? x.m : undefined, d: x.d != null ? x.d : undefined, kcal: x.kcal != null ? Math.round(x.kcal) : undefined };
    Object.keys(o).forEach(k => o[k] === undefined && delete o[k]);
    return o;
  }).filter(x => it.t === 'time' ? x.s : it.t === 'cardio' ? (x.m || x.d || x.kcal) : x.r);
}
// Duración estimada: minutos de cardio + unos 2,5 min por serie (con descanso), redondeado a 5.
function logMinutes(items) {
  let m = 0, n = 0;
  for (const it of items) { const ss = savedSets(it); if (it.t === 'cardio') m += ss.reduce((a, x) => a + (x.m || 0), 0); else n += ss.length; }
  const t = m + n * 2.5;
  return t ? Math.max(5, Math.round(t / 5) * 5) : 0;
}
// Rutina que se parece a lo registrado: cubre al menos la mitad de sus bloques y casi todo lo hecho está en ella.
function guessRoutine(items, routines) {
  const ids = items.filter(it => it.id && savedSets(it).length).map(it => it.id);
  if (!ids.length) return null;
  let best = null, bs = 0;
  for (const r of routines) {
    if (!r.slots.length) continue;
    const hit = r.slots.filter(sl => sl.ex.some(x => ids.includes(x))).length / r.slots.length;
    const inR = ids.filter(x => r.slots.some(sl => sl.ex.includes(x))).length / ids.length;
    if (hit >= 0.5 && inR >= 0.6 && hit + inR > bs) { bs = hit + inR; best = r.id; }
  }
  return best;
}
// Nombre comparable: sin tildes, mayúsculas, signos, palabras de unión ni plurales ("tricep" = "Tríceps").
const EX_STOP = new Set(['de', 'del', 'en', 'con', 'la', 'el', 'al', 'a', 'y', 'los', 'las']);
function exKey(n) { return norm(n).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w && !EX_STOP.has(w)).map(w => w.length > 3 ? w.replace(/s$/, '') : w).join(' '); }
function findSameEx(n) { const k = exKey(n); return k ? allExercises().find(x => exKey(x.n) === k) || null : null; }
// Turns unmatched items into custom exercises; returns the exercise id per item.
function ensureExercises(items) {
  const add = [];
  const ids = items.map(it => {
    if (it.id) return it.id;
    const same = findSameEx(it.name);
    if (same) return same.id;
    const x = { id: 'c_' + uid(), n: cap(it.name.trim()), m: it.m, s: [], eq: 'otro', t: it.t, k: 'i', g: 'cu_' + it.m, custom: true };
    add.push(x); CUSTOM_MAP[x.id] = x;
    return x.id;
  });
  if (add.length) A.profile(p => { p.custom = p.custom.concat(add); });
  return ids;
}
/* Dictado con audio: reconocimiento de voz del navegador; si el teléfono no lo tiene, el micrófono del teclado. */
function useMic(value, setValue, inputId) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const [rec, setRec] = useState(false);
  const srRef = useRef(null);
  const base = useRef('');
  useEffect(() => () => { try { if (srRef.current) srRef.current.abort(); } catch (e) {} }, []);
  // Terminar: el botón vuelve a "hablar" al instante, aunque el iPhone tarde (o no llegue) a cerrar el micrófono.
  const stop = () => {
    const r = srRef.current;
    setRec(false);
    if (!r) return;
    srRef.current = null;
    try { r.stop(); } catch (e) {}
    setTimeout(() => { try { r.onresult = null; r.onend = null; r.onerror = null; r.abort(); } catch (e) {} }, 1200);
  };
  const toggle = () => {
    if (rec || srRef.current) { stop(); return; }
    if (!SR) { const t = document.getElementById(inputId); if (t) t.focus(); toast('En este teléfono se dicta con el micrófono del teclado: tocá el ícono 🎤 abajo a la derecha del teclado.', 'info', 6000); return; }
    const r = new SR();
    const nl = (navigator.language || '').toLowerCase();
    r.lang = nl.startsWith('es') ? navigator.language : 'es-AR';
    r.continuous = true; r.interimResults = true;
    base.current = (value || '').trim() ? value.trim() + ' ' : '';
    r.onresult = (e) => { let t = ''; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; setValue(base.current + t.trim()); };
    r.onerror = (e) => {
      if (srRef.current === r) srRef.current = null;
      setRec(false);
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') toast('Forja no tiene permiso para usar el micrófono. Habilitalo en Ajustes o usá el micrófono del teclado.', 'warn', 6500);
      else if (e.error !== 'aborted' && e.error !== 'no-speech') toast('No se pudo escuchar. Probá de nuevo o usá el micrófono del teclado.', 'warn');
    };
    r.onend = () => { if (srRef.current === r) srRef.current = null; setRec(false); };
    srRef.current = r;
    try { r.start(); setRec(true); } catch (err) { setRec(false); toast('No se pudo abrir el micrófono. Usá el micrófono del teclado.', 'warn'); }
  };
  return { rec, toggle, stop };
}
function MicButton({ rec, onClick, has }) {
  return html`<button class=${'mic-btn' + (rec ? ' on' : '')} aria-pressed=${rec} onClick=${onClick}><${Icon} n=${rec ? 'stop' : 'mic'} size=${26} /><span>${rec ? 'Escuchando… tocá para terminar' : has ? 'Seguir dictando' : 'Tocá para hablar'}</span></button>`;
}
function PhotoSheet({ s, close, mode, text, day }) {
  const voice = mode === 'voz';
  const [said, setSaid] = useState(text || '');
  const sample = s.caps.sample;
  const [can, setCan] = useState(null);
  const [files, setFiles] = useState([]);
  const [urls, setUrls] = useState([]);
  const [hint, setHint] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [res, setRes] = useState(null);
  const [date, setDate] = useState(day || dayKey(Date.now()));
  const [rid, setRid] = useState('');
  const [mins, setMins] = useState('');
  const ctl = useRef(null);
  const inRef = useRef(null);
  useEffect(() => { if (voice) { setCan(sample ? {} : false); return () => { if (ctl.current) ctl.current.abort(); }; } if (!sample || !sample.limits) { setCan(false); return; } sample.limits().then(l => setCan(l && l.images ? l.images : false)).catch(() => setCan(false)); return () => { if (ctl.current) ctl.current.abort(); }; }, []);
  useEffect(() => { const u = files.map(f => URL.createObjectURL(f)); setUrls(u); return () => u.forEach(x => URL.revokeObjectURL(x)); }, [files]);
  const pick = (e) => { const max = (can && can.maxCount) || 4; const fl = [...(e.target.files || [])].filter(f => /^image\//.test(f.type)).slice(0, max); if (fl.length) { setFiles(fl); setRes(null); setErr(''); } e.target.value = ''; };
  const { rec, toggle: toggleMic, stop: stopMic } = useMic(said, setSaid, 'voice-text');
  const read = async () => {
    if ((voice ? !said.trim() : !files.length) || busy) return;
    if (voice) stopMic();
    setBusy(true); setErr(''); setRes(null);
    const c = new AbortController(); ctl.current = c;
    try {
      const o = voice ? await sample.json(photoPrompt(S(), '', said.trim()), { signal: c.signal }) : await sample.json(photoPrompt(S(), hint.trim()), { images: files, signal: c.signal });
      const r = cleanPhoto(o);
      if (!r) setErr(voice ? 'No encontré ejercicios en lo que dictaste. Nombrá cada ejercicio con sus series, repeticiones y kilos.' : 'No encontré ejercicios en la foto. Probá con una foto más cerca, derecha y con buena luz.');
      else { setRes(r); if (r.date) setDate(r.date); setRid(guessRoutine(r.items, S().profile.routines) || ''); setMins(r.dur ? String(r.dur) : ''); }
    } catch (e) {
      if (e && e.code === 'cancelled') return;
      setErr(e && e.code === 'image_rejected' ? 'Esa imagen no se pudo leer. Probá con otra (JPG o PNG).' : sampleErr(e));
    } finally { setBusy(false); }
  };
  // Viene del registro del día: lee el texto apenas se abre.
  const autoRead = useRef(!!(text && voice));
  useEffect(() => { if (autoRead.current && sample) { autoRead.current = false; read(); } }, []);
  const upd = (key, patch) => setRes(r => Object.assign({}, r, { items: r.items.map(it => it.key === key ? Object.assign({}, it, patch) : it) }));
  const remove = (key) => setRes(r => Object.assign({}, r, { items: r.items.filter(it => it.key !== key) }));
  const remap = (it) => openSheet('picker', { title: 'Elegir ejercicio', multi: false, onPick: ([id]) => { const d = getEx(id); upd(it.key, { id, t: d.t, m: d.m }); } });
  const hasDone = res && res.items.some(it => it.done.length);
  const asRoutine = () => {
    const ids = ensureExercises(res.items);
    const st = S().profile.settings;
    const r = { id: uid(), name: res.title, inRot: false, slots: res.items.map((it, i) => ({ id: uid(), label: it.label || MUSCLES[getEx(ids[i]).m] || it.name, ex: [ids[i]], idx: 0, cnt: 0, rot: 0, sets: it.sets, rmin: it.rmin, rmax: it.rmax, rest: it.rest || restFor(getEx(ids[i]), st), ss: false })) };
    A.profile(p => { p.routines.push(r); });
    close(); goTab('rutinas');
    toast(`“${r.name}” guardada en Rutinas. Activá “En rotación” si querés que se alterne.`);
  };
  const startNow = () => {
    const ids = ensureExercises(res.items);
    const ex = res.items.map((it, i) => { const e = makeEx(ids[i], { range: { rmin: it.rmin, rmax: it.rmax }, sets: it.sets, rest: it.rest }); if (it.label) e.note = it.label; return e; });
    close();
    startActive({ name: res.title, routineId: null, ex, note: res.notes });
  };
  const logDone = () => {
    // Solo lo que tiene datos: así no quedan ejercicios propios creados para nada.
    const keep = res.items.map(it => ({ it, sets: savedSets(it) })).filter(x => x.sets.length);
    if (!keep.length) { toast(voice ? 'No encontré series, minutos, kilómetros ni calorías para registrar.' : 'La foto no trae series hechas con repeticiones o tiempos para registrar.', 'warn'); return; }
    const ids = ensureExercises(keep.map(x => x.it));
    const r = rid ? S().profile.routines.find(x => x.id === rid) : null;
    const used = new Set();
    const ex = keep.map((x, i) => {
      const def = getEx(ids[i]);
      const sl = r ? r.slots.find(z => !used.has(z.id) && z.ex.includes(def.id)) : null;
      if (sl) used.add(sl.id);
      return { id: def.id, n: def.n, slot: sl ? sl.id : null, note: [x.it.label, x.it.stepsNote].filter(Boolean).join(' · '), ss: false, sets: x.sets };
    });
    const src = [voice ? 'Cargado por dictado.' : 'Cargado desde foto.', res.notes.trim()].filter(Boolean).join(' ');
    const isCardio = (e) => getEx(e.id).t === 'cardio';
    const cardioSec = (list) => Math.round(list.reduce((a, e) => a + e.sets.reduce((b, x) => b + (x.m || 0), 0), 0) * 60);
    // Hoy: terminó recién. Otro día: a las 18:00.
    const today = date === dayKey(Date.now());
    const startFor = (sec) => today ? Date.now() - sec * 1000 : keyTime(date) + 6 * 36e5;
    const mk = (name, list, start, dur, routineId, note) => {
      const w = { id: uid(), name, routineId: routineId || null, start, end: start + dur * 1000, dur, ex: list, note: note.trim(), feel: null };
      const st = workoutStats(w); w.vol = Math.round(st.vol); w.nsets = st.sets;
      return w;
    };
    // Varias actividades sueltas (caminata, fisio, natación…): una sesión por actividad, una después de la otra.
    if (!r && ex.length > 1 && ex.every(isCardio)) {
      const total = ex.reduce((a, e) => a + cardioSec([e]) + 60, -60);
      let t = startFor(total);
      const ws = ex.map(e => { const w = mk(e.n, [e], t, cardioSec([e]), null, src); t = w.end + 60000; return w; });
      ws.forEach(w => A.putWorkout(w));
      close();
      toast(`Se guardaron ${ws.length} actividades por separado`);
      return;
    }
    const typed = Math.round(num(mins) || 0);
    const est = ex.every(isCardio) ? Math.round(cardioSec(ex) / 60) : logMinutes(keep.map(x => x.it));
    const dm = typed > 0 ? typed : est;
    const w = mk(res.title, ex, startFor(dm * 60), dm * 60, r && r.id, src + (typed > 0 || !dm || ex.every(isCardio) ? '' : ' Duración estimada.'));
    A.putWorkout(w);
    if (r) A.profile(q => advanceSlots(q, r.id, { ex: ex.map(e => ({ id: e.id, slot: e.slot, sets: [{ done: true }] })) }));
    close(); openSheet('detail', { id: w.id });
  };
  const doneTxt = (it) => { const def = it.id ? getEx(it.id) : { t: it.t }; return it.done.map(x => setTxt({ w: x.w, r: x.r, s: x.s, m: x.m, d: x.d, kcal: x.kcal }, def)).join(' · '); };
  if (can === false) return html`<${Sheet} title=${voice ? (text ? 'Ejercicios del día' : 'Dictar entrenamiento') : 'Cargar desde foto'} onClose=${close}><p class="sheet-p">${AI_HINT}</p><//>`;
  return html`<${Sheet} title=${voice ? (text ? 'Ejercicios del día' : 'Dictar entrenamiento') : 'Cargar desde foto'} onClose=${close} full footer=${busy ? html`<button class="btn" onClick=${() => ctl.current && ctl.current.abort()}><${Icon} n="stop" />Detener</button>` : res ? (voice && hasDone ? html`<button class="btn" onClick=${() => setRes(null)}><${Icon} n="edit" />Corregir</button><button class="btn primary" onClick=${logDone}><${Icon} n="check" />Confirmar y guardar</button>` : html`<button class="btn" onClick=${asRoutine}><${Icon} n="list" />Guardar rutina</button><button class="btn primary" onClick=${startNow}><${Icon} n="play" fill />Empezar</button>`) : html`<button class="btn primary" disabled=${(voice ? !said.trim() : !files.length) || can == null} onClick=${read}><${Icon} n="spark" />${voice ? (said.trim() ? 'Armar el registro' : 'Primero dictá o escribí') : 'Leer la foto'}</button>`}>
    ${voice ? html`<p class="sheet-p">Tocá el micrófono y contá lo que hiciste, como se lo contarías a un amigo. Claude arma las series y vos confirmás.</p>
    <${MicButton} rec=${rec} onClick=${toggleMic} has=${!!said.trim()} />
    <textarea id="voice-text" class="input voice-box" rows="6" placeholder="Lo que digas aparece acá. También podés escribirlo." value=${said} onInput=${e => setSaid(e.target.value)}></textarea>
    <p class="muted sm">Decí el ejercicio, cuántas series, repeticiones y kilos, sin formato. Por ejemplo: “press banca 4 series de 10 con 50 kilos, después remo con mancuerna 3 de 10 con 15”. Si fue otro día, decilo (“ayer”, “el lunes”).</p>` : html`<p class="sheet-p">Sacale una foto a la pizarra del WOD, a tu planilla o a una hoja escrita. Claude la lee y te arma el entrenamiento para que lo revises.</p>`}
    ${voice ? null : html`<input ref=${inRef} id="photo-in" type="file" accept=${can && can.mediaTypes ? can.mediaTypes.join(',') : 'image/*'} multiple hidden onChange=${pick} />
    <button class="photo-drop" onClick=${() => inRef.current && inRef.current.click()} aria-label=${files.length ? 'Cambiar fotos' : 'Elegir o sacar una foto'}>
      ${urls.length ? html`<span class="photo-thumbs">${urls.map((u, i) => html`<img key=${i} src=${u} alt=${'Foto ' + (i + 1)} />`)}</span><span class="muted sm">Tocá para cambiar las fotos</span>` : html`<${Icon} n="upload" size=${28} /><b>Elegir o sacar una foto</b><span class="muted sm">${can && can.maxCount > 1 ? `Hasta ${can.maxCount} fotos (por ejemplo, las dos caras de la planilla)` : 'JPG o PNG'}</span>`}
    </button>
    <label class="field"><span class="lbl">Aclaración (opcional)</span><input id="photo-hint" class="input" placeholder="Ej.: es el WOD del jueves; los pesos están en libras" value=${hint} onInput=${e => setHint(e.target.value)} /></label>`}
    ${busy ? html`<p class="thinking">Claude está leyendo la foto…</p>` : null}
    ${err ? html`<p class="muted" role="alert">${err}</p>` : null}
    ${res ? html`<section class="stack">
      <label class="field"><span class="lbl">Nombre</span><input id="photo-title" class="input" value=${res.title} onInput=${e => { const v = e.target.value; setRes(r => Object.assign({}, r, { title: v })); }} /></label>
      ${res.notes ? html`<p class="sheet-p"><b>Notas:</b> ${res.notes}</p>` : null}
      <div class="menu">${res.items.map(it => html`<div key=${it.key} class="chg">
        <span class="grow"><b>${it.id ? getEx(it.id).n : cap(it.name)}</b>
          <small>${it.id ? (norm(getEx(it.id).n) !== norm(it.name) ? `${voice ? 'Dijiste' : 'En la foto'}: “${it.name}” · ` : '') : 'Nuevo ejercicio propio · '}${it.label ? it.label + ' · ' : ''}${it.done.length ? 'hecho: ' + doneTxt(it) : `${it.sets}×${it.rmin === it.rmax ? it.rmin : it.rmin + '–' + it.rmax}${it.t === 'time' ? ' s' : it.t === 'cardio' ? ' min' : ''}`}${it.stepsNote ? ' · ' + it.stepsNote : ''}</small>${hasDone && !savedSets(it).length ? html`<small class="chg-off">Sin ${it.t === 'cardio' ? 'minutos, km ni calorías' : it.t === 'time' ? 'segundos' : 'repeticiones'}: no se guarda. Corregí el texto y volvé a leer.</small>` : null}</span>
        <button class="icon-btn sm" aria-label=${'Cambiar el ejercicio de ' + it.name} onClick=${() => remap(it)}><${Icon} n="swap" /></button>
        <button class="icon-btn sm" aria-label=${'Quitar ' + it.name} onClick=${() => remove(it.key)}><${Icon} n="x" /></button>
      </div>`)}</div>
      <p class="muted sm">Revisá cada línea: con las flechas cambiás el ejercicio si Claude eligió otro. Lo que no está en la biblioteca se crea como ejercicio propio.</p>
      ${hasDone ? html`<div class="card stack"><b>${voice ? 'Cuándo y qué fue' : 'La foto trae series hechas'}</b>
        <label class="field"><span class="lbl">Fecha</span><input id="photo-date" class="input" type="date" value=${date} max=${dayKey(Date.now())} onInput=${e => setDate(e.target.value || dayKey(Date.now()))} /></label>
        <label class="field"><span class="lbl">Duración (minutos)</span><input id="photo-mins" class="input" type="number" inputmode="numeric" min="1" placeholder=${'≈ ' + (logMinutes(res.items) || 60)} value=${mins} onInput=${e => setMins(e.target.value)} />
          <span class="muted sm">${mins ? 'La que anotaste.' : res.items.every(it => it.t === 'cardio') ? 'Si la dejás vacía, se suman los minutos de cada actividad.' : `Si la dejás vacía, se estima en ${logMinutes(res.items) || 0} min por la cantidad de series.`}</span></label>
        <label class="field"><span class="lbl">Rutina</span><select id="photo-rid" class="input" value=${rid} onChange=${e => setRid(e.target.value)}><option value="">Ninguna · entreno libre</option>${S().profile.routines.map(r => html`<option key=${r.id} value=${r.id}>${r.name}</option>`)}</select>
          <span class="muted sm">${rid ? 'Cuenta como hecha: “Te toca” pasa a la siguiente.' : 'Si seguiste una rutina del plan, elegila para que “Te toca” lo sepa.'}</span></label>
        ${voice ? null : html`<button class="btn primary sm" style="align-self:flex-start" onClick=${logDone}><${Icon} n="check" />Registrar como hecho</button>`}</div>` : null}
      <button class="btn ghost sm" style="align-self:flex-start" onClick=${read}><${Icon} n="refresh" />Volver a leer</button>
    </section>` : null}
  <//>`;
}
