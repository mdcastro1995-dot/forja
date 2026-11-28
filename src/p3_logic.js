
/* ========== derived data ========== */
function buildIndex(workouts) {
  const byEx = {}, byW = {}, prs = [];
  const asc = workouts.slice().sort((a, b) => a.start - b.start);
  for (const w of asc) {
    for (const e of (w.ex || [])) {
      const def = getEx(e.id);
      const all = e.sets || [];
      const work = all.filter(x => x.t !== 'w');
      if (!work.length) continue;
      const ss = { wid: w.id, t: w.start, all, sets: work, n: work.length, e1: 0, maxW: 0, maxR: 0, maxS: 0, maxM: 0, maxD: 0, vol: 0, reps: 0, best: null };
      for (const x of work) {
        const wt = x.w || 0, r = x.r || 0;
        if (def.t === 'wr' || def.t === 'bw') {
          ss.vol += wt * r; ss.reps += r;
          if (wt > ss.maxW) ss.maxW = wt;
          if (r > ss.maxR) ss.maxR = r;
          const v = e1rm(wt, r);
          if (v > ss.e1) { ss.e1 = v; ss.best = x; }
        } else if (def.t === 'time') {
          if ((x.s || 0) > ss.maxS) { ss.maxS = x.s || 0; ss.best = x; }
        } else {
          if ((x.m || 0) > ss.maxM) { ss.maxM = x.m || 0; ss.best = x; }
          if ((x.d || 0) > ss.maxD) ss.maxD = x.d || 0;
        }
      }
      if (!ss.best) ss.best = work.reduce((a, x) => ((x.r || 0) > (a.r || 0) ? x : a), work[0]);
      let rec = byEx[e.id];
      if (!rec) rec = byEx[e.id] = { id: e.id, sessions: [], best: { e1: 0, w: 0, r: 0, s: 0, m: 0, d: 0, vol: 0 } };
      const B = rec.best;
      if (rec.sessions.length) {
        const ev = (k, v) => { const p = { t: w.start, wid: w.id, ex: e.id, n: e.n || def.n, k, v }; prs.push(p); (byW[w.id] || (byW[w.id] = [])).push(p); };
        if (def.t === 'wr') { if (ss.e1 > B.e1 + 0.05) ev('e1', ss.e1); if (ss.maxW > B.w + 0.05) ev('w', ss.maxW); }
        else if (def.t === 'bw') { if (ss.maxR > B.r) ev('r', ss.maxR); if (ss.maxW > 0 && ss.maxW > B.w + 0.05) ev('w', ss.maxW); }
        else if (def.t === 'time') { if (ss.maxS > B.s) ev('s', ss.maxS); }
        else { if (ss.maxD > B.d + 0.01) ev('d', ss.maxD); if (ss.maxM > B.m + 0.01) ev('m', ss.maxM); }
      }
      B.e1 = Math.max(B.e1, ss.e1); B.w = Math.max(B.w, ss.maxW); B.r = Math.max(B.r, ss.maxR);
      B.s = Math.max(B.s, ss.maxS); B.m = Math.max(B.m, ss.maxM); B.d = Math.max(B.d, ss.maxD); B.vol = Math.max(B.vol, ss.vol);
      rec.sessions.push(ss); rec.last = ss;
    }
  }
  return { byEx, byW, prs };
}
let _idxW = null, _idx = null;
function INDEX(workouts) { if (workouts !== _idxW || !_idx) { _idx = buildIndex(workouts); _idxW = workouts; } return _idx; }

const PR_LABEL = { e1: '1RM estimado', w: 'Peso máximo', r: 'Más repeticiones', s: 'Mejor tiempo', d: 'Mayor distancia', m: 'Más minutos' };
function prVal(p) { return p.k === 'e1' || p.k === 'w' ? fKg(Math.round(p.v * 10) / 10) : p.k === 'r' ? p.v + ' reps' : p.k === 's' ? p.v + ' s' : p.k === 'd' ? f2(p.v) + ' km' : f2(p.v) + ' min'; }
function setTxt(x, def) {
  if (!x) return '—';
  if (def.t === 'time') return (x.s || 0) + ' s';
  if (def.t === 'cardio') { const p = []; if (x.m || (!x.d && !x.kcal)) p.push(f2(x.m || 0) + ' min'); if (x.d) p.push(f2(x.d) + ' km'); if (x.kcal) p.push(Math.round(x.kcal) + ' kcal'); return p.join(' · '); }
  if (def.t === 'bw') return (x.w ? '+' + f2(x.w) + ' kg × ' : '') + (x.r || 0) + ' reps';
  return f2(x.w || 0) + ' kg × ' + (x.r || 0);
}
function workoutStats(w) {
  let vol = 0, sets = 0;
  for (const e of w.ex || []) for (const x of e.sets || []) if (x.t !== 'w') { sets++; vol += (x.w || 0) * (x.r || 0); }
  return { vol, sets };
}

/* ========== export / import ========== */
const csvCell = (v) => { const s = String(v == null ? '' : v); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
function toCSV(workouts) {
  const rows = [['fecha', 'hora', 'entrenamiento', 'ejercicio', 'musculo', 'serie', 'tipo', 'peso_kg', 'reps', 'segundos', 'minutos', 'km', 'rpe', 'e1rm_kg', 'nota']];
  for (const w of workouts.slice().sort((a, b) => a.start - b.start)) {
    for (const e of w.ex || []) {
      const def = getEx(e.id);
      (e.sets || []).forEach((x, i) => rows.push([dayKey(w.start), DF_TIME.format(new Date(w.start)), w.name, e.n || def.n, MUSCLES[def.m] || '', i + 1, TYPE_NAMES[x.t || 'n'], x.w != null ? x.w : '', x.r != null ? x.r : '', x.s != null ? x.s : '', x.m != null ? x.m : '', x.d != null ? x.d : '', x.rpe != null ? x.rpe : '', def.t === 'wr' && x.r ? Math.round(e1rm(x.w || 0, x.r) * 10) / 10 : '', i === 0 ? (w.note || '') : '']));
    }
  }
  return '﻿' + rows.map(r => r.map(csvCell).join(',')).join('\n');
}
function backupJSON() { const s = S(); return JSON.stringify({ app: 'forja', v: 2, exportedAt: new Date().toISOString(), profile: s.profile, body: s.body, workouts: s.workouts }, null, 1); }
function importBackup(text) {
  let o; try { o = JSON.parse(text); } catch (e) { o = null; }
  if (!o || o.app !== 'forja' || !Array.isArray(o.workouts)) { toast('Ese archivo no es un respaldo de Forja.', 'bad'); return; }
  const ws = o.workouts.filter(w => w && w.id && w.start && Array.isArray(w.ex));
  const have = new Set(S().workouts.map(w => w.id));
  const nNew = ws.filter(w => !have.has(w.id)).length;
  const be = o.body && Array.isArray(o.body.entries) ? o.body.entries.filter(e => e && e.d && e.kg) : [];
  const haveD = new Set(S().body.entries.map(e => e.d)), nBody = be.filter(e => !haveD.has(e.d)).length;
  openSheet('confirm', {
    title: 'Importar respaldo',
    body: `Se suman ${nNew} ${plural(nNew, 'sesión nueva', 'sesiones nuevas')} y ${nBody} ${plural(nBody, 'peso', 'pesos')}. Tu plan y tus visitas no se tocan, y lo repetido no se duplica.`,
    ok: 'Importar',
    onOk: () => {
      const bp = o.profile || {};
      A.profile(p => {
        if (!p.height && bp.height) p.height = bp.height;
        if (!p.injury && bp.injury) p.injury = bp.injury;
        const cs = new Map((p.custom || []).map(c => [c.id, c]));
        for (const c of (bp.custom || [])) if (c && c.id && !cs.has(c.id)) cs.set(c.id, c);
        p.custom = [...cs.values()];
        if (!p.coach && bp.coach) p.coach = bp.coach;
        if ((!p.visits || !p.visits.length) && Array.isArray(bp.visits)) p.visits = bp.visits;
        if (bp.settings && bp.settings.equipment && !(p.settings && p.settings.equipment)) p.settings = { ...(p.settings || {}), equipment: bp.settings.equipment };
      });
      if (be.length) A.body(b => { const m = new Map(b.entries.map(e => [e.d, e])); for (const e of be) if (!m.has(e.d)) m.set(e.d, { d: e.d, kg: e.kg }); b.entries = [...m.values()]; });
      const list = S().workouts.slice(); for (const w of ws) if (!have.has(w.id)) list.push(clone(w));
      list.sort((a, b) => b.start - a.start); set({ workouts: list }); persistCache();
      toast(`Listo: ${nNew} ${plural(nNew, 'sesión importada', 'sesiones importadas')}`);
    },
  });
}
async function offerFile(filename, data) {
  const d = S().caps.downloads;
  if (!d) { openSheet('exportText', { filename, data }); return; }
  try { await d.save({ filename, data }); }
  catch (e) {
    const code = e && e.code;
    if (code === 'declined') return;
    if (code === 'rate_limited') { toast('Esperá unos segundos y probá de nuevo.', 'warn'); return; }
    openSheet('exportText', { filename, data });
  }
}
function sampleErr(e) {
  const c = e && e.code;
  if (c === 'not_granted') return 'No hay permiso para usar Claude desde esta app. Podés habilitarlo en los permisos del artifact.';
  if (c === 'rate_limited') return 'Llegaste al límite de consultas por ahora. Probá de nuevo en un rato.';
  if (c === 'sampling_disabled' || c === 'capability_disabled' || c === 'capability_removed' || c === 'not_declared') return 'Claude no está disponible en esta vista.';
  if (c === 'session_expired') return (SHELL ? 'Tu sesión expiró. Volvé a entrar.' : 'Tu sesión expiró. Volvé a iniciar sesión en claude.ai.');
  if (c === 'refused') return 'Claude no respondió esta consulta. Reformulala.';
  if (c === 'invalid_json') return 'La respuesta no vino en el formato esperado. Probá de nuevo.';
  if (c === 'prompt_too_large') return 'Hay demasiados datos para una sola consulta.';
  return 'No se pudo completar la consulta. Probá de nuevo.';
}
