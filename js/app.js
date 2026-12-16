/* FitLab app: screens, saving, graphs and reports. The maths lives in fit.js, models.js, stats.js and expr.js. */
(function () {
  'use strict';

  var F = window.FLFit, MD = window.FLModels, S = window.FLStats, X = window.FLExpr, P = window.FLPlot, TEMPLATES = window.FLTemplates, esc = P.esc;
  var STORE = 'fl-fits-v1', THEME = 'fl-theme';
  var main = document.getElementById('main');

  var STEPS = [['data', 'Data'], ['model', 'Model'], ['results', 'Results'], ['compare', 'Compare'], ['graph', 'Graph'], ['report', 'Report']];
  var MAX_POINTS = 2000, MAX_ANSWERS = 12;
  var LEVELS = [[0.6827, '68.27% (one standard uncertainty)'], [0.9, '90%'], [0.95, '95%'], [0.99, '99%']];
  var TRANSFORMS = {
    none: { name: 'As measured', f: function (v) { return v; }, d: function () { return 1; }, label: function (s) { return s; } },
    ln: { name: 'ln (natural log)', f: Math.log, d: function (v) { return 1 / v; }, label: function (s) { return 'ln ' + s; }, pos: true },
    log10: { name: 'log₁₀', f: Math.log10, d: function (v) { return 1 / (v * Math.LN10); }, label: function (s) { return 'log₁₀ ' + s; }, pos: true },
    inv: { name: '1 / value', f: function (v) { return 1 / v; }, d: function (v) { return -1 / (v * v); }, label: function (s) { return '1/' + s; }, nz: true },
    sq: { name: 'value²', f: function (v) { return v * v; }, d: function (v) { return 2 * v; }, label: function (s) { return s + '²'; } },
    sqrt: { name: '√value', f: Math.sqrt, d: function (v) { return 0.5 / Math.sqrt(v); }, label: function (s) { return '√' + s; }, pos0: true }
  };
  var TX_KEYS = Object.keys(TRANSFORMS);
  var PRESETS = {
    one: { name: 'Journal, one column', w: 321, h: 241, pt: 8 },
    two: { name: 'Journal, two columns', w: 661, h: 400, pt: 9 },
    slide: { name: 'Slide (16:9)', w: 960, h: 540, pt: 16 },
    square: { name: 'Square', w: 500, h: 500, pt: 11 },
    custom: { name: 'Your own size', w: 640, h: 420, pt: 10 }
  };
  var DEFAULT_COMPARE = ['line', 'quad', 'exp', 'power', 'sat', 'decay'];
  var KINDS = [['expr', 'Formula in the parameters'], ['y_at', 'Value of the curve at a given x'], ['x_at', 'x where the curve reaches a given value'],
    ['max', 'x of the highest point'], ['maxy', 'Highest value'], ['min', 'x of the lowest point'], ['miny', 'Lowest value'], ['area', 'Area under the curve']];

  // ---------- saving ----------
  var items = load();
  function load() {
    try {
      var a = JSON.parse(localStorage.getItem(STORE) || '[]');
      return Array.isArray(a) ? a.map(clean).filter(Boolean) : [];
    } catch (e) { return []; }
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(items)); }
    catch (e) { toast('This device would not save your work. Save a file to keep it.'); }
  }
  var saveTimer = null;
  function touch(d) {
    d.updated = new Date().toISOString();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 250);
  }
  function find(id) { for (var i = 0; i < items.length; i++) if (items[i].id === id) return items[i]; return null; }
  function uid() { return Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4); }
  function str(v, max) { return typeof v === 'string' ? v.slice(0, max) : ''; }
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }
  function symOk(s) { return typeof s === 'string' && /^[\p{L}_][\p{L}\p{N}_]*$/u.test(s) && s.length <= 20 && !X.FUNCS[s] && !X.CONSTS.hasOwnProperty(s); }
  function pick(v, list, def) { return list.indexOf(v) >= 0 ? v : def; }

  function cleanAnswer(a) {
    if (!a || typeof a !== 'object') return null;
    var kinds = KINDS.map(function (k) { return k[0]; });
    return { id: symOk(a.id) ? a.id : 'q' + uid().slice(0, 5), name: str(a.name, 120), unit: str(a.unit, 30), kind: pick(a.kind, kinds, 'y_at'),
      a: num(a.a), b: num(a.b), formula: str(a.formula, 300) };
  }
  function cleanVar(v, def) {
    v = v && typeof v === 'object' ? v : {};
    return { sym: symOk(v.sym) ? v.sym : def, name: str(v.name, 120), unit: str(v.unit, 30) };
  }
  // Rebuild a fit from saved or imported data, keeping only known fields.
  function clean(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.dataText !== 'string') return null;
    var g = raw.graph && typeof raw.graph === 'object' ? raw.graph : {}, s = raw.settings || {};
    var models = MD.MODELS.map(function (m) { return m.id; });
    var d = {
      id: str(raw.id, 40) || uid(), title: str(raw.title, 120) || 'Untitled fit', template: str(raw.template, 20),
      created: str(raw.created, 40) || new Date().toISOString(), updated: str(raw.updated, 40) || new Date().toISOString(),
      example: !!raw.example, note: str(raw.note, 1000),
      x: cleanVar(raw.x, 'x'), y: cleanVar(raw.y, 'y'),
      dataText: raw.dataText.slice(0, 200000), syConst: num(raw.syConst) > 0 ? raw.syConst : null, sxConst: num(raw.sxConst) > 0 ? raw.sxConst : null,
      tx: pick(raw.tx, TX_KEYS, 'none'), ty: pick(raw.ty, TX_KEYS, 'none'),
      model: pick(raw.model, models, 'line'), formula: str(raw.formula, 500),
      weighting: pick(raw.weighting, ['auto', 'none', 'given', 'relative'], 'auto'),
      level: LEVELS.some(function (l) { return l[0] === raw.level; }) ? raw.level : 0.95,
      answers: (Array.isArray(raw.answers) ? raw.answers : []).slice(0, MAX_ANSWERS).map(cleanAnswer).filter(Boolean),
      plain: str(raw.plain, 1200), plainKey: str(raw.plainKey, 700),
      compare: (Array.isArray(raw.compare) ? raw.compare : []).filter(function (m) { return models.indexOf(m) >= 0 && m !== 'custom'; }).slice(0, 12),
      xFromZero: !!raw.xFromZero, yFromZero: !!raw.yFromZero, extendTo: num(raw.extendTo),
      graph: {
        preset: pick(g.preset, Object.keys(PRESETS), 'one'), w: num(g.w) ? Math.max(200, Math.min(2400, g.w)) : 640, h: num(g.h) ? Math.max(160, Math.min(2400, g.h)) : 420,
        pt: num(g.pt) ? Math.max(5, Math.min(36, g.pt)) : null, font: pick(g.font, ['sans', 'serif', 'system'], 'sans'), title: str(g.title, 160),
        band: pick(g.band, ['conf', 'pred', 'both', 'none'], 'conf'), resid: g.resid !== false, legend: g.legend !== false, box: !!g.box,
        grid: g.grid !== false, mono: !!g.mono, marker: pick(g.marker, ['circle', 'square', 'triangle', 'diamond'], 'circle'), open: !!g.open,
        logx: !!g.logx, logy: !!g.logy, dpi: pick(g.dpi, [150, 300, 600], 300), errorBars: g.errorBars !== false
      },
      settings: { hideExample: !!s.hideExample }
    };
    if (d.y.sym === d.x.sym) d.y.sym = d.x.sym === 'y' ? 'Y' : 'y';
    var seen = {};
    d.answers = d.answers.filter(function (a) { if (seen[a.id]) return false; seen[a.id] = true; return true; });
    return d;
  }
  function plainKeyOf(o) { return JSON.stringify([o.model, o.model === 'custom' ? o.formula : '', o.tx || 'none', o.ty || 'none', o.x.sym]); }

  function fromTemplate(t) {
    var now = new Date().toISOString();
    var d = clean({
      id: uid(), title: t.id === 'custom' ? 'New fit' : t.title, template: t.id, created: now, updated: now, example: t.id !== 'custom',
      note: t.note || '', x: t.x, y: t.y, dataText: t.data, syConst: t.syConst || null, sxConst: t.sxConst || null,
      model: t.model, formula: t.formula || '', weighting: 'auto', level: 0.95,
      answers: t.answers, plain: t.plain || '', compare: t.compare, xFromZero: t.xFromZero, yFromZero: t.yFromZero, extendTo: t.extendTo,
      graph: {}, settings: {}
    });
    d.plainKey = d.plain ? plainKeyOf(d) : '';
    return d;
  }

  // ---------- small helpers ----------
  function go(h) { if (location.hash === h) route(); else location.hash = h; }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function parseNum(s) {
    s = String(s).trim().replace(/[,\s]/g, '').replace(/[−–]/g, '-');
    if (s === '') return null;
    var v = Number(s);
    return isFinite(v) ? v : NaN;
  }
  function niceNum(v) { return v == null || !isFinite(v) ? '' : String(Number(v.toPrecision(12))); }
  function slug(s) { return (s || 'fit').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'fit'; }
  function dateText(iso) {
    try { return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); }
    catch (e) { return ''; }
  }
  var toastTimer = null;
  function toast(msg) {
    var t = document.getElementById('toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 3200);
  }
  function downloadBlob(name, blob) {
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }
  function download(name, text, type) { downloadBlob(name, new Blob([text], { type: type })); }
  function isNarrow() { return window.innerWidth < 600; }
  function sym(s) { return X.varHtml(s); }
  function unitText(u) { return u ? ' ' + u : ''; }
  function sf(v, n) { return S.sigfig(v, n || 3); }
  function levelText(p) { return (Math.round(p * 10000) / 100) + '%'; }
  function plainLevel(p) { return Math.floor(p * 100 + 1e-9) + '%'; }
  function plainNum(v, dec) {
    if (!isFinite(v)) return '–';
    var s = v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    return /^-0(\.0*)?$/.test(s) ? s.slice(1) : s;
  }
  // An estimate shown to the place of the second significant digit of its uncertainty.
  function est(x, u) {
    if (!isFinite(x)) return '–';
    if (!(u > 0) || x === 0) return sf(x, 5);
    var digits = Math.floor(Math.log10(Math.abs(x))) - (Math.floor(Math.log10(u)) - 1) + 1;
    return sf(x, Math.max(1, Math.min(15, digits)));
  }
  // "61 ± 3" with both rounded together.
  function pm(v, U) {
    if (!isFinite(v)) return '–';
    if (!(U > 0)) return sf(v, 4);
    var r = S.roundResult(v, U, 2);
    if (!r.ok) return sf(v, 4) + ' ± ' + sf(U, 2);
    return r.pow10 ? '(' + r.yv / Math.pow(10, r.pow10) + ' ± ' + r.Uv / Math.pow(10, r.pow10) + ') ×10' + S.supNum(r.pow10) : plainNum(r.yv, Math.max(0, -r.place)) + ' ± ' + plainNum(r.Uv, Math.max(0, -r.place));
  }
  function decFor(v, U) {
    if (!(U > 0) || !isFinite(v)) return 2;
    var r = S.roundResult(v, U, 2);
    return r.ok && !r.pow10 ? Math.max(0, -r.place) : 3;
  }
  function timeText(h) {
    if (!isFinite(h)) return '–';
    var mins = Math.round(((h % 24) + 24) % 24 * 60), hh = Math.floor(mins / 60) % 24, mm = mins % 60;
    return ((hh + 11) % 12 + 1) + ':' + (mm < 10 ? '0' : '') + mm + (hh < 12 ? ' am' : ' pm');
  }
  function lowerFirst(s) { return /^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1); }
  function axisLabel(v, t) { var tr = TRANSFORMS[t || 'none']; var base = v.name ? v.name + ', ' + v.sym : v.sym; return (t && t !== 'none' ? tr.label('(' + base + ')') : base) + (v.unit && (!t || t === 'none') ? ' (' + v.unit + ')' : ''); }

  // ---------- reading the data ----------
  // Columns: x, y, then optional u(y) and u(x). A line starting with # is kept but left out of the fit.
  function parseData(d) {
    var lines = String(d.dataText || '').split(/\r?\n/), rows = [], bad = [], header = false;
    for (var i = 0; i < lines.length; i++) {
      var raw = lines[i].trim();
      if (!raw) continue;
      var off = raw.charAt(0) === '#';
      var body = off ? raw.slice(1).trim() : raw;
      var toks = body.replace(/[−–]/g, '-').split(/[\s,;\t]+/).filter(Boolean);
      var vals = toks.map(Number);
      if (toks.length < 2 || vals.slice(0, 2).some(function (v) { return !isFinite(v); })) {
        if (!rows.length && !header && !off && !bad.length) { header = true; continue; }
        if (off) continue;
        bad.push(i + 1); continue;
      }
      rows.push({ line: i, x: vals[0], y: vals[1], sy: isFinite(vals[2]) ? vals[2] : null, sx: isFinite(vals[3]) ? vals[3] : null, off: off });
      if (rows.length >= MAX_POINTS) break;
    }
    return { rows: rows, bad: bad };
  }

  // Data ready for fitting: transformed, with uncertainties, or an error.
  function fitData(d) {
    var pd = parseData(d), used = pd.rows.filter(function (r) { return !r.off; });
    if (pd.bad.length) return { ok: false, where: 'data', error: 'Line ' + pd.bad.slice(0, 5).join(', ') + (pd.bad.length > 5 ? ' and others' : '') + ' could not be read. Each line needs two numbers, x and y.' };
    if (used.length < 2) return { ok: false, where: 'data', error: 'Enter at least two points, one per line, as x and y.' };
    var gx = TRANSFORMS[d.tx], gy = TRANSFORMS[d.ty];
    function okFor(tr, v) { return !(tr.pos && !(v > 0)) && !(tr.pos0 && v < 0) && !(tr.nz && v === 0); }
    var badT = used.filter(function (r) { return !okFor(gx, r.x) || !okFor(gy, r.y); });
    if (badT.length) return { ok: false, where: 'model', error: 'The chosen straightening cannot be applied to ' + plural(badT.length, 'point', 'points') + ' (for example a log of zero or a negative number). Leave those points out or choose another.' };
    var anySy = used.some(function (r) { return r.sy != null; }), allSy = used.every(function (r) { return r.sy != null; });
    var anySx = used.some(function (r) { return r.sx != null; }), allSx = used.every(function (r) { return r.sx != null; });
    if (anySy && !allSy && !d.syConst) return { ok: false, where: 'data', error: 'Some points have an uncertainty u(y) and some do not. Give one for every point, or set one u(y) for all points.' };
    if (anySx && !allSx && !d.sxConst) return { ok: false, where: 'data', error: 'Some points have an uncertainty u(x) and some do not. Give one for every point, or set one u(x) for all points.' };
    var hasSy = anySy || !!d.syConst, hasSx = anySx || !!d.sxConst;
    var sy = hasSy ? used.map(function (r) { return r.sy != null ? r.sy : d.syConst; }) : null;
    var sx = hasSx ? used.map(function (r) { return r.sx != null ? r.sx : d.sxConst; }) : null;
    if ((sy && sy.some(function (v) { return !(v > 0); })) || (sx && sx.some(function (v) { return !(v >= 0); }))) return { ok: false, where: 'data', error: 'Every uncertainty must be above zero.' };
    if (sx && sx.every(function (v) { return v === 0; })) sx = null;
    var xs = used.map(function (r) { return gx.f(r.x); }), ys = used.map(function (r) { return gy.f(r.y); });
    var syT = sy ? used.map(function (r, i) { return Math.abs(gy.d(r.y)) * sy[i]; }) : null;
    var sxT = sx ? used.map(function (r, i) { return Math.abs(gx.d(r.x)) * sx[i]; }) : null;
    if (new Set(xs).size < 2) return { ok: false, where: 'data', error: 'The points need at least two different x values.' };
    return { ok: true, rows: pd.rows, used: used, data: { x: xs, y: ys, sy: syT, sx: sxT }, hasU: !!(syT || sxT) };
  }
  function weightMode(d, fd) { return !fd.hasU ? 'none' : d.weighting === 'auto' ? 'given' : d.weighting; }

  // ---------- fitting ----------
  function modelFor(d, id) {
    id = id || d.model;
    var m = MD.byId(id), formula = id === 'custom' ? d.formula : MD.formulaFor(m, d.x.sym);
    if (id === 'custom' && !formula.trim()) return { ok: false, where: 'model', error: 'Type your formula in ' + d.x.sym + ' on the Model step.' };
    if (id !== 'custom' && m.params.indexOf(d.x.sym) >= 0) return { ok: false, where: 'data', error: 'The x symbol ' + d.x.sym + ' is also a parameter of this model. Give x another symbol on the Data step.' };
    var mod = F.compileModel(formula, d.x.sym, id === 'custom' ? undefined : m.params);
    if (!mod.ok) return { ok: false, where: 'model', error: mod.error };
    return { ok: true, model: mod, meta: m };
  }
  function runFit(d, fd, id) {
    var mm = modelFor(d, id);
    if (!mm.ok) return mm;
    var data = fd.data, m = mm.meta, mod = mm.model, start = null, best = null;
    if (m.positiveX && data.x.some(function (v) { return !(v > 0); })) return { ok: false, where: 'model', error: m.name + ' needs every x above zero.' };
    var opts = { weighting: weightMode(d, fd), level: d.level };
    function tryStart(st) {
      if (!st || st.length !== mod.params.length || st.some(function (v) { return !isFinite(v); })) return;
      var o = Object.assign({}, opts, { start: st }), r = F.fit(mod, data, o);
      if (r.ok && (!best || r.chi2 < best.chi2 * (1 - 1e-9))) best = r;
    }
    if (!m.custom) { try { start = m.guess(data.x, data.y); } catch (e) { start = null; } tryStart(start); }
    if (m.custom || !best || best.msg !== 'converged') {
      var base = start && start.every(isFinite) ? start : mod.params.map(function () { return 1; });
      tryStart(F.multiStart(mod, data, base, m.custom ? 80 : 30, 20261216));
    }
    if (!best) return { ok: false, where: 'model', error: 'The fit did not succeed. Check the formula and the data, or try another model.' };
    return { ok: true, model: mod, meta: m, r: best };
  }

  var cache = { key: null, val: null };
  function analyse(d) {
    var key = JSON.stringify([d.dataText, d.syConst, d.sxConst, d.tx, d.ty, d.model, d.formula, d.weighting, d.level, d.x.sym, d.answers]);
    if (cache.key === key) return cache.val;
    var out = analyseNow(d);
    cache = { key: key, val: out };
    return out;
  }
  function analyseNow(d) {
    var fd = fitData(d);
    if (!fd.ok) return fd;
    var res = runFit(d, fd, d.model);
    if (!res.ok) return res;
    var xs = fd.data.x, lo = Math.min.apply(null, xs), hi = Math.max.apply(null, xs), span = hi - lo;
    var answers = d.answers.map(function (q) {
      var a = F.answer(res.model, res.r, q, [lo, hi]);
      a.q = q;
      if (a.ok) {
        var ax = q.kind === 'y_at' ? q.a : q.kind === 'x_at' ? a.v : null;
        a.beyond = ax != null && (ax < lo - span * 1e-9 || ax > hi + span * 1e-9);
        a.atX = ax;
        if ((q.kind === 'max' || q.kind === 'min' || q.kind === 'maxy' || q.kind === 'miny')) {
          var e = F.extremum(res.model, res.r.p, q.a != null ? q.a : lo, q.b != null ? q.b : hi, q.kind.indexOf('max') === 0);
          a.atX = e.x;
        }
      }
      return a;
    });
    return { ok: true, fd: fd, model: res.model, meta: res.meta, r: res.r, answers: answers, lo: lo, hi: hi, predVar: F.predictionVariance(res.r, fd.data) };
  }
  function answerVals(A) {
    var v = {};
    A.answers.forEach(function (a) { if (a.ok) { v[a.q.id] = a.v; v[a.q.id + '_lo'] = a.lo; v[a.q.id + '_hi'] = a.hi; } });
    return v;
  }
  function modelName(d, A) { return d.model === 'custom' ? 'Your formula' : A.meta.name; }
  function curveRange(d, A) {
    var lo = A.lo, hi = A.hi, span = hi - lo || 1, ext = [];
    A.answers.forEach(function (a) { if (a.ok && a.atX != null && isFinite(a.atX)) ext.push(a.atX); });
    if (d.extendTo != null && d.tx === 'none') ext.push(d.extendTo);
    ext.forEach(function (x) { if (x >= lo - span && x <= hi + 3 * span) { lo = Math.min(lo, x); hi = Math.max(hi, x); } });
    if (d.xFromZero && d.tx === 'none' && lo > 0 && lo < span * 0.6) lo = 0;
    return [lo, hi];
  }

  // ---------- verdicts ----------
  function fitVerdict(d, A) {
    var r = A.r, out = [];
    if (!r.identifiable) out.push({ cls: 'warn', t: 'Some parameters cannot be pinned down by these points: their uncertainties are huge or missing. Use a simpler model or add points where the curve changes.' });
    if (r.mode === 'given' && isFinite(r.pChi)) {
      if (r.pChi < 0.01) out.push({ cls: 'warn', t: 'The curve misses the points by more than their uncertainties allow (χ² probability ' + pctText(r.pChi) + '). The model may be wrong, or the uncertainties set too small.' });
      else if (r.pChi > 0.99) out.push({ cls: 'warn', t: 'The points lie closer to the curve than their uncertainties suggest (χ² probability ' + pctText(r.pChi) + '). The uncertainties may be set too large.' });
      else out.push({ cls: 'ok', t: 'The curve passes through the points within their uncertainties (χ²/ν = ' + sf(r.redchi, 3) + ', probability ' + pctText(r.pChi) + ').' });
    } else if (r.dof > 0) out.push({ cls: 'ok', t: 'The typical distance of a point from the curve is ' + sf(r.s, 2) + unitText(d.ty === 'none' ? d.y.unit : '') + ' (the residual standard deviation, from ' + r.dof + ' degrees of freedom).' });
    else out.push({ cls: 'warn', t: 'There are as many parameters as points, so the curve goes through every point and nothing is left to judge the fit or the uncertainties.' });
    if (r.runs) {
      if (r.runs.p < 0.05) out.push({ cls: 'warn', t: 'The points fall above and below the curve in long runs (' + r.runs.runs + ' runs where about ' + sf(r.runs.expected, 2) + ' are expected), a sign that the model misses a pattern. Look at the residual plot and try the Compare step.' });
      else out.push({ cls: 'ok', t: 'The residuals change sign about as often as random scatter would (runs test).' });
    }
    return out;
  }
  function pctText(p) { return p < 0.001 ? 'below 0.1%' : p > 0.999 ? 'above 99.9%' : (Math.round(p * 1000) / 10) + '%'; }

  // ---------- plain words ----------
  function fillPlain(text, A) {
    var vals = answerVals(A), ok = true;
    var names = Object.keys(vals);
    function evalEx(ex) {
      var pr = X.tryParse(ex);
      if (!pr.ok || pr.vars.some(function (v) { return names.indexOf(v) < 0; })) { ok = false; return NaN; }
      var v = X.compile(pr.tree, names)(names.map(function (k) { return vals[k]; }));
      if (!isFinite(v)) ok = false;
      return v;
    }
    var out = text.replace(/\{\?([^|}]{1,160})\|([^|}]{0,80})\|([^}]{0,80})\}/g, function (m, ex, a, b) { var v = evalEx(ex); return v > 0 ? a : b; })
      .replace(/\{=([^}|]{1,160})(?:\|(\d))?\}/g, function (m, ex, dp) { var v = evalEx(ex); return plainNum(v, dp ? Number(dp) : 0); })
      .replace(/\{([\p{L}_][\p{L}\p{N}_]*)(?:\.(lo|hi))?(?:\|(\d|time))?\}/gu, function (m, id, part, fmt) {
        var k = part ? id + '_' + part : id;
        if (!(k in vals)) { ok = false; return ''; }
        return fmt === 'time' ? timeText(vals[k]) : plainNum(vals[k], fmt ? Number(fmt) : 1);
      });
    return ok ? out : '';
  }
  function plainWords(d, A) {
    var out = [], usedTemplate = false;
    if (d.plain && d.plainKey === plainKeyOf(d)) {
      var line = fillPlain(d.plain, A);
      if (line) { out.push(line); usedTemplate = true; }
    }
    if (!usedTemplate) {
      A.answers.filter(function (a) { return a.ok; }).slice(0, 3).forEach(function (a) {
        var dec = decFor(a.v, a.U), u = unitText(a.q.unit), nm = a.q.name ? 'The ' + lowerFirst(a.q.name) : a.q.id;
        out.push(nm + ' is about ' + plainNum(a.v, dec) + u + (a.U > 0 ? ', very probably between ' + plainNum(a.lo, dec) + ' and ' + plainNum(a.hi, dec) + u : '') + '.');
      });
      if (!out.length) out.push((d.model === 'custom' ? 'Your formula' : 'The ' + lowerFirst(modelName(d, A))) + ' was fitted to ' + plural(A.r.n, 'point', 'points') + '.');
    }
    var r = A.r;
    if (!r.identifiable) out.push('Some parts of the curve are poorly fixed by these points, so treat the numbers with care.');
    else if (r.runs && r.runs.p < 0.05) out.push('The points stray from the curve in a pattern, so another curve may describe them better.');
    else if (r.mode === 'given' && r.pChi < 0.01) out.push('The curve misses some points by more than the reading errors explain, so check the model and the readings.');
    else out.push('The curve follows the readings well' + (r.mode === 'given' ? ', within their reading errors.' : '.'));
    var beyond = A.answers.filter(function (a) { return a.ok && (a.beyond || a.edge); });
    if (beyond.length) out.push(beyond.length === 1 ? 'One answer lies beyond the readings, so take it as an estimate.' : 'Some answers lie beyond the readings, so take them as estimates.');
    return out.join(' ').trim();
  }
  function plainBox(d, A) {
    var t = plainWords(d, A);
    return t ? '<div class="plain-words"><p class="eyebrow">In plain words</p><p>' + esc(t) + '</p></div>' : '';
  }

  // ---------- figures ----------
  function figSpec(d, A, opt) {
    opt = opt || {};
    var g = d.graph, fd = A ? A.fd : fitData(d);
    var spec = {
      width: opt.width || 640, height: opt.height || 420, fontSize: opt.fontSize || 13, font: g.font, title: opt.title || '',
      xlabel: axisLabel(d.x, d.tx), ylabel: axisLabel(d.y, d.ty), logx: g.logx && opt.publication, logy: g.logy && opt.publication,
      xFromZero: d.xFromZero && d.tx === 'none', yFromZero: d.yFromZero && d.ty === 'none', grid: opt.publication ? g.grid : true,
      mono: opt.publication && g.mono, marker: opt.publication ? g.marker : 'circle', openMarkers: opt.publication && g.open,
      errorBars: g.errorBars, legend: opt.legend !== false && (opt.publication ? g.legend : true), legendPos: 'auto', dataLabel: 'Readings',
      aria: (d.y.name || d.y.sym) + ' against ' + (d.x.name || d.x.sym)
    };
    if (!fd || !fd.ok) {
      var pd = parseData(d);
      spec.points = pd.rows.filter(function (r) { return !r.off; }).map(function (r) { return { x: r.x, y: r.y }; });
      return spec;
    }
    var data = fd.data;
    spec.points = data.x.map(function (x, i) { return { x: x, y: data.y[i], sy: data.sy ? data.sy[i] : 0, sx: data.sx ? data.sx[i] : 0 }; });
    var gx = TRANSFORMS[d.tx], gy = TRANSFORMS[d.ty];
    var off = fd.rows.filter(function (r) { return r.off; });
    off.forEach(function (r) { var x = gx.f(r.x), y = gy.f(r.y); if (isFinite(x) && isFinite(y)) spec.points.push({ x: x, y: y, out: true }); });
    if (!A) return spec;
    var rg = curveRange(d, A), xs = F.sweep(rg[0], rg[1], opt.publication ? 300 : 200, spec.logx && rg[0] > 0);
    spec.extraX = rg;
    var bd = F.bands(A.model, A.r, xs, A.predVar);
    var band = opt.band || (opt.publication ? g.band : 'conf'), lv = levelText(A.r.level);
    spec.bands = [];
    if ((band === 'pred' || band === 'both') && A.predVar != null) spec.bands.push({ kind: 'pred', label: lv + ' prediction band', pts: bd.map(function (q) { return { x: q.x, lo: q.plo, hi: q.phi }; }) });
    if ((band === 'conf' || band === 'both') && A.r.C) spec.bands.push({ kind: 'conf', label: lv + ' confidence band', pts: bd.map(function (q) { return { x: q.x, lo: q.clo, hi: q.chi }; }) });
    spec.curves = [{ main: true, label: 'Fit: ' + lowerFirst(modelName(d, A)), pts: bd.map(function (q) { return { x: q.x, y: q.y }; }) }];
    if (opt.publication ? g.resid : opt.resid !== false) {
      spec.residuals = { label: 'Residual', pts: data.x.map(function (x, i) { return { x: x, r: A.r.resid[i], s: data.sy && A.r.mode !== 'none' ? Math.sqrt(1 / A.r.w[i]) : 0 }; }) };
    }
    if (opt.publication && g.box) {
      spec.box = A.model.params.map(function (p, i) { return p.replace(/_(\w+)/, '$1') + ' = ' + pm(A.r.p[i], A.r.u[i]); });
      spec.box.push(A.r.mode === 'given' ? 'χ²/ν = ' + sf(A.r.redchi, 3) : 'R² = ' + (isFinite(A.r.R2) ? A.r.R2.toFixed(4) : '–'));
    }
    return spec;
  }
  function screenSize() {
    var w = Math.max(300, Math.min(760, (main.clientWidth || 360) - (isNarrow() ? 34 : 60)));
    return { width: Math.round(w), height: Math.round(w * (isNarrow() ? 0.9 : 0.66)), fontSize: isNarrow() ? 12 : 13 };
  }
  function screenFigure(d, A, extra) {
    var sz = screenSize(), spec = figSpec(d, A, Object.assign({}, sz, extra || {}));
    return '<div class="paper">' + P.figure(spec).svg + '</div>';
  }
  function pubSize(d) {
    var g = d.graph, p = PRESETS[g.preset];
    var w = g.preset === 'custom' ? g.w : p.w, h = g.preset === 'custom' ? g.h : p.h, pt = g.pt || p.pt;
    return { width: w, height: h, fontSize: Math.round(pt * 96 / 72 * 10) / 10, pt: pt };
  }
  function pubFigure(d, A) {
    var sz = pubSize(d);
    return P.figure(figSpec(d, A, { width: sz.width, height: sz.height, fontSize: sz.fontSize, publication: true, title: d.graph.title }));
  }

  // ---------- screens ----------
  function route() {
    var parts = location.hash.replace(/^#\/?/, '').split('/');
    window.scrollTo(0, 0);
    if (parts[0] === 'f' && parts[1]) {
      var d = find(parts[1]);
      if (!d) { go('#/'); return; }
      var step = STEPS.some(function (s) { return s[0] === parts[2]; }) ? parts[2] : 'data';
      renderItem(d, step);
    } else if (parts[0] === 'about') renderAbout();
    else renderHome();
  }

  function renderHome() {
    current.d = null;
    document.title = 'FitLab';
    var list = items.slice().sort(function (a, b) { return a.updated < b.updated ? 1 : -1; });
    var html = [];
    html.push('<section class="hero"><h1>Fit a curve to your readings and know how far to trust it.</h1>' +
      '<p>Enter your readings. FitLab fits a straight line, a ready-made curve or your own formula, gives every parameter with its uncertainty, checks the fit, compares models and works out the answers you need, such as the best speed or the time a tank runs dry. Graphs come out ready for a paper or a slide.</p>' +
      '<div class="hero-actions"><button type="button" class="primary" data-act="new" data-t="custom">New fit</button>' +
      '<button type="button" class="secondary" data-act="import">Open a fit file</button></div></section>');
    html.push('<section class="install-banner" id="install-banner" hidden><div><strong>Install FitLab</strong>' +
      '<p>Add it to your home screen. It works without internet, in the lab or the field too.</p></div>' +
      '<button type="button" class="primary" id="install-main">Install app</button></section>');
    if (list.length) {
      html.push('<h2 class="section-title">Your fits</h2><ul class="decision-list">');
      list.forEach(function (d) {
        var A = analyse(d), line;
        if (A.ok) {
          var a0 = A.answers.filter(function (a) { return a.ok; })[0];
          line = a0 ? esc(a0.q.name || a0.q.id) + ': ' + esc(pm(a0.v, a0.U)) + esc(unitText(a0.q.unit)) : esc(modelName(d, A)) + ' · ' + (A.r.mode === 'given' ? 'χ²/ν = ' + esc(sf(A.r.redchi, 3)) : 'R² = ' + esc(isFinite(A.r.R2) ? A.r.R2.toFixed(3) : '–'));
        } else line = '<span class="muted">' + esc(A.error || 'Not finished') + '</span>';
        html.push('<li class="decision-card"><a href="#/f/' + esc(d.id) + '/' + (A.ok ? 'results' : 'data') + '">' +
          '<strong>' + esc(d.title) + '</strong>' +
          '<span class="muted small">' + plural(A.ok ? A.r.n : parseData(d).rows.length, 'point', 'points') + ' · ' + esc(dateText(d.updated)) + '</span>' +
          '<span class="small res-line">' + line + '</span></a>' +
          '<button type="button" class="icon-btn" data-act="delete" data-id="' + esc(d.id) + '" aria-label="Delete ' + esc(d.title) + '" title="Delete">✕</button></li>');
      });
      html.push('</ul>');
    }
    html.push('<h2 class="section-title">Start from an everyday example</h2><ul class="template-grid">');
    TEMPLATES.forEach(function (t) {
      html.push('<li><button type="button" class="template" data-act="new" data-t="' + t.id + '">' +
        '<span class="t-mark" aria-hidden="true">' + esc(t.mark) + '</span><strong>' + esc(t.title) + '</strong>' +
        '<span class="muted small">' + esc(t.blurb) + '</span></button></li>');
    });
    html.push('</ul>');
    html.push('<p class="footnote">Your fits are saved on this device only. Nothing is sent anywhere. <a href="#/about">How FitLab works</a></p>');
    main.innerHTML = html.join('');
    refreshInstall();
  }

  function renderAbout() {
    current.d = null;
    document.title = 'How it works · FitLab';
    var models = MD.MODELS.filter(function (m) { return !m.custom; }).map(function (m) {
      return '<tr><td>' + esc(m.name) + '</td><td class="formula-cell">y = ' + X.toHtml(X.parse(m.formula)) + '</td><td class="small">' + esc(m.help) + '</td></tr>';
    }).join('');
    main.innerHTML = '<article class="prose">' +
      '<p><a href="#/" class="back">← All fits</a></p>' +
      '<h1>How FitLab works</h1>' +
      '<p>FitLab finds the values of a model’s parameters that bring the curve closest to the readings, by weighted least squares, and then says how well they are known and how well the model fits.</p>' +
      '<h2>Data</h2><p>Each line holds x and y, and can add the standard uncertainty of y and of x. A line that starts with # stays in the table and on the graph but is left out of the fit, so a doubtful point can be tried both ways. A first line of column names is skipped.</p>' +
      '<h2>Ready-made models</h2><div class="table-wrap"><table class="mini"><thead><tr><th>Model</th><th>Formula</th><th>Use</th></tr></thead><tbody>' + models + '</tbody></table></div>' +
      '<p>Your own formula can use + − * / ^, brackets, pi and the functions sqrt, exp, ln, log, abs, sin, cos, tan and their inverses, sinh, cosh, tanh and sind, cosd, tand. Every name other than x becomes a parameter, up to 12. Derivatives are worked out symbolically from the formula.</p>' +
      '<h2>The fit</h2><p>FitLab minimises χ² = Σ wᵢ (yᵢ − f(xᵢ))² by the Levenberg–Marquardt method with Marquardt’s scaling, solving each step by QR factorisation for accuracy. Starting values for the ready-made models come from a grid search combined with straight least squares; for your own formula, from many short trial fits from scattered starting points (multi-start), keeping the best.</p>' +
      '<p>Weights: with no uncertainties every point counts the same (wᵢ = 1). With uncertainties u(yᵢ), wᵢ = 1/u²(yᵢ). Uncertainties in x are included by the effective variance method, u²ᵢ = u²(yᵢ) + (f′(xᵢ) u(xᵢ))², repeated until the fit settles.</p>' +
      '<h2>Parameter uncertainties</h2><p>The covariance matrix is C = (JᵀWJ)⁻¹, with J the matrix of derivatives at the best fit. When the uncertainties you gave are taken as exact, C is used as it is and intervals use the normal distribution. When they are not given, or are taken as relative, C is scaled by χ²/ν (ν = n − p) and intervals use the t-distribution with ν degrees of freedom. The correlation matrix shows which parameters trade off against each other.</p>' +
      '<h2>Goodness of fit</h2><p>χ², reduced χ² (χ²/ν) and, with exact uncertainties, the probability of a χ² at least this large; R² and adjusted R² (weighted when the fit is weighted); the residual standard deviation; and the Wald–Wolfowitz runs test on the signs of the residuals, which picks up a curve that runs above the points over one stretch and below over another.</p>' +
      '<h2>Bands and answers</h2><p>The confidence band shows where the true curve lies: f(x) ± k √(gᵀCg), with g the derivatives of the curve with respect to the parameters. The prediction band shows where a new reading would fall, adding the scatter of single points (when it is the same for every point). Answers, such as the value at a given x, the x where the curve reaches a value, the highest point or the area under the curve, carry an uncertainty propagated from C by the same rule.</p>' +
      '<h2>Comparing models</h2><p>Models are ranked by the corrected Akaike information criterion AICc, with Akaike weights showing how strongly the data favour each, and the Bayesian information criterion BIC alongside. With exact uncertainties AIC = χ² + 2p; otherwise AIC = n ln(χ²/n) + 2(p + 1), counting the scatter as a parameter. A difference below about 2 means the data cannot tell the two models apart.</p>' +
      '<h2>Straightening the data</h2><p>The Model step can fit to ln y, log y, 1/y, y², √y or the same of x. Uncertainties are carried through the change, so a straight-line fit to ln y is properly weighted. Fitting the curve itself is usually better; straightening is there to look at the data and to match older methods.</p>' +
      '<h2>Checked against NIST</h2><p>FitLab’s fitting was tested on the 26 nonlinear regression problems of the NIST Statistical Reference Datasets (all but Nelson). From NIST’s second starting values, every problem reaches the certified parameter values to at least 6 significant digits and the certified residual sum of squares. From the first, harder, starting values, 22 converge directly and the other four (MGH10, MGH17, BoxBOD and Eckerle4) reach the certified result with FitLab’s multi-start search, which is used automatically for your own formulas. The certified standard errors agree as well, except for Lanczos1, whose residuals are at the limit of computer precision.</p>' +
      '<p class="muted">A good fit shows that a model describes the readings, not that it is the true law behind them. Answers beyond the range of the readings rest on the model holding there too.</p>' +
      '</article>';
  }

  function itemHeader(d, step) {
    var tabs = STEPS.map(function (s, i) {
      return '<a href="#/f/' + esc(d.id) + '/' + s[0] + '" class="tab' + (s[0] === step ? ' active' : '') + '"' +
        (s[0] === step ? ' aria-current="page"' : '') + '><span class="n">' + (i + 1) + '</span>' + s[1] + '</a>';
    }).join('');
    return '<div class="dhead"><a href="#/" class="back">← All fits</a>' +
      '<div class="title-row"><input class="title-input" data-f="title" value="' + esc(d.title) + '" aria-label="Fit name" maxlength="120">' +
      '<details class="menu"><summary aria-label="More actions">⋯</summary><div class="menu-list">' +
      '<button type="button" data-act="export">Save as a file</button>' +
      '<button type="button" data-act="csv">Download data and fit (CSV)</button>' +
      '<button type="button" data-act="duplicate">Make a copy</button>' +
      '<button type="button" data-act="delete" data-id="' + esc(d.id) + '">Delete</button></div></details></div>' +
      '<nav class="tabs" aria-label="Steps">' + tabs + '</nav></div>' +
      (d.example && !d.settings.hideExample ? '<div class="example-banner" role="note"><p>The readings here are examples. Replace them with your own.</p>' +
        '<div><button type="button" class="link-btn" data-act="hide-example">Hide this</button></div></div>' : '');
  }
  function stepNav(d, step) {
    var i = STEPS.findIndex(function (s) { return s[0] === step; });
    var prev = STEPS[i - 1], next = STEPS[i + 1];
    return '<div class="step-nav">' +
      (prev ? '<a class="secondary btn" href="#/f/' + esc(d.id) + '/' + prev[0] + '">← ' + prev[1] + '</a>' : '<span></span>') +
      (next ? '<a class="primary btn" href="#/f/' + esc(d.id) + '/' + next[0] + '">' + next[1] + ' →</a>' : '<span></span>') + '</div>';
  }

  var current = { d: null, step: null };
  function renderItem(d, step) {
    current.d = d; current.step = step;
    document.title = d.title + ' · FitLab';
    main.innerHTML = itemHeader(d, step) + '<div id="step" class="step"></div>' + stepNav(d, step);
    renderStep();
    var act = main.querySelector('.tab.active');
    if (act && act.scrollIntoView) act.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  function renderStep() {
    var el = document.getElementById('step');
    if (!el) return;
    var fn = { data: stepData, model: stepModel, results: stepResults, compare: stepCompare, graph: stepGraph, report: stepReport }[current.step];
    el.innerHTML = fn(current.d);
  }
  function needFit(d, A) {
    var where = A.where || 'data';
    return '<div class="card notice"><p><strong>The fit cannot be worked out yet.</strong></p><p>' + esc(A.error) + '</p>' +
      '<a class="secondary btn" href="#/f/' + esc(d.id) + '/' + where + '">Go to ' + (where === 'model' ? 'Model' : 'Data') + '</a></div>';
  }
  function tiles(list) {
    return '<div class="tiles">' + list.map(function (x) {
      return '<div class="tile' + (x.cls ? ' ' + x.cls : '') + '"><span class="tl">' + x.label + '</span><span class="tv">' + x.value + '</span>' + (x.sub ? '<span class="ts">' + x.sub + '</span>' : '') + '</div>';
    }).join('') + '</div>';
  }

  // ---------- Data ----------
  function varFields(d, which, title) {
    var v = d[which];
    return '<fieldset class="var-set"><legend>' + title + '</legend><div class="form-grid three">' +
      '<label class="field">Name<input data-f="var" data-k="name" data-v="' + which + '" value="' + esc(v.name) + '" maxlength="120" placeholder="' + (which === 'x' ? 'e.g. Time' : 'e.g. Temperature') + '"></label>' +
      '<label class="field">Symbol<input data-f="var" data-k="sym" data-v="' + which + '" value="' + esc(v.sym) + '" maxlength="20" autocapitalize="off" spellcheck="false"></label>' +
      '<label class="field">Unit<input data-f="var" data-k="unit" data-v="' + which + '" value="' + esc(v.unit) + '" maxlength="30" placeholder="e.g. s"></label></div></fieldset>';
  }
  function dataPreview(d) {
    var pd = parseData(d), fd = fitData(d), msg = '';
    if (pd.bad.length || !fd.ok) msg = '<p class="bad-text" role="alert">' + esc(fd.ok ? 'Line ' + pd.bad.join(', ') + ' could not be read.' : fd.error) + '</p>';
    var used = pd.rows.filter(function (r) { return !r.off; }).length;
    var rows = pd.rows.slice(0, 60).map(function (r, i) {
      return '<tr class="' + (r.off ? 'off' : '') + '"><td><input type="checkbox" data-act="toggle-point" data-line="' + r.line + '"' + (r.off ? '' : ' checked') + ' aria-label="Use point ' + (i + 1) + '"></td>' +
        '<td class="num">' + esc(niceNum(r.x)) + '</td><td class="num">' + esc(niceNum(r.y)) + '</td><td class="num">' + esc(r.sy != null ? niceNum(r.sy) : d.syConst ? niceNum(d.syConst) : '–') + '</td><td class="num">' + esc(r.sx != null ? niceNum(r.sx) : d.sxConst ? niceNum(d.sxConst) : '–') + '</td></tr>';
    }).join('');
    var fig = pd.rows.length ? '<div class="paper small-fig">' + P.figure(figSpec(d, null, { width: Math.min(screenSize().width, 560), height: Math.round(Math.min(screenSize().width, 560) * 0.62), fontSize: 12, legend: false })).svg + '</div>' : '';
    return msg + '<p class="small muted">' + plural(pd.rows.length, 'point', 'points') + ', ' + used + ' used in the fit.</p>' + fig +
      (pd.rows.length ? '<details class="card-lite"><summary>Points table' + (pd.rows.length > 60 ? ' (first 60)' : '') + '</summary><div class="table-wrap"><table class="mini"><thead><tr><th>Use</th><th class="num">' + sym(d.x.sym) + '</th><th class="num">' + sym(d.y.sym) + '</th><th class="num">u(' + sym(d.y.sym) + ')</th><th class="num">u(' + sym(d.x.sym) + ')</th></tr></thead><tbody>' + rows + '</tbody></table></div></details>' : '');
  }
  function stepData(d) {
    return (d.note ? '<p class="callout note-line">' + esc(d.note) + '</p>' : '') +
      '<section class="card"><h2>What was measured</h2>' + varFields(d, 'x', 'Across (x)') + varFields(d, 'y', 'Up (y)') + '</section>' +
      '<section class="card"><h2>Readings</h2>' +
      '<p class="help-line">One point per line: x and y, then if you have them the uncertainty of y and of x. Spaces, commas or tabs between numbers. Start a line with # to leave that point out of the fit.</p>' +
      '<label class="field"><span class="sr-only">Readings</span><textarea data-f="dataText" rows="10" spellcheck="false" autocapitalize="off" class="data-box" placeholder="0 1.2&#10;1 2.9&#10;2 5.1">' + esc(d.dataText) + '</textarea></label>' +
      '<div class="btn-row"><button type="button" class="secondary" data-act="import-csv">Load a CSV file</button><button type="button" class="secondary" data-act="paste-help">Copying from a spreadsheet</button></div>' +
      '<div class="form-grid"><label class="field">Uncertainty of every y, u(' + sym(d.y.sym) + ')<input data-f="syConst" inputmode="decimal" value="' + esc(niceNum(d.syConst)) + '" placeholder="leave blank if not known"></label>' +
      '<label class="field">Uncertainty of every x, u(' + sym(d.x.sym) + ')<input data-f="sxConst" inputmode="decimal" value="' + esc(niceNum(d.sxConst)) + '" placeholder="leave blank if not known"></label></div>' +
      '<p class="small muted">An uncertainty given on a line is used for that point instead. Without uncertainties, the scatter of the points sets them.</p>' +
      '<div id="data-preview">' + dataPreview(d) + '</div></section>';
  }

  // ---------- Model ----------
  function modelFormulaHtml(d) {
    var mm = modelFor(d);
    if (!mm.ok) return '<span class="muted">' + esc(mm.error) + '</span>';
    return sym(d.ty === 'none' ? d.y.sym : TRANSFORMS[d.ty].label(d.y.sym)) + ' = ' + X.toHtml(mm.model.tree);
  }
  function paramListHtml(d) {
    var mm = modelFor(d);
    if (!mm.ok) return '';
    return '<p class="small">Parameters to fit: ' + mm.model.params.map(function (p) { return '<span class="symbox">' + sym(p) + '</span>'; }).join(' ') + '</p>';
  }
  function stepModel(d) {
    var fd = fitData(d), hasU = fd.ok && fd.hasU, wm = d.weighting;
    var opts = MD.MODELS.map(function (m) { return '<option value="' + m.id + '"' + (m.id === d.model ? ' selected' : '') + '>' + esc(m.name) + '</option>'; }).join('');
    var meta = MD.byId(d.model);
    var weightSeg = hasU ? '<div class="seg" role="group" aria-label="How to use the uncertainties">' + [['auto', 'As given'], ['relative', 'Scale to the scatter'], ['none', 'Ignore them']].map(function (o) {
      var on = wm === o[0] || (o[0] === 'auto' && wm === 'given');
      return '<button type="button" data-act="weighting" data-w="' + o[0] + '" aria-pressed="' + on + '">' + o[1] + '</button>';
    }).join('') + '</div><p class="small muted">' + ({ auto: 'Each point is weighted by 1/u², and the uncertainties are taken as right, so χ² tests the fit.', given: 'Each point is weighted by 1/u², and the uncertainties are taken as right, so χ² tests the fit.', relative: 'Each point is weighted by 1/u², but the overall size of the uncertainties is set by the scatter. Use this when you know which points are better but not by how much exactly.', none: 'Every point counts the same, and the scatter sets the uncertainties.' }[wm]) + '</p>'
      : '<p class="small muted">No uncertainties were given, so every point counts the same and the scatter of the points sets the parameter uncertainties. Add uncertainties on the Data step to weight the fit.</p>';
    var txSel = function (which) {
      var cur = which === 'x' ? d.tx : d.ty;
      return '<select data-f="' + (which === 'x' ? 'tx' : 'ty') + '">' + TX_KEYS.map(function (k) { return '<option value="' + k + '"' + (k === cur ? ' selected' : '') + '>' + esc(TRANSFORMS[k].name) + '</option>'; }).join('') + '</select>';
    };
    return '<section class="card"><h2>Model</h2>' +
      '<label class="field">Curve to fit<select data-f="model">' + opts + '</select></label>' +
      '<p class="small muted">' + esc(meta.help) + '</p>' +
      (d.model === 'custom' ? '<label class="field">Your formula in ' + sym(d.x.sym) + '<input data-f="formula" class="formula-input" value="' + esc(d.formula) + '" maxlength="500" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="e.g. A*exp(-k*' + esc(d.x.sym) + ') + C"></label>' : '') +
      '<p class="formula-view" id="m-view">' + modelFormulaHtml(d) + '</p><div id="m-params">' + paramListHtml(d) + '</div>' +
      '</section>' +
      '<section class="card"><h2>Weighting</h2>' + weightSeg +
      '<label class="field">Confidence level for intervals and bands<select data-f="level">' + LEVELS.map(function (l) { return '<option value="' + l[0] + '"' + (d.level === l[0] ? ' selected' : '') + '>' + esc(l[1]) + '</option>'; }).join('') + '</select></label></section>' +
      '<details class="card help"><summary>Straighten the data first (optional)</summary>' +
      '<p>Some curves become straight lines when one or both axes are changed. FitLab carries the uncertainties through the change.</p>' +
      '<ul class="plain small"><li>Exponential y = A e<sup>kx</sup>: ln y against x</li><li>Power law y = A x<sup>n</sup>: ln y against ln x</li><li>Saturation y = Mx/(K + x): 1/y against 1/x (Lineweaver–Burk)</li><li>Draining tank h = h₀(1 − t/t<sub>e</sub>)²: √h against t</li></ul>' +
      '<div class="form-grid"><label class="field">x is fitted as' + txSel('x') + '</label><label class="field">y is fitted as' + txSel('y') + '</label></div>' +
      '<p class="small muted">With a change chosen, the model, answers and graph all work on the changed values. Choose a straight line to fit them.</p></details>';
  }

  // ---------- Results ----------
  function answerRow(d, A, a, forFile) {
    var q = a.q, u = q.unit ? esc(q.unit) : '';
    if (!a.ok) return '<tr><td>' + esc(q.name || q.id) + '</td><td colspan="2" class="muted small">' + esc(a.error) + '</td></tr>';
    var note = a.edge ? 'At the edge of the readings: the true ' + (q.kind.indexOf('max') === 0 ? 'peak' : 'lowest point') + ' may lie beyond.' : a.beyond ? 'Beyond the readings: an estimate that relies on the model.' : '';
    var dec = decFor(a.v, a.U);
    return '<tr><td>' + esc(q.name || q.id) + (note ? '<span class="small warn-text">' + esc(note) + '</span>' : '') + '</td>' +
      '<td class="num"><b>' + esc(pm(a.v, a.U)) + '</b>' + (u ? ' ' + u : '') + '</td>' +
      '<td class="num">' + (a.U > 0 ? esc(plainNum(a.lo, dec)) + ' to ' + esc(plainNum(a.hi, dec)) : '–') + '</td></tr>';
  }
  function answersTable(d, A, forFile) {
    if (!A.answers.length) return '';
    return '<div class="table-wrap"><table class="mini answers"><thead><tr><th>Answer</th><th class="num">Value ± U</th><th class="num">' + levelText(A.r.level) + ' range</th></tr></thead><tbody>' +
      A.answers.map(function (a) { return answerRow(d, A, a, forFile); }).join('') + '</tbody></table></div>' +
      '<p class="small muted">U is the expanded uncertainty at ' + levelText(A.r.level) + ' (coverage factor k = ' + (isFinite(A.r.kf) ? A.r.kf.toFixed(2) : '–') + (isFinite(A.r.nuT) ? ', t-distribution with ' + A.r.nuT + ' degrees of freedom' : ', normal distribution') + ').</p>';
  }
  function answerEditor(d, A) {
    var rows = d.answers.map(function (q, i) {
      var needA = ['y_at', 'x_at', 'max', 'maxy', 'min', 'miny', 'area'].indexOf(q.kind) >= 0, needB = ['max', 'maxy', 'min', 'miny', 'area'].indexOf(q.kind) >= 0;
      var aLabel = q.kind === 'y_at' ? 'At ' + d.x.sym + ' =' : q.kind === 'x_at' ? 'Where ' + d.y.sym + ' =' : 'From ' + d.x.sym + ' =';
      return '<li class="ans-edit" data-i="' + i + '"><div class="form-grid">' +
        '<label class="field">Name<input data-f="ans" data-i="' + i + '" data-k="name" value="' + esc(q.name) + '" maxlength="120"></label>' +
        '<label class="field">Kind<select data-f="ans" data-i="' + i + '" data-k="kind">' + KINDS.map(function (k) { return '<option value="' + k[0] + '"' + (k[0] === q.kind ? ' selected' : '') + '>' + esc(k[1]) + '</option>'; }).join('') + '</select></label>' +
        (q.kind === 'expr' ? '<label class="field">Formula<input data-f="ans" data-i="' + i + '" data-k="formula" value="' + esc(q.formula) + '" maxlength="300" autocapitalize="off" spellcheck="false" placeholder="e.g. ' + esc(A && A.ok ? A.model.params.join(' / ') : 'a/b') + '"></label>' : '') +
        (needA ? '<label class="field">' + esc(aLabel) + '<input data-f="ans" data-i="' + i + '" data-k="a" inputmode="decimal" value="' + esc(niceNum(q.a)) + '"' + (needB ? ' placeholder="first reading"' : '') + '></label>' : '') +
        (needB ? '<label class="field">To ' + esc(d.x.sym) + ' =<input data-f="ans" data-i="' + i + '" data-k="b" inputmode="decimal" value="' + esc(niceNum(q.b)) + '" placeholder="last reading"></label>' : '') +
        '<label class="field">Unit<input data-f="ans" data-i="' + i + '" data-k="unit" value="' + esc(q.unit) + '" maxlength="30"></label>' +
        '</div><button type="button" class="link-btn danger" data-act="ans-del" data-i="' + i + '">Remove</button></li>';
    }).join('');
    return '<details class="card-lite ans-details"' + (d.answers.length && !ansOpen[d.id] ? '' : ' open') + '><summary>Add or change answers</summary><ul class="plain ans-list">' + rows + '</ul>' +
      (d.answers.length < MAX_ANSWERS ? '<button type="button" class="secondary" data-act="ans-add">Add an answer</button>' : '') +
      '<p class="small muted">An answer is worked out from the fitted curve with its uncertainty. In a formula, use the parameter names' + (A && A.ok ? ' (' + esc(A.model.params.join(', ')) + ')' : '') + '. Leave “From” and “To” blank to search the range of the readings.</p></details>';
  }
  function paramTable(d, A) {
    var r = A.r;
    return '<div class="table-wrap"><table class="mini"><thead><tr><th>Parameter</th><th class="num">Value</th><th class="num">Standard uncertainty</th><th class="num">' + levelText(r.level) + ' interval</th><th class="num">Relative</th></tr></thead><tbody>' +
      A.model.params.map(function (p, i) {
        var v = r.p[i], u = r.u[i], U = u * r.kf;
        return '<tr><td>' + sym(p) + '</td><td class="num">' + esc(est(v, u)) + '</td><td class="num">' + esc(isFinite(u) ? sf(u, 2) : '–') + '</td><td class="num">' + (isFinite(U) ? esc(sf(v - U, 4)) + ' to ' + esc(sf(v + U, 4)) : '–') + '</td><td class="num">' + (isFinite(u) && v !== 0 ? esc(sf(Math.abs(u / v) * 100, 2)) + '%' : '–') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  function corrTable(A) {
    var r = A.r, ps = A.model.params;
    if (!r.corr || ps.length < 2) return '';
    return '<div class="table-wrap"><table class="mini corr"><thead><tr><th></th>' + ps.map(function (p) { return '<th class="num">' + sym(p) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      r.corr.map(function (row, a) {
        return '<tr><th>' + sym(ps[a]) + '</th>' + row.map(function (v, b) {
          var strong = a !== b && Math.abs(v) > 0.95;
          return '<td class="num' + (strong ? ' strong' : '') + '">' + (b > a ? '' : esc((Math.round(v * 1000) / 1000).toFixed(3))) + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      (r.corr.some(function (row, a) { return row.some(function (v, b) { return a !== b && Math.abs(v) > 0.95; }); }) ? '<p class="small">Values beyond ±0.95 mean two parameters trade off strongly: the data fix a combination of them better than each one.</p>' : '');
  }
  function goodnessTiles(d, A) {
    var r = A.r;
    return tiles([
      { label: 'Points used', value: String(r.n), sub: plural(r.k, 'parameter', 'parameters') + ', ν = ' + r.dof },
      r.mode === 'given' ? { label: 'χ²/ν', value: esc(isFinite(r.redchi) ? sf(r.redchi, 3) : '–'), sub: 'χ² = ' + esc(sf(r.chi2, 4)) + (isFinite(r.pChi) ? ', P = ' + esc(pctText(r.pChi)) : '') }
        : { label: 'Residual s.d.', value: esc(isFinite(r.s) ? sf(r.s, 3) : '–'), sub: esc(d.ty === 'none' ? d.y.unit || '' : '') },
      { label: r.weighted ? 'Weighted R²' : 'R²', value: esc(isFinite(r.R2) ? r.R2.toFixed(4) : '–'), sub: 'adjusted ' + esc(isFinite(r.R2adj) ? r.R2adj.toFixed(4) : '–') },
      { label: 'Runs test', value: r.runs ? esc(String(r.runs.runs)) : '–', sub: r.runs ? 'expected ' + esc(sf(r.runs.expected, 2)) + ', P = ' + esc(pctText(r.runs.p)) : 'needs 10 points' }
    ]);
  }
  function goodnessTable(d, A) {
    var r = A.r, rows = [
      ['Method', 'Levenberg–Marquardt, ' + ({ none: 'unweighted', given: 'weighted by the given uncertainties (taken as exact)', relative: 'weighted, scaled to the scatter' }[r.mode]) + (A.fd.data.sx ? ', x uncertainties by effective variance' : '')],
      ['χ²', sf(r.chi2, 5)], ['Degrees of freedom ν', String(r.dof)], ['χ²/ν', isFinite(r.redchi) ? sf(r.redchi, 4) : '–']
    ];
    if (r.mode === 'given') rows.push(['Probability of a larger χ²', isFinite(r.pChi) ? pctText(r.pChi) : '–']);
    rows.push(['Residual standard deviation', isFinite(r.s) ? sf(r.s, 4) + unitText(d.ty === 'none' ? d.y.unit : '') : '–']);
    rows.push([r.weighted ? 'Weighted R² (adjusted)' : 'R² (adjusted)', (isFinite(r.R2) ? r.R2.toFixed(5) : '–') + ' (' + (isFinite(r.R2adj) ? r.R2adj.toFixed(5) : '–') + ')']);
    rows.push(['AIC, AICc, BIC', sf(r.aic, 5) + ', ' + (isFinite(r.aicc) ? sf(r.aicc, 5) : '–') + ', ' + sf(r.bic, 5)]);
    if (r.runs) rows.push(['Runs test', r.runs.runs + ' runs, ' + sf(r.runs.expected, 3) + ' expected, P = ' + pctText(r.runs.p)]);
    rows.push(['Iterations', r.iters + ' (' + ({ converged: 'converged', stalled: 'stopped improving', max: 'stopped at the limit' }[r.msg] || r.msg) + ')']);
    return '<div class="table-wrap"><table class="mini kv"><tbody>' + rows.map(function (x) { return '<tr><th>' + esc(x[0]) + '</th><td>' + esc(x[1]) + '</td></tr>'; }).join('') + '</tbody></table></div>';
  }
  function verdictList(d, A) {
    return '<ul class="verdicts">' + fitVerdict(d, A).map(function (v) { return '<li class="' + v.cls + '">' + esc(v.t) + '</li>'; }).join('') + '</ul>';
  }
  function residualTable(d, A) {
    var r = A.r, data = A.fd.data;
    return '<div class="table-wrap"><table class="mini"><thead><tr><th class="num">' + sym(d.x.sym) + '</th><th class="num">' + sym(d.y.sym) + '</th><th class="num">Fitted</th><th class="num">Residual</th>' + (r.mode !== 'none' ? '<th class="num">Residual / u</th>' : '') + '</tr></thead><tbody>' +
      data.x.map(function (x, i) {
        var big = r.mode !== 'none' ? Math.abs(r.norm[i]) > 3 : false;
        return '<tr' + (big ? ' class="flag"' : '') + '><td class="num">' + esc(niceNum(x)) + '</td><td class="num">' + esc(niceNum(data.y[i])) + '</td><td class="num">' + esc(sf(r.fitted[i], 5)) + '</td><td class="num">' + esc(sf(r.resid[i], 3)) + '</td>' + (r.mode !== 'none' ? '<td class="num">' + esc(sf(r.norm[i], 3)) + '</td>' : '') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }
  function resultHead(d, A) {
    var a0 = A.answers.filter(function (a) { return a.ok; })[0];
    if (a0) return '<p class="eyebrow">' + esc(a0.q.name || a0.q.id) + '</p><h2 class="big-result">' + esc(pm(a0.v, a0.U)) + (a0.q.unit ? ' <span class="unit">' + esc(a0.q.unit) + '</span>' : '') + '</h2>';
    return '<p class="eyebrow">Fitted curve</p><h2 class="big-result formula-big">' + modelFormulaHtml(d) + '</h2>';
  }
  function resultCard(d, A) {
    var r = A.r;
    return '<section class="card result-card"><p class="eyebrow">Result · ' + esc(modelName(d, A)) + ' · ' + plural(r.n, 'point', 'points') + '</p>' +
      resultHead(d, A) + plainBox(d, A) +
      goodnessTiles(d, A) + screenFigure(d, A) +
      '<p class="small muted fig-note">The shaded band is the ' + levelText(r.level) + ' confidence band for the curve. Below: residuals, the readings minus the curve' + (r.mode !== 'none' ? ', with their uncertainties' : '') + '.</p></section>';
  }
  function stepResults(d) {
    var A = analyse(d);
    if (!A.ok) return needFit(d, A);
    return resultCard(d, A) +
      '<section class="card"><h2>Answers</h2>' + answersTable(d, A) + answerEditor(d, A) +
      (A.answers.some(function (a) { return a.ok; }) ? '<div class="btn-row"><button type="button" class="secondary small-btn" data-act="to-measurelab">Save answers for MeasureLab</button></div>' : '') + '</section>' +
      '<section class="card"><h2>Parameters</h2><p class="formula-view">' + modelFormulaHtml(d) + '</p>' + paramTable(d, A) + '</section>' +
      '<section class="card"><h2>How good is the fit?</h2>' + verdictList(d, A) + goodnessTable(d, A) + '</section>' +
      (A.r.corr && A.model.params.length > 1 ? '<section class="card"><h2>Correlation between parameters</h2>' + corrTable(A) + '</section>' : '') +
      '<details class="card"><summary>Fitted values and residuals</summary>' + residualTable(d, A) + '</details>';
  }

  // ---------- Compare ----------
  function candidates(d) {
    var list = (d.compare.length ? d.compare : DEFAULT_COMPARE).slice();
    if (d.model !== 'custom' && list.indexOf(d.model) < 0) list.unshift(d.model);
    if (d.model === 'custom' || (d.formula && d.template && TEMPLATES.some(function (t) { return t.id === d.template && t.model === 'custom'; }))) {
      if (d.formula.trim()) list.unshift('custom');
    }
    return list.filter(function (v, i) { return list.indexOf(v) === i; });
  }
  var cmpCache = { key: null, val: null };
  function compareAll(d) {
    var fd = fitData(d);
    if (!fd.ok) return { ok: false, error: fd.error, where: fd.where };
    var ids = candidates(d), key = JSON.stringify([d.dataText, d.syConst, d.sxConst, d.tx, d.ty, d.formula, d.weighting, d.x.sym, ids]);
    if (cmpCache.key === key) return cmpCache.val;
    var rows = ids.map(function (id) {
      var res = runFit(d, fd, id);
      return { id: id, name: id === 'custom' ? 'Your formula' : MD.byId(id).name, res: res };
    });
    var good = rows.filter(function (x) { return x.res.ok && x.res.r.dof > 0 && isFinite(x.res.r.aicc); });
    var wts = F.akaikeWeights(good.map(function (x) { return x.res.r.aicc; })), best = Math.min.apply(null, good.map(function (x) { return x.res.r.aicc; }));
    good.forEach(function (x, i) { x.w = wts[i]; x.dA = x.res.r.aicc - best; });
    rows.sort(function (a, b) { var A1 = a.dA != null ? a.dA : Infinity, B1 = b.dA != null ? b.dA : Infinity; return A1 - B1; });
    var out = { ok: true, rows: rows, fd: fd, mode: weightMode(d, fd) };
    cmpCache = { key: key, val: out };
    return out;
  }
  function compareVerdict(d, C) {
    var good = C.rows.filter(function (x) { return x.dA != null; });
    if (!good.length) return 'None of the models could be fitted.';
    var b = good[0], close = good.slice(1).filter(function (x) { return x.dA < 2; });
    var s = b.name + ' describes the readings best';
    if (close.length) s += ', but ' + close.map(function (x) { return lowerFirst(x.name); }).join(' and ') + (close.length === 1 ? ' is' : ' are') + ' almost as good (ΔAICc below 2), so the readings cannot really tell them apart. Choose by what you know about the process, and take more readings where the curves differ to settle it.';
    else if (good[1]) s += (good[1].dA > 10 ? ', by a clear margin' : '') + ' (Akaike weight ' + Math.round(b.w * 100) + '%).';
    else s += '.';
    if (b.res.r.runs && b.res.r.runs.p < 0.05) s += ' Even this model leaves a pattern in the residuals, so none of these curves is quite right.';
    return s;
  }
  function stepCompare(d) {
    var C = compareAll(d);
    if (!C.ok) return needFit(d, C);
    var useChi = C.mode === 'given';
    var rows = C.rows.map(function (x, i) {
      var r = x.res.ok ? x.res.r : null, isCur = x.id === d.model;
      return '<tr' + (isCur ? ' class="current"' : '') + '><td><b>' + esc(x.name) + '</b>' + (isCur ? ' <span class="chip small">in use</span>' : '') + '</td>' +
        (r ? '<td class="num">' + r.k + '</td><td class="num">' + esc(useChi ? sf(r.redchi, 3) : sf(r.s, 3)) + '</td><td class="num">' + esc(isFinite(r.R2) ? r.R2.toFixed(4) : '–') + '</td><td class="num">' + (x.dA != null ? esc(x.dA.toFixed(1)) : '–') + '</td><td class="num">' + (x.w != null ? Math.round(x.w * 100) + '%' : '–') + '</td><td class="num">' + esc(sf(r.bic, 4)) + '</td>' +
          '<td>' + (isCur ? '' : '<button type="button" class="small-btn secondary" data-act="use-model" data-m="' + x.id + '">Use</button>') + '</td>'
          : '<td colspan="7" class="muted small">' + esc(x.res.error) + '</td>') + '</tr>';
    }).join('');
    var top = C.rows.filter(function (x) { return x.dA != null; }).slice(0, 4);
    var spec = figSpec(d, null, Object.assign({}, screenSize(), { legend: true }));
    if (C.fd.ok) {
      var lo = Math.min.apply(null, C.fd.data.x), hi = Math.max.apply(null, C.fd.data.x), xs = F.sweep(lo, hi, 200, false);
      spec.curves = top.map(function (x, i) { return { main: i === 0, idx: i - 1, dash: ['', '6 4', '2 3', '8 3 2 3'][i], label: x.name, pts: xs.map(function (v) { return { x: v, y: x.res.model.f(v, x.res.r.p) }; }) }; });
    }
    var all = MD.MODELS.filter(function (m) { return !m.custom; }).map(function (m) {
      var on = candidates(d).indexOf(m.id) >= 0;
      return '<label class="check"><input type="checkbox" data-act="cmp-toggle" data-m="' + m.id + '"' + (on ? ' checked' : '') + (m.id === d.model ? ' disabled' : '') + '> ' + esc(m.name) + '</label>';
    }).join('');
    return '<section class="card result-card"><p class="eyebrow">Model comparison · ranked by AICc</p><p class="lead-2">' + esc(compareVerdict(d, C)) + '</p>' +
      '<div class="table-wrap"><table class="mini cmp"><thead><tr><th>Model</th><th class="num">p</th><th class="num">' + (useChi ? 'χ²/ν' : 'Residual s.d.') + '</th><th class="num">R²</th><th class="num">ΔAICc</th><th class="num">Weight</th><th class="num">BIC</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="small muted">p is the number of parameters. ΔAICc is the distance from the best model: below 2, about as good; 4 to 7, clearly less supported; above 10, essentially ruled out. The weight is the chance that each model is the best of these, given the readings.</p>' +
      '<div class="paper">' + P.figure(spec).svg + '</div></section>' +
      '<details class="card"><summary>Models to compare</summary><div class="check-grid">' + all + '</div></details>';
  }

  // ---------- Graph ----------
  function stepGraph(d) {
    var A = analyse(d);
    if (!A.ok) return needFit(d, A);
    var g = d.graph, sz = pubSize(d), fig = pubFigure(d, A);
    var sel = function (f, list, cur) { return '<select data-f="g" data-k="' + f + '">' + list.map(function (o) { return '<option value="' + o[0] + '"' + (String(o[0]) === String(cur) ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>'; };
    var chk = function (k, label, dis) { return '<label class="check"><input type="checkbox" data-f="g" data-k="' + k + '"' + (g[k] ? ' checked' : '') + (dis ? ' disabled' : '') + '> ' + esc(label) + '</label>'; };
    var bandOpts = [['conf', 'Confidence band'], ['pred', 'Prediction band'], ['both', 'Both'], ['none', 'None']];
    var allPos = A.fd.data.x.every(function (v) { return v > 0; }), allPosY = A.fd.data.y.every(function (v) { return v > 0; });
    return '<section class="card"><h2>Graph for a paper or a slide</h2>' +
      '<div class="form-grid three">' +
      '<label class="field">Size' + sel('preset', Object.keys(PRESETS).map(function (k) { return [k, PRESETS[k].name + (k === 'custom' ? '' : ' (' + PRESETS[k].w + ' × ' + PRESETS[k].h + ')')]; }), g.preset) + '</label>' +
      (g.preset === 'custom' ? '<label class="field">Width (px)<input data-f="g" data-k="w" inputmode="numeric" value="' + g.w + '"></label><label class="field">Height (px)<input data-f="g" data-k="h" inputmode="numeric" value="' + g.h + '"></label>' : '') +
      '<label class="field">Text size (pt)<input data-f="g" data-k="pt" inputmode="decimal" value="' + sz.pt + '"></label>' +
      '<label class="field">Font' + sel('font', [['sans', 'Arial or Helvetica'], ['serif', 'Times'], ['system', 'Device font']], g.font) + '</label>' +
      '<label class="field">Band' + sel('band', bandOpts, g.band) + '</label>' +
      '<label class="field">Marker' + sel('marker', [['circle', 'Circle'], ['square', 'Square'], ['triangle', 'Triangle'], ['diamond', 'Diamond']], g.marker) + '</label>' +
      '<label class="field">Title (optional)<input data-f="g" data-k="title" value="' + esc(g.title) + '" maxlength="160"></label></div>' +
      '<div class="check-grid">' + chk('resid', 'Residual panel') + chk('errorBars', 'Error bars') + chk('legend', 'Legend') + chk('box', 'Parameters box') + chk('grid', 'Grid lines') + chk('open', 'Open markers') + chk('mono', 'Black and white') +
      chk('logx', 'Log x axis', !allPos) + chk('logy', 'Log y axis', !allPosY) + '</div>' +
      (g.band !== 'conf' && g.band !== 'none' && A.predVar == null ? '<p class="small warn-text">A prediction band needs the same uncertainty for every point, or no uncertainties, so it is not drawn here.</p>' : '') +
      '</section>' +
      '<section class="card"><h2>Preview</h2><div class="paper pub-preview" style="max-width:' + fig.width + 'px">' + fig.svg + '</div>' +
      '<p class="small muted">' + sz.width + ' × ' + sz.height + ' px, text ' + sz.pt + ' pt. The SVG file scales to any size and can be edited in Inkscape or Illustrator; the PNG is for Word and slides.</p>' +
      '<div class="form-grid"><label class="field">PNG resolution' + sel('dpi', [[150, '150 dpi (screen)'], [300, '300 dpi (print)'], [600, '600 dpi (high)']], g.dpi) + '</label></div>' +
      '<div class="btn-row"><button type="button" class="primary" data-act="svg">Download SVG</button><button type="button" class="secondary" data-act="png">Download PNG</button><button type="button" class="secondary" data-act="curve-csv">Download curve points (CSV)</button></div></section>';
  }

  // ---------- Report ----------
  function reportBody(d) {
    var A = analyse(d);
    if (!A.ok) return { ok: false, html: needFit(d, A) };
    var r = A.r, parts = [], data = A.fd.data;
    parts.push('<header class="r-head"><p class="r-brand">FitLab curve fit report</p><h1>' + esc(d.title) + '</h1>' +
      '<p class="muted">' + esc(dateText(new Date().toISOString())) + ' · ' + esc(d.y.name || d.y.sym) + ' against ' + esc(d.x.name || d.x.sym) + ' · ' + plural(r.n, 'point', 'points') + '</p></header>');
    parts.push('<section><h2>Result</h2>' + resultHead(d, A).replace('<h2 class="big-result', '<p class="big-result').replace(/<\/h2>$/, '</p>') + plainBox(d, A) + goodnessTiles(d, A) + '</section>');
    if (A.answers.length) parts.push('<section><h2>Answers</h2>' + answersTable(d, A, true) + '</section>');
    parts.push('<section><h2>Graph</h2><div class="r-fig">' + P.figure(figSpec(d, A, { width: 640, height: 440, fontSize: 13, publication: false })).svg + '</div>' +
      '<p class="small muted">Readings with their uncertainties, the fitted curve and its ' + levelText(r.level) + ' confidence band; residuals below.</p></section>');
    parts.push('<section><h2>Model and parameters</h2><p class="formula-view">' + modelFormulaHtml(d) + '</p>' + paramTable(d, A) +
      (r.corr && A.model.params.length > 1 ? '<h3>Correlation between parameters</h3>' + corrTable(A) : '') + '</section>');
    parts.push('<section><h2>How good is the fit?</h2>' + verdictList(d, A) + goodnessTable(d, A) + '</section>');
    var C = compareAll(d);
    if (C.ok && C.rows.length > 1) {
      parts.push('<section><h2>Other models</h2><p>' + esc(compareVerdict(d, C)) + '</p><div class="table-wrap"><table class="mini"><thead><tr><th>Model</th><th class="num">p</th><th class="num">' + (C.mode === 'given' ? 'χ²/ν' : 'Residual s.d.') + '</th><th class="num">ΔAICc</th><th class="num">Weight</th></tr></thead><tbody>' +
        C.rows.map(function (x) { var rr = x.res.ok ? x.res.r : null; return '<tr><td>' + esc(x.name) + (x.id === d.model ? ' (used)' : '') + '</td>' + (rr ? '<td class="num">' + rr.k + '</td><td class="num">' + esc(C.mode === 'given' ? sf(rr.redchi, 3) : sf(rr.s, 3)) + '</td><td class="num">' + (x.dA != null ? x.dA.toFixed(1) : '–') + '</td><td class="num">' + (x.w != null ? Math.round(x.w * 100) + '%' : '–') + '</td>' : '<td colspan="4" class="muted">could not be fitted</td>') + '</tr>'; }).join('') + '</tbody></table></div></section>');
    }
    var gx = TRANSFORMS[d.tx], gy = TRANSFORMS[d.ty];
    parts.push('<section><h2>Readings and residuals</h2>' + (d.tx !== 'none' || d.ty !== 'none' ? '<p class="small">Fitted as ' + esc(gx.label(d.x.sym)) + ' and ' + esc(gy.label(d.y.sym)) + '.</p>' : '') + residualTable(d, A) +
      (A.fd.rows.some(function (x) { return x.off; }) ? '<p class="small">Left out of the fit: ' + A.fd.rows.filter(function (x) { return x.off; }).map(function (x) { return '(' + niceNum(x.x) + ', ' + niceNum(x.y) + ')'; }).join(', ') + '.</p>' : '') +
      (d.note ? '<p class="small">' + esc(d.note) + '</p>' : '') + '</section>');
    parts.push('<footer class="r-foot"><p>Made with FitLab. Method: least squares by the Levenberg–Marquardt method' + (r.mode !== 'none' ? ' with weights 1/u²' : '') + (data.sx ? ' and x uncertainties by effective variance' : '') +
      '; parameter covariance (JᵀWJ)⁻¹' + (r.mode === 'given' ? ' with the uncertainties taken as exact' : ' scaled by χ²/ν') + '; intervals with k = ' + (isFinite(r.kf) ? r.kf.toFixed(2) : '–') + '; answers and bands by propagation of the covariance; model comparison by AICc. ' +
      (d.example ? 'The readings come from a template and are examples. ' : '') + 'Answers beyond the readings assume the model holds there.</p></footer>');
    return { ok: true, html: '<article class="report">' + parts.join('') + '</article>' };
  }
  function stepReport(d) {
    var rb = reportBody(d);
    if (!rb.ok) return rb.html;
    return '<div class="btn-row report-actions"><button type="button" class="primary" data-act="report-download">Download report</button>' +
      '<button type="button" class="secondary" data-act="print">Print or save as PDF</button>' +
      '<button type="button" class="secondary" data-act="csv">Download data and fit (CSV)</button>' +
      '<button type="button" class="secondary" data-act="export">Save fit as a file</button></div>' +
      '<p class="small muted">The report is a web page you can open on any device, email or print. The CSV opens in Excel or Google Sheets. The fit file opens again in FitLab.</p>' + rb.html;
  }
  var reportCss = null;
  function getReportCss() {
    if (reportCss) return Promise.resolve(reportCss);
    return fetch('css/report.css').then(function (r) { return r.text(); }).then(function (t) { reportCss = t; return t; });
  }
  function cell(v) {
    var s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s) && !/^-?\d/.test(s)) s = "'" + s;
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function csvText(d) {
    var A = analyse(d), lines = [];
    var pd = parseData(d);
    if (!A.ok) {
      lines.push([d.x.sym, d.y.sym, 'u(' + d.y.sym + ')', 'u(' + d.x.sym + ')', 'used'].map(cell).join(','));
      pd.rows.forEach(function (r) { lines.push([r.x, r.y, r.sy, r.sx, r.off ? 'no' : 'yes'].map(cell).join(',')); });
    } else {
      var data = A.fd.data, r = A.r;
      lines.push([axisLabel(d.x, d.tx), axisLabel(d.y, d.ty), 'u(y)', 'u(x)', 'fitted', 'residual', 'residual/u'].map(cell).join(','));
      data.x.forEach(function (x, i) { lines.push([x, data.y[i], data.sy ? data.sy[i] : '', data.sx ? data.sx[i] : '', r.fitted[i], r.resid[i], r.mode !== 'none' ? r.norm[i] : ''].map(cell).join(',')); });
      lines.push('');
      lines.push(['Model', modelName(d, A), A.model.formula].map(cell).join(','));
      lines.push(['Parameter', 'value', 'standard uncertainty'].map(cell).join(','));
      A.model.params.forEach(function (p, i) { lines.push([p, r.p[i], r.u[i]].map(cell).join(',')); });
      lines.push(['chi-squared', r.chi2].map(cell).join(','));
      lines.push(['degrees of freedom', r.dof].map(cell).join(','));
      lines.push(['R-squared', r.R2].map(cell).join(','));
      if (A.answers.length) {
        lines.push('');
        lines.push(['Answer', 'value', 'standard uncertainty', 'expanded uncertainty', 'unit'].map(cell).join(','));
        A.answers.forEach(function (a) { if (a.ok) lines.push([a.q.name || a.q.id, a.v, a.u, a.U, a.q.unit].map(cell).join(',')); });
      }
    }
    return '﻿' + lines.join('\r\n') + '\r\n';
  }
  function curveCsv(d) {
    var A = analyse(d), rg = curveRange(d, A), xs = F.sweep(rg[0], rg[1], 400, false), bd = F.bands(A.model, A.r, xs, A.predVar);
    var lines = [['x', 'fit', 'confidence low', 'confidence high', 'prediction low', 'prediction high'].map(cell).join(',')];
    bd.forEach(function (q) { lines.push([q.x, q.y, q.clo, q.chi, isFinite(q.plo) ? q.plo : '', isFinite(q.phi) ? q.phi : ''].map(cell).join(',')); });
    return '﻿' + lines.join('\r\n') + '\r\n';
  }
  function measureLabFile(d, A) {
    var inputs = A.answers.filter(function (a) { return a.ok && a.u > 0; }).map(function (a) {
      return { sym: a.q.id, name: a.q.name || a.q.id, unit: a.q.unit || '', mode: 'value', value: a.v,
        B: [{ name: 'Curve fit in FitLab (standard uncertainty)', dist: 'std', a: a.u, dof: isFinite(A.r.nuT) ? A.r.nuT : null }] };
    });
    var first = inputs[0];
    return { app: 'MeasureLab', version: 1, measurement: { title: d.title + ' (from FitLab)', out: { sym: 'y', name: first ? first.name : '', unit: first ? first.unit : '' }, formula: first ? first.sym : '', inputs: inputs, corr: [], settings: { level: 0.9545 } } };
  }

  // ---------- events ----------
  main.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]');
    if (!t) return;
    var act = t.getAttribute('data-act'), d = current.d;
    if (act === 'new') {
      var tpl = TEMPLATES.find(function (x) { return x.id === t.getAttribute('data-t'); }) || TEMPLATES[TEMPLATES.length - 1];
      var nd = fromTemplate(tpl);
      items.push(nd); save();
      go('#/f/' + nd.id + '/' + (tpl.id === 'custom' ? 'data' : 'results'));
    } else if (act === 'import') {
      document.getElementById('import-file').click();
    } else if (act === 'delete') {
      var dd = find(t.getAttribute('data-id'));
      if (!dd) return;
      if (confirm('Delete “' + dd.title + '”? This cannot be undone.')) {
        items = items.filter(function (x) { return x.id !== dd.id; }); save();
        toast('Deleted.'); go('#/');
      }
      closeMenus();
    } else if (act === 'duplicate' && d) {
      var copy = clean(JSON.parse(JSON.stringify(d)));
      copy.id = uid(); copy.title = d.title + ' (copy)'; copy.created = copy.updated = new Date().toISOString();
      items.push(copy); save(); closeMenus();
      toast('Copy made.'); go('#/f/' + copy.id + '/' + current.step);
    } else if (act === 'export' && d) {
      download(slug(d.title) + '.fitlab.json', JSON.stringify({ app: 'FitLab', version: 1, fit: d }, null, 2), 'application/json');
      closeMenus(); toast('Saved as a file.');
    } else if (act === 'csv' && d) {
      download(slug(d.title) + '-fit.csv', csvText(d), 'text/csv');
      closeMenus(); toast('CSV downloaded.');
    } else if (act === 'curve-csv' && d) {
      download(slug(d.title) + '-curve.csv', curveCsv(d), 'text/csv'); toast('Curve points downloaded.');
    } else if (act === 'hide-example' && d) {
      d.settings.hideExample = true; touch(d);
      var bn = main.querySelector('.example-banner'); if (bn) bn.remove();
    } else if (act === 'import-csv') {
      document.getElementById('csv-file').click();
    } else if (act === 'paste-help') {
      toast('Select the columns in Excel or Google Sheets, copy, and paste into the box. Tabs between columns are fine.');
    } else if (act === 'toggle-point' && d) {
      var ln = Number(t.getAttribute('data-line')), lines = d.dataText.split(/\r?\n/), L0 = lines[ln] || '';
      lines[ln] = /^\s*#/.test(L0) ? L0.replace(/^\s*#\s*/, '') : '# ' + L0;
      d.dataText = lines.join('\n'); touch(d);
      var ta = main.querySelector('[data-f="dataText"]'); if (ta) ta.value = d.dataText;
      document.getElementById('data-preview').innerHTML = dataPreview(d);
    } else if (act === 'weighting' && d) {
      d.weighting = t.getAttribute('data-w'); touch(d); renderStep();
    } else if (act === 'ans-add' && d) {
      var n = 1; while (d.answers.some(function (a) { return a.id === 'q' + n; })) n++;
      ansOpen[d.id] = true;
      d.answers.push({ id: 'q' + n, name: 'Value at ' + d.x.sym + ' = ', unit: d.y.unit, kind: 'y_at', a: null, b: null, formula: '' });
      touch(d); renderStep();
      var lastName = main.querySelectorAll('.ans-edit input[data-k="name"]'); if (lastName.length) lastName[lastName.length - 1].focus();
    } else if (act === 'ans-del' && d) {
      d.answers.splice(Number(t.getAttribute('data-i')), 1); touch(d); renderStep();
    } else if (act === 'use-model' && d) {
      d.model = t.getAttribute('data-m'); touch(d);
      toast('Now using: ' + (d.model === 'custom' ? 'your formula' : lowerFirst(MD.byId(d.model).name)) + '.');
      go('#/f/' + d.id + '/results');
    } else if (act === 'to-measurelab' && d) {
      var A0 = analyse(d);
      if (!A0.ok) return;
      download(slug(d.title) + '-answers.measurelab.json', JSON.stringify(measureLabFile(d, A0), null, 2), 'application/json');
      toast('Saved. Open the file in MeasureLab to use the answers in an uncertainty budget.');
    } else if (act === 'svg' && d) {
      var A1 = analyse(d); if (!A1.ok) return;
      download(slug(d.title) + '-graph.svg', '<?xml version="1.0" encoding="UTF-8"?>\n' + pubFigure(d, A1).svg, 'image/svg+xml'); toast('SVG downloaded.');
    } else if (act === 'png' && d) {
      var A2 = analyse(d); if (!A2.ok) return;
      var fg = pubFigure(d, A2);
      P.toPng(fg.svg, fg.width, fg.height, d.graph.dpi / 96).then(function (blob) {
        downloadBlob(slug(d.title) + '-graph-' + d.graph.dpi + 'dpi.png', blob); toast('PNG downloaded.');
      }).catch(function () { toast('This browser could not make a PNG. Download the SVG instead.'); });
    } else if (act === 'report-download' && d) {
      var rb = reportBody(d);
      if (!rb.ok) return;
      getReportCss().then(function (css) {
        var doc = '<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + esc(d.title) + ' · FitLab report</title><style>body{margin:0;padding:16px 0;background:#f0f2f5}' + css + '</style></head><body>' + rb.html + '</body></html>';
        download(slug(d.title) + '-fit-report.html', doc, 'text/html');
        toast('Report downloaded.');
      }).catch(function () { toast('The report could not be made offline. Try again online once.'); });
    } else if (act === 'print') {
      window.print();
    }
  });
  // Redraw after a text field changes, without losing the field the person has just clicked or tabbed into.
  function renderKeepFocus() {
    setTimeout(function () {
      var a = document.activeElement, sel = null, pos = null;
      if (a && main.contains(a)) {
        sel = ['data-f', 'data-v', 'data-k', 'data-i', 'data-act', 'data-m'].map(function (n) { var v = a.getAttribute(n); return v == null ? '' : '[' + n + '="' + v.replace(/"/g, '\\"') + '"]'; }).join('');
        if (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT') { try { pos = [a.selectionStart, a.selectionEnd]; } catch (er) { pos = null; } }
      }
      var y = window.scrollY;
      renderStep();
      window.scrollTo(0, y);
      if (sel) {
        var n = main.querySelector(sel);
        if (n) { n.focus({ preventScroll: true }); if (pos && pos[0] != null) { try { n.setSelectionRange(pos[0], pos[1]); } catch (er) { /* not a text field */ } } }
      }
    }, 0);
  }

  main.addEventListener('change', function (e) {
    var t = e.target, act = t.getAttribute('data-act'), d = current.d;
    if (act === 'cmp-toggle' && d) {
      var m = t.getAttribute('data-m'), list = candidates(d).filter(function (x) { return x !== 'custom'; });
      if (t.checked) { if (list.indexOf(m) < 0) list.push(m); } else list = list.filter(function (x) { return x !== m; });
      d.compare = list; touch(d); renderStep();
      return;
    }
    var f = t.getAttribute('data-f');
    if (!f || !d) return;
    var k = t.getAttribute('data-k');
    if (f === 'model') { d.model = t.value; touch(d); renderStep(); }
    else if (f === 'level') { d.level = Number(t.value); touch(d); renderStep(); }
    else if (f === 'tx' || f === 'ty') { d[f] = t.value; touch(d); renderStep(); }
    else if (f === 'ans') {
      var q = d.answers[Number(t.getAttribute('data-i'))];
      if (!q) return;
      if (k === 'kind') { q.kind = t.value; if (q.kind !== 'expr') q.formula = ''; }
      else if (k === 'a' || k === 'b') { var v = parseNum(t.value); if (Number.isNaN(v)) { t.classList.add('bad'); return; } q[k] = v; }
      else if (k === 'name' || k === 'unit' || k === 'formula') q[k] = t.value.slice(0, k === 'formula' ? 300 : k === 'unit' ? 30 : 120);
      touch(d); renderKeepFocus();
    } else if (f === 'g') {
      var g = d.graph;
      if (t.type === 'checkbox') g[k] = t.checked;
      else if (k === 'w' || k === 'h' || k === 'pt') { var nv = parseNum(t.value); if (!(nv > 0)) { t.classList.add('bad'); return; } g[k] = k === 'pt' ? Math.max(5, Math.min(36, nv)) : Math.max(k === 'w' ? 200 : 160, Math.min(2400, Math.round(nv))); }
      else if (k === 'dpi') g.dpi = Number(t.value);
      else if (k === 'preset') { g.preset = t.value; g.pt = null; }
      else g[k] = t.value.slice(0, 160);
      touch(d); renderKeepFocus();
    } else if (f === 'var' && k === 'sym') { renderKeepFocus(); }
    else if (f === 'formula') { renderKeepFocus(); }
  });

  var typeTimer = null, ansOpen = {};
  main.addEventListener('toggle', function (e) {
    var t = e.target;
    if (t.classList && t.classList.contains('ans-details') && current.d) ansOpen[current.d.id] = t.open;
  }, true);
  main.addEventListener('input', function (e) {
    var t = e.target, f = t.getAttribute('data-f'), d = current.d;
    if (!f || !d) return;
    var k = t.getAttribute('data-k');
    if (f === 'title') { d.title = t.value.slice(0, 120) || 'Untitled fit'; document.title = d.title + ' · FitLab'; touch(d); return; }
    if (f === 'var') {
      var v = d[t.getAttribute('data-v')];
      if (k === 'sym') {
        var s = t.value.trim();
        var other = t.getAttribute('data-v') === 'x' ? d.y.sym : d.x.sym;
        var ok = symOk(s) && s !== other;
        t.classList.toggle('bad', !ok && s !== '');
        if (!ok) return;
        if (t.getAttribute('data-v') === 'x' && d.model === 'custom' && d.formula) d.formula = d.formula.replace(new RegExp('\\b' + v.sym.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'g'), s);
        v.sym = s;
      } else v[k] = t.value.slice(0, k === 'unit' ? 30 : 120);
      touch(d); return;
    }
    if (f === 'dataText') {
      d.dataText = t.value.slice(0, 200000); touch(d);
      clearTimeout(typeTimer);
      typeTimer = setTimeout(function () { var el = document.getElementById('data-preview'); if (el) el.innerHTML = dataPreview(d); }, 250);
      return;
    }
    if (f === 'syConst' || f === 'sxConst') {
      var sv = parseNum(t.value), okv = sv == null || sv > 0;
      t.classList.toggle('bad', !okv);
      if (!okv) return;
      d[f] = sv; touch(d);
      clearTimeout(typeTimer);
      typeTimer = setTimeout(function () { var el = document.getElementById('data-preview'); if (el) el.innerHTML = dataPreview(d); }, 250);
      return;
    }
    if (f === 'formula') {
      d.formula = t.value.slice(0, 500); touch(d);
      var mm = modelFor(d);
      t.classList.toggle('bad', !mm.ok && t.value.trim() !== '');
      document.getElementById('m-view').innerHTML = modelFormulaHtml(d);
      document.getElementById('m-params').innerHTML = paramListHtml(d);
    }
  });

  function closeMenus() { main.querySelectorAll('details.menu[open]').forEach(function (m) { m.open = false; }); }
  document.addEventListener('click', function (e) { if (!e.target.closest('details.menu')) closeMenus(); });

  // Open a fit file.
  document.getElementById('import-file').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 3000000) { toast('That file is too large to be a fit file.'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        var d = clean(data && data.fit ? data.fit : data);
        if (!d) throw new Error('bad');
        if (find(d.id)) d.id = uid();
        items.push(d); save();
        toast('Opened “' + d.title + '”.');
        go('#/f/' + d.id + '/' + (analyse(d).ok ? 'results' : 'data'));
      } catch (err) { toast('That file is not a FitLab fit.'); }
    };
    reader.readAsText(file);
  });
  // Load readings from a CSV or text file.
  document.getElementById('csv-file').addEventListener('change', function (e) {
    var file = e.target.files && e.target.files[0], d = current.d;
    e.target.value = '';
    if (!file || !d) return;
    if (file.size > 2000000) { toast('That file is too large.'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var lines = String(reader.result).replace(/^﻿/, '').split(/\r?\n/), out = [], head = null;
      lines.forEach(function (l) {
        var cells = l.split(/[,;\t]/).map(function (c) { return c.trim().replace(/^"|"$/g, ''); });
        if (cells.length < 2 || cells.every(function (c) { return c === ''; })) return;
        var nums = cells.map(function (c) { return c === '' ? NaN : Number(c.replace(/[−–]/g, '-')); });
        if (!isFinite(nums[0]) || !isFinite(nums[1])) { if (!out.length && !head) head = cells; return; }
        var row = [nums[0], nums[1]];
        if (isFinite(nums[2])) { row.push(nums[2]); if (isFinite(nums[3])) row.push(nums[3]); }
        out.push(row.join(' '));
      });
      if (!out.length) { toast('No pairs of numbers were found in that file.'); return; }
      d.dataText = out.slice(0, MAX_POINTS).join('\n');
      if (head) {
        // A heading like "Load (N)" or "Load [N]" gives the name and the unit.
        [['x', 0], ['y', 1]].forEach(function (p) {
          var v = d[p[0]], h = head[p[1]];
          if (!h || v.name) return;
          var m = h.match(/^(.*?)\s*[\(\[]([^\)\]]{1,30})[\)\]]\s*$/);
          v.name = (m ? m[1] : h).slice(0, 120);
          if (m && !v.unit) v.unit = m[2];
        });
      }
      touch(d); renderStep();
      toast(plural(Math.min(out.length, MAX_POINTS), 'point', 'points') + ' loaded.');
    };
    reader.readAsText(file);
  });

  // ---------- theme ----------
  var themeBtn = document.getElementById('theme');
  function getTheme() { try { return localStorage.getItem(THEME) || 'auto'; } catch (e) { return 'auto'; } }
  function applyTheme(t) {
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
    else document.documentElement.removeAttribute('data-theme');
    themeBtn.textContent = t === 'light' ? 'Light' : t === 'dark' ? 'Dark' : 'Auto';
    themeBtn.setAttribute('aria-label', 'Theme: ' + themeBtn.textContent + '. Change theme');
  }
  themeBtn.addEventListener('click', function () {
    var cur = getTheme(), next = cur === 'auto' ? 'light' : cur === 'light' ? 'dark' : 'auto';
    try { localStorage.setItem(THEME, next); } catch (e) {}
    applyTheme(next);
  });
  applyTheme(getTheme());

  // ---------- install ----------
  var installPrompt = null;
  var workerReady = !('serviceWorker' in navigator);
  var ua = navigator.userAgent || '';
  var isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function isInstalled() { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
  function refreshInstall() {
    var can = !isInstalled() && ((installPrompt !== null && workerReady) || isIOS);
    var banner = document.getElementById('install-banner'), top = document.getElementById('install-top');
    if (banner) banner.hidden = !can;
    if (top) top.hidden = !can || !!banner;
  }
  function startInstall() {
    if (installPrompt) {
      var p = installPrompt;
      p.prompt();
      p.userChoice.then(function (c) { if (c && c.outcome === 'accepted') installPrompt = null; refreshInstall(); });
      return;
    }
    if (isIOS) {
      var dlg = document.getElementById('ios-install');
      if (dlg && dlg.showModal) dlg.showModal(); else alert('To install: tap Share, then Add to Home Screen.');
    }
  }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installPrompt = e; refreshInstall(); });
  window.addEventListener('appinstalled', function () { installPrompt = null; refreshInstall(); });
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (t && (t.id === 'install-main' || t.id === 'install-top')) startInstall();
  });
  window.addEventListener('hashchange', function () { refreshInstall(); });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(function () {});
    navigator.serviceWorker.ready.then(function () { workerReady = true; refreshInstall(); });
  }

  // Redraw graphs when the screen width changes a lot.
  var lastW = window.innerWidth;
  window.addEventListener('resize', function () {
    if (Math.abs(window.innerWidth - lastW) > 80) {
      lastW = window.innerWidth;
      if (current.d && ['data', 'results', 'compare'].indexOf(current.step) >= 0 && !(document.activeElement && /INPUT|TEXTAREA/.test(document.activeElement.tagName))) renderStep();
    }
  });

  window.addEventListener('hashchange', route);
  route();
})();
