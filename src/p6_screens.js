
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
