/* Forja · capa de la app independiente.
   Expone window.claude.use(name) con la misma forma que usa la app dentro de claude.ai:
   - sample     → API de Anthropic con la clave que guardás en el teléfono (para el entrenador)
   - downloads  → descarga normal del navegador (respaldos)
   Los datos se guardan solo en este teléfono (localStorage); no hay base en la nube. */
(function () {
  'use strict';
  var CFG_KEY = 'forja.cfg';
  var SDK_URL = 'https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@0.135.0/+esm';
  var MODEL_DEFAULT = 'claude-opus-5-5';
  function cfg() { try { return JSON.parse(localStorage.getItem(CFG_KEY) || '{}'); } catch (e) { return {}; } }
  function saveCfg(c) { try { localStorage.setItem(CFG_KEY, JSON.stringify(c)); } catch (e) {} }

  /* ---------- clave del entrenador ---------- */
  var css = '.sh-wrap{position:fixed;inset:0;z-index:200;background:var(--bg);overflow-y:auto;padding:calc(24px + env(safe-area-inset-top,0px)) max(20px,env(safe-area-inset-right,0px)) calc(24px + env(safe-area-inset-bottom,0px)) max(20px,env(safe-area-inset-left,0px));font-family:var(--f-ui);color:var(--ink)}' +
    '.sh-in{max-width:440px;margin:0 auto;display:flex;flex-direction:column;gap:14px}' +
    '.sh-in h1{font-family:var(--f-display);font-size:28px;margin:8px 0 0}.sh-in p{margin:0;color:var(--ink-2);font-size:15px;line-height:1.45}' +
    '.sh-msg{min-height:20px;font-size:14px;color:var(--bad)}.sh-row{display:flex;gap:10px;flex-wrap:wrap}.sh-row .btn{flex:1}.sh-small{font-size:13px;color:var(--ink-3)}';
  function el(html) { var d = document.createElement('div'); d.innerHTML = html; return d.firstElementChild; }
  function close() { var o = document.getElementById('sh-overlay'); if (o) o.remove(); }
  function showSettings() {
    close();
    if (!document.getElementById('sh-css')) { var s = document.createElement('style'); s.id = 'sh-css'; s.textContent = css; document.head.appendChild(s); }
    var c = cfg();
    var o = el('<div class="sh-wrap" id="sh-overlay" role="dialog" aria-modal="true" aria-label="Clave del entrenador"><div class="sh-in">' +
      '<h1>Clave del entrenador</h1>' +
      '<p>El coach usa Claude con tu clave de la API de Anthropic. Queda guardada solo en este teléfono y solo viaja a Anthropic.</p>' +
      '<label class="field"><span class="lbl">Anthropic · API key</span><input id="sh-ai" class="input" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="sk-ant-…"></label>' +
      '<p class="sh-small">Usa Claude Opus 5.5 y se cobra en tu cuenta de Anthropic: cada mensaje cuesta centavos; armar la semana, un poco más.</p>' +
      '<div class="sh-msg" role="alert"></div>' +
      '<div class="sh-row"><button class="btn" id="sh-cancel">Cancelar</button><button class="btn primary" id="sh-save">Guardar</button></div>' +
      (c.aiKey ? '<button class="btn ghost" id="sh-del">Borrar la clave de este teléfono</button>' : '') +
      '</div></div>');
    document.body.appendChild(o);
    o.querySelector('#sh-ai').value = c.aiKey || '';
    o.querySelector('#sh-save').onclick = function () {
      var ai = o.querySelector('#sh-ai').value.trim();
      if (ai && !/^sk-ant-/.test(ai)) { o.querySelector('.sh-msg').textContent = 'La clave de Anthropic empieza con sk-ant-'; return; }
      saveCfg({ aiKey: ai, model: cfg().model || MODEL_DEFAULT });
      location.reload();
    };
    o.querySelector('#sh-cancel').onclick = close;
    var del = o.querySelector('#sh-del'); if (del) del.onclick = function () { saveCfg({ model: cfg().model || MODEL_DEFAULT }); location.reload(); };
  }

  /* ---------- Claude por la API de Anthropic ---------- */
  /* Errores de la API → mensajes claros en castellano (el chat los muestra tal cual). */
  function mapErr(e, signal) {
    if (e && e.code && typeof e.code === 'string' && !e.status && e.message && !e.error) return e; // ya es nuestro
    if ((signal && signal.aborted) || (e && e.name === 'APIUserAbortError')) return { code: 'cancelled', message: 'Cancelado' };
    var st = e && e.status;
    var api = (e && e.error && e.error.error && e.error.error.message) || (e && e.message) || '';
    if (st === 401 || st === 403) return { code: 'not_granted', message: 'Anthropic no acepta la clave (' + st + '). Revisala en Ajustes: tiene que ser una API key activa de console.anthropic.com.' };
    if (/credit balance|billing|purchase credits/i.test(api)) return { code: 'no_credit', message: 'Tu cuenta de Anthropic no tiene saldo. Cargá crédito en console.anthropic.com → Billing y probá de nuevo.' };
    if (st === 404) return { code: 'upstream_error', message: 'Tu clave no tiene acceso al modelo ' + (cfg().model || MODEL_DEFAULT) + '. (' + api + ')' };
    if (st === 413) return { code: 'prompt_too_large', message: 'Hay demasiados datos para una sola consulta.' };
    if (st === 429) return { code: 'rate_limited', message: 'Llegaste al límite de uso de tu clave. Esperá un minuto y probá de nuevo.' };
    if (st === 529 || (st >= 500 && st < 600)) return { code: 'upstream_error', message: 'Anthropic está saturado o con problemas (' + st + '). Probá de nuevo en un rato.' };
    if (st === 400) return { code: 'upstream_error', message: 'Anthropic rechazó la consulta: ' + api };
    if (!st) return { code: 'upstream_error', message: 'No hay conexión con Anthropic. Revisá internet y probá de nuevo.' };
    return { code: 'upstream_error', message: 'Error ' + st + ' de Anthropic: ' + api };
  }
  var clientP = null;
  function client() {
    if (!clientP) clientP = import(SDK_URL).then(function (m) { var A = m.default || m.Anthropic; return new A({ apiKey: cfg().aiKey, dangerouslyAllowBrowser: true }); })
      .catch(function () { clientP = null; throw { code: 'upstream_error', message: 'No se pudo cargar la conexión con Claude. Revisá internet y probá de nuevo.' }; });
    return clientP;
  }
  function sample(input, opts) {
    opts = opts || {};
    if (!cfg().aiKey) return Promise.reject({ code: 'not_granted', message: 'Falta la clave de Anthropic. Cargala en Ajustes.' });
    var turns = typeof input === 'string' ? [{ role: 'user', content: input }] : input.slice();
    return client().then(function (c) {
      return c.beta.messages.create({
        model: cfg().model || MODEL_DEFAULT,
        max_tokens: 16000,
        output_config: { effort: 'medium' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        messages: turns.map(function (t) { return { role: t.role, content: t.content }; }),
      }, { signal: opts.signal });
    }).then(function (resp) {
      if (resp.stop_reason === 'refusal') throw { code: 'refused', message: 'Claude no quiso responder esta consulta. Probá reformularla.' };
      var text = resp.content.filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('');
      if (!text.trim()) throw { code: 'empty_completion', message: 'Respuesta vacía' };
      return { text: text, truncated: resp.stop_reason === 'max_tokens', modelApplied: resp.model };
    }).catch(function (e) { throw mapErr(e, opts.signal); });
  }
  function parseJSON(t) {
    try { return JSON.parse(t); } catch (e) {}
    var f = t.match(/```(?:json)?\s*([\s\S]*?)```/); if (f) { try { return JSON.parse(f[1]); } catch (e) {} }
    var a = Math.min.apply(null, ['{', '['].map(function (ch) { var i = t.indexOf(ch); return i < 0 ? Infinity : i; }));
    var b = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
    if (a !== Infinity && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch (e) {} }
    throw { code: 'invalid_json', message: 'La respuesta no es JSON', text: t };
  }
  /* Chat del coach: streaming, system en bloques cacheados, historial completo.
     o = { system: [texto estable, datos del atleta], messages: [{role, content}], effort, onText(delta, full), signal } */
  sample.stream = function (o) {
    if (!cfg().aiKey) return Promise.reject({ code: 'not_granted', message: 'Falta la clave de Anthropic. Cargala en Ajustes.' });
    return client().then(function (c) {
      var st = c.beta.messages.stream({
        model: cfg().model || MODEL_DEFAULT,
        max_tokens: 64000,
        output_config: { effort: o.effort || 'low' },
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        cache_control: { type: 'ephemeral' },
        system: o.system.map(function (t) { return { type: 'text', text: t, cache_control: { type: 'ephemeral' } }; }),
        messages: o.messages,
      }, { signal: o.signal });
      var full = '';
      st.on('text', function (d) { full += d; if (o.onText) o.onText(d, full); });
      return st.finalMessage();
    }).then(function (resp) {
      if (resp.stop_reason === 'refusal') throw { code: 'refused', message: 'Claude no quiso responder esta consulta. Probá reformularla.' };
      var text = resp.content.filter(function (b) { return b.type === 'text'; }).map(function (b) { return b.text; }).join('');
      if (!text.trim()) throw { code: 'empty_completion', message: 'Respuesta vacía' };
      return { text: text, usage: resp.usage };
    }).catch(function (e) { throw mapErr(e, o.signal); });
  };
  sample.json = function (input, opts) {
    var extra = '\n\nTu respuesta se va a leer automáticamente: respondé solo con el JSON pedido, sin texto antes ni después.';
    var inp = typeof input === 'string' ? input + extra : input.slice(0, -1).concat([{ role: 'user', content: input[input.length - 1].content + extra }]);
    return sample(inp, opts).then(function (r) { if (r.truncated) throw { code: 'invalid_json', message: 'Respuesta cortada', text: r.text }; return parseJSON(r.text); });
  };

  var downloads = {
    save: function (o) {
      var name = o.filename, type = /\.json$/.test(name) ? 'application/json' : /\.csv$/.test(name) ? 'text/csv' : 'text/plain';
      var file = typeof File === 'function' ? new File([o.data], name, { type: type }) : null;
      if (file && navigator.canShare && navigator.canShare({ files: [file] })) return navigator.share({ files: [file], title: name }).then(function () { return { status: 'saved' }; }, function (e) { if (e && e.name === 'AbortError') throw { code: 'declined' }; throw e; });
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([o.data], { type: type })); a.download = name; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
      return Promise.resolve({ status: 'saved' });
    },
  };

  window.claude = {
    use: function (name) {
      if (name === 'sample') return Promise.resolve(cfg().aiKey ? sample : null);
      if (name === 'downloads') return Promise.resolve(downloads);
      return Promise.resolve(null);
    },
  };
  window.forjaShell = {
    openSettings: showSettings,
    hasAI: function () { return !!cfg().aiKey; },
  };
})();
