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
