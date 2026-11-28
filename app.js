(function () {
'use strict';
if (!window.htmPreact) {
  var bm = document.getElementById('boot-msg');
  if (bm) bm.textContent = 'No se pudo cargar la app. Revisá tu conexión y volvé a abrirla.';
  throw new Error('htmPreact no disponible');
}
const { html, render, useState, useEffect, useMemo, useRef } = window.htmPreact;
/* no zoom: pinch and double-tap behave like an app, not a web page */
(() => {
  const stop = (e) => { if (e.cancelable) e.preventDefault(); };
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, stop, { passive: false }));
  document.addEventListener('touchmove', (e) => { if (e.touches && e.touches.length > 1) stop(e); }, { passive: false });
  let last = 0;
  document.addEventListener('touchend', (e) => { const now = Date.now(); if (now - last < 320 && !(e.target.closest && e.target.closest('input,textarea,select'))) stop(e); last = now; }, { passive: false });
})();

/* ========== helpers ========== */
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
const DEVICE = uid();
const clone = (o) => { if (o == null) return o; try { return structuredClone(o); } catch (e) { return JSON.parse(JSON.stringify(o)); } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const num = (v) => { if (v == null || v === '') return null; if (typeof v === 'number') return isFinite(v) ? v : null; const n = parseFloat(String(v).replace(',', '.').trim()); return isFinite(n) ? n : null; };
const NF = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 2 });
const NF1 = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 1 });
const NF0 = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 0 });
const f2 = (v) => v == null || isNaN(v) ? '–' : NF.format(v);
const fKg = (v) => v == null || isNaN(v) ? '–' : NF.format(Math.round(v * 100) / 100) + ' kg';
const fVol = (kg) => !kg ? '0 kg' : kg >= 10000 ? NF1.format(kg / 1000) + ' t' : NF0.format(kg) + ' kg';
const toStr = (v) => v == null || v === '' ? '' : String(v).replace('.', ',');
const pad2 = (n) => String(n).padStart(2, '0');
const fDur = (sec) => { sec = Math.max(0, Math.round(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return h ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`; };
const fMin = (sec) => { const m = Math.round((sec || 0) / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${pad2(m % 60)} min` : `${m} min`; };
const DF_LONG = new Intl.DateTimeFormat('es-UY', { weekday: 'long', day: 'numeric', month: 'long' });
const DF_SHORT = new Intl.DateTimeFormat('es-UY', { day: 'numeric', month: 'short' });
const DF_DAYS = new Intl.DateTimeFormat('es-UY', { weekday: 'short', day: 'numeric', month: 'short' });
const DF_MONTH = new Intl.DateTimeFormat('es-UY', { month: 'long', year: 'numeric' });
const DF_WD = new Intl.DateTimeFormat('es-UY', { weekday: 'short' });
const DF_TIME = new Intl.DateTimeFormat('es-UY', { hour: '2-digit', minute: '2-digit' });
const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
const DAY = 864e5;
const startOfDay = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const startOfWeek = (t) => { const d = new Date(startOfDay(t)); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getTime(); };
const prevWeek = (wk) => startOfWeek(wk - 3 * DAY);
const nextWeek = (wk) => startOfWeek(wk + 9 * DAY);
const dayKey = (t) => { const d = new Date(t); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); };
const keyTime = (k) => new Date(k + 'T12:00:00').getTime();
const ago = (t) => { const d = Math.round((startOfDay(Date.now()) - startOfDay(t)) / DAY); return d <= 0 ? 'hoy' : d === 1 ? 'ayer' : d < 7 ? `hace ${d} días` : d < 14 ? 'hace 1 semana' : d < 60 ? `hace ${Math.floor(d / 7)} semanas` : `hace ${Math.floor(d / 30)} meses`; };
const norm = (s) => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const e1rm = (w, r) => (w > 0 && r > 0) ? (r === 1 ? w : w * (1 + Math.min(r, 15) / 30)) : 0;
const plural = (n, a, b) => n === 1 ? a : b;
const SHELL = !!window.forjaShell;
const AI_HINT = SHELL ? 'Para que el entrenador arme tu plan, cargá tu clave de Anthropic en Ajustes → Cuenta y conexiones.' : 'Para que el entrenador arme tu plan, abrí la app desde claude.ai con tu sesión iniciada.';

/* ========== exercise library ========== */
const MUSCLES = { pecho: 'Pecho', espalda: 'Espalda', hombros: 'Hombros', biceps: 'Bíceps', triceps: 'Tríceps', antebrazos: 'Antebrazos', trapecio: 'Trapecio', core: 'Core', lumbar: 'Lumbares', gluteos: 'Glúteos', cuadriceps: 'Cuádriceps', isquios: 'Isquios', gemelos: 'Gemelos', cardio: 'Cardio' };
const MUSCLE_ORDER = ['pecho', 'espalda', 'hombros', 'biceps', 'triceps', 'antebrazos', 'trapecio', 'core', 'lumbar', 'gluteos', 'cuadriceps', 'isquios', 'gemelos', 'cardio'];
const MAP_MUSCLES = ['pecho', 'espalda', 'hombros', 'biceps', 'triceps', 'trapecio', 'core', 'lumbar', 'gluteos', 'cuadriceps', 'isquios', 'gemelos'];
const BIG = new Set(['pecho', 'espalda', 'cuadriceps', 'isquios', 'gluteos', 'lumbar']);
const UPPER = ['pecho', 'espalda', 'hombros', 'biceps', 'triceps', 'trapecio'];
const LOWER = ['cuadriceps', 'isquios', 'gluteos', 'gemelos', 'lumbar'];
const EQUIP = { barra: 'Barra', mancuernas: 'Mancuernas', maquina: 'Máquina', polea: 'Polea', corporal: 'Peso corporal', kettlebell: 'Kettlebell', smith: 'Smith', ez: 'Barra Z', otro: 'Otro' };
const TYPE_NAMES = { n: 'Normal', w: 'Calentamiento', d: 'Drop set', f: 'Al fallo' };
const FIELDS = { wr: ['w', 'r'], bw: ['w', 'r'], time: ['s'], cardio: ['m', 'd'] };
const KIND_NAMES = { wr: 'Peso y repeticiones', bw: 'Peso corporal (+ lastre)', time: 'Tiempo', cardio: 'Cardio (min y km)' };

// id|nombre|músculo principal|secundarios|equipo|tipo|c(ompuesto)/i(solado)|grupo de movimiento
const LIB = `
press_banca|Press de banca con barra|pecho|triceps,hombros|barra|wr|c|ph
press_banca_manc|Press de banca con mancuernas|pecho|triceps,hombros|mancuernas|wr|c|ph
press_pecho_maq|Press de pecho en máquina|pecho|triceps,hombros|maquina|wr|c|ph
press_declinado|Press declinado con barra|pecho|triceps|barra|wr|c|ph
flexiones|Flexiones de brazos|pecho|triceps,hombros,core|corporal|bw|c|ph
press_incl_barra|Press inclinado con barra|pecho|hombros,triceps|barra|wr|c|pi
press_incl_manc|Press inclinado con mancuernas|pecho|hombros,triceps|mancuernas|wr|c|pi
press_incl_smith|Press inclinado en Smith|pecho|hombros,triceps|smith|wr|c|pi
press_incl_maq|Press inclinado en máquina|pecho|hombros,triceps|maquina|wr|c|pi
aperturas_manc|Aperturas con mancuernas|pecho|hombros|mancuernas|wr|i|ap
cruce_poleas|Cruce de poleas|pecho|hombros|polea|wr|i|ap
pec_deck|Pec deck (contractora)|pecho||maquina|wr|i|ap
fondos|Fondos en paralelas|pecho|triceps,hombros|corporal|bw|c|fd
dominadas|Dominadas|espalda|biceps,antebrazos|corporal|bw|c|jv
dominadas_supinas|Dominadas supinas|espalda|biceps|corporal|bw|c|jv
dominadas_asistidas|Dominadas asistidas en máquina|espalda|biceps|maquina|wr|c|jv
jalon_pecho|Jalón al pecho|espalda|biceps|polea|wr|c|jv
jalon_neutro|Jalón con agarre neutro|espalda|biceps|polea|wr|c|jv
jalon_unilateral|Jalón unilateral en polea|espalda|biceps|polea|wr|c|jv
remo_barra|Remo con barra|espalda|biceps,lumbar,trapecio|barra|wr|c|rm
remo_t|Remo en T|espalda|biceps,trapecio|barra|wr|c|rm
remo_manc|Remo con mancuerna a una mano|espalda|biceps|mancuernas|wr|c|rm
remo_polea|Remo sentado en polea|espalda|biceps,trapecio|polea|wr|c|rm
remo_maq|Remo con pecho apoyado en máquina|espalda|biceps,trapecio|maquina|wr|c|rm
remo_invertido|Remo invertido|espalda|biceps,core|corporal|bw|c|rm
pullover_polea|Pullover en polea alta|espalda||polea|wr|i|pl
peso_muerto|Peso muerto|lumbar|gluteos,isquios,espalda,trapecio,antebrazos|barra|wr|c|hg
hiperextensiones|Hiperextensiones|lumbar|gluteos,isquios|corporal|bw|i|hx
press_militar|Press militar con barra|hombros|triceps,core|barra|wr|c|pv
press_hombro_manc|Press de hombros con mancuernas|hombros|triceps|mancuernas|wr|c|pv
press_hombro_maq|Press de hombros en máquina|hombros|triceps|maquina|wr|c|pv
press_arnold|Press Arnold|hombros|triceps|mancuernas|wr|c|pv
elev_laterales|Elevaciones laterales con mancuernas|hombros|trapecio|mancuernas|wr|i|le
elev_laterales_polea|Elevaciones laterales en polea|hombros||polea|wr|i|le
elev_laterales_maq|Elevaciones laterales en máquina|hombros||maquina|wr|i|le
elev_frontales|Elevaciones frontales|hombros||mancuernas|wr|i|fr
face_pull|Face pull|hombros|trapecio,espalda|polea|wr|i|po
pajaros|Pájaros con mancuernas|hombros|espalda,trapecio|mancuernas|wr|i|po
contractora_inversa|Contractora inversa|hombros|espalda|maquina|wr|i|po
encogimientos_manc|Encogimientos con mancuernas|trapecio|antebrazos|mancuernas|wr|i|tr
encogimientos_barra|Encogimientos con barra|trapecio|antebrazos|barra|wr|i|tr
curl_barra|Curl con barra|biceps|antebrazos|barra|wr|i|cb
curl_ez|Curl con barra Z|biceps|antebrazos|ez|wr|i|cb
curl_manc|Curl con mancuernas|biceps|antebrazos|mancuernas|wr|i|cb
curl_inclinado|Curl inclinado con mancuernas|biceps||mancuernas|wr|i|cb
curl_predicador|Curl predicador|biceps||ez|wr|i|cb
curl_polea|Curl en polea|biceps|antebrazos|polea|wr|i|cb
curl_concentrado|Curl concentrado|biceps||mancuernas|wr|i|cb
curl_martillo|Curl martillo|biceps|antebrazos|mancuernas|wr|i|cm
curl_martillo_cuerda|Curl martillo en polea con cuerda|biceps|antebrazos|polea|wr|i|cm
ext_polea_cuerda|Extensión de tríceps en polea con cuerda|triceps||polea|wr|i|tx
ext_polea_barra|Extensión de tríceps en polea con barra|triceps||polea|wr|i|tx
patada_triceps|Patada de tríceps|triceps||mancuernas|wr|i|tx
press_frances|Press francés con barra Z|triceps||ez|wr|i|to
ext_sobre_cabeza|Extensión sobre la cabeza en polea|triceps||polea|wr|i|to
ext_manc_cabeza|Extensión con mancuerna sobre la cabeza|triceps||mancuernas|wr|i|to
press_cerrado|Press de banca con agarre cerrado|triceps|pecho,hombros|barra|wr|c|tc
fondos_banco|Fondos en banco|triceps|pecho,hombros|corporal|bw|c|tc
curl_muneca|Curl de muñeca|antebrazos||mancuernas|wr|i|fa
sentadilla|Sentadilla con barra|cuadriceps|gluteos,lumbar,core|barra|wr|c|sq
sentadilla_frontal|Sentadilla frontal|cuadriceps|gluteos,core|barra|wr|c|sq
sentadilla_hack|Sentadilla hack|cuadriceps|gluteos|maquina|wr|c|sq
sentadilla_smith|Sentadilla en Smith|cuadriceps|gluteos|smith|wr|c|sq
sentadilla_goblet|Sentadilla goblet|cuadriceps|gluteos,core|mancuernas|wr|c|sq
prensa|Prensa de piernas|cuadriceps|gluteos|maquina|wr|c|sq
bulgaras|Sentadilla búlgara|cuadriceps|gluteos|mancuernas|wr|c|ul
zancadas|Zancadas con mancuernas|cuadriceps|gluteos,isquios|mancuernas|wr|c|ul
step_up|Subidas al cajón|cuadriceps|gluteos|mancuernas|wr|c|ul
ext_cuadriceps|Extensión de cuádriceps|cuadriceps||maquina|wr|i|eq
peso_muerto_rumano|Peso muerto rumano|isquios|gluteos,lumbar|barra|wr|c|hg
peso_muerto_rumano_manc|Peso muerto rumano con mancuernas|isquios|gluteos,lumbar|mancuernas|wr|c|hg
buenos_dias|Buenos días|isquios|lumbar,gluteos|barra|wr|c|hg
curl_femoral_tumbado|Curl femoral tumbado|isquios|gemelos|maquina|wr|i|cf
curl_femoral_sentado|Curl femoral sentado|isquios||maquina|wr|i|cf
curl_nordico|Curl nórdico|isquios||corporal|bw|i|cf
hip_thrust|Hip thrust con barra|gluteos|isquios|barra|wr|c|ht
hip_thrust_maq|Hip thrust en máquina|gluteos|isquios|maquina|wr|c|ht
puente_gluteo|Puente de glúteos|gluteos|isquios|corporal|bw|i|ht
peso_muerto_sumo|Peso muerto sumo|gluteos|cuadriceps,isquios,lumbar,espalda|barra|wr|c|hg
kb_swing|Swing con kettlebell|gluteos|isquios,core,hombros|kettlebell|wr|c|hg
patada_gluteo|Patada de glúteo en polea|gluteos|isquios|polea|wr|i|pg
abduccion_maq|Abducción de cadera en máquina|gluteos||maquina|wr|i|ab
gemelos_pie|Elevación de talones de pie|gemelos||maquina|wr|i|gm
gemelos_sentado|Elevación de talones sentado|gemelos||maquina|wr|i|gm
gemelos_prensa|Gemelos en prensa|gemelos||maquina|wr|i|gm
plancha|Plancha|core|hombros|corporal|time|i|cr
plancha_lateral|Plancha lateral|core||corporal|time|i|cr
crunch|Crunch abdominal|core||corporal|bw|i|co
crunch_polea|Crunch en polea|core||polea|wr|i|co
elev_piernas|Elevación de piernas colgado|core|antebrazos|corporal|bw|i|co
rueda_abdominal|Rueda abdominal|core|hombros,espalda|otro|bw|i|cs
pallof|Press Pallof|core||polea|wr|i|cs
dead_bug|Dead bug|core||corporal|bw|i|cs
cinta|Cinta (caminadora)|cardio||maquina|cardio|i|ca
bici|Bicicleta fija|cardio||maquina|cardio|i|ca
eliptico|Elíptico|cardio||maquina|cardio|i|ca
remo_ergo|Remo ergómetro|cardio||maquina|cardio|i|ca
escaladora|Escaladora|cardio||maquina|cardio|i|ca
soga|Saltar la soga|cardio||otro|cardio|i|ca
`.trim().split('\n').map(l => { const [id, n, m, s, eq, t, k, g] = l.split('|'); return { id, n, m, s: s ? s.split(',') : [], eq, t, k, g }; });
const LIB_MAP = Object.fromEntries(LIB.map(x => [x.id, x]));
let CUSTOM_MAP = {};
function getEx(id) { return LIB_MAP[id] || CUSTOM_MAP[id] || { id, n: 'Ejercicio eliminado', m: 'core', s: [], eq: 'otro', t: 'wr', k: 'i', g: 'zz', missing: true }; }
function allExercises() { return LIB.concat(Object.values(CUSTOM_MAP)); }
function defRange(def) { return def.t === 'time' ? { rmin: 30, rmax: 60 } : def.t === 'cardio' ? { rmin: 10, rmax: 30 } : def.t === 'bw' ? { rmin: 6, rmax: 12 } : def.k === 'c' ? { rmin: 6, rmax: 10 } : { rmin: 10, rmax: 15 }; }

/* ========== profile defaults ========== */
const DEFAULT_SETTINGS = { equipment: Object.keys(EQUIP) };
const defaultProfile = () => ({ v: 2, settings: { ...DEFAULT_SETTINGS }, custom: [], coach: null, visits: [] });
function migrate(p0) {
  const p = p0 ? clone(p0) : defaultProfile();
  p.settings = { ...DEFAULT_SETTINGS, ...(p.settings || {}) };
  p.custom = Array.isArray(p.custom) ? p.custom : [];
  p.visits = Array.isArray(p.visits) ? p.visits : [];
  if (!p.coach || typeof p.coach !== 'object') p.coach = null;
  return p;
}
const normBody = (b) => ({ ...(b || {}), entries: Array.isArray(b && b.entries) ? b.entries.slice().sort((x, y) => x.d < y.d ? -1 : 1) : [] });

/* ========== local storage (per-device convenience) ========== */
const LS = {
  ok: (() => { try { const k = '__forja_t'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; } catch (e) { return false; } })(),
  get(k, d) { if (!this.ok) return d; try { const v = localStorage.getItem('forja.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { if (!this.ok) return; try { if (v == null) localStorage.removeItem('forja.' + k); else localStorage.setItem('forja.' + k, JSON.stringify(v)); } catch (e) { /* lleno o bloqueado */ } },
};

/* ========== store ========== */
let STATE = {
  ready: false, mode: 'loading',
  profile: defaultProfile(), workouts: [], body: { entries: [] },
  tab: LS.get('tab', 'hoy'), chatOpen: false, sheets: [], toasts: [], caps: { sample: null, downloads: null }, chat: LS.get('chat', []) || [],
};
const SUBS = new Set();
const S = () => STATE;
function set(patch) {
  const p = typeof patch === 'function' ? patch(STATE) : patch;
  if (!p) return;
  STATE = Object.assign({}, STATE, p);
  if (p.profile) CUSTOM_MAP = Object.fromEntries((p.profile.custom || []).map(x => [x.id, x]));
  SUBS.forEach(f => f());
}
function useStore() {
  const [, force] = useState(0);
  const seen = useRef(STATE);
  seen.current = STATE;
  useEffect(() => {
    const f = () => force(n => n + 1);
    SUBS.add(f);
    if (seen.current !== STATE) f(); // state changed between render and subscription
    return () => SUBS.delete(f);
  }, []);
  return STATE;
}
function openSheet(type, props) { set(s => ({ sheets: s.sheets.concat([{ id: uid(), type, props: props || {} }]) })); }
function closeSheet(id) { set(s => ({ sheets: id ? s.sheets.filter(x => x.id !== id) : s.sheets.slice(0, -1) })); }
function closeAllSheets() { set({ sheets: [] }); }
function toast(msg, kind, ms) {
  const id = uid();
  set(s => ({ toasts: s.toasts.concat([{ id, msg, kind: kind || 'info' }]).slice(-3) }));
  setTimeout(() => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })), ms || 3400);
}
function goTab(tab) { set({ tab }); LS.set('tab', tab); try { window.scrollTo(0, 0); } catch (e) {} }

/* ========== guardado (solo en este teléfono) ========== */
let cacheTimer = null;
function persistCache(now) {
  if (!LS.ok) return;
  clearTimeout(cacheTimer);
  const go = () => { const s = S(); LS.set('cache', { profile: s.profile, body: s.body, workouts: s.workouts }); };
  if (now) go(); else cacheTimer = setTimeout(go, 250);
}
addEventListener('pagehide', () => persistCache(true));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') persistCache(true); });

/* ========== actions ========== */
const A = {
  profile(mut) {
    const p = clone(S().profile);
    mut(p);
    p.updatedAt = Date.now();
    set({ profile: p }); persistCache();
  },
  putWorkout(w) {
    w.updatedAt = Date.now();
    const list = S().workouts.filter(x => x.id !== w.id);
    list.push(w); list.sort((a, b) => b.start - a.start);
    set({ workouts: list }); persistCache();
  },
  delWorkout(id) {
    set({ workouts: S().workouts.filter(x => x.id !== id) }); persistCache();
  },
  body(mut) {
    const b = normBody(clone(S().body));
    mut(b);
    b.entries.sort((x, y) => x.d < y.d ? -1 : 1);
    b.updatedAt = Date.now();
    set({ body: b }); persistCache();
  },
};

/* ========== boot ========== */
async function boot() {
  const cache = LS.get('cache', null);
  if (cache && cache.profile) set({ profile: migrate(cache.profile), body: normBody(cache.body), workouts: (cache.workouts || []).slice().sort((a, b) => b.start - a.start) });
  const C = window.claude;
  const use = (n) => (C && typeof C.use === 'function') ? Promise.resolve(C.use(n)).catch(() => null) : Promise.resolve(null);
  const [sample, downloads] = await Promise.all([use('sample'), use('downloads')]);
  set({ caps: { sample: sample || null, downloads: downloads || null }, mode: LS.ok ? 'local' : 'memory', ready: true });
}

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

/* ========== base UI ========== */
const IC = {
  plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', check: 'M5 12.5l4.5 4.5L19 7.5', x: 'M6 6l12 12M18 6L6 18',
  chevR: 'M9 6l6 6-6 6', chevL: 'M15 6l-6 6 6 6', chevD: 'M6 9l6 6 6-6', chevU: 'M6 15l6-6 6 6',
  swap: 'M4 8h14l-4-4M20 16H6l4 4', trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  edit: 'M4 20h4L18.5 9.5a2.1 2.1 0 0 0-4-4L4 16v4z', dots: 'M5 12h.01M12 12h.01M19 12h.01',
  plate: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  list: 'M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01', trend: 'M3 17l6-6 4 4 8-8M15 7h6v6',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2', sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  play: 'M7 4.5v15l12.5-7.5z', timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 1.5M9 2.5h6',
  trophy: 'M8 4h8v4.5a4 4 0 0 1-8 0zM8 6H5.5a2.5 2.5 0 0 0 2.5 3.5M16 6h2.5A2.5 2.5 0 0 1 16 9.5M12 12.5V16M8.5 20h7M10 16h4v4h-4z',
  spark: 'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
  flame: 'M12 3c.6 3 4.5 5.2 4.5 9.5a4.5 4.5 0 0 1-9 0c0-2 .9-3.3 2-4.3.2 1.7 1 2.8 2.2 3.2-.5-2.8-.2-5.6.3-8.4z',
  scale: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8.5 10a3.5 3.5 0 0 1 7 0zM12 10l1.2-2',
  calc: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8.5 7.5h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01',
  download: 'M12 4v11M7 10l5 5 5-5M5 20h14', upload: 'M12 16V5M7 10l5-5 5 5M5 20h14',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01', note: 'M5 4h14v11l-5 5H5zM14 20v-5h5',
  up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', chat: 'M4 5h16v11H9l-5 4z',
  link: 'M9.5 14.5l5-5M10 6.5l1.5-1.5a4 4 0 0 1 5.7 5.7L15.5 12.5M14 17.5l-1.5 1.5a4 4 0 0 1-5.7-5.7L8.5 11.5',
  bolt: 'M13 2L4 14h7l-1 8 9-12h-7z', stop: 'M7 7h10v10H7z', copy: 'M9 9h10v10H9zM5 15V5h10',
  refresh: 'M20 11a8 8 0 0 0-14.7-4.3L4 8M4 3v5h5M4 13a8 8 0 0 0 14.7 4.3L20 16M20 21v-5h-5',
  arrowR: 'M5 12h14M13 6l6 6-6 6', gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 13a7.6 7.6 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7.4 7.4 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7.4 7.4 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7.4 7.4 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7.4 7.4 0 0 0 1.7-1l2.4 1 2-3.4z', cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', book: 'M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h7', video: 'M3 6h12v12H3zM15 10l6-3v10l-6-3z', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4', user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0', mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3', dumbbell: 'M6.5 6.5v11M3.5 9v6M17.5 6.5v11M20.5 9v6M6.5 12h11',
};
function Icon({ n, fill, bold, size }) {
  return html`<svg class=${'ic' + (fill ? ' fill' : '') + (bold ? ' bold' : '')} viewBox="0 0 24 24" aria-hidden="true" style=${size ? `width:${size}px;height:${size}px` : null}><path d=${IC[n]} /></svg>`;
}
function Logo() {
  return html`<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="15" fill="var(--accent)" /><circle cx="16" cy="16" r="10" fill="none" stroke="var(--on-accent-line)" stroke-width="2" /><circle cx="16" cy="16" r="3.6" fill="var(--bg)" /></svg>`;
}
function Sheet({ title, onClose, full, footer, children, label }) {
  const ref = useRef(null);
  useEffect(() => { try { ref.current && ref.current.focus({ preventScroll: true }); } catch (e) {} }, []);
  return html`<div class="sheet-wrap" onClick=${e => { if (e.target === e.currentTarget) onClose(); }}>
    <div class=${'sheet' + (full ? ' full' : '')} role="dialog" aria-modal="true" aria-label=${label || title} tabindex="-1" ref=${ref}>
      <div class="sheet-head"><h2>${title}</h2><button class="icon-btn" onClick=${onClose} aria-label="Cerrar"><${Icon} n="x" /></button></div>
      <div class="sheet-body">${children}</div>
      ${footer ? html`<div class="sheet-foot">${footer}</div>` : null}
    </div>
  </div>`;
}
function Toasts({ items }) {
  return html`<div class="toasts" role="status" aria-live="polite">${items.map(t => html`<div key=${t.id} class=${'toast ' + t.kind}>${t.kind === 'pr' ? html`<${Icon} n="trophy" />` : null}<span>${t.msg}</span></div>`)}</div>`;
}
function Tile({ label, value, delta, deltaLabel }) {
  let dl = null;
  if (delta != null && isFinite(delta)) {
    const cls = Math.abs(delta) < 0.5 ? 'flat' : delta > 0 ? 'up' : 'down';
    dl = html`<span class=${'dl ' + cls}>${cls !== 'flat' ? html`<${Icon} n=${delta > 0 ? 'up' : 'down'} />` : null}${(delta > 0 ? '+' : '') + NF0.format(delta)}% ${deltaLabel || ''}</span>`;
  }
  return html`<div class="tile"><span class="lab">${label}</span><span class="val">${value}</span>${dl}</div>`;
}
function Stepper({ value, min, max, onChange, label }) {
  return html`<span class="stepper" role="group" aria-label=${label}>
    <button aria-label=${'Menos ' + label} onClick=${() => onChange(clamp(value - 1, min, max))}><${Icon} n="minus" /></button>
    <span>${value}</span>
    <button aria-label=${'Más ' + label} onClick=${() => onChange(clamp(value + 1, min, max))}><${Icon} n="plus" /></button>
  </span>`;
}
function useTick(ms) {
  const [t, setT] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setT(Date.now()), ms); return () => clearInterval(id); }, [ms]);
  return t;
}
function md(text) {
  const out = []; let list = null, ol = false;
  const inline = (t) => { const parts = []; const re = /\*\*(.+?)\*\*/g; let last = 0, m; while ((m = re.exec(t))) { if (m.index > last) parts.push(t.slice(last, m.index)); parts.push(html`<strong>${m[1]}</strong>`); last = re.lastIndex; } if (last < t.length) parts.push(t.slice(last)); return parts; };
  const flush = () => { if (list) { out.push(ol ? html`<ol>${list}</ol>` : html`<ul>${list}</ul>`); list = null; } };
  for (const raw of String(text || '').split('\n')) {
    const l = raw.trim(); let m;
    if (!l) { flush(); continue; }
    if ((m = l.match(/^#{1,4}\s+(.*)/))) { flush(); out.push(html`<h4>${inline(m[1])}</h4>`); }
    else if ((m = l.match(/^[-*•]\s+(.*)/))) { if (!list || ol) { flush(); list = []; ol = false; } list.push(html`<li>${inline(m[1])}</li>`); }
    else if ((m = l.match(/^\d+[.)]\s+(.*)/))) { if (!list || !ol) { flush(); list = []; ol = true; } list.push(html`<li>${inline(m[1])}</li>`); }
    else { flush(); out.push(html`<p>${inline(l)}</p>`); }
  }
  flush();
  return out;
}

/* ========== charts (hand-drawn SVG, measured to the container) ========== */
function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    setW(Math.floor(el.getBoundingClientRect().width));
    if (!window.ResizeObserver) return;
    const ro = new ResizeObserver(es => { const nw = Math.floor(es[0].contentRect.width); setW(v => v === nw ? v : nw); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}
function niceStep(range, count) { const raw = range / Math.max(1, count); const mag = Math.pow(10, Math.floor(Math.log10(raw || 1))); const f = raw / mag; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag; }
function ticks(min, max, count) {
  if (!(max > min)) { min = min - 1; max = max + 1; }
  const st = niceStep(max - min, count || 4);
  const lo = Math.floor(min / st) * st, hi = Math.ceil(max / st) * st;
  const out = []; for (let v = lo; v <= hi + st / 2; v += st) out.push(+v.toFixed(6));
  return out;
}
const fCompact = (v) => Math.abs(v) >= 10000 ? NF0.format(v / 1000) + 'K' : NF0.format(v);
function chartKeys(e, hi, n, setHi) {
  if (!n) return;
  if (e.key === 'ArrowRight') { e.preventDefault(); setHi(Math.min(n - 1, hi < 0 ? n - 1 : hi + 1)); }
  else if (e.key === 'ArrowLeft') { e.preventDefault(); setHi(Math.max(0, hi < 0 ? n - 1 : hi - 1)); }
  else if (e.key === 'Home') { e.preventDefault(); setHi(0); }
  else if (e.key === 'End') { e.preventDefault(); setHi(n - 1); }
}
// Line: one series (accent) + optional muted dots series. Crosshair snaps to the nearest point of the main series.
function LineChart({ data, dots, fmtY, fmtTip, h, label, empty }) {
  h = h || 210;
  const [ref, W] = useWidth();
  const [hi, setHi] = useState(-1);
  let body = null;
  const has = data.length > 0 || (dots && dots.length > 0);
  if (!has) body = html`<div class="chart-empty">${empty || 'Sin datos todavía'}</div>`;
  else if (W > 0) {
    const padL = 44, padR = 22, padT = 26, padB = 26;
    const iw = Math.max(20, W - padL - padR), ih = h - padT - padB;
    const D = dots || [];
    const xs = data.map(p => p.x).concat(D.map(p => p.x));
    const ys = data.map(p => p.y).concat(D.map(p => p.y));
    let x0 = Math.min(...xs), x1 = Math.max(...xs);
    if (x1 - x0 < DAY) { x0 -= 3 * DAY; x1 += 3 * DAY; }
    const ymin = Math.min(...ys), ymax = Math.max(...ys);
    const padY = (ymax - ymin) * 0.12 || Math.max(1, Math.abs(ymax) * 0.05);
    const yt = ticks(Math.max(0, ymin - padY), ymax + padY, 4);
    const y0 = yt[0], y1 = yt[yt.length - 1];
    const X = x => padL + (x - x0) / (x1 - x0) * iw;
    const Y = y => padT + (1 - (y - y0) / ((y1 - y0) || 1)) * ih;
    const line = data.length ? 'M' + data.map(p => X(p.x).toFixed(1) + ',' + Y(p.y).toFixed(1)).join('L') : '';
    const area = data.length > 1 ? line + `L${X(data[data.length - 1].x).toFixed(1)},${padT + ih}L${X(data[0].x).toFixed(1)},${padT + ih}Z` : '';
    const nT = W < 360 ? 3 : 4;
    const xt = Array.from({ length: nT }, (_, i) => x0 + (x1 - x0) * i / (nT - 1));
    const last = data[data.length - 1];
    const move = (e) => {
      if (!data.length) return;
      const r = e.currentTarget.getBoundingClientRect(); const px = e.clientX - r.left;
      let bi = 0, bd = Infinity; data.forEach((p, i) => { const d = Math.abs(X(p.x) - px); if (d < bd) { bd = d; bi = i; } });
      setHi(bi);
    };
    const hp = hi >= 0 && data[hi] ? data[hi] : null;
    const tipX = hp ? clamp(X(hp.x), 72, W - 72) : 0;
    body = html`
      <svg width=${W} height=${h} role="img" aria-label=${label} tabindex="0"
        onPointerMove=${move} onPointerDown=${move} onPointerLeave=${() => setHi(-1)}
        onFocus=${() => setHi(data.length - 1)} onBlur=${() => setHi(-1)} onKeyDown=${e => chartKeys(e, hi, data.length, setHi)}>
        ${yt.map(v => html`<g key=${'y' + v}><line class="gl" x1=${padL} x2=${padL + iw} y1=${Y(v)} y2=${Y(v)} /><text x=${padL - 8} y=${Y(v) + 4} text-anchor="end">${fmtY ? fmtY(v) : fCompact(v)}</text></g>`)}
        ${xt.map((t, i) => html`<text key=${'x' + i} x=${X(t)} y=${h - 6} text-anchor=${i === 0 ? 'start' : i === nT - 1 ? 'end' : 'middle'}>${DF_SHORT.format(new Date(t))}</text>`)}
        ${area ? html`<path class="ar" d=${area} />` : null}
        ${D.map((p, i) => html`<circle key=${'d' + i} class="dt2" cx=${X(p.x)} cy=${Y(p.y)} r="4" />`)}
        ${line ? html`<path class="ln" d=${line} />` : null}
        ${data.length === 1 ? html`<circle class="dt" cx=${X(data[0].x)} cy=${Y(data[0].y)} r="5" />` : null}
        ${last && data.length > 1 ? html`<circle class="dt" cx=${X(last.x)} cy=${Y(last.y)} r="5" />` : null}
        ${last ? html`<text class="lbl-strong" x=${Math.min(X(last.x), padL + iw)} y=${Math.max(14, Y(last.y) - 11)} text-anchor="end">${fmtTip ? fmtTip(last.y) : NF1.format(last.y)}</text>` : null}
        ${hp ? html`<g><line class="xh" x1=${X(hp.x)} x2=${X(hp.x)} y1=${padT} y2=${padT + ih} /><circle class="dt" cx=${X(hp.x)} cy=${Y(hp.y)} r="6" /></g>` : null}
      </svg>
      ${hp ? html`<div class="tip" style=${`left:${tipX}px`}><b>${fmtTip ? fmtTip(hp.y) : NF1.format(hp.y)}</b>${DF_DAYS.format(new Date(hp.x))}${hp.note ? html`<br />${hp.note}` : null}</div>` : null}`;
  }
  return html`<div class="chart" ref=${ref} style=${`height:${h}px`}>${body}</div>`;
}
// Columns: one series; the hovered/focused column lifts, the current period is labelled.
function ColumnChart({ data, fmtY, fmtTip, h, label, empty }) {
  h = h || 190;
  const [ref, W] = useWidth();
  const [hi, setHi] = useState(-1);
  let body = null;
  const any = data.some(d => d.y > 0);
  if (!any) body = html`<div class="chart-empty">${empty || 'Sin datos todavía'}</div>`;
  else if (W > 0) {
    const padL = 44, padR = 8, padT = 24, padB = 24;
    const iw = Math.max(20, W - padL - padR), ih = h - padT - padB;
    const yt = ticks(0, Math.max(...data.map(d => d.y)) * 1.08, 4);
    const y1 = yt[yt.length - 1];
    const Y = v => padT + (1 - v / (y1 || 1)) * ih;
    const n = data.length, band = iw / n, bw = Math.max(3, Math.min(24, band * 0.62));
    const every = Math.max(1, Math.ceil(n / (W < 360 ? 4 : 6)));
    const colPath = (x, y, w, hh) => { const r = Math.min(4, w / 2, hh); return `M${x},${y + hh}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + hh}Z`; };
    const move = (e) => { const r = e.currentTarget.getBoundingClientRect(); const i = Math.floor((e.clientX - r.left - padL) / band); setHi(i >= 0 && i < n ? i : -1); };
    const hd = hi >= 0 ? data[hi] : null;
    const lastI = n - 1;
    body = html`
      <svg width=${W} height=${h} role="img" aria-label=${label} tabindex="0" onPointerMove=${move} onPointerDown=${move} onPointerLeave=${() => setHi(-1)}
        onFocus=${() => setHi(lastI)} onBlur=${() => setHi(-1)} onKeyDown=${e => chartKeys(e, hi, n, setHi)}>
        ${yt.map(v => html`<g key=${'y' + v}><line class=${v === 0 ? 'base' : 'gl'} x1=${padL} x2=${padL + iw} y1=${Y(v)} y2=${Y(v)} /><text x=${padL - 8} y=${Y(v) + 4} text-anchor="end">${fmtY ? fmtY(v) : fCompact(v)}</text></g>`)}
        ${data.map((d, i) => { const x = padL + band * i + (band - bw) / 2; const y = Y(d.y); const hh = padT + ih - y; return d.y > 0 ? html`<path key=${'b' + i} class=${'bar' + (hi >= 0 && hi !== i ? ' dim' : '') + (hi === i ? ' hi' : '')} d=${colPath(x, y, bw, hh)} />` : null; })}
        ${data.map((d, i) => (i % every === 0 || i === lastI) && !(i !== lastI && lastI - i < every) ? html`<text key=${'x' + i} x=${padL + band * i + band / 2} y=${h - 6} text-anchor="middle">${d.label}</text>` : null)}
        ${data[lastI].y > 0 && hi < 0 ? html`<text class="lbl-strong" x=${padL + band * lastI + band / 2} y=${Y(data[lastI].y) - 7} text-anchor=${lastI > 0 ? 'end' : 'middle'}>${fmtTip ? fmtTip(data[lastI].y) : NF0.format(data[lastI].y)}</text>` : null}
      </svg>
      ${hd ? html`<div class="tip" style=${`left:${clamp(padL + band * hi + band / 2, 70, W - 70)}px`}><b>${fmtTip ? fmtTip(hd.y) : NF0.format(hd.y)}</b>${hd.tip || hd.label}</div>` : null}`;
  }
  return html`<div class="chart" ref=${ref} style=${`height:${h}px`}>${body}</div>`;
}
const TEC = {
 "press_banca": {
  "fdb": "Barbell_Bench_Press_-_Medium_Grip",
  "puntos": [
   "Escápulas juntas y abajo, con un arco leve en la espalda.",
   "Bajá controlado hasta el pecho, a la altura del esternón.",
   "Codos a unos 45° del torso; empujá la barra hacia arriba y un poco atrás."
  ],
  "yt": "Press de banca con barra técnica correcta"
 },
 "press_banca_manc": {
  "fdb": "Dumbbell_Bench_Press",
  "puntos": [
   "Subí las mancuernas apoyándolas en los muslos y acostate con ellas.",
   "Bajá hasta sentir el estiramiento del pecho, codos a 45°.",
   "Empujá juntando un poco las mancuernas arriba, sin chocarlas."
  ],
  "yt": "Press de banca con mancuernas técnica correcta"
 },
 "press_pecho_maq": {
  "fdb": "Leverage_Chest_Press",
  "puntos": [
   "Ajustá el asiento para que los mangos queden a la altura del pecho medio.",
   "Espalda y escápulas pegadas al respaldo durante todo el recorrido.",
   "Volvé lento hasta sentir el estiramiento, sin soltar el peso."
  ],
  "yt": "Press de pecho en máquina técnica correcta"
 },
 "press_declinado": {
  "fdb": "Decline_Barbell_Bench_Press",
  "puntos": [
   "Trabá bien los pies en los rodillos antes de sacar la barra.",
   "Bajá la barra a la parte baja del pecho.",
   "Pedí que te alcancen la barra: desde esa posición cuesta sacarla solo."
  ],
  "yt": "Press declinado con barra técnica correcta"
 },
 "flexiones": {
  "fdb": "Pushups",
  "puntos": [
   "Cuerpo en línea recta de la cabeza a los talones: apretá glúteos y abdomen.",
   "Manos un poco más abiertas que los hombros, codos a 45°.",
   "Bajá hasta casi tocar el piso con el pecho y empujá entero."
  ],
  "yt": "Flexiones de brazos técnica correcta"
 },
 "press_incl_barra": {
  "fdb": "Barbell_Incline_Bench_Press_-_Medium_Grip",
  "puntos": [
   "Banco a 30–45°: más inclinado pasa a ser de hombros.",
   "Bajá la barra a la parte alta del pecho, debajo de la clavícula.",
   "Escápulas atrás y abajo; no despegues la cadera del banco."
  ],
  "yt": "Press inclinado con barra técnica correcta"
 },
 "press_incl_manc": {
  "fdb": "Incline_Dumbbell_Press",
  "puntos": [
   "Banco a 30–45°, mancuernas a la altura del pecho alto.",
   "Bajá controlado con los codos un poco por debajo de los hombros.",
   "Empujá hacia arriba y adentro, sin trabar del todo los codos."
  ],
  "yt": "Press inclinado con mancuernas técnica correcta"
 },
 "press_incl_smith": {
  "fdb": "Smith_Machine_Incline_Bench_Press",
  "puntos": [
   "Ubicá el banco para que la barra baje justo a la parte alta del pecho.",
   "Destrabá la barra girando las muñecas y mantené las escápulas juntas.",
   "Recorrido completo y controlado; dejá los seguros a la altura del pecho."
  ],
  "yt": "Press inclinado en Smith técnica correcta"
 },
 "press_incl_maq": {
  "fdb": "Leverage_Incline_Chest_Press",
  "puntos": [
   "Asiento a una altura en la que los mangos queden a la línea de los hombros.",
   "Espalda pegada al respaldo, pecho arriba.",
   "Bajá lento hasta el estiramiento y empujá sin bloquear los codos."
  ],
  "yt": "Press inclinado en máquina técnica correcta"
 },
 "aperturas_manc": {
  "fdb": "Dumbbell_Flyes",
  "puntos": [
   "Codos levemente flexionados y fijos todo el recorrido.",
   "Abrí en arco hasta sentir el estiramiento del pecho, sin bajar de más.",
   "Cerrá como si abrazaras un árbol, apretando el pecho arriba."
  ],
  "yt": "Aperturas con mancuernas técnica correcta"
 },
 "cruce_poleas": {
  "fdb": "Cable_Crossover",
  "puntos": [
   "Un pie adelante y torso apenas inclinado para estar estable.",
   "Codos levemente flexionados; llevá las manos en arco hacia el centro.",
   "Volvé lento hasta sentir el estiramiento, sin dejar que el peso te tire."
  ],
  "yt": "Cruce de poleas técnica correcta"
 },
 "pec_deck": {
  "fdb": "Butterfly",
  "puntos": [
   "Asiento a una altura en la que los brazos queden a la línea del pecho.",
   "Espalda pegada al respaldo y hombros abajo.",
   "Juntá adelante apretando el pecho y abrí lento."
  ],
  "yt": "Pec deck (contractora) técnica correcta"
 },
 "fondos": {
  "fdb": "Dips_-_Chest_Version",
  "puntos": [
   "Inclinate un poco hacia adelante para cargar más el pecho.",
   "Bajá hasta que los hombros queden a la altura de los codos, sin forzar.",
   "Hombros lejos de las orejas durante todo el movimiento."
  ],
  "yt": "Fondos en paralelas técnica correcta"
 },
 "dominadas": {
  "fdb": "Pullups",
  "puntos": [
   "Empezá colgado con los brazos estirados y hombros activos.",
   "Subí llevando el pecho hacia la barra y los codos hacia las costillas.",
   "Bajá controlado hasta estirar los brazos; sin balancearte."
  ],
  "yt": "Dominadas técnica correcta"
 },
 "dominadas_supinas": {
  "fdb": "Chin-Up",
  "puntos": [
   "Agarre con las palmas hacia vos, a la altura de los hombros.",
   "Tirá hasta pasar el mentón por encima de la barra.",
   "Bajá lento hasta estirar del todo; no te balancees."
  ],
  "yt": "Dominadas supinas técnica correcta"
 },
 "dominadas_asistidas": {
  "fdb": "Band_Assisted_Pull-Up",
  "puntos": [
   "Elegí una asistencia que te deje hacer todas las reps con buena técnica.",
   "Subí llevando los codos hacia las costillas y el pecho a la barra.",
   "Bajá controlado hasta estirar; andá bajando la asistencia con el tiempo."
  ],
  "yt": "Dominadas asistidas en máquina técnica correcta"
 },
 "jalon_pecho": {
  "fdb": "Wide-Grip_Lat_Pulldown",
  "puntos": [
   "Trabá los muslos bajo el rodillo y agarrá un poco más abierto que los hombros.",
   "Tirá la barra a la parte alta del pecho llevando los codos hacia abajo.",
   "Subí controlado hasta estirar los brazos, sin tirarte atrás."
  ],
  "yt": "Jalón al pecho técnica correcta"
 },
 "jalon_neutro": {
  "fdb": "V-Bar_Pulldown",
  "puntos": [
   "Con el agarre en V, palmas enfrentadas.",
   "Llevá el mango al pecho con los codos pegados al cuerpo.",
   "Estirá del todo arriba para trabajar el recorrido completo."
  ],
  "yt": "Jalón con agarre neutro técnica correcta"
 },
 "jalon_unilateral": {
  "fdb": "One_Arm_Lat_Pulldown",
  "puntos": [
   "Sentado o arrodillado, torso firme y sin girar.",
   "Tirá el codo hacia la cadera del mismo lado.",
   "Dejá subir el brazo hasta estirar el dorsal antes de la siguiente."
  ],
  "yt": "Jalón unilateral en polea técnica correcta"
 },
 "remo_barra": {
  "fdb": "Bent_Over_Barbell_Row",
  "puntos": [
   "Rodillas un poco flexionadas, torso inclinado unos 45° y espalda neutra.",
   "Llevá la barra al abdomen, codos hacia atrás.",
   "Bajá controlado sin redondear la espalda baja."
  ],
  "yt": "Remo con barra técnica correcta"
 },
 "remo_t": {
  "fdb": "Bent_Over_Two-Arm_Long_Bar_Row",
  "puntos": [
   "Piernas a los costados de la barra, cadera atrás y espalda neutra.",
   "Tirá el mango hacia el pecho bajo, juntando las escápulas.",
   "No uses impulso de la espalda baja para subir el peso."
  ],
  "yt": "Remo en T técnica correcta"
 },
 "remo_manc": {
  "fdb": "One-Arm_Dumbbell_Row",
  "puntos": [
   "Una mano y una rodilla en el banco; espalda paralela al piso.",
   "Llevá la mancuerna hacia la cadera, no hacia el hombro.",
   "Bajá hasta estirar el brazo sin girar el torso."
  ],
  "yt": "Remo con mancuerna a una mano técnica correcta"
 },
 "remo_polea": {
  "fdb": "Seated_Cable_Rows",
  "puntos": [
   "Sentado con el torso derecho y rodillas levemente flexionadas.",
   "Llevá el mango al abdomen juntando las escápulas.",
   "Volvé estirando los brazos sin hamacar el torso."
  ],
  "yt": "Remo sentado en polea técnica correcta"
 },
 "remo_maq": {
  "fdb": "Leverage_Iso_Row",
  "puntos": [
   "Pecho firme contra el apoyo y altura de asiento con los mangos a la línea de los hombros.",
   "Tirá con los codos hacia atrás y juntá las escápulas.",
   "Volvé lento hasta estirar del todo."
  ],
  "yt": "Remo con pecho apoyado en máquina técnica correcta"
 },
 "remo_invertido": {
  "fdb": "Inverted_Row",
  "puntos": [
   "Cuerpo recto de la cabeza a los talones, como una plancha.",
   "Llevá el pecho a la barra juntando las escápulas.",
   "Más horizontal es más difícil: ajustá la altura de la barra."
  ],
  "yt": "Remo invertido técnica correcta"
 },
 "pullover_polea": {
  "fdb": "Straight-Arm_Pulldown",
  "puntos": [
   "Brazos casi estirados y torso levemente inclinado hacia adelante.",
   "Llevá la barra o la cuerda en arco hasta los muslos con el dorsal.",
   "Subí lento hasta la altura de la cabeza sin doblar los codos."
  ],
  "yt": "Pullover en polea alta técnica correcta"
 },
 "peso_muerto": {
  "fdb": "Barbell_Deadlift",
  "puntos": [
   "Barra pegada a las canillas, espalda neutra y pecho arriba.",
   "Empujá el piso con las piernas y llevá la barra pegada al cuerpo.",
   "Arriba, cadera adelante sin tirarte hacia atrás; bajá con la misma técnica."
  ],
  "yt": "Peso muerto técnica correcta"
 },
 "hiperextensiones": {
  "fdb": "Hyperextensions_Back_Extensions",
  "puntos": [
   "El apoyo justo debajo de la cadera para poder flexionarte.",
   "Bajá con la espalda neutra y subí apretando glúteos.",
   "Subí hasta quedar en línea recta, sin arquear de más."
  ],
  "yt": "Hiperextensiones técnica correcta"
 },
 "press_militar": {
  "fdb": "Standing_Military_Press",
  "puntos": [
   "De pie, glúteos y abdomen apretados para no arquear la espalda.",
   "Barra desde la clavícula hacia arriba, pasando cerca de la cara.",
   "Arriba, la cabeza pasa adelante y la barra queda sobre los pies."
  ],
  "yt": "Press militar con barra técnica correcta"
 },
 "press_hombro_manc": {
  "fdb": "Dumbbell_Shoulder_Press",
  "puntos": [
   "Sentado con respaldo, mancuernas a la altura de las orejas.",
   "Empujá hacia arriba sin chocarlas ni trabar los codos.",
   "Bajá controlado hasta que los codos queden un poco debajo de los hombros."
  ],
  "yt": "Press de hombros con mancuernas técnica correcta"
 },
 "press_hombro_maq": {
  "fdb": "Machine_Shoulder_Military_Press",
  "puntos": [
   "Asiento con los mangos a la altura de los hombros.",
   "Espalda pegada al respaldo y abdomen firme.",
   "Empujá sin bloquear los codos y bajá lento."
  ],
  "yt": "Press de hombros en máquina técnica correcta"
 },
 "press_arnold": {
  "fdb": "Arnold_Dumbbell_Press",
  "puntos": [
   "Empezá con las palmas hacia vos a la altura del pecho.",
   "Girá las muñecas mientras empujás hasta terminar con las palmas hacia adelante.",
   "Hacé el giro inverso al bajar, sin apurarte."
  ],
  "yt": "Press Arnold técnica correcta"
 },
 "elev_laterales": {
  "fdb": "Side_Lateral_Raise",
  "puntos": [
   "Codos apenas flexionados y torso quieto.",
   "Subí hasta la altura de los hombros llevando los codos hacia afuera.",
   "Bajá lento; mejor menos peso y sin balanceo."
  ],
  "yt": "Elevaciones laterales con mancuernas técnica correcta"
 },
 "elev_laterales_polea": {
  "fdb": "Cable_Seated_Lateral_Raise",
  "puntos": [
   "Polea baja del lado contrario al brazo que trabaja.",
   "Subí en arco hasta la altura del hombro con el codo apenas flexionado.",
   "Bajá controlado: la polea mantiene la tensión abajo."
  ],
  "yt": "Elevaciones laterales en polea técnica correcta"
 },
 "elev_laterales_maq": {
  "fdb": null,
  "puntos": [
   "Alineá el eje de la máquina con tus hombros.",
   "Empujá con los codos hacia afuera, no con las manos.",
   "Subí hasta la línea de los hombros y bajá lento."
  ],
  "yt": "Elevaciones laterales en máquina técnica correcta"
 },
 "elev_frontales": {
  "fdb": "Front_Dumbbell_Raise",
  "puntos": [
   "Brazos casi estirados y torso quieto.",
   "Subí hasta la altura de los ojos, sin pasarte.",
   "Bajá lento; si te hamacás, bajá el peso."
  ],
  "yt": "Elevaciones frontales técnica correcta"
 },
 "face_pull": {
  "fdb": "Face_Pull",
  "puntos": [
   "Polea a la altura de la cara, con cuerda.",
   "Tirá hacia la frente abriendo la cuerda y llevando los codos altos.",
   "Terminá con los pulgares apuntando atrás y las escápulas juntas."
  ],
  "yt": "Face pull técnica correcta"
 },
 "pajaros": {
  "fdb": "Seated_Bent-Over_Rear_Delt_Raise",
  "puntos": [
   "Sentado e inclinado hacia adelante, pecho cerca de los muslos.",
   "Abrí los brazos hacia los costados con los codos apenas flexionados.",
   "Pensá en llevar las manos lejos, no en juntar las escápulas."
  ],
  "yt": "Pájaros con mancuernas técnica correcta"
 },
 "contractora_inversa": {
  "fdb": "Reverse_Machine_Flyes",
  "puntos": [
   "Sentado mirando a la máquina, pecho contra el respaldo.",
   "Abrí los brazos hacia atrás a la altura de los hombros.",
   "Volvé lento sin dejar que las placas se toquen."
  ],
  "yt": "Contractora inversa técnica correcta"
 },
 "encogimientos_manc": {
  "fdb": "Dumbbell_Shrug",
  "puntos": [
   "De pie con las mancuernas a los costados y los brazos estirados.",
   "Subí los hombros hacia las orejas, sin girarlos.",
   "Sostené un segundo arriba y bajá lento."
  ],
  "yt": "Encogimientos con mancuernas técnica correcta"
 },
 "encogimientos_barra": {
  "fdb": "Barbell_Shrug",
  "puntos": [
   "Agarre al ancho de los hombros, barra contra los muslos.",
   "Subí los hombros en línea recta hacia las orejas.",
   "Sin doblar los codos: el movimiento es solo de los hombros."
  ],
  "yt": "Encogimientos con barra técnica correcta"
 },
 "curl_barra": {
  "fdb": "Barbell_Curl",
  "puntos": [
   "Codos pegados al cuerpo y quietos.",
   "Subí sin balancear el torso hasta contraer el bíceps.",
   "Bajá lento hasta estirar del todo."
  ],
  "yt": "Curl con barra técnica correcta"
 },
 "curl_ez": {
  "fdb": "EZ-Bar_Curl",
  "puntos": [
   "Agarrá la barra Z en la parte angulada para cuidar las muñecas.",
   "Codos fijos a los costados del cuerpo.",
   "Subí hasta contraer y bajá controlado hasta estirar."
  ],
  "yt": "Curl con barra Z técnica correcta"
 },
 "curl_manc": {
  "fdb": "Dumbbell_Bicep_Curl",
  "puntos": [
   "Codos pegados al cuerpo; girá la palma hacia arriba al subir.",
   "Subí sin balancear el torso.",
   "Bajá lento hasta estirar del todo el brazo."
  ],
  "yt": "Curl con mancuernas técnica correcta"
 },
 "curl_inclinado": {
  "fdb": "Incline_Dumbbell_Curl",
  "puntos": [
   "Banco a unos 45°, brazos colgando detrás del torso.",
   "Subí sin adelantar los codos.",
   "Bajá hasta estirar del todo para aprovechar el estiramiento."
  ],
  "yt": "Curl inclinado con mancuernas técnica correcta"
 },
 "curl_predicador": {
  "fdb": "Preacher_Curl",
  "puntos": [
   "Axilas apoyadas arriba del banco, brazos sobre el apoyo.",
   "Subí hasta contraer sin despegar los codos.",
   "Bajá lento y sin trabar del todo el codo abajo."
  ],
  "yt": "Curl predicador técnica correcta"
 },
 "curl_polea": {
  "fdb": "Standing_Biceps_Cable_Curl",
  "puntos": [
   "Frente a la polea baja, codos pegados al cuerpo.",
   "Subí hasta contraer sin mover los codos hacia adelante.",
   "Bajá lento: la polea mantiene la tensión todo el recorrido."
  ],
  "yt": "Curl en polea técnica correcta"
 },
 "curl_concentrado": {
  "fdb": "Concentration_Curls",
  "puntos": [
   "Sentado, codo apoyado en la cara interna del muslo.",
   "Subí la mancuerna hacia el hombro girando la palma.",
   "Bajá hasta estirar del todo, sin apurarte."
  ],
  "yt": "Curl concentrado técnica correcta"
 },
 "curl_martillo": {
  "fdb": "Hammer_Curls",
  "puntos": [
   "Palmas enfrentadas todo el recorrido.",
   "Codos fijos a los costados.",
   "Subí sin balanceo y bajá lento."
  ],
  "yt": "Curl martillo técnica correcta"
 },
 "curl_martillo_cuerda": {
  "fdb": "Cable_Hammer_Curls_-_Rope_Attachment",
  "puntos": [
   "Cuerda en la polea baja, palmas enfrentadas.",
   "Codos pegados al cuerpo mientras subís.",
   "Bajá controlado hasta estirar los brazos."
  ],
  "yt": "Curl martillo en polea con cuerda técnica correcta"
 },
 "ext_polea_cuerda": {
  "fdb": "Triceps_Pushdown_-_Rope_Attachment",
  "puntos": [
   "Codos pegados a los costados y quietos.",
   "Empujá hacia abajo y abrí la cuerda al final.",
   "Subí hasta que los antebrazos queden paralelos al piso, no más."
  ],
  "yt": "Extensión de tríceps en polea con cuerda técnica correcta"
 },
 "ext_polea_barra": {
  "fdb": "Triceps_Pushdown",
  "puntos": [
   "Codos pegados al cuerpo; solo se mueven los antebrazos.",
   "Empujá hasta estirar del todo y apretá el tríceps.",
   "Subí lento sin dejar que los codos se adelanten."
  ],
  "yt": "Extensión de tríceps en polea con barra técnica correcta"
 },
 "patada_triceps": {
  "fdb": "Tricep_Dumbbell_Kickback",
  "puntos": [
   "Torso inclinado y brazo pegado al cuerpo, paralelo al piso.",
   "Estirá el codo hacia atrás hasta extender el brazo.",
   "Bajá lento sin mover el brazo, solo el antebrazo."
  ],
  "yt": "Patada de tríceps técnica correcta"
 },
 "press_frances": {
  "fdb": "EZ-Bar_Skullcrusher",
  "puntos": [
   "Acostado, brazos verticales y codos apuntando al techo.",
   "Bajá la barra hacia la frente doblando solo los codos.",
   "Extendé sin abrir los codos hacia afuera."
  ],
  "yt": "Press francés con barra Z técnica correcta"
 },
 "ext_sobre_cabeza": {
  "fdb": "Cable_Rope_Overhead_Triceps_Extension",
  "puntos": [
   "De espaldas a la polea, cuerda detrás de la cabeza.",
   "Codos junto a la cabeza y apuntando adelante.",
   "Extendé hacia adelante y arriba, y volvé lento hasta el estiramiento."
  ],
  "yt": "Extensión sobre la cabeza en polea técnica correcta"
 },
 "ext_manc_cabeza": {
  "fdb": "Standing_Dumbbell_Triceps_Extension",
  "puntos": [
   "Mancuerna con las dos manos detrás de la cabeza.",
   "Codos cerca de la cabeza, apuntando al techo.",
   "Extendé hasta arriba sin arquear la espalda."
  ],
  "yt": "Extensión con mancuerna sobre la cabeza técnica correcta"
 },
 "press_cerrado": {
  "fdb": "Close-Grip_Barbell_Bench_Press",
  "puntos": [
   "Agarre al ancho de los hombros, no más cerrado.",
   "Codos pegados al cuerpo al bajar.",
   "Bajá a la parte baja del pecho y empujá con los tríceps."
  ],
  "yt": "Press de banca con agarre cerrado técnica correcta"
 },
 "fondos_banco": {
  "fdb": "Bench_Dips",
  "puntos": [
   "Manos al borde del banco, dedos hacia adelante.",
   "Bajá hasta que los codos formen unos 90°.",
   "Mantené la espalda cerca del banco y los hombros abajo."
  ],
  "yt": "Fondos en banco técnica correcta"
 },
 "curl_muneca": {
  "fdb": "Seated_Dumbbell_Palms-Up_Wrist_Curl",
  "puntos": [
   "Antebrazos apoyados en los muslos, muñecas fuera de la rodilla.",
   "Subí solo con la muñeca, sin mover el antebrazo.",
   "Bajá dejando rodar la mancuerna hacia los dedos."
  ],
  "yt": "Curl de muñeca técnica correcta"
 },
 "sentadilla": {
  "fdb": "Barbell_Squat",
  "puntos": [
   "Barra sobre los trapecios, pies al ancho de los hombros.",
   "Bajá con la cadera atrás y las rodillas en la línea de los pies.",
   "Espalda neutra y talones apoyados; subí empujando el piso."
  ],
  "yt": "Sentadilla con barra técnica correcta"
 },
 "sentadilla_frontal": {
  "fdb": "Front_Barbell_Squat",
  "puntos": [
   "Barra apoyada en los hombros, codos bien altos.",
   "Torso lo más vertical posible al bajar.",
   "Subí manteniendo los codos arriba para que no se caiga la barra."
  ],
  "yt": "Sentadilla frontal técnica correcta"
 },
 "sentadilla_hack": {
  "fdb": "Hack_Squat",
  "puntos": [
   "Espalda pegada al respaldo y pies al medio de la plataforma.",
   "Bajá hasta que los muslos queden paralelos o un poco más.",
   "No bloquees las rodillas arriba."
  ],
  "yt": "Sentadilla hack técnica correcta"
 },
 "sentadilla_smith": {
  "fdb": "Smith_Machine_Squat",
  "puntos": [
   "Pies un poco adelante de la barra.",
   "Bajá controlado con la espalda neutra.",
   "Subí empujando con todo el pie y sin trabar las rodillas."
  ],
  "yt": "Sentadilla en Smith técnica correcta"
 },
 "sentadilla_goblet": {
  "fdb": "Goblet_Squat",
  "puntos": [
   "Sostené la pesa pegada al pecho, codos abajo.",
   "Bajá entre las piernas con el torso erguido.",
   "Rodillas hacia afuera y talones apoyados."
  ],
  "yt": "Sentadilla goblet técnica correcta"
 },
 "prensa": {
  "fdb": "Leg_Press",
  "puntos": [
   "Espalda y cadera pegadas al respaldo todo el tiempo.",
   "Bajá hasta unos 90° de rodilla sin que se despegue la cadera.",
   "Empujá con todo el pie y no trabes las rodillas arriba."
  ],
  "yt": "Prensa de piernas técnica correcta"
 },
 "bulgaras": {
  "fdb": "Split_Squat_with_Dumbbells",
  "puntos": [
   "Pie de atrás apoyado en el banco; el de adelante, a un paso largo.",
   "Bajá en vertical hasta que la rodilla de atrás casi toque el piso.",
   "Empujá con el talón de la pierna de adelante."
  ],
  "yt": "Sentadilla búlgara técnica correcta"
 },
 "zancadas": {
  "fdb": "Dumbbell_Lunges",
  "puntos": [
   "Paso largo, torso derecho.",
   "Bajá hasta que las dos rodillas formen unos 90°.",
   "Empujá con el talón de adelante para volver."
  ],
  "yt": "Zancadas con mancuernas técnica correcta"
 },
 "step_up": {
  "fdb": "Dumbbell_Step_Ups",
  "puntos": [
   "Apoyá el pie entero sobre el cajón.",
   "Subí empujando con la pierna de arriba, sin impulsarte con la de abajo.",
   "Bajá controlado."
  ],
  "yt": "Subidas al cajón técnica correcta"
 },
 "ext_cuadriceps": {
  "fdb": "Leg_Extensions",
  "puntos": [
   "Rodilla alineada con el eje de la máquina.",
   "Almohadilla apoyada por encima del tobillo.",
   "Extendé del todo, sostené un segundo y bajá lento."
  ],
  "yt": "Extensión de cuádriceps técnica correcta"
 },
 "peso_muerto_rumano": {
  "fdb": "Romanian_Deadlift",
  "puntos": [
   "Rodillas apenas flexionadas y fijas.",
   "Llevá la cadera hacia atrás con la barra pegada a las piernas.",
   "Bajá hasta sentir el estiramiento del isquio, con la espalda neutra."
  ],
  "yt": "Peso muerto rumano técnica correcta"
 },
 "peso_muerto_rumano_manc": {
  "fdb": "Stiff-Legged_Dumbbell_Deadlift",
  "puntos": [
   "Mancuernas delante de los muslos, rodillas apenas flexionadas.",
   "Cadera atrás y mancuernas pegadas a las piernas.",
   "Subí apretando glúteos, sin arquear la espalda."
  ],
  "yt": "Peso muerto rumano con mancuernas técnica correcta"
 },
 "buenos_dias": {
  "fdb": "Good_Morning",
  "puntos": [
   "Barra sobre los trapecios, rodillas apenas flexionadas.",
   "Inclinate llevando la cadera hacia atrás con la espalda neutra.",
   "Bajá solo hasta donde puedas sin redondear."
  ],
  "yt": "Buenos días técnica correcta"
 },
 "curl_femoral_tumbado": {
  "fdb": "Lying_Leg_Curls",
  "puntos": [
   "Rodilla justo al borde del banco y cadera pegada.",
   "Subí los talones hacia los glúteos.",
   "Bajá lento sin dejar caer el peso."
  ],
  "yt": "Curl femoral tumbado técnica correcta"
 },
 "curl_femoral_sentado": {
  "fdb": "Seated_Leg_Curl",
  "puntos": [
   "Rodilla alineada con el eje y muslo trabado.",
   "Llevá los talones hacia abajo y atrás.",
   "Volvé lento hasta estirar casi del todo."
  ],
  "yt": "Curl femoral sentado técnica correcta"
 },
 "curl_nordico": {
  "fdb": "Natural_Glute_Ham_Raise",
  "puntos": [
   "Talones trabados y cuerpo recto de las rodillas a la cabeza.",
   "Bajá lo más lento posible frenando con los isquios.",
   "Ayudate con las manos para subir al principio."
  ],
  "yt": "Curl nórdico técnica correcta"
 },
 "hip_thrust": {
  "fdb": "Barbell_Hip_Thrust",
  "puntos": [
   "Espalda alta apoyada en el banco, barra sobre la cadera (con almohadilla).",
   "Subí la cadera hasta quedar en línea recta de las rodillas a los hombros.",
   "Apretá los glúteos arriba y mirá hacia adelante, no al techo."
  ],
  "yt": "Hip thrust con barra técnica correcta"
 },
 "hip_thrust_maq": {
  "fdb": "Barbell_Hip_Thrust",
  "puntos": [
   "Ajustá el cinto o la almohadilla sobre la cadera.",
   "Subí hasta quedar en línea recta de rodillas a hombros.",
   "Apretá los glúteos arriba un segundo y bajá lento."
  ],
  "yt": "Hip thrust en máquina técnica correcta"
 },
 "puente_gluteo": {
  "fdb": "Butt_Lift_Bridge",
  "puntos": [
   "Acostado boca arriba, pies apoyados cerca de los glúteos.",
   "Subí la cadera apretando glúteos, sin arquear la espalda baja.",
   "Sostené un segundo arriba y bajá controlado."
  ],
  "yt": "Puente de glúteos técnica correcta"
 },
 "peso_muerto_sumo": {
  "fdb": "Sumo_Deadlift",
  "puntos": [
   "Pies bien abiertos y puntas hacia afuera; manos adentro de las piernas.",
   "Pecho arriba y rodillas empujando hacia afuera.",
   "Subí con la barra pegada al cuerpo y terminá con la cadera adelante."
  ],
  "yt": "Peso muerto sumo técnica correcta"
 },
 "kb_swing": {
  "fdb": "One-Arm_Kettlebell_Swings",
  "puntos": [
   "El movimiento sale de la cadera, no de los brazos.",
   "Llevá la pesa atrás entre las piernas y proyectá la cadera adelante.",
   "Arriba, cuerpo recto y glúteos apretados; no hagas sentadilla."
  ],
  "yt": "Swing con kettlebell técnica correcta"
 },
 "patada_gluteo": {
  "fdb": "One-Legged_Cable_Kickback",
  "puntos": [
   "Tobillera en la polea baja y manos firmes en la máquina.",
   "Llevá la pierna hacia atrás apretando el glúteo, sin arquear la espalda.",
   "Volvé lento."
  ],
  "yt": "Patada de glúteo en polea técnica correcta"
 },
 "abduccion_maq": {
  "fdb": "Thigh_Abductor",
  "puntos": [
   "Espalda pegada al respaldo.",
   "Abrí las piernas empujando con la parte de afuera de las rodillas.",
   "Volvé lento sin dejar que choquen las placas."
  ],
  "yt": "Abducción de cadera en máquina técnica correcta"
 },
 "gemelos_pie": {
  "fdb": "Standing_Calf_Raises",
  "puntos": [
   "Punta de los pies en el borde y talones colgando.",
   "Subí lo más alto posible y sostené un segundo.",
   "Bajá hasta estirar del todo el gemelo."
  ],
  "yt": "Elevación de talones de pie técnica correcta"
 },
 "gemelos_sentado": {
  "fdb": "Seated_Calf_Raise",
  "puntos": [
   "Almohadilla sobre los muslos, cerca de las rodillas.",
   "Subí los talones lo más alto posible.",
   "Bajá lento hasta estirar del todo."
  ],
  "yt": "Elevación de talones sentado técnica correcta"
 },
 "gemelos_prensa": {
  "fdb": "Calf_Press_On_The_Leg_Press_Machine",
  "puntos": [
   "Solo la punta de los pies en el borde de la plataforma.",
   "Empujá con los dedos sin doblar las rodillas.",
   "No saques los seguros: si el pie resbala, la plataforma queda trabada."
  ],
  "yt": "Gemelos en prensa técnica correcta"
 },
 "plancha": {
  "fdb": "Plank",
  "puntos": [
   "Antebrazos bajo los hombros y cuerpo en línea recta.",
   "Apretá glúteos y abdomen; no dejes caer la cadera.",
   "Respirá normal durante todo el tiempo."
  ],
  "yt": "Plancha técnica correcta"
 },
 "plancha_lateral": {
  "fdb": "Side_Bridge",
  "puntos": [
   "Codo bajo el hombro y pies apilados.",
   "Cadera arriba, cuerpo en línea recta.",
   "Si cuesta mucho, apoyá la rodilla de abajo."
  ],
  "yt": "Plancha lateral técnica correcta"
 },
 "crunch": {
  "fdb": "Crunches",
  "puntos": [
   "Manos en el pecho o al costado de la cabeza, sin tirar del cuello.",
   "Despegá solo los hombros enrollando el tronco.",
   "Bajá lento sin apoyar del todo la cabeza."
  ],
  "yt": "Crunch abdominal técnica correcta"
 },
 "crunch_polea": {
  "fdb": "Cable_Crunch",
  "puntos": [
   "De rodillas frente a la polea alta, cuerda junto a la cabeza.",
   "Enrollá el tronco llevando los codos hacia los muslos.",
   "La cadera queda quieta: el movimiento es del abdomen."
  ],
  "yt": "Crunch en polea técnica correcta"
 },
 "elev_piernas": {
  "fdb": "Hanging_Leg_Raise",
  "puntos": [
   "Colgado con los hombros activos y sin balanceo.",
   "Subí las piernas enrollando la pelvis hacia arriba.",
   "Bajá lento; con rodillas flexionadas es más fácil."
  ],
  "yt": "Elevación de piernas colgado técnica correcta"
 },
 "rueda_abdominal": {
  "fdb": "Ab_Roller",
  "puntos": [
   "De rodillas, con la rueda debajo de los hombros.",
   "Rodá hacia adelante con el abdomen apretado y sin hundir la espalda.",
   "Volvé tirando con el abdomen; avanzá solo hasta donde controles."
  ],
  "yt": "Rueda abdominal técnica correcta"
 },
 "pallof": {
  "fdb": "Pallof_Press",
  "puntos": [
   "De costado a la polea, mango a la altura del pecho.",
   "Empujá los brazos al frente sin dejar que el torso gire.",
   "Sostené un segundo y volvé al pecho."
  ],
  "yt": "Press Pallof técnica correcta"
 },
 "dead_bug": {
  "fdb": "Dead_Bug",
  "puntos": [
   "Boca arriba, brazos al techo y rodillas a 90°.",
   "Estirá brazo y pierna contrarios sin despegar la espalda baja.",
   "Volvé y cambiá de lado, lento."
  ],
  "yt": "Dead bug técnica correcta"
 },
 "cinta": {
  "fdb": "Walking_Treadmill",
  "puntos": [
   "Pasos naturales, mirando al frente.",
   "Sin agarrarte de las barandas salvo para mantener el equilibrio.",
   "Para subir la intensidad, usá la inclinación antes que la velocidad."
  ],
  "yt": "Cinta (caminadora) técnica correcta"
 },
 "bici": {
  "fdb": "Bicycling_Stationary",
  "puntos": [
   "Asiento a una altura en la que la rodilla quede apenas flexionada abajo.",
   "Pedaleo redondo, sin rebotar en el asiento.",
   "Ajustá la resistencia para poder mantener el ritmo."
  ],
  "yt": "Bicicleta fija técnica correcta"
 },
 "eliptico": {
  "fdb": "Elliptical_Trainer",
  "puntos": [
   "Pies enteros apoyados en los pedales.",
   "Torso derecho, sin colgarte de los mangos.",
   "Usá los brazos para sumar trabajo de tren superior."
  ],
  "yt": "Elíptico técnica correcta"
 },
 "remo_ergo": {
  "fdb": "Rowing_Stationary",
  "puntos": [
   "Orden: piernas, después cadera y al final brazos.",
   "Al volver, al revés: brazos, cadera y piernas.",
   "Espalda neutra; la fuerza sale de las piernas."
  ],
  "yt": "Remo ergómetro técnica correcta"
 },
 "escaladora": {
  "fdb": "Stairmaster",
  "puntos": [
   "Pie entero en cada escalón.",
   "Torso derecho, sin apoyar el peso en las barandas.",
   "Ritmo constante en el que puedas respirar bien."
  ],
  "yt": "Escaladora técnica correcta"
 },
 "soga": {
  "fdb": "Rope_Jumping",
  "puntos": [
   "Saltos bajos, sobre la punta de los pies.",
   "Codos cerca del cuerpo; la soga se mueve con las muñecas.",
   "Empezá con tandas cortas y descansos."
  ],
  "yt": "Saltar la soga técnica correcta"
 },
 "c_banca_bo": {
  "fdb": null,
  "puntos": [
   "Mismo armado que el top set: escápulas juntas y pies firmes.",
   "Peso al 85–90% del top set; reps limpias, sin llegar al fallo.",
   "Bajá controlado al pecho y empujá parejo."
  ],
  "yt": null
 },
 "c_ext_unilateral": {
  "fdb": null,
  "puntos": [
   "Codo pegado al cuerpo y quieto.",
   "Extendé hasta estirar del todo y apretá el tríceps.",
   "Volvé lento sin que el codo se adelante."
  ],
  "yt": null
 },
 "c_prensa_uni": {
  "fdb": null,
  "puntos": [
   "Solo la pierna sana; la otra descansa fuera de la plataforma.",
   "Pie al centro de la plataforma y cadera pegada al respaldo.",
   "Usá menos peso que con dos piernas y bajá controlado."
  ],
  "yt": null
 },
 "c_remo_polea_uni": {
  "fdb": null,
  "puntos": [
   "Sentado, torso firme y sin girar hacia el brazo que tira.",
   "Llevá el codo hacia atrás pegado al cuerpo.",
   "Estirá del todo adelante dejando que el hombro acompañe."
  ],
  "yt": null
 },
 "c_ergo_brazos": {
  "fdb": null,
  "puntos": [
   "Sentado derecho, con el eje a la altura de los hombros.",
   "Pedaleo redondo y parejo con los brazos.",
   "Ritmo en el que puedas hablar si es zona 2."
  ],
  "yt": null
 },
 "c_natacion": {
  "fdb": null,
  "puntos": [
   "Pullbuoy entre los muslos para no patear.",
   "Brazada larga y respiración rítmica.",
   "Si el tobillo molesta, cortá la serie."
  ],
  "yt": null
 }
};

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

/* ========== pantallas ========== */
const fDay = (k) => DF_SHORT.format(new Date(keyTime(k)));
function ExThumb({ id, size }) {
  const src = exImg(id, 0); const [bad, setBad] = useState(false);
  return src && !bad ? html`<img class="thumb" src=${src} alt="" loading="lazy" width=${size || 52} height=${size || 52} onError=${() => setBad(true)} />` : html`<span class="thumb ph" style=${size ? `width:${size}px;height:${size}px` : ''}><${Icon} n="dumbbell" /></span>`;
}

/* ---- piezas comunes ---- */
function kgCell(e) {
  const def = getEx(e.id);
  if (def.t === 'cardio') { const m = repsLow(e.reps); return html`<span class="kg">${m || '—'}<small>min</small></span>`; }
  if (def.t === 'time') return html`<span class="kg">${e.reps || '—'}<small>s</small></span>`;
  if (!e.kg) return html`<span class="kg"><small>tu peso</small></span>`;
  return html`<span class="kg">${f2(e.kg)}<small>kg</small>${perDb(def) ? html`<em>cada mancuerna</em>` : null}</span>`;
}
function repTxt(e) {
  const def = getEx(e.id);
  if (def.t === 'cardio') return e.sets > 1 ? `${e.sets} bloques` : 'a ritmo constante';
  if (def.t === 'time') return `${e.sets} series`;
  return `${e.sets} series × ${e.reps || '–'}`;
}
function ExRows({ ex, compact, thumbs }) {
  return html`<ol class=${'exrows' + (compact ? ' compact' : '') + (thumbs ? ' thumbs' : '')}>${ex.map((e, i) => html`<li key=${e.id + i}><button onClick=${() => openSheet('ex', { id: e.id, tip: e.tip })} aria-label=${getEx(e.id).n + ', ver técnica'}>
    ${thumbs ? html`<${ExThumb} id=${e.id} size=${56} />` : null}<span class="grow"><span class="nm">${getEx(e.id).n}</span><span class="rp">${repTxt(e)}</span></span>${kgCell(e)}</button></li>`)}</ol>`;
}
function WeekStrip({ s }) {
  const now = Date.now(), wk0 = startOfWeek(now), today = dayKey(now), w = curWeek(s), cur = weekIsCurrent(w);
  const doneDays = new Set(s.workouts.filter(x => x.start >= wk0).map(x => dayKey(x.start)));
  return html`<div class="week" role="list" aria-label="Esta semana">${WD_SHORT.map((l, i) => {
    const t = wk0 + i * DAY, k = dayKey(t), done = doneDays.has(k), isT = k === today, past = !done && k < today;
    const plan = cur && w.days.find(d => d.wd === i);
    return html`<div key=${k} role="listitem" class=${'wd' + (done ? ' done' : '') + (isT ? ' is-today' : '') + (past ? ' past' : '') + (plan && !done ? ' planned' : '')} aria-label=${DF_LONG.format(new Date(t)) + (done ? ', entrenaste' : plan ? ', toca ' + plan.name : '')}>
      <span class="l">${l}</span><span class="n">${new Date(t).getDate()}</span><span class="m">${done ? html`<${Icon} n="check" bold />` : plan ? html`<i class="dot"></i>` : null}</span></div>`;
  })}</div>`;
}
function weekCounts(s) { const wk0 = startOfWeek(Date.now()); return new Set(s.workouts.filter(w => w.start >= wk0).map(w => dayKey(w.start))).size; }

/* ---- tarjetas del coach ---- */
function StatsCard({ s }) {
  const now = Date.now(), n7 = weekCounts(s), n30 = s.workouts.filter(w => now - w.start < 30 * DAY).length;
  const be = s.body.entries, lk = be[be.length - 1];
  const old = lk ? be.slice().reverse().find(e => keyTime(e.d) <= keyTime(lk.d) - 25 * DAY) : null;
  const w = curWeek(s), goal = w && weekIsCurrent(w) ? w.days.length : null;
  return html`<div class="cc stats3">
    <div><b>${n7}${goal ? html`<small>/${goal}</small>` : null}</b><span>días esta semana</span></div>
    <div><b>${n30}</b><span>sesiones en 30 días</span></div>
    <div><b>${lk ? f2(lk.kg) : '—'}<small>${lk ? 'kg' : ''}</small></b><span>${lk && old ? (lk.kg - old.kg > 0 ? '+' : '') + f2(Math.round((lk.kg - old.kg) * 10) / 10) + ' kg en el mes' : 'tu peso'}</span></div>
  </div>`;
}
function WorkoutCard({ s, b, msgId, bi, used }) {
  let day = null; const w = curWeek(s);
  if (b.ref) { day = w && w.days.find(d => d.id === b.ref); if (!day) return null; }
  const title = day ? day.name : b.title, ex = day ? day.ex : b.ex, focus = day ? day.focus : b.focus;
  const ti = todayInfo(s);
  const done = used || (day && ti && ti.doneIds.has(day.id));
  const act = () => { if (day) { markDone(day, w); markUsed(msgId, bi, true); pushChat({ role: 'event', text: `Marqué "${day.name}" como hecho.` }); } else logFrom(msgId, bi, b); };
  return html`<div class="cc">
    <span class="eyebrow">${b.action === 'log' ? `Para registrar · ${b.date ? DF_DAYS.format(new Date(keyTime(b.date))) : 'hoy'}` : b.action === 'done' ? 'Hoy' : 'Rutina'} · ≈ ${dayMinutes(ex)} min</span>
    <h3 class="ttl sm">${title}</h3>
    ${focus ? html`<p class="focus">${focus}</p>` : null}
    <${ExRows} ex=${ex} compact />
    ${b.action === 'none' ? null : done ? html`<div class="okline"><${Icon} n="check" bold />${b.action === 'log' ? 'Guardado en tu historial' : 'Hecho'}</div>`
      : html`<button class="btn primary block" onClick=${act}><${Icon} n="check" bold />${b.action === 'log' ? 'Guardar sesión' : 'Hecho'}</button>`}
  </div>`;
}
function WeekCard({ b, msgId, bi, used }) {
  const [open, setOpen] = useState(null);
  return html`<div class="cc">
    <span class="eyebrow">Semana del ${DF_SHORT.format(new Date(keyTime(saveStart())))} · ${b.days.length} ${plural(b.days.length, 'día', 'días')}</span>
    <h3 class="ttl sm">${b.title}</h3>
    ${b.notes ? html`<p class="focus">${b.notes}</p>` : null}
    <div class="wstrip" aria-hidden="true">${WD_SHORT.map((l, i) => html`<span key=${i} class=${'wsd' + (b.days.some(x => x.wd === i) ? ' on' : '')}>${l}</span>`)}</div>
    <div class="wrows">${b.days.map(d => html`<div key=${d.id} class=${'wrow' + (open === d.id ? ' open' : '')}>
      <button class="wrow-h" aria-expanded=${open === d.id} onClick=${() => setOpen(open === d.id ? null : d.id)}><span class="wdl">${cap(WD_LONG[d.wd]).slice(0, 3)}</span><span class="grow"><b>${d.name}</b><small>${d.ex.length} ejercicios · ≈ ${dayMinutes(d.ex)} min</small></span><${Icon} n=${open === d.id ? 'chevU' : 'chevD'} /></button>
      ${open === d.id ? html`<div class="wrow-b"><${ExRows} ex=${d.ex} compact /></div>` : null}
    </div>`)}</div>
    ${used ? html`<div class="okline"><${Icon} n="check" bold />Semana guardada</div>` : html`<button class="btn primary block" onClick=${() => saveWeekFrom(msgId, bi, b)}><${Icon} n="cal" />Guardar esta semana</button>`}
  </div>`;
}
function ChartCard({ s, b }) {
  if (b.metric === 'weight') return html`<div class="cc"><span class="eyebrow">Peso corporal</span><${LineChart} data=${s.body.entries.map(e => ({ x: keyTime(e.d), y: e.kg }))} fmtTip=${v => NF1.format(v) + ' kg'} fmtY=${v => NF1.format(v)} h=${150} label="Peso corporal" empty="Todavía no registraste tu peso." /></div>`;
  if (b.metric === 'sessions') {
    const wk0 = startOfWeek(Date.now()), data = [];
    for (let i = 7; i >= 0; i--) { const a = wk0 - i * 7 * DAY, n = new Set(s.workouts.filter(x => x.start >= a && x.start < a + 7 * DAY).map(x => dayKey(x.start))).size; data.push({ label: DF_SHORT.format(new Date(a)).replace('.', ''), y: n, tip: `${n} ${plural(n, 'día', 'días')}` }); }
    return html`<div class="cc"><span class="eyebrow">Días entrenados por semana</span><${ColumnChart} data=${data} fmtY=${v => NF0.format(v)} h=${150} label="Días entrenados por semana" /></div>`;
  }
  const rec = INDEX(s.workouts).byEx[b.ex];
  return html`<div class="cc"><span class="eyebrow">${getEx(b.ex).n} · 1RM estimado</span><${LineChart} data=${rec ? rec.sessions.map(z => ({ x: z.t, y: Math.round(z.e1 * 10) / 10 })) : []} fmtTip=${v => NF1.format(v) + ' kg'} fmtY=${v => NF0.format(v)} h=${150} label=${getEx(b.ex).n + ': 1RM estimado'} empty="Todavía no hay sesiones de este ejercicio." /></div>`;
}
function ExerciseCard({ b }) {
  const t = tecFor(b.id), img = exImg(b.id, 0);
  return html`<button class="cc excard" onClick=${() => openSheet('ex', { id: b.id })}>
    ${img ? html`<img src=${img} alt="" loading="lazy" />` : null}
    <div><b>${getEx(b.id).n}</b>${t && t.puntos ? html`<span>${t.puntos[0]}</span>` : null}<em>Ver técnica y videos</em></div>
  </button>`;
}
function AskCard({ b, msgId, bi, used }) {
  const [v, setV] = useState('');
  const save = () => {
    const x = num(v), d = dayKey(Date.now());
    if (b.field === 'kg') { if (!x || x < 30 || x > 300) { toast('Poné un peso válido en kg.', 'warn'); return; } A.body(bd => { bd.entries = bd.entries.filter(e => e.d !== d).concat([{ d, kg: x }]); }); }
    else { if (!x || x < 40 || x > 200) { toast('Poné la medida en cm.', 'warn'); return; } A.profile(p => { p.measures = (p.measures || []).filter(m => m.d !== d).concat([{ d, waist: x }]); }); }
    markUsed(msgId, bi, f2(x));
    pushChat({ role: 'event', text: b.field === 'kg' ? `Anoté tu peso: ${f2(x)} kg.` : `Anoté tu cintura: ${f2(x)} cm.` });
  };
  if (used) return html`<div class="okline"><${Icon} n="check" bold />${b.field === 'kg' ? `Peso anotado: ${used} kg` : `Cintura anotada: ${used} cm`}</div>`;
  return html`<div class="cc askc"><span class="eyebrow">${b.label}</span><div class="row"><span class="unit-in grow"><input class="input" inputmode="decimal" value=${v} onInput=${e => setV(e.target.value)} aria-label=${b.label} /><span>${b.field === 'kg' ? 'kg' : 'cm'}</span></span><button class="btn primary" onClick=${save}>Guardar</button></div></div>`;
}
function NoteChip({ s, b }) {
  const has = ((s.profile.coach && s.profile.coach.notes) || []).some(n => n.id === b.nid);
  if (!has) return null;
  return html`<div class="note-chip"><${Icon} n="note" /><span class="grow">Lo anoté: ${b.text}</span><button class="icon-btn sm" aria-label="Borrar esta nota" onClick=${() => A.profile(p => { p.coach.notes = (p.coach.notes || []).filter(n => n.id !== b.nid); })}><${Icon} n="x" /></button></div>`;
}
function Block({ s, b, msgId, bi, used, last, busy }) {
  if (b.type === 'stats') return html`<${StatsCard} s=${s} />`;
  if (b.type === 'workout') return html`<${WorkoutCard} s=${s} b=${b} msgId=${msgId} bi=${bi} used=${used} />`;
  if (b.type === 'week') return html`<${WeekCard} b=${b} msgId=${msgId} bi=${bi} used=${used} />`;
  if (b.type === 'chart') return html`<${ChartCard} s=${s} b=${b} />`;
  if (b.type === 'exercise') return html`<${ExerciseCard} b=${b} />`;
  if (b.type === 'ask') return html`<${AskCard} b=${b} msgId=${msgId} bi=${bi} used=${used} />`;
  if (b.type === 'note') return html`<${NoteChip} s=${s} b=${b} />`;
  if (b.type === 'choices') return last && !busy ? html`<div class="qr">${b.options.map(o => html`<button key=${o} onClick=${() => askCoach(o)}>${o}</button>`)}</div>` : null;
  return null;
}

/* ---- Coach (pantalla principal) ---- */
function CoachMsg({ s, m, last, busy }) {
  return html`<div class="msg coach">
    <span class="av" aria-hidden="true">F</span>
    <div class="mbody">
      ${m.streaming && !m.text ? html`<div class="bub typing" aria-label="El coach está escribiendo"><i></i><i></i><i></i></div>` : html`<div class=${'bub' + (m.err ? ' err' : '')}>${md(m.text)}</div>`}
      ${(m.blocks || []).map((b, i) => html`<${Block} key=${i} s=${s} b=${b} msgId=${m.id} bi=${i} used=${m.used && m.used[i]} last=${last} busy=${busy} />`)}
    </div>
  </div>`;
}
function openCoach(q) { set({ chatOpen: true }); if (q) setTimeout(() => askCoach(q), 60); }
function ChatScreen({ s }) {
  const [txt, setTxt] = useState('');
  const sc = useRef(null), inp = useRef(null);
  useEffect(() => { ensureGreeting(); const f = (e) => { if (e.key === 'Escape' && !S().sheets.length) set({ chatOpen: false }); }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  const n = s.chat.length, lastM = s.chat[n - 1];
  useEffect(() => { const el = sc.current; if (el) el.scrollTop = el.scrollHeight; }, [n, lastM && lastM.text && lastM.text.length, lastM && (lastM.blocks || []).length]);
  const busy = s.chat.some(m => m.streaming);
  const lastCoach = s.chat.map(m => m.role).lastIndexOf('coach');
  const send = () => { const t = txt.trim(); if (!t || busy) return; setTxt(''); askCoach(t); };
  return html`<div class="chat-screen" role="dialog" aria-label="Charla con tu coach">
    <div class="chat-top"><button class="icon-btn" aria-label="Volver" onClick=${() => set({ chatOpen: false })}><${Icon} n="chevD" /></button><span class="av" aria-hidden="true">F</span><div class="brand">Tu coach<small>${s.caps.sample ? 'Conoce tus ' + s.workouts.length + ' sesiones, tu peso y tu semana' : 'Falta cargar la clave en Ajustes'}</small></div></div>
    <div class="chat-scroll" ref=${sc}><div class="chat">
      ${s.chat.map((m, i) => m.role === 'user' ? html`<div key=${m.id} class="msg user"><div class="bub">${m.text}</div></div>`
        : m.role === 'event' ? html`<div key=${m.id} class="evt"><${Icon} n="check" bold />${m.text}</div>`
        : html`<${CoachMsg} key=${m.id} s=${s} m=${m} last=${i === lastCoach} busy=${busy} />`)}
    </div></div>
    <form class="composer" onSubmit=${e => { e.preventDefault(); send(); }}>
      <input class="input" ref=${inp} placeholder="Escribile al coach…" value=${txt} onInput=${e => setTxt(e.target.value)} aria-label="Mensaje para el coach" enterkeyhint="send" />
      ${busy ? html`<button type="button" class="send stop" aria-label="Detener" onClick=${stopCoach}><${Icon} n="stop" fill /></button>` : html`<button type="submit" class="send" aria-label="Enviar" disabled=${!txt.trim()}><${Icon} n="up" bold /></button>`}
    </form>
  </div>`;
}

/* ---- Hoy (portada) ---- */
function weekNumbers(s) {
  const wk0 = startOfWeek(Date.now()), w = curWeek(s), cur = weekIsCurrent(w);
  const ws = s.workouts.filter(x => x.start >= wk0);
  const days = new Set(ws.map(x => dayKey(x.start))).size;
  const goal = cur ? w.days.length : 4;
  const sets = ws.reduce((t, x) => t + (x.ex || []).reduce((a, e) => a + (e.sets || []).filter(z => z.t !== 'w').length, 0), 0);
  const setGoal = cur ? w.days.reduce((t, d) => t + d.ex.reduce((a, e) => a + (getEx(e.id).t === 'cardio' ? 1 : (e.sets || 0)), 0), 0) : 40;
  return { days, goal, sets, setGoal };
}
function Rings({ s }) {
  const k = weekNumbers(s);
  const r1 = 92, r2 = 70, c1 = 2 * Math.PI * r1, c2 = 2 * Math.PI * r2;
  const p1 = Math.min(1, k.days / Math.max(1, k.goal)), p2 = Math.min(1, k.sets / Math.max(1, k.setGoal));
  const [on, setOn] = useState(false); useEffect(() => { const t = setTimeout(() => setOn(true), 60); return () => clearTimeout(t); }, []);
  return html`<div class="rings">
    <svg viewBox="0 0 210 210" role="img" aria-label=${`${k.days} de ${k.goal} días y ${k.sets} de ${k.setGoal} series esta semana`}>
      <circle class="ring-track" cx="105" cy="105" r=${r1} fill="none" stroke-width="16" />
      <circle class="ring-arc" cx="105" cy="105" r=${r1} fill="none" stroke="var(--accent)" stroke-width="16" stroke-linecap="round" stroke-dasharray=${c1} stroke-dashoffset=${on ? c1 * (1 - Math.max(p1, .015)) : c1} transform="rotate(-90 105 105)" />
      <circle class="ring-track" cx="105" cy="105" r=${r2} fill="none" stroke-width="12" />
      <circle class="ring-arc" cx="105" cy="105" r=${r2} fill="none" stroke="var(--lime)" stroke-width="12" stroke-linecap="round" stroke-dasharray=${c2} stroke-dashoffset=${on ? c2 * (1 - Math.max(p2, .015)) : c2} transform="rotate(-90 105 105)" />
      <text class="big" x="105" y="113" text-anchor="middle">${k.days}<tspan font-size="22" fill="var(--ink-3)">/${k.goal}</tspan></text>
      <text class="lab" x="105" y="134" text-anchor="middle">días esta semana</text>
    </svg>
    <div class="legend"><span><i style="background:var(--accent)"></i>Días <b>${k.days}/${k.goal}</b></span><span><i style="background:var(--lime)"></i>Series <b>${k.sets}/${k.setGoal}</b></span></div>
  </div>`;
}
function exChip(e) { const def = getEx(e.id); const short = def.n.replace(/ (con|en) .*/, ''); return html`<span>${short}${e.kg ? html`<b>${f2(e.kg)}</b>` : def.t === 'cardio' ? html`<b>${repsLow(e.reps) || ''}′</b>` : null}</span>`; }
function setCount(ex) { return ex.reduce((t, e) => t + (getEx(e.id).t === 'cardio' ? 0 : (e.sets || 0)), 0); }
function DayStats({ ex }) {
  const n = setCount(ex);
  return html`<div class="hstats"><span><${Icon} n="clock" /><b>≈ ${dayMinutes(ex)}</b> min</span><span><b>${ex.length}</b> ejercicios</span>${n ? html`<span><b>${n}</b> series</span>` : null}</div>`;
}
function TodayCard({ s }) {
  const ti = todayInfo(s);
  const [pick, setPick] = useState(null);
  const swRef = useRef(null);
  useEffect(() => { const el = swRef.current; const b = el && el.querySelector('[aria-pressed="true"]'); if (b) el.scrollTo({ left: b.offsetLeft - el.clientWidth / 2 + b.offsetWidth / 2, behavior: pick ? 'smooth' : 'auto' }); }, [pick, s.workouts.length]);
  if (!ti) return html`<section class="hcard"><span class="kick">Tu semana</span><h2>Armemos tu semana</h2><p class="sub">El coach mira lo que venís haciendo y te propone días, ejercicios y kilos.</p><button class="btn primary block lg" onClick=${() => openCoach('Armemos la semana')}>Armarla con el coach</button></section>`;
  if (ti.upcoming) return html`<section class="hcard"><span class="kick">Arranca el lunes</span><h2>${ti.week.days[0].name}</h2><${DayStats} ex=${ti.week.days[0].ex} /><div class="hchips">${ti.week.days[0].ex.slice(0, 4).map(e => exChip(e))}</div><p class="sub" style="margin-top:12px">${ti.week.title} · ${ti.week.days.length} días</p></section>`;
  if (!ti.cur) return html`<section class="hcard"><span class="kick">Semana nueva</span><h2>Armemos la semana que arranca</h2><p class="sub">Tu última semana terminó. El coach te propone la próxima con lo que hiciste.</p><button class="btn primary block lg" onClick=${() => openCoach('Armemos la semana')}>Armarla con el coach</button></section>`;
  const w = ti.week, sel = pick && w.days.find(d => d.id === pick);
  const shown = sel || (ti.todayW ? null : ti.next);
  const switcher = html`<div class="dswitch" ref=${swRef} role="group" aria-label="Elegí el día">${w.days.map(d => { const ok = ti.doneIds.has(d.id); return html`<button key=${d.id} class=${'dsw' + (ok ? ' ok' : '')} aria-pressed=${!!shown && shown.id === d.id} onClick=${() => setPick(d.id)}>
    <small>${cap(WD_LONG[d.wd]).slice(0, 3)}${d.wd === ti.wd ? ' · hoy' : ''}${ok ? html` <${Icon} n="check" bold />` : null}</small><b>${d.name.split(/\s*\+\s*/)[0]}</b><i>≈ ${dayMinutes(d.ex)} min</i></button>`; })}</div>`;
  let card;
  if (!shown && ti.todayW) card = html`<section class="hcard done"><span class="kick">Hoy</span><div class="row"><h2 class="grow">${ti.todayW.name}</h2><span class="done-mark"><${Icon} n="check" bold /></span></div><p class="sub">Hecho. ${ti.next ? `Lo próximo: ${ti.next.name}, el ${WD_LONG[ti.next.wd]}.` : 'Completaste la semana.'}</p></section>`;
  else if (!shown) card = html`<section class="hcard done"><span class="kick">Semana completa</span><h2>Hiciste los ${w.days.length} días</h2><p class="sub">Hoy toca descansar. Si querés hacer otro día igual, elegilo arriba.</p></section>`;
  else { const d = shown, ok = ti.doneIds.has(d.id); card = html`<section class="hcard" key=${d.id}>
    <span class="kick">${d.wd === ti.wd ? 'Hoy' : cap(WD_LONG[d.wd])}${ok ? ' · ya lo hiciste' : !sel && d.wd !== ti.wd ? ' · lo próximo' : ''}</span>
    <h2>${d.name}</h2>
    <${DayStats} ex=${d.ex} />
    <div class="hchips">${d.ex.map(e => exChip(e))}</div>
    <button class="btn primary block lg" onClick=${() => openSheet('today', { dayId: d.id })}>Empezar</button>
    <button class="btn ghost block" onClick=${() => openCoach(`Hoy quiero hacer ${d.name}, ¿la ajustamos?`)}>Ajustarla con el coach</button>
  </section>`; }
  return html`<div class="stack tight">${switcher}${card}</div>`;
}
function Home({ s }) {
  return html`<div class="stack">
    <${Rings} s=${s} />
    <${TodayCard} s=${s} />
    <div class="coachbar"><button onClick=${() => openCoach()}><span class="av" aria-hidden="true">F</span><span class="grow">Preguntale a tu coach…</span><span class="go"><${Icon} n="up" bold /></span></button></div>
  </div>`;
}
function TodaySheet({ dayId, s, close }) {
  const ti = todayInfo(s), w = curWeek(s), d = w && w.days.find(x => x.id === dayId);
  if (!d) return html`<${Sheet} title="Rutina" onClose=${close}><p class="muted">Esta rutina ya no está en tu semana.</p><//>`;
  const done = ti && ti.doneIds.has(d.id);
  return html`<${Sheet} title=${d.name} onClose=${close} full footer=${html`<button class="btn" onClick=${() => { close(); openCoach(`Hoy quiero hacer ${d.name}, ¿la ajustamos?`); }}><${Icon} n="chat" />Ajustar</button><button class="btn primary" onClick=${() => { markDone(d, w); close(); }}><${Icon} n="check" bold />${done ? 'Hecho otra vez' : 'Hecho'}</button>`}>
    <div class="stack">
      <${DayStats} ex=${d.ex} />${d.focus ? html`<p class="muted sm" style="margin-top:-8px">${d.focus}</p>` : null}
      <div class="cc"><${ExRows} ex=${d.ex} thumbs /></div>
      <p class="muted sm">Tocá un ejercicio para ver la técnica y el video. Al terminar, marcá Hecho.</p>
    </div>
  <//>`;
}

/* ---- Semana ---- */
function WeekView({ s }) {
  const ti = todayInfo(s); const w = ti && (ti.cur || ti.upcoming) ? ti.week : null;
  const [open, setOpen] = useState(ti && ti.next ? ti.next.id : null);
  if (!w) return html`<div class="stack"><${WeekStrip} s=${s} /><section class="hcard"><span class="kick">Tu semana</span><h2>Todavía no armaste esta semana</h2><p class="sub">Contale al coach cuántos días podés y cuánto tiempo tenés.</p><button class="btn primary block lg" onClick=${() => openCoach('Armemos la semana')}>Armarla con el coach</button></section></div>`;
  return html`<div class="stack">
    <${WeekStrip} s=${s} />
    <section class="cc">
      <span class="eyebrow">${ti.upcoming ? 'Arranca el lunes' : `${ti.done.length} de ${w.days.length} hechos`}</span>
      <h3 class="ttl sm">${w.title}</h3>
      ${w.notes ? html`<p class="focus">${w.notes}</p>` : null}
      <div class="wrows">${w.days.map(d => { const ok = ti.doneIds.has(d.id); return html`<div key=${d.id} class=${'wrow' + (open === d.id ? ' open' : '')}>
        <button class="wrow-h" aria-expanded=${open === d.id} onClick=${() => setOpen(open === d.id ? null : d.id)}><span class=${'wdl' + (ok ? ' ok' : '')}>${ok ? html`<${Icon} n="check" bold />` : cap(WD_LONG[d.wd]).slice(0, 3)}</span><span class="grow"><b>${d.name}</b><small>${d.ex.length} ejercicios · ≈ ${dayMinutes(d.ex)} min</small></span><${Icon} n=${open === d.id ? 'chevU' : 'chevD'} /></button>
        ${open === d.id ? html`<div class="wrow-b"><${ExRows} ex=${d.ex} compact />${ti.cur ? html`<button class="btn primary block" onClick=${() => openSheet('today', { dayId: d.id })}>Empezar</button>` : null}</div>` : null}
      </div>`; })}</div>
    </section>
    <button class="btn block" onClick=${() => openCoach('Quiero cambiar algo de la semana')}><${Icon} n="chat" />Cambiar algo con el coach</button>
  </div>`;
}

/* ---- Datos ---- */
function Library() {
  const [q, setQ] = useState(''); const [m, setM] = useState('');
  const nq = norm(q.trim());
  const list = allExercises().filter(x => (!m || x.m === m || x.s.includes(m)) && (!nq || norm(x.n).includes(nq))).sort((a, b) => a.n.localeCompare(b.n, 'es'));
  return html`<div class="stack">
    <label class="search"><${Icon} n="search" /><input class="input" type="search" placeholder="Buscar ejercicio" value=${q} onInput=${e => setQ(e.target.value)} aria-label="Buscar ejercicio" /></label>
    <div class="chips">${[['', 'Todos']].concat(MUSCLE_ORDER.map(k => [k, MUSCLES[k]])).map(([k, l]) => html`<button key=${k} class="chip" aria-pressed=${m === k} onClick=${() => setM(k)}>${l}</button>`)}</div>
    <div class="list">${list.length ? list.map(x => html`<button key=${x.id} class="li btn-li" onClick=${() => openSheet('ex', { id: x.id })}><${ExThumb} id=${x.id} /><span class="grow"><span class="t">${x.n}</span><span class="sub">${MUSCLES[x.m] || x.m} · ${EQUIP[x.eq] || x.eq}</span></span><${Icon} n="chevR" /></button>`) : html`<div class="li"><span class="muted">No hay ejercicios con ese nombre.</span></div>`}</div>
  </div>`;
}
function Progress({ s }) {
  const idx = INDEX(s.workouts), now = Date.now();
  const be = s.body.entries, lk = be[be.length - 1];
  const old = lk ? be.slice().reverse().find(e => keyTime(e.d) <= keyTime(lk.d) - 25 * DAY) : null;
  const n30 = s.workouts.filter(w => now - w.start < 30 * DAY).length, n7 = weekCounts(s);
  const lifts = Object.values(idx.byEx).filter(r => getEx(r.id).t === 'wr' && r.sessions.length >= 2).sort((a, b) => b.sessions.length - a.sessions.length).slice(0, 8);
  const [lift, setLift] = useState(null);
  const L = lifts.find(r => r.id === lift) || lifts[0];
  const notes = (s.profile.coach && s.profile.coach.notes) || [];
  return html`<div class="stack">
    <div class="tiles">
      <${Tile} label="Peso" value=${lk ? f2(lk.kg) + ' kg' : '—'} />
      <${Tile} label="Cambio en el mes" value=${lk && old ? (lk.kg - old.kg > 0 ? '+' : '') + f2(Math.round((lk.kg - old.kg) * 10) / 10) + ' kg' : '—'} />
      <${Tile} label="Esta semana" value=${n7 + ' ' + plural(n7, 'día', 'días')} />
      <${Tile} label="Sesiones · 30 días" value=${String(n30)} />
    </div>
    <section class="chart-card">
      <div class="row"><h3 class="grow">Peso corporal</h3><button class="btn sm" onClick=${() => openSheet('weight')}><${Icon} n="plus" />Anotar</button></div>
      <${LineChart} data=${be.map(e => ({ x: keyTime(e.d), y: e.kg }))} fmtTip=${v => NF1.format(v) + ' kg'} fmtY=${v => NF1.format(v)} h=${170} label="Peso corporal" empty="Anotá tu peso para ver la tendencia." />
    </section>
    <${ChartCard} s=${s} b=${{ metric: 'sessions' }} />
    ${L ? html`<section class="chart-card">
      <h3>Fuerza</h3><p class="cap">1RM estimado por sesión</p>
      <div class="chips">${lifts.map(r => html`<button key=${r.id} class="chip" aria-pressed=${r === L} onClick=${() => setLift(r.id)}>${getEx(r.id).n}</button>`)}</div>
      <${LineChart} data=${L.sessions.map(z => ({ x: z.t, y: Math.round(z.e1 * 10) / 10 }))} fmtTip=${v => NF1.format(v) + ' kg'} fmtY=${v => NF0.format(v)} h=${170} label=${getEx(L.id).n + ': 1RM estimado'} />
    </section>` : null}
    ${notes.length ? html`<section class="stack tight"><span class="eyebrow">Lo que el coach sabe de vos</span><div class="list">${notes.map(n => html`<div key=${n.id} class="li"><span class="grow"><span class="t">${n.text}</span><span class="sub">${fDay(n.d)}</span></span><button class="icon-btn sm" aria-label="Borrar nota" onClick=${() => A.profile(p => { p.coach.notes = p.coach.notes.filter(x => x.id !== n.id); })}><${Icon} n="x" /></button></div>`)}</div></section>` : null}
    <section class="stack tight"><span class="eyebrow">Historial</span>
      ${s.workouts.length ? html`<div class="list">${s.workouts.slice(0, 40).map(w => html`<button key=${w.id} class="li btn-li" onClick=${() => openSheet('workout', { id: w.id })}><span class="grow"><span class="t">${w.name}</span><span class="sub">${DF_DAYS.format(new Date(w.start))} · ${(w.ex || []).length} ${plural((w.ex || []).length, 'ejercicio', 'ejercicios')}</span></span><${Icon} n="chevR" /></button>`)}</div>` : html`<div class="empty"><span>Cuando marques “Hecho”, tus sesiones aparecen acá.</span></div>`}
    </section>
  </div>`;
}
function Data({ s }) {
  const [sec, setSec] = useState('prog');
  return html`<div class="stack">
    <div class="seg" role="group" aria-label="Sección">${[['prog', 'Progreso'], ['ex', 'Ejercicios']].map(([k, l]) => html`<button key=${k} aria-pressed=${sec === k} onClick=${() => setSec(k)}>${l}</button>`)}</div>
    ${sec === 'ex' ? html`<${Library} />` : html`<${Progress} s=${s} />`}
  </div>`;
}

/* ---- hojas ---- */
function ExSheet({ id, tip, s, close }) {
  const def = getEx(id), t = tecFor(id), idx = INDEX(s.workouts), rec = idx.byEx[id];
  const [frame, setFrame] = useState(0);
  const img = exImg(id, frame);
  const last = rec ? rec.sessions.slice(-4).reverse() : [];
  return html`<${Sheet} title=${def.n} onClose=${close} full>
    <div class="stack">
      ${img ? html`<button class="ex-img" onClick=${() => setFrame(f => 1 - f)} aria-label="Ver la otra posición"><img src=${img} alt=${def.n + (frame ? ', posición final' : ', posición inicial')} /><span class="pill">${frame ? 'Final' : 'Inicio'} · tocá para cambiar</span></button>` : null}
      <p class="muted sm">${MUSCLES[def.m] || def.m}${def.s.length ? ' · también ' + def.s.map(k => MUSCLES[k] || k).join(', ').toLowerCase() : ''} · ${EQUIP[def.eq] || def.eq}</p>
      ${tip ? html`<div class="card tint"><span class="eyebrow">Tu coach</span><p>${tip}</p></div>` : null}
      ${t && t.puntos ? html`<section class="stack tight"><span class="eyebrow">Cómo se hace</span><ol class="tec">${t.puntos.map((p, i) => html`<li key=${i}>${p}</li>`)}</ol></section>` : null}
      <a class="btn block" href=${ytUrl(id)} target="_blank" rel="noopener"><${Icon} n="video" />Ver videos de la técnica</a>
      ${last.length ? html`<section class="stack tight"><span class="eyebrow">Lo que hiciste</span><div class="list">${last.map(ss => html`<div key=${ss.wid} class="li"><span class="grow"><span class="t">${ss.best ? setTxt(ss.best, def) : '—'}</span><span class="sub">${DF_DAYS.format(new Date(ss.t))} · ${ss.n} ${plural(ss.n, 'serie', 'series')}</span></span></div>`)}</div>${rec.best.e1 ? html`<small class="muted">Mejor 1RM estimado: ${fKg(Math.round(rec.best.e1 * 10) / 10)}</small>` : null}</section>` : null}
    </div>
  <//>`;
}
function WorkoutSheet({ id, s, close }) {
  const w = s.workouts.find(x => x.id === id);
  if (!w) return html`<${Sheet} title="Sesión" onClose=${close}><p class="muted">Esta sesión ya no está.</p><//>`;
  const del = () => openSheet('confirm', { title: 'Borrar sesión', body: `Se borra “${w.name}” del ${DF_DAYS.format(new Date(w.start))}. No se puede deshacer.`, ok: 'Borrar', danger: true, onOk: () => { A.delWorkout(w.id); close(); } });
  return html`<${Sheet} title=${w.name} onClose=${close} footer=${html`<button class="btn danger" onClick=${del}><${Icon} n="trash" />Borrar</button><button class="btn primary" onClick=${close}>Listo</button>`}>
    <div class="stack">
      <p class="muted sm">${cap(DF_LONG.format(new Date(w.start)))} · ${fMin(w.dur)}${w.vol ? ' · ' + fVol(w.vol) : ''}</p>
      <div class="list">${(w.ex || []).map((e, i) => { const def = getEx(e.id); return html`<div key=${i} class="li"><span class="grow"><span class="t">${e.n || def.n}</span><span class="sub">${(e.sets || []).map(x => setTxt(x, def)).join(' · ')}</span></span></div>`; })}</div>
      ${w.note ? html`<p class="sm muted">${w.note}</p>` : null}
    </div>
  <//>`;
}
function WeightSheet({ s, close }) {
  const be = s.body.entries, lk = be[be.length - 1];
  const [kg, setKg] = useState(lk ? toStr(lk.kg) : '');
  const save = () => { const v = num(kg); if (!v || v < 30 || v > 300) { toast('Poné un peso válido en kg.', 'warn'); return; } const d = dayKey(Date.now()); A.body(b => { b.entries = b.entries.filter(e => e.d !== d).concat([{ d, kg: v }]); }); toast('Peso guardado'); close(); };
  return html`<${Sheet} title="Anotar peso" onClose=${close} footer=${html`<button class="btn" onClick=${close}>Cancelar</button><button class="btn primary" onClick=${save}>Guardar</button>`}>
    <label class="field"><span class="lbl">Peso de hoy (kg)</span><input class="input" inputmode="decimal" value=${kg} onInput=${e => setKg(e.target.value)} /></label>
    <p class="muted sm" style="margin-top:8px">Mejor en ayunas, a la mañana.</p>
  <//>`;
}
function SettingsSheet({ s, close }) {
  const p = s.profile, eq = new Set(p.settings.equipment || Object.keys(EQUIP));
  const [h, setH] = useState(toStr(p.height));
  const toggleEq = (k) => A.profile(q => { const st = new Set(q.settings.equipment || Object.keys(EQUIP)); if (st.has(k)) st.delete(k); else st.add(k); q.settings.equipment = Object.keys(EQUIP).filter(x => st.has(x)); });
  const saveH = () => { const v = num(h); if (v && v > 120 && v < 230 && v !== p.height) { A.profile(q => { q.height = v; }); toast('Altura guardada'); } };
  const clearChat = () => openSheet('confirm', { title: 'Borrar la charla', body: 'Se borran los mensajes con el coach. Tus entrenamientos, tu semana y lo que el coach anotó de vos quedan.', ok: 'Borrar charla', danger: true, onOk: () => { set({ chat: [] }); LS.set('chat', []); } });
  return html`<${Sheet} title="Ajustes" onClose=${close} full>
    <div class="stack">
      ${SHELL ? html`<section class="stack tight"><span class="eyebrow">Coach</span><div class="list"><div class="li"><span class="grow"><span class="t">Clave de Anthropic</span><span class="sub">${window.forjaShell.hasAI() ? 'Cargada en este teléfono' : 'Sin cargar: el coach no puede responder'}</span></span><button class="btn sm" onClick=${() => window.forjaShell.openSettings()}>${window.forjaShell.hasAI() ? 'Cambiar' : 'Cargar'}</button></div>
        <div class="li"><span class="grow"><span class="t">Charla</span><span class="sub">${s.chat.length} mensajes</span></span><button class="btn sm" onClick=${clearChat}>Borrar</button></div></div></section>` : null}
      <section class="stack tight"><span class="eyebrow">Tus datos</span>
        <label class="field"><span class="lbl">Altura</span><span class="unit-in"><input class="input" inputmode="decimal" value=${h} onInput=${e => setH(e.target.value)} onBlur=${saveH} /><span>cm</span></span></label>
      </section>
      <section class="stack tight"><span class="eyebrow">Equipo de tu gimnasio</span>
        <p class="muted sm">El coach solo usa lo que marques.</p>
        <div class="chips wrap">${Object.entries(EQUIP).map(([k, l]) => html`<button key=${k} class="chip" aria-pressed=${eq.has(k)} onClick=${() => toggleEq(k)}>${l}</button>`)}</div>
      </section>
      <section class="stack tight"><span class="eyebrow">Respaldo</span>
        <p class="muted sm">Tus datos viven solo en este teléfono. Guardá un respaldo de vez en cuando (en Archivos o iCloud).</p>
        <div class="row wrap"><button class="btn sm" onClick=${() => offerFile('forja-respaldo-' + dayKey(Date.now()) + '.json', backupJSON())}><${Icon} n="download" />Guardar respaldo</button>
          <label class="btn sm"><${Icon} n="upload" />Importar respaldo<input type="file" accept=".json,application/json" class="sr" onChange=${e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) f.text().then(importBackup); }} /></label>
          <button class="btn sm" onClick=${() => offerFile('forja-entrenamientos.csv', toCSV(s.workouts))}><${Icon} n="download" />Planilla CSV</button></div>
        <p class="muted sm">${s.workouts.length} sesiones guardadas · ${s.body.entries.length} pesos.</p>
      </section>
    </div>
  <//>`;
}
function ConfirmSheet({ title, body, ok, danger, onOk, close }) {
  return html`<${Sheet} title=${title} onClose=${close} footer=${html`<button class="btn" onClick=${close}>Cancelar</button><button class=${'btn ' + (danger ? 'danger-fill' : 'primary')} onClick=${() => { close(); onOk && onOk(); }}>${ok || 'Aceptar'}</button>`}><p class="sheet-p">${body}</p><//>`;
}
function ExportTextSheet({ filename, data, close }) {
  const copy = () => { try { navigator.clipboard.writeText(data).then(() => toast('Copiado')); } catch (e) { toast('No se pudo copiar', 'warn'); } };
  return html`<${Sheet} title="Exportar" onClose=${close} footer=${html`<button class="btn primary" onClick=${copy}><${Icon} n="copy" />Copiar</button>`}><p class="muted sm">${filename}</p><textarea class="input area tall" readonly value=${data}></textarea><//>`;
}

/* ---- raíz ---- */
const SHEETS = { today: TodaySheet, ex: ExSheet, workout: WorkoutSheet, weight: WeightSheet, settings: SettingsSheet, confirm: ConfirmSheet, exportText: ExportTextSheet };
const TABS = [['hoy', 'Hoy', 'plate'], ['semana', 'Semana', 'cal'], ['datos', 'Datos', 'trend']];
function App() {
  const s = useStore();
  useEffect(() => {
    const f = (e) => { if (e.key === 'Escape' && S().sheets.length) { e.preventDefault(); closeSheet(); } };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, []);
  useEffect(() => { document.body.style.overflow = s.sheets.length || s.chatOpen ? 'hidden' : ''; }, [s.sheets.length, s.chatOpen]);
  const tab = TABS.some(t => t[0] === s.tab) ? s.tab : 'hoy';
  const view = tab === 'semana' ? html`<${WeekView} s=${s} />` : tab === 'datos' ? html`<${Data} s=${s} />` : html`<${Home} s=${s} />`;
  const title = tab === 'semana' ? 'Tu semana' : tab === 'datos' ? 'Tus datos' : 'Hoy';
  return html`
    <header class="top"><div class="top-in"><div class="brand">${title}<small>${cap(DF_LONG.format(new Date()))}</small></div>
      <button class="icon-btn" aria-label="Ajustes" onClick=${() => openSheet('settings')}><${Icon} n="gear" /></button></div></header>
    <main class=${'view' + (tab === 'hoy' ? ' is-home' : '')} id="main" aria-busy=${!s.ready}>${s.ready ? view : html`<div class="empty"><b>Cargando…</b></div>`}</main>
    <nav class="tabs" aria-label="Secciones"><div class="tabs-in">${TABS.map(([id, label, icon]) => html`<button key=${id} class="tab" aria-current=${tab === id ? 'page' : null} onClick=${() => goTab(id)}><${Icon} n=${icon} /><span>${label}</span></button>`)}</div></nav>
    ${s.chatOpen ? html`<${ChatScreen} s=${s} />` : null}
    ${s.sheets.map(sh => { const C = SHEETS[sh.type]; return C ? html`<${C} key=${sh.id} ...${sh.props} s=${s} close=${() => closeSheet(sh.id)} />` : null; })}
    <${Toasts} items=${s.toasts} />`;
}
const root = document.getElementById('app');
root.textContent = '';
render(html`<${App} />`, root);
boot().catch(err => { console.error(err); set({ mode: LS.ok ? 'local' : 'memory', ready: true }); });
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
})();
