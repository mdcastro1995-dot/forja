
/* ========== el coach: semana, qué toca hoy y la charla ========== */
// profile.coach = { week, notes: [{id, text, d}] }
// week = { id, start 'AAAA-MM-DD' (lunes), title, notes, days: [{ id, wd (0 = lunes), name, focus, ex: [{ id, sets, reps, kg|null, rest, tip }] }] }
// Cada "Hecho" guarda un entrenamiento normal con w.plan = { week, day }.
// La charla vive en localStorage ('chat'): [{ id, role: 'user'|'coach'|'event', text, blocks, t, used }]

const WD_LONG = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const WD_SHORT = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const wdOf = (t) => (new Date(t).getDay() + 6) % 7;
const weekKey = (t) => dayKey(startOfWeek(t == null ? Date.now() : t));

/* ---- técnica e imágenes ---- */
const FDB = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises/';
function tecFor(id) { return (typeof TEC !== 'undefined' && TEC[id]) || null; }
function exImg(id, n) { const t = tecFor(id); return t && t.fdb ? FDB + t.fdb + '/' + (n || 0) + '.jpg' : null; }
function ytUrl(id) { const t = tecFor(id); const q = (t && t.yt) || (getEx(id).n + ' técnica correcta'); return 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q); }
function perDb(def) { return def.eq === 'mancuernas' || def.eq === 'kettlebell'; }
function repsLow(reps) { const m = String(reps == null ? '' : reps).match(/\d+([.,]\d+)?/); return m ? Math.round(num(m[0])) : 0; }

/* ---- semana ---- */
function curWeek(s) { const c = s.profile.coach; return c && c.week && Array.isArray(c.week.days) && c.week.days.length ? c.week : null; }
function weekIsCurrent(w) { return !!w && w.start === weekKey(); }
function weekIsNext(w) { return !!w && w.start > weekKey(); }
function saveStart() { const now = Date.now(); return wdOf(now) >= 5 ? dayKey(startOfWeek(now) + 8 * DAY) : weekKey(now); } // sábado y domingo: arma la semana que empieza el lunes
function doneIn(s, w) { const k0 = startOfDay(keyTime(w.start)), k1 = k0 + 7 * DAY; return s.workouts.filter(x => x.plan && x.plan.week === w.id && x.start >= k0 && x.start < k1); }
function todayInfo(s) {
  const w = curWeek(s); if (!w) return null;
  const now = Date.now(), wd = wdOf(now), cur = weekIsCurrent(w), upcoming = weekIsNext(w);
  const done = cur ? doneIn(s, w) : [];
  const doneIds = new Set(done.map(x => x.plan.day));
  const todayW = s.workouts.find(x => dayKey(x.start) === dayKey(now));
  const planned = w.days.find(d => d.wd === wd) || null;
  const next = (planned && !doneIds.has(planned.id) ? planned : null) || w.days.filter(d => !doneIds.has(d.id)).sort((a, b) => ((a.wd - wd + 7) % 7) - ((b.wd - wd + 7) % 7))[0] || null;
  return { week: w, cur, upcoming, wd, done, doneIds, todayW, planned: cur ? planned : null, next: cur ? next : (upcoming ? w.days[0] : null) };
}
function exLine(e) {
  const def = getEx(e.id);
  if (def.t === 'cardio') return e.reps ? String(e.reps) : 'cardio';
  const r = `${e.sets || 1} × ${e.reps || '–'}${def.t === 'time' ? ' s' : ''}`;
  return e.kg ? `${r} · ${f2(e.kg)} kg${perDb(def) ? ' c/u' : ''}` : r;
}
function dayMinutes(ex) {
  // 5 min de entrada en calor + por serie ~45 s de trabajo más el descanso (2 min en básicos, 75 s en aislados si el coach no lo fijó)
  let m = 5;
  for (const e of ex) { const def = getEx(e.id); m += def.t === 'cardio' ? (repsLow(e.reps) || 20) : (e.sets || 1) * (0.75 + (e.rest || (def.k === 'c' ? 120 : 75)) / 60); }
  return Math.max(10, Math.round(m / 5) * 5);
}
function setsFor(e) {
  const def = getEx(e.id), r = repsLow(e.reps), n = clamp(Math.round(num(e.sets) || 1), 1, 10);
  if (def.t === 'cardio') return [{ t: 'n', m: r || 20 }];
  if (def.t === 'time') return Array.from({ length: n }, () => ({ t: 'n', s: r || 30 }));
  return Array.from({ length: n }, () => ({ t: 'n', w: num(e.kg) || 0, r: r || 8 }));
}
function logWorkout({ name, ex, date, plan, note }) {
  const now = Date.now(), mins = dayMinutes(ex);
  const end = date && date !== dayKey(now) ? keyTime(date) + 7 * 36e5 : now;
  const w = { id: uid(), name: name || 'Entrenamiento', routineId: null, plan: plan || null, start: end - mins * 60e3, end, dur: mins * 60, ex: ex.map(e => ({ id: e.id, n: getEx(e.id).n, sets: setsFor(e) })), note: note || '', feel: null };
  const st = workoutStats(w); w.vol = Math.round(st.vol); w.nsets = st.sets;
  A.putWorkout(w);
  return w;
}
function markDone(day, w) { const x = logWorkout({ name: day.name, ex: day.ex, plan: { week: w.id, day: day.id }, note: 'Hecho según la semana del coach.' }); toast(`Listo: ${day.name} hecho`); return x; }

/* ---- limpieza de lo que propone el coach ---- */
function cleanExList(list) {
  const ids = new Set(allExercises().map(x => x.id));
  return (Array.isArray(list) ? list : []).filter(e => e && ids.has(String(e.id))).slice(0, 10).map(e => {
    const def = getEx(String(e.id)), kg = num(e.kg);
    return { id: String(e.id), sets: clamp(Math.round(num(e.sets) || (def.t === 'cardio' ? 1 : 3)), 1, 10), reps: String(e.reps == null ? (def.t === 'cardio' ? '20 min' : '8-10') : e.reps).slice(0, 16), kg: def.t === 'cardio' || def.t === 'time' || !kg ? null : clamp(Math.round(kg * 4) / 4, 0, 400), rest: e.rest ? clamp(Math.round(num(e.rest)), 20, 300) : null, tip: e.tip ? String(e.tip).slice(0, 160) : '' };
  });
}
function cleanWeek(b) {
  const used = new Set();
  const days = (Array.isArray(b.days) ? b.days : []).slice(0, 7).map((d, i) => {
    let wd = clamp(Math.round(num(d.wd) != null ? num(d.wd) : i), 0, 6);
    while (used.has(wd) && wd < 6) wd++;
    used.add(wd);
    return { id: 'd' + (i + 1), wd, name: String(d.name || 'Día ' + (i + 1)).slice(0, 40), focus: String(d.focus || '').slice(0, 120), ex: cleanExList(d.ex) };
  }).filter(d => d.ex.length).sort((a, b2) => a.wd - b2.wd);
  if (!days.length) return null;
  return { title: String(b.title || 'Tu semana').slice(0, 60), notes: String(b.notes || '').slice(0, 300), days };
}
const BLOCK_TYPES = new Set(['choices', 'workout', 'week', 'chart', 'stats', 'exercise', 'ask', 'note']);
function cleanBlocks(arr) {
  const out = [];
  for (const b of (Array.isArray(arr) ? arr : []).slice(0, 6)) {
    if (!b || !BLOCK_TYPES.has(b.type)) continue;
    if (b.type === 'choices') { const o = (Array.isArray(b.options) ? b.options : []).map(x => String(x).slice(0, 60)).filter(Boolean).slice(0, 4); if (o.length) out.push({ type: 'choices', options: o }); }
    else if (b.type === 'workout') { const ex = cleanExList(b.ex); if (ex.length) out.push({ type: 'workout', title: String(b.title || 'Rutina').slice(0, 60), focus: String(b.focus || '').slice(0, 120), ex, action: b.action === 'log' ? 'log' : b.action === 'done' ? 'done' : 'none', date: /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? b.date : null, day: b.day ? String(b.day) : null }); }
    else if (b.type === 'week') { const w = cleanWeek(b); if (w) out.push(Object.assign({ type: 'week' }, w)); }
    else if (b.type === 'chart') { const m = ['weight', 'e1rm', 'sessions'].includes(b.metric) ? b.metric : null; if (m && (m !== 'e1rm' || (b.ex && !getEx(String(b.ex)).missing))) out.push({ type: 'chart', metric: m, ex: m === 'e1rm' ? String(b.ex) : null }); }
    else if (b.type === 'stats') out.push({ type: 'stats' });
    else if (b.type === 'exercise') { if (b.id && !getEx(String(b.id)).missing) out.push({ type: 'exercise', id: String(b.id) }); }
    else if (b.type === 'ask') { const f = ['kg', 'waist'].includes(b.field) ? b.field : null; if (f) out.push({ type: 'ask', field: f, label: String(b.label || (f === 'kg' ? 'Tu peso de hoy' : 'Tu cintura')).slice(0, 60) }); }
    else if (b.type === 'note') { const t = String(b.text || '').trim().slice(0, 200); if (t) out.push({ type: 'note', text: t, nid: uid() }); }
  }
  return out;
}
function splitReply(full) {
  const i = full.indexOf('<ui>');
  if (i < 0) return { text: full.trim(), blocks: [] };
  const text = full.slice(0, i).trim();
  let raw = full.slice(i + 4); const j = raw.indexOf('</ui>'); if (j >= 0) raw = raw.slice(0, j);
  let arr = null; try { arr = JSON.parse(raw.trim()); } catch (e) { const a = raw.indexOf('['), z = raw.lastIndexOf(']'); if (a >= 0 && z > a) { try { arr = JSON.parse(raw.slice(a, z + 1)); } catch (e2) { arr = null; } } }
  return { text, blocks: cleanBlocks(arr) };
}

/* ---- lo que sabe el coach ---- */
function weekText(s, w) {
  const done = new Set(doneIn(s, w).map(x => x.plan.day)), cur = weekIsCurrent(w);
  return `"${w.title}" (semana del ${w.start}):\n` + w.days.map(d => `- [${d.id}] ${WD_LONG[d.wd]}: ${d.name} — ${d.ex.map(e => `${getEx(e.id).n} [${e.id}] ${exLine(e)}`).join('; ')}${cur ? (done.has(d.id) ? ' — HECHO' : ' — pendiente') : ''}`).join('\n');
}
function historyText(s, days) {
  const from = Date.now() - days * DAY;
  const ws = s.workouts.filter(w => w.start >= from).slice().sort((a, b) => a.start - b.start);
  if (!ws.length) return 'Sin entrenamientos registrados en este período.';
  return ws.map(w => `- ${dayKey(w.start)} (${WD_LONG[wdOf(w.start)]}) ${w.name}${w.plan ? ' [marcado Hecho: cargas de la propuesta]' : ''}: ` + (w.ex || []).map(e => {
    const def = getEx(e.id), sets = (e.sets || []).filter(x => x.t !== 'w');
    if (!sets.length) return null;
    if (def.t === 'cardio') return `${e.n || def.n} ${sets.map(x => setTxt(x, def)).join(', ')}`;
    const top = sets.reduce((a, x) => ((x.w || 0) > (a.w || 0) || ((x.w || 0) === (a.w || 0) && (x.r || 0) > (a.r || 0)) ? x : a), sets[0]);
    return `${e.n || def.n} [${e.id}] ${sets.length}×, mejor ${setTxt(top, def)}`;
  }).filter(Boolean).join('; ') + (w.note && !w.plan ? ` · nota: "${String(w.note).slice(0, 120)}"` : '')).join('\n');
}
function coachData(s) {
  const p = s.profile, now = Date.now(), L = [];
  L.push(`HOY: ${DF_LONG.format(now)} (${dayKey(now)}), son las ${DF_TIME.format(now)}`);
  const be = s.body.entries, lk = be[be.length - 1];
  const old = lk ? be.slice().reverse().find(e => keyTime(e.d) <= keyTime(lk.d) - 25 * DAY) : null;
  L.push(`ATLETA: ${p.height ? 'altura ' + f2(p.height) + ' cm; ' : ''}${lk ? `peso ${f2(lk.kg)} kg (${lk.d})${old ? `, ${f2(old.kg)} kg el ${old.d}` : ''}` : 'peso sin registrar'}.`);
  if (p.injury) L.push(`Lesión registrada: ${p.injury.area || ''} ${p.injury.side === 'der' ? 'derecho' : p.injury.side === 'izq' ? 'izquierdo' : ''} · ${p.injury.status || ''} (desde ${p.injury.since || '?'}).`);
  const notes = (p.coach && p.coach.notes) || [];
  if (notes.length) L.push('Tus notas sobre el atleta:\n' + notes.map(n => `- (${n.d}) ${n.text}`).join('\n'));
  const w = curWeek(s);
  if (w && weekIsCurrent(w)) L.push('SEMANA ACTUAL GUARDADA\n' + weekText(s, w));
  else if (w && weekIsNext(w)) L.push(`SEMANA PRÓXIMA YA GUARDADA (arranca el lunes ${w.start})\n` + weekText(s, w));
  else { L.push('SEMANA ACTUAL: todavía no hay semana armada para esta semana.'); if (w) L.push('ÚLTIMA SEMANA GUARDADA (para progresar a partir de ella)\n' + weekText(s, w)); }
  L.push('ENTRENAMIENTOS DE LOS ÚLTIMOS 28 DÍAS\n' + historyText(s, 28));
  const wk0 = startOfWeek(now), per = [];
  for (let i = 7; i >= 0; i--) { const a = wk0 - i * 7 * DAY; per.push(new Set(s.workouts.filter(x => x.start >= a && x.start < a + 7 * DAY).map(x => dayKey(x.start))).size); }
  L.push(`Días entrenados por semana (8 semanas, la última es la actual): ${per.join(', ')}.`);
  const idx = INDEX(s.workouts);
  const top = Object.values(idx.byEx).filter(r => getEx(r.id).t === 'wr' && r.sessions.length >= 2).sort((a, b) => b.sessions.length - a.sessions.length).slice(0, 8);
  if (top.length) L.push('Fuerza (1RM estimado, primera → última sesión): ' + top.map(r => `${getEx(r.id).n} ${NF1.format(r.sessions[0].e1)} → ${NF1.format(r.last.e1)} kg`).join('; ') + '.');
  return L.join('\n');
}
function coachStable(s) {
  const eq = new Set(s.profile.settings.equipment || Object.keys(EQUIP));
  const lib = allExercises().filter(x => eq.has(x.eq) || x.custom).map(x => `${x.id} | ${x.n} | ${MUSCLES[x.m] || x.m} | ${x.t === 'time' ? 'segundos' : x.t === 'cardio' ? 'cardio (minutos)' : x.t === 'bw' ? 'peso corporal' : 'kg × reps'}`).join('\n');
  return `Sos el coach de Forja: un profe de gimnasio que conoce todos los datos del atleta (están más abajo y se actualizan en cada mensaje). Trabajás con evidencia (sobrecarga progresiva, volumen por músculo, RIR, recuperación de 48-72 h por músculo grande) y hablás en español rioplatense, con voseo, cálido y directo.

CÓMO TRABAJÁS
- El atleta te usa sobre todo una vez por semana para armar la semana y cada día para saber qué hacer hoy. Si hoy es sábado o domingo, "armar la semana" es la que empieza el lunes (así se guarda); de lunes a viernes es la semana en curso, y si ya pasaron días, repartí lo que falta en los días que quedan. Tené siempre en cuenta qué ya hizo esta semana, qué músculos entrenó en los últimos 2-3 días, su lesión y su tiempo.
- La app estima la duración así: 5 min de entrada en calor + por cada serie 45 s de trabajo más su descanso ("rest", o 120 s en básicos y 75 s en aislados si no lo ponés); el cardio cuenta sus minutos. Si el atleta tiene poco tiempo, ajustá series y descansos para que esa cuenta entre en sus minutos.
- Respuestas cortas: 1 a 4 frases. Los detalles van en las tarjetas visuales, no en el texto. Nada de listas largas en el texto.
- Si te falta un dato clave (días disponibles, tiempo, cómo se siente), preguntá con opciones para tocar en lugar de suponer.
- Los kilos salen de sus cargas reales recientes; subí de a 2,5 kg en barra o 1-2 kg por mancuerna cuando completó el rango de reps. Si un ejercicio es nuevo para él, poné un peso prudente y decilo en "tip". En mancuernas el kg es por mancuerna.
- No inventes números del historial: si querés mostrar progreso, pedí un gráfico (la app lo dibuja con los datos reales).
- Nada se guarda solo: proponé y el atleta confirma tocando el botón de la tarjeta.
- Si cuenta lo que hizo ("hoy hice banca 80 × 5…"), devolvé una tarjeta "workout" con action "log" para que lo guarde.
- Ante dolor fuerte o lesión nueva, recomendá consultar a un profesional; no des diagnósticos.

ELEMENTOS VISUALES
Al final de cada respuesta, si suma, agregá <ui> con un array JSON </ui>. Nunca pongas el JSON en otro lugar. Tipos:
- {"type":"choices","options":["…"]} → 2 a 4 respuestas cortas que el atleta podría decirte a continuación (escritas como las diría él). Ponelo casi siempre.
- {"type":"workout","title":"Espalda + Bíceps","focus":"una frase","day":"d2","date":"AAAA-MM-DD","action":"done"|"log"|"none","ex":[{"id":"jalon_pecho","sets":3,"reps":"8-10","kg":52.5,"rest":120,"tip":"…"}]} → una sesión. "done" = la que tiene que hacer hoy (botón Hecho); "log" = una sesión que ya hizo y quiere registrar (con "date"); "none" = solo mostrar. "day" = id del día de la semana guardada si corresponde.
- {"type":"week","title":"Semana 3 · empuje fuerte","notes":"una frase","days":[{"wd":0,"name":"Pecho + Tríceps","focus":"…","ex":[…mismo formato…]}]} → propuesta de semana completa ("wd": 0 = lunes … 6 = domingo). Tiene botón para guardarla.
- {"type":"chart","metric":"weight"|"e1rm"|"sessions","ex":"press_banca"} → gráfico con datos reales (e1rm necesita "ex").
- {"type":"stats"} → resumen de la semana y del mes.
- {"type":"exercise","id":"press_banca"} → foto y técnica del ejercicio.
- {"type":"ask","field":"kg"|"waist","label":"…"} → campo para que cargue su peso o su cintura.
- {"type":"note","text":"…"} → algo que querés recordar del atleta para siempre (preferencias, molestias, horarios). Usalo poco.
Los "id" de ejercicios tienen que ser SOLO de esta lista (id | nombre | músculo | tipo):
${lib}`;
}

/* ---- la charla ---- */
const CHAT_MAX = 120;
function saveChat() { LS.set('chat', S().chat.slice(-CHAT_MAX).filter(m => !m.streaming)); }
function pushChat(m) { set(s => ({ chat: s.chat.concat([Object.assign({ id: uid(), t: Date.now() }, m)]).slice(-CHAT_MAX) })); saveChat(); }
function updChat(id, patch) { set(s => ({ chat: s.chat.map(m => m.id === id ? Object.assign({}, m, typeof patch === 'function' ? patch(m) : patch) : m) })); }
function apiHistory(chat) {
  const msgs = [];
  const add = (role, text) => { if (!text) return; const last = msgs[msgs.length - 1]; if (last && last.role === role) last.content += '\n\n' + text; else msgs.push({ role, content: text }); };
  for (const m of chat.slice(-30)) {
    if (m.role === 'user') add('user', m.text);
    else if (m.role === 'event') add('user', `[La app: ${m.text}]`);
    else if (m.role === 'coach' && !m.err && !m.streaming) add('assistant', (m.text || '') + (m.blocks && m.blocks.length ? `\n<ui>${JSON.stringify(m.blocks.map(b => { const c = Object.assign({}, b); delete c.nid; return c; }))}</ui>` : ''));
  }
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  return msgs;
}
let coachCtl = null;
function coachEffort(text) { return /semana|plan|rutina|armemos|program|cambi/i.test(text) ? 'medium' : 'low'; }
async function askCoach(text) {
  text = String(text || '').trim(); if (!text) return;
  const s = S(), sample = s.caps.sample;
  pushChat({ role: 'user', text });
  if (!sample || !sample.stream) { pushChat({ role: 'coach', text: 'Para responderte necesito tu clave de Anthropic. Cargala en Ajustes (el engranaje de arriba) y seguimos.', err: true, blocks: [] }); return; }
  if (coachCtl) coachCtl.abort();
  const id = uid(); const ac = new AbortController(); coachCtl = ac;
  set(st => ({ chat: st.chat.concat([{ id, role: 'coach', text: '', blocks: [], t: Date.now(), streaming: true }]) }));
  let raf = 0, latest = '';
  const flush = () => { raf = 0; updChat(id, { text: latest.split('<ui>')[0] }); };
  try {
    const r = await sample.stream({
      system: [coachStable(S()), 'DATOS DEL ATLETA (registrados en Forja)\n' + coachData(S())],
      messages: apiHistory(S().chat.filter(m => m.id !== id)),
      effort: coachEffort(text), signal: ac.signal,
      onText: (d, full) => { latest = full; if (!raf) raf = requestAnimationFrame(flush); },
    });
    const { text: t, blocks } = splitReply(r.text);
    updChat(id, { text: t || '…', blocks, streaming: false });
    const notes = blocks.filter(b => b.type === 'note');
    if (notes.length) A.profile(p => { p.coach = p.coach || {}; p.coach.notes = (p.coach.notes || []).concat(notes.map(n => ({ id: n.nid, text: n.text, d: dayKey(Date.now()) }))).slice(-30); });
  } catch (e) {
    const cancelled = e && e.code === 'cancelled';
    updChat(id, { text: cancelled ? (latest.split('<ui>')[0].trim() || 'Cancelado.') : (e && e.code === 'not_granted' && e.message ? e.message : sampleErr(e)), streaming: false, err: !cancelled, blocks: [] });
  }
  if (coachCtl === ac) coachCtl = null;
  saveChat();
}
function stopCoach() { if (coachCtl) coachCtl.abort(); }

/* ---- saludo local (sin IA): qué toca hoy y atajos ---- */
function greeting(s) {
  const ti = todayInfo(s), h = new Date().getHours();
  const hola = h < 12 ? 'Buen día' : h < 20 ? 'Buenas tardes' : 'Buenas noches';
  if (!ti) return { text: `${hola}. Soy tu coach: conozco tu historial y te ayudo a armar la semana y a decidir qué hacer cada día. ¿Armamos tu semana?`, blocks: [{ type: 'stats' }, { type: 'choices', options: ['Armemos la semana', '¿Cómo vengo?', 'Registrar lo que hice'] }] };
  if (ti.upcoming) return { text: `${hola}. Tu semana arranca el lunes con ${ti.week.days[0].name}. Este finde, descanso o algo suave.`, blocks: [{ type: 'stats' }, { type: 'choices', options: ['Quiero hacer algo hoy', '¿Cómo vengo?', 'Cambiemos la semana'] }] };
  if (!ti.cur) return { text: `${hola}. Arrancó una semana nueva. Miro cómo te fue y te propongo la próxima, ¿dale?`, blocks: [{ type: 'stats' }, { type: 'choices', options: ['Armemos la semana', '¿Cómo me fue la semana pasada?', '¿Qué hago hoy?'] }] };
  if (ti.todayW) return { text: `${hola}. Hoy ya entrenaste (${ti.todayW.name}). Llevás ${ti.done.length} de ${ti.week.days.length} días de la semana.`, blocks: [{ type: 'choices', options: ['¿Cómo vengo?', '¿Qué toca mañana?', 'Registrar algo más'] }] };
  if (ti.next) return { text: `${hola}. ${ti.planned && ti.next.id === ti.planned.id ? 'Hoy toca' : 'Lo próximo de tu semana es'} ${ti.next.name}. Llevás ${ti.done.length} de ${ti.week.days.length} días.`, blocks: [{ type: 'choices', options: ['Tengo poco tiempo hoy', 'Hoy no puedo ir', 'Me duele algo', 'Cambiá un ejercicio'] }] };
  return { text: `${hola}. Completaste los ${ti.week.days.length} días de la semana. Hoy toca descansar, o algo suave si tenés ganas.`, blocks: [{ type: 'stats' }, { type: 'choices', options: ['Quiero hacer algo extra', '¿Cómo vengo?'] }] };
}
function ensureGreeting() {
  const s = S(), today = dayKey(Date.now());
  const last = s.chat.filter(m => m.role !== 'event').slice(-1)[0];
  if (last && dayKey(last.t) === today) return;
  const g = greeting(s);
  pushChat({ role: 'coach', text: g.text, blocks: g.blocks, local: true });
}

/* ---- acciones desde las tarjetas ---- */
function markUsed(msgId, bi, v) { updChat(msgId, m => ({ used: Object.assign({}, m.used, { [bi]: v }) })); saveChat(); }
function saveWeekFrom(msgId, bi, b) {
  const w = { id: uid(), start: saveStart(), title: b.title, notes: b.notes, days: b.days };
  A.profile(p => { p.coach = p.coach || {}; p.coach.week = w; });
  markUsed(msgId, bi, true);
  pushChat({ role: 'event', text: `Guardé la semana "${b.title}".` });
  toast('Semana guardada');
}
function logFrom(msgId, bi, b) {
  const w = curWeek(S());
  const dayOk = w && weekIsCurrent(w) && b.day && w.days.some(d => d.id === b.day);
  const x = logWorkout({ name: b.title, ex: b.ex, date: b.action === 'log' ? b.date : null, plan: dayOk && b.action === 'done' ? { week: w.id, day: b.day } : null, note: b.action === 'log' ? 'Registrado charlando con el coach.' : 'Hecho, propuesto por el coach.' });
  markUsed(msgId, bi, x.id);
  pushChat({ role: 'event', text: b.action === 'log' ? `Registré "${b.title}" del ${b.date ? DF_DAYS.format(new Date(keyTime(b.date))) : 'día de hoy'}.` : `Marqué "${b.title}" como hecho.` });
  toast(b.action === 'log' ? 'Sesión guardada' : `Listo: ${b.title} hecho`);
}
