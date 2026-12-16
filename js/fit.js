/* FitLab fitting: weighted least squares by the Levenberg–Marquardt method, parameter uncertainties,
   goodness of fit, model comparison, confidence and prediction bands, and answers worked out from the fit.
   Pure maths, no page code, so it can be tested on its own with Node. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./expr.js'), require('./stats.js'));
  else root.FLFit = factory(root.FLExpr, root.FLStats);
})(typeof self !== 'undefined' ? self : this, function (E, S) {
  'use strict';

  // ---------- the model as functions ----------
  // formula: text; xName: the independent variable; params: names in order (others are found from the formula).
  function compileModel(formula, xName, paramOrder) {
    var p = E.tryParse(formula);
    if (!p.ok) return { ok: false, error: p.error };
    var vars = p.vars;
    if (vars.indexOf(xName) < 0) return { ok: false, error: 'The formula does not use ' + xName + ', so it cannot follow the data.' };
    var params = [];
    (paramOrder || []).forEach(function (n) { if (vars.indexOf(n) >= 0 && n !== xName) params.push(n); });
    vars.forEach(function (n) { if (n !== xName && params.indexOf(n) < 0) params.push(n); });
    if (!params.length) return { ok: false, error: 'The formula has no parameters to fit. Every name other than ' + xName + ' is a parameter.' };
    if (params.length > 12) return { ok: false, error: 'At most 12 parameters can be fitted.' };
    var names = [xName].concat(params), f, dp = [], dx;
    try { f = E.compile(p.tree, names); } catch (e) { return { ok: false, error: 'The formula could not be read.' }; }
    var symbolic = true;
    try {
      params.forEach(function (n) { dp.push(E.compile(E.diff(p.tree, n), names)); });
      dx = E.compile(E.diff(p.tree, xName), names);
    } catch (e) { symbolic = false; }
    var buf = new Array(names.length);
    function val(x, pv) { buf[0] = x; for (var j = 0; j < pv.length; j++) buf[j + 1] = pv[j]; return f(buf); }
    function num(fn, i, x, pv) {
      var v = [x].concat(pv), h = (Math.abs(v[i]) > 1e-12 ? Math.abs(v[i]) : 1) * 1e-6;
      v[i] += h; var a = fn(v); v[i] -= 2 * h; var b = fn(v);
      return (a - b) / (2 * h);
    }
    function grad(x, pv, out) {
      out = out || new Array(pv.length);
      buf[0] = x; for (var j = 0; j < pv.length; j++) buf[j + 1] = pv[j];
      for (j = 0; j < pv.length; j++) {
        var g = symbolic ? dp[j](buf) : NaN;
        if (!isFinite(g)) g = num(f, j + 1, x, pv);
        out[j] = g;
      }
      return out;
    }
    function dfdx(x, pv) {
      buf[0] = x; for (var j = 0; j < pv.length; j++) buf[j + 1] = pv[j];
      var g = symbolic ? dx(buf) : NaN;
      return isFinite(g) ? g : num(f, 0, x, pv);
    }
    return { ok: true, tree: p.tree, params: params, xName: xName, f: val, grad: grad, dfdx: dfdx, formula: formula };
  }

  // ---------- linear algebra ----------
  // Least squares solution of A x = b (A: m×n rows) by Householder QR. Returns x and R.
  function qrLsq(A, b) {
    var m = A.length, n = A[0].length, Q = A.map(function (r) { return r.slice(); }), y = b.slice(), i, j, k;
    var R = [];
    for (k = 0; k < n; k++) {
      var norm = 0;
      for (i = k; i < m; i++) norm += Q[i][k] * Q[i][k];
      norm = Math.sqrt(norm);
      if (norm === 0) { R.push(null); continue; }
      var alpha = Q[k][k] > 0 ? -norm : norm;
      var v = new Array(m);
      for (i = 0; i < k; i++) v[i] = 0;
      v[k] = Q[k][k] - alpha;
      for (i = k + 1; i < m; i++) v[i] = Q[i][k];
      var vv = 0;
      for (i = k; i < m; i++) vv += v[i] * v[i];
      if (vv === 0) continue;
      for (j = k; j < n; j++) {
        var s = 0;
        for (i = k; i < m; i++) s += v[i] * Q[i][j];
        s = 2 * s / vv;
        for (i = k; i < m; i++) Q[i][j] -= s * v[i];
      }
      var sy = 0;
      for (i = k; i < m; i++) sy += v[i] * y[i];
      sy = 2 * sy / vv;
      for (i = k; i < m; i++) y[i] -= sy * v[i];
    }
    var Rm = [];
    for (i = 0; i < n; i++) { Rm.push([]); for (j = 0; j < n; j++) Rm[i].push(j >= i ? Q[i][j] : 0); }
    var x = new Array(n);
    for (i = n - 1; i >= 0; i--) {
      var t = y[i];
      for (j = i + 1; j < n; j++) t -= Rm[i][j] * x[j];
      x[i] = Rm[i][i] !== 0 ? t / Rm[i][i] : 0;
    }
    return { x: x, R: Rm };
  }
  // (RᵀR)⁻¹ from an upper triangular R.
  function invRtR(R) {
    var n = R.length, Ri = [], i, j, k;
    for (i = 0; i < n; i++) { Ri.push(new Array(n).fill(0)); }
    for (i = 0; i < n; i++) {
      if (!(Math.abs(R[i][i]) > 0)) return null;
      Ri[i][i] = 1 / R[i][i];
      for (j = i - 1; j >= 0; j--) {
        var s = 0;
        for (k = j + 1; k <= i; k++) s += R[j][k] * Ri[k][i];
        Ri[j][i] = -s / R[j][j];
      }
    }
    var C = [];
    for (i = 0; i < n; i++) {
      C.push(new Array(n));
      for (j = 0; j < n; j++) { var t = 0; for (k = Math.max(i, j); k < n; k++) t += Ri[i][k] * Ri[j][k]; C[i][j] = t; }
    }
    return C;
  }

  // ---------- Levenberg–Marquardt ----------
  // data: { x, y, sy (array or null), sx (array or null) }. Weights 1/σ², with σ² = σy² + (f′(x) σx)² (effective variance).
  function weightsFor(model, data, p) {
    var n = data.x.length, w = new Array(n), any = !!(data.sy || data.sx);
    for (var i = 0; i < n; i++) {
      if (!any) { w[i] = 1; continue; }
      var s2 = data.sy ? data.sy[i] * data.sy[i] : 0;
      if (data.sx && data.sx[i] > 0) { var d = model.dfdx(data.x[i], p); if (isFinite(d)) s2 += d * d * data.sx[i] * data.sx[i]; }
      w[i] = s2 > 0 ? 1 / s2 : NaN;
    }
    return w;
  }
  function chiSq(model, data, p, w) {
    var c = 0;
    for (var i = 0; i < data.x.length; i++) { var r = data.y[i] - model.f(data.x[i], p); c += w[i] * r * r; }
    return c;
  }

  function lmCore(model, data, p0, w, opts) {
    var n = data.x.length, k = p0.length, p = p0.slice(), lam = 1e-3, it, maxIt = opts.maxIt || 2000;
    var sw = w.map(Math.sqrt), chi = chiSq(model, data, p, w), g = new Array(k), msg = 'converged';
    if (!isFinite(chi)) return { ok: false, error: 'The model cannot be worked out at the starting values.' };
    var J = [], r = new Array(n);
    for (it = 0; it < maxIt; it++) {
      J.length = 0;
      for (var i = 0; i < n; i++) {
        model.grad(data.x[i], p, g);
        J.push(g.map(function (v) { return v * sw[i]; }));
        r[i] = sw[i] * (data.y[i] - model.f(data.x[i], p));
      }
      // column scales
      var D = new Array(k);
      for (var j = 0; j < k; j++) { var s = 0; for (i = 0; i < n; i++) s += J[i][j] * J[i][j]; D[j] = Math.sqrt(s) || 1; }
      var improved = false, step = null, newChi;
      for (var tries = 0; tries < 40; tries++) {
        var A = [], b = [];
        for (i = 0; i < n; i++) { A.push(J[i].map(function (v, jj) { return v / D[jj]; })); b.push(r[i]); }
        var sl = Math.sqrt(lam);
        for (j = 0; j < k; j++) { var row = new Array(k).fill(0); row[j] = sl; A.push(row); b.push(0); }
        var sol = qrLsq(A, b).x;
        step = sol.map(function (v, jj) { return v / D[jj]; });
        var pn = p.map(function (v, jj) { return v + step[jj]; });
        newChi = chiSq(model, data, pn, w);
        if (isFinite(newChi) && newChi <= chi) {
          var rel = (chi - newChi) / (chi || 1);
          var smallStep = step.every(function (v, jj) { return Math.abs(v) <= 1e-12 * (Math.abs(p[jj]) + 1e-12); });
          p = pn; lam = Math.max(lam / 10, 1e-15); improved = true;
          if ((rel < 1e-15 && it > 0) || smallStep || newChi === 0) { chi = newChi; return finish(); }
          chi = newChi;
          break;
        }
        lam *= 10;
        if (lam > 1e16) break;
      }
      if (!improved) { msg = 'stalled'; return finish(); }
    }
    msg = 'max';
    return finish();
    function finish() { return { ok: true, p: p, chi2: chi, iters: it + 1, msg: msg }; }
  }

  // Full fit: start, iterate the weights if x has uncertainties, then work out uncertainties and statistics.
  // opts: { start, weighting: 'none' | 'given' | 'relative', level }
  function fit(model, data, opts) {
    opts = opts || {};
    var n = data.x.length, k = model.params.length;
    if (n < k) return { ok: false, error: 'There are ' + n + ' points but the model has ' + k + ' parameters. A fit needs at least as many points as parameters.' };
    var weighted = !!(data.sy || data.sx) && opts.weighting !== 'none';
    var d = weighted ? data : { x: data.x, y: data.y, sy: null, sx: null };
    var p = (opts.start || []).slice(), w = weightsFor(model, d, p), res;
    if (w.some(function (v) { return !isFinite(v) || v <= 0; })) return { ok: false, error: 'Every point needs an uncertainty above zero when uncertainties are used.' };
    var total = 0;
    for (var outer = 0; outer < (d.sx ? 30 : 1); outer++) {
      res = lmCore(model, d, p, w, opts);
      if (!res.ok) return res;
      total += res.iters;
      var moved = res.p.some(function (v, j) { return Math.abs(v - p[j]) > 1e-10 * (Math.abs(v) + 1e-12); });
      p = res.p;
      if (!d.sx || (!moved && outer > 0)) break;
      w = weightsFor(model, d, p);
    }
    var fitted = new Array(n), resid = new Array(n), J = [], g = new Array(k), sw = w.map(Math.sqrt), i, j;
    for (i = 0; i < n; i++) {
      fitted[i] = model.f(d.x[i], p);
      resid[i] = d.y[i] - fitted[i];
      model.grad(d.x[i], p, g);
      J.push(g.map(function (v) { return v * sw[i]; }));
    }
    if (fitted.some(function (v) { return !isFinite(v); })) return { ok: false, error: 'The fitted curve cannot be worked out at every point.' };
    var Dc = [];
    for (j = 0; j < k; j++) { var s = 0; for (i = 0; i < n; i++) s += J[i][j] * J[i][j]; Dc[j] = Math.sqrt(s) || 1; }
    var qr = qrLsq(J.map(function (r) { return r.map(function (v, jj) { return v / Dc[jj]; }); }), new Array(n).fill(0));
    var Cs = invRtR(qr.R), Craw = null, ident = true;
    if (Cs) {
      Craw = Cs.map(function (r, a) { return r.map(function (v, b) { return v / (Dc[a] * Dc[b]); }); });
      // a parameter the data cannot pin down shows as a huge or broken variance
      var dmax = 0, dmin = Infinity;
      qr.R.forEach(function (r, a) { var v = Math.abs(r[a]); dmax = Math.max(dmax, v); dmin = Math.min(dmin, v); });
      if (!(dmin > dmax * 1e-13)) ident = false;
    } else ident = false;
    var chi2 = 0, ssr = 0, ybar = 0, wsum = 0;
    for (i = 0; i < n; i++) { chi2 += w[i] * resid[i] * resid[i]; ssr += resid[i] * resid[i]; ybar += w[i] * d.y[i]; wsum += w[i]; }
    ybar /= wsum;
    var sst = 0;
    for (i = 0; i < n; i++) sst += w[i] * (d.y[i] - ybar) * (d.y[i] - ybar);
    var dof = n - k, redchi = dof > 0 ? chi2 / dof : NaN;
    var mode = !weighted ? 'none' : opts.weighting === 'relative' ? 'relative' : 'given';
    var scale = mode === 'given' ? 1 : redchi, nuT = mode === 'given' ? Infinity : dof;
    var C = Craw && dof > 0 || (Craw && mode === 'given') ? Craw.map(function (r) { return r.map(function (v) { return v * scale; }); }) : null;
    if (C && C.some(function (r, a) { return !(r[a] >= 0) || !isFinite(r[a]); })) { C = null; ident = false; }
    var u = C ? C.map(function (r, a) { return Math.sqrt(r[a]); }) : p.map(function () { return NaN; });
    var corr = C ? C.map(function (r, a) { return r.map(function (v, b) { return u[a] > 0 && u[b] > 0 ? v / (u[a] * u[b]) : (a === b ? 1 : 0); }); }) : null;
    var level = opts.level || 0.95, kf = dof > 0 || mode === 'given' ? S.tFactor(level, nuT) : NaN;
    // information criteria (σ known: χ²; σ estimated from the scatter: n ln(χ²/n), with σ counted as a parameter)
    var K = mode === 'given' ? k : k + 1, aic, bic;
    if (mode === 'given') { aic = chi2 + 2 * K; bic = chi2 + K * Math.log(n); }
    else { var ll = n * Math.log(Math.max(chi2, 1e-300) / n); aic = ll + 2 * K; bic = ll + K * Math.log(n); }
    var aicc = n - K - 1 > 0 ? aic + 2 * K * (K + 1) / (n - K - 1) : Infinity;
    var norm = resid.map(function (r, a) { return r * sw[a]; });
    return {
      ok: true, p: p, u: u, C: C, Craw: Craw, corr: corr, identifiable: ident && !!C, mode: mode, weighted: weighted,
      n: n, k: k, dof: dof, chi2: chi2, ssr: ssr, redchi: redchi, s: dof > 0 ? Math.sqrt(ssr / dof) : NaN,
      sres: dof > 0 ? Math.sqrt(chi2 / dof) : NaN,
      pChi: mode === 'given' && dof > 0 ? S.chi2Upper(chi2, dof) : NaN,
      R2: sst > 0 ? 1 - chi2 / sst : NaN, R2adj: sst > 0 && dof > 0 ? 1 - (chi2 / dof) / (sst / (n - 1)) : NaN,
      aic: aic, aicc: aicc, bic: bic, K: K, level: level, kf: kf, nuT: nuT,
      fitted: fitted, resid: resid, norm: norm, w: w, iters: total, msg: res.msg, runs: runsTest(resid)
    };
  }

  // Wald–Wolfowitz runs test on the signs of the residuals: too few runs means a pattern the model misses.
  function runsTest(resid) {
    var signs = resid.filter(function (r) { return r !== 0; }).map(function (r) { return r > 0; });
    var n = signs.length, np = signs.filter(Boolean).length, nm = n - np;
    if (n < 10 || np < 2 || nm < 2) return null;
    var runs = 1;
    for (var i = 1; i < n; i++) if (signs[i] !== signs[i - 1]) runs++;
    var mu = 2 * np * nm / n + 1, v = (mu - 1) * (mu - 2) / (n - 1);
    var z = (runs - mu + 0.5) / Math.sqrt(v);   // continuity correction, one-sided (too few runs)
    return { runs: runs, expected: mu, z: z, p: S.normCdf(z) };
  }

  // ---------- starting values ----------
  // Try many starting points briefly and keep the best, then the caller fits from there.
  function multiStart(model, data, base, tries, seed) {
    var a = seed >>> 0 || 12345;
    function rnd() { a = (a + 0x6D2B79F5) >>> 0; var t = a; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    var w = data.x.map(function () { return 1; }), best = null, bestChi = Infinity;
    function tryP(p) {
      var c = chiSq(model, data, p, w);
      if (!isFinite(c)) return;
      var r = lmCore(model, data, p, w, { maxIt: 40 });
      if (r.ok && r.chi2 < bestChi) { bestChi = r.chi2; best = r.p; }
    }
    tryP(base);
    for (var t = 0; t < tries; t++) {
      tryP(base.map(function (v) {
        var mag = Math.pow(10, rnd() * 6 - 3), sgn = rnd() < 0.25 ? -1 : 1;
        return rnd() < 0.5 && v !== 0 ? v * (0.2 + rnd() * 5) : sgn * mag;
      }));
    }
    return best || base;
  }

  // ---------- using the fit ----------
  function sweep(lo, hi, n, logx) {
    var out = [];
    for (var i = 0; i <= n; i++) {
      var t = i / n;
      out.push(logx ? Math.exp(Math.log(lo) + t * (Math.log(hi) - Math.log(lo))) : lo + t * (hi - lo));
    }
    return out;
  }
  // Fitted curve with its confidence band and, where it can be defined, prediction band.
  function bands(model, r, xs, predVar) {
    var g = new Array(r.p.length);
    return xs.map(function (x) {
      var y = model.f(x, r.p), v = NaN;
      if (r.C) {
        model.grad(x, r.p, g);
        v = 0;
        for (var a = 0; a < g.length; a++) for (var b = 0; b < g.length; b++) v += g[a] * r.C[a][b] * g[b];
      }
      var cu = Math.sqrt(Math.max(v, 0)) * r.kf, pu = predVar != null ? Math.sqrt(Math.max(v, 0) + predVar) * r.kf : NaN;
      return { x: x, y: y, clo: y - cu, chi: y + cu, plo: y - pu, phi: y + pu };
    });
  }
  // Variance of a single new reading, for the prediction band.
  function predictionVariance(r, data) {
    if (r.mode === 'none') return r.dof > 0 ? r.ssr / r.dof : null;
    if (!data.sy || data.sx) return null;
    var s0 = data.sy[0];
    if (!data.sy.every(function (v) { return Math.abs(v - s0) <= 1e-12 * Math.abs(s0); })) return null;
    return s0 * s0 * (r.mode === 'relative' ? r.redchi : 1);
  }

  // Solve f(x) = y0 in [lo, hi]: the first crossing found from the low end.
  function solveX(model, p, y0, lo, hi) {
    var N = 600, prev = null, px = lo;
    for (var i = 0; i <= N; i++) {
      var x = lo + (hi - lo) * i / N, v = model.f(x, p) - y0;
      if (!isFinite(v)) { prev = null; continue; }
      if (v === 0) return x;
      if (prev != null && (prev < 0) !== (v < 0)) {
        var a = px, b = x, fa = prev;
        for (var it = 0; it < 100; it++) {
          var m = (a + b) / 2, fm = model.f(m, p) - y0;
          if ((fm < 0) === (fa < 0)) { a = m; fa = fm; } else b = m;
          if (Math.abs(b - a) <= 1e-13 * (Math.abs(a) + Math.abs(b) + 1e-300)) break;
        }
        var root = (a + b) / 2, fr = model.f(root, p) - y0;
        // A jump across a pole also changes sign: keep only a true crossing.
        if (isFinite(fr) && Math.abs(fr) <= 1e-6 * (Math.abs(y0) + Math.abs(prev) + Math.abs(v)) + 1e-12) return root;
      }
      prev = v; px = x;
    }
    return NaN;
  }
  // Highest (or lowest) point of the curve in [lo, hi].
  function extremum(model, p, lo, hi, wantMax) {
    var N = 800, best = -Infinity, bi = -1, sg = wantMax ? 1 : -1;
    for (var i = 0; i <= N; i++) { var v = sg * model.f(lo + (hi - lo) * i / N, p); if (v > best) { best = v; bi = i; } }
    if (bi < 0) return { x: NaN, y: NaN, edge: false };
    var a = lo + (hi - lo) * Math.max(0, bi - 1) / N, b = lo + (hi - lo) * Math.min(N, bi + 1) / N, gr = (Math.sqrt(5) - 1) / 2;
    for (var it = 0; it < 200; it++) {
      var c = b - gr * (b - a), d = a + gr * (b - a);
      if (sg * model.f(c, p) > sg * model.f(d, p)) b = d; else a = c;
      if (Math.abs(b - a) <= 1e-12 * (Math.abs(a) + Math.abs(b) + 1e-300)) break;
    }
    var x = (a + b) / 2;
    return { x: x, y: model.f(x, p), edge: bi === 0 || bi === N };
  }
  function area(model, p, a, b) {
    var N = 600, h = (b - a) / N, s = model.f(a, p) + model.f(b, p);
    for (var i = 1; i < N; i++) s += (i % 2 ? 4 : 2) * model.f(a + i * h, p);
    return s * h / 3;
  }

  // An answer as a function of the parameters, with its standard uncertainty from the covariance matrix.
  // q: { kind: 'expr' | 'y_at' | 'x_at' | 'max' | 'min' | 'maxy' | 'miny' | 'area', a, b, formula }
  function answerFn(model, q, range) {
    var lo = range[0], hi = range[1];
    if (q.kind === 'expr') {
      var pe = E.tryParse(q.formula || '');
      if (!pe.ok) return { error: pe.error };
      var bad = pe.vars.filter(function (v) { return model.params.indexOf(v) < 0; });
      if (bad.length) return { error: 'Use only the parameters of the model (' + model.params.join(', ') + '). Not known: ' + bad.join(', ') + '.' };
      var cf = E.compile(pe.tree, model.params);
      return { fn: function (p) { return cf(p); } };
    }
    if (q.kind === 'y_at') return { fn: function (p) { return model.f(q.a, p); } };
    if (q.kind === 'x_at') {
      var span = hi - lo || 1, anchor = null;
      // Look inside the data first, then beyond its end, then before its start. Once found, small changes
      // of the parameters (for the uncertainty) look near the same crossing.
      return { fn: function (p) {
        if (anchor != null) return solveX(model, p, q.a, anchor - span * 0.3, anchor + span * 0.3);
        var x = solveX(model, p, q.a, lo, hi);
        if (!isFinite(x)) x = solveX(model, p, q.a, hi, hi + 3 * span);
        if (!isFinite(x)) x = solveX(model, p, q.a, lo - span, lo);
        if (isFinite(x)) anchor = x;
        return x;
      } };
    }
    if (q.kind === 'max' || q.kind === 'min' || q.kind === 'maxy' || q.kind === 'miny') {
      var a = q.a != null ? q.a : lo, b = q.b != null ? q.b : hi, mx = q.kind === 'max' || q.kind === 'maxy';
      return { fn: function (p) { var e = extremum(model, p, a, b, mx); return q.kind === 'max' || q.kind === 'min' ? e.x : e.y; },
        edge: function (p) { return extremum(model, p, a, b, mx).edge; } };
    }
    if (q.kind === 'area') {
      var aa = q.a != null ? q.a : lo, bb = q.b != null ? q.b : hi;
      return { fn: function (p) { return area(model, p, aa, bb); } };
    }
    return { error: 'Unknown kind of answer.' };
  }
  function answer(model, r, q, range) {
    var af = answerFn(model, q, range);
    if (af.error) return { ok: false, error: af.error };
    var v = af.fn(r.p);
    if (!isFinite(v)) return { ok: false, error: q.kind === 'x_at' ? 'The curve does not reach that value near the data.' : 'This cannot be worked out from the fit.' };
    var k = r.p.length, g = new Array(k), uu = NaN;
    if (r.C) {
      for (var j = 0; j < k; j++) {
        var h = Math.max(Math.abs(r.p[j]) * 1e-6, (r.u[j] || 0) * 1e-3, 1e-12);
        var pp = r.p.slice(); pp[j] += h; var a = af.fn(pp);
        pp[j] = r.p[j] - h; var b = af.fn(pp);
        g[j] = (a - b) / (2 * h);
      }
      if (g.every(isFinite)) {
        uu = 0;
        for (var i2 = 0; i2 < k; i2++) for (var j2 = 0; j2 < k; j2++) uu += g[i2] * r.C[i2][j2] * g[j2];
        uu = Math.sqrt(Math.max(uu, 0));
      }
    }
    var U = uu * r.kf;
    return { ok: true, v: v, u: uu, U: U, lo: v - U, hi: v + U, edge: af.edge ? af.edge(r.p) : false };
  }

  // Akaike weights from AICc (or another criterion) for a list of fits.
  function akaikeWeights(vals) {
    var m = Math.min.apply(null, vals.filter(isFinite));
    var e = vals.map(function (v) { return isFinite(v) ? Math.exp(-(v - m) / 2) : 0; }), s = e.reduce(function (a, b) { return a + b; }, 0);
    return e.map(function (v) { return s > 0 ? v / s : 0; });
  }

  return {
    compileModel: compileModel, qrLsq: qrLsq, invRtR: invRtR, weightsFor: weightsFor, chiSq: chiSq, lmCore: lmCore, fit: fit,
    runsTest: runsTest, multiStart: multiStart, sweep: sweep, bands: bands, predictionVariance: predictionVariance,
    solveX: solveX, extremum: extremum, area: area, answer: answer, akaikeWeights: akaikeWeights
  };
});
