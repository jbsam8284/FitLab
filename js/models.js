/* JB Fit ready-made models. Each has a formula in x, its parameters, and a way to find starting values
   from the data, so the fit starts close to the answer. The formula is written with x and the page swaps
   in the name of the x variable. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./fit.js'));
  else root.FLModels = factory(root.FLFit);
})(typeof self !== 'undefined' ? self : this, function (F) {
  'use strict';

  // Straight least squares on basis functions (used for starting values only).
  function linFit(basis, xs, ys) {
    var A = xs.map(function (x) { return basis.map(function (b) { return b(x); }); });
    if (A.some(function (r) { return r.some(function (v) { return !isFinite(v); }); })) return null;
    var c = F.qrLsq(A, ys).x, ssr = 0;
    xs.forEach(function (x, i) { var f = 0; basis.forEach(function (b, j) { f += c[j] * b(x); }); ssr += (ys[i] - f) * (ys[i] - f); });
    return isFinite(ssr) ? { c: c, ssr: ssr } : null;
  }
  // Try each value of the nonlinear parameters on a grid; the others come from straight least squares.
  function gridSearch(grids, basisFor, xs, ys, build) {
    var best = null;
    function rec(i, vals) {
      if (i === grids.length) {
        var lf = linFit(basisFor(vals), xs, ys);
        if (lf && (!best || lf.ssr < best.ssr)) best = { ssr: lf.ssr, p: build(vals, lf.c) };
        return;
      }
      grids[i].forEach(function (v) { rec(i + 1, vals.concat([v])); });
    }
    rec(0, []);
    return best ? best.p : null;
  }
  function logspace(a, b, n) { var out = []; for (var i = 0; i < n; i++) out.push(a * Math.pow(b / a, i / (n - 1))); return out; }
  function linspace(a, b, n) { var out = []; for (var i = 0; i < n; i++) out.push(a + (b - a) * i / (n - 1)); return out; }
  function range(xs) { var lo = Math.min.apply(null, xs), hi = Math.max.apply(null, xs); return { lo: lo, hi: hi, span: hi - lo || Math.abs(hi) || 1 }; }
  function one() { return 1; }
  function id(x) { return x; }
  function sq(x) { return x * x; }
  function cube(x) { return x * x * x; }

  var MODELS = [
    { id: 'line', name: 'Straight line', formula: 'a + b*x', params: ['a', 'b'], linear: true,
      help: 'a is where the line crosses x = 0, b is the slope.',
      guess: function (xs, ys) { return linFit([one, id], xs, ys).c; } },
    { id: 'prop', name: 'Straight line through zero', formula: 'b*x', params: ['b'], linear: true,
      help: 'y is proportional to x; b is the slope.',
      guess: function (xs, ys) { return linFit([id], xs, ys).c; } },
    { id: 'quad', name: 'Quadratic', formula: 'a + b*x + c*x^2', params: ['a', 'b', 'c'], linear: true,
      help: 'A curve with one bend: a hill (c below zero) or a valley (c above zero).',
      guess: function (xs, ys) { return linFit([one, id, sq], xs, ys).c; } },
    { id: 'cubic', name: 'Cubic', formula: 'a + b*x + c*x^2 + d*x^3', params: ['a', 'b', 'c', 'd'], linear: true,
      help: 'A curve that can bend twice.',
      guess: function (xs, ys) { return linFit([one, id, sq, cube], xs, ys).c; } },
    { id: 'quadzero', name: 'Quadratic through zero', formula: 'b*x + c*x^2', params: ['b', 'c'], linear: true,
      help: 'Starts at zero and bends, such as a distance that grows with speed and speed squared.',
      guess: function (xs, ys) { return linFit([id, sq], xs, ys).c; } },
    { id: 'exp', name: 'Exponential growth or decay', formula: 'A*exp(k*x)', params: ['A', 'k'],
      help: 'Grows (k above zero) or falls (k below zero) by the same factor in each step of x.',
      guess: function (xs, ys) {
        var px = [], py = [];
        xs.forEach(function (x, i) { if (ys[i] > 0) { px.push(x); py.push(Math.log(ys[i])); } });
        if (px.length >= 2) { var c = linFit([one, id], px, py).c; return [Math.exp(c[0]), c[1]]; }
        return [ys[0] || 1, 0];
      } },
    { id: 'decay', name: 'Exponential approach to a level', formula: 'C + A*exp(-x/τ)', params: ['C', 'A', 'τ'],
      help: 'Settles to the level C with time constant τ, as in cooling, charging or draining.',
      guess: function (xs, ys) {
        var r = range(xs);
        return gridSearch([logspace(r.span / 100, r.span * 10, 60)], function (v) {
          return [one, function (x) { return Math.exp(-(x - r.lo) / v[0]); }];
        }, xs, ys, function (v, c) { return [c[0], c[1] * Math.exp(r.lo / v[0]), v[0]]; });
      } },
    { id: 'power', name: 'Power law', formula: 'A*x^n', params: ['A', 'n'], positiveX: true,
      help: 'A straight line on log–log paper; n is the power.',
      guess: function (xs, ys) {
        var px = [], py = [];
        xs.forEach(function (x, i) { if (x > 0 && ys[i] > 0) { px.push(Math.log(x)); py.push(Math.log(ys[i])); } });
        if (px.length >= 2) { var c = linFit([one, id], px, py).c; return [Math.exp(c[0]), c[1]]; }
        return [1, 1];
      } },
    { id: 'log', name: 'Logarithmic', formula: 'a + b*ln(x)', params: ['a', 'b'], linear: true, positiveX: true,
      help: 'Rises quickly at first and then more and more slowly.',
      guess: function (xs, ys) { return linFit([one, Math.log], xs, ys).c; } },
    { id: 'sat', name: 'Saturation curve', formula: 'M*x/(K + x)', params: ['M', 'K'],
      help: 'Rises towards the ceiling M; K is the x at which it reaches half of M.',
      guess: function (xs, ys) {
        var r = range(xs);
        return gridSearch([logspace(Math.max(r.span, r.hi) / 200, Math.max(r.span, r.hi) * 20, 80)], function (v) {
          return [function (x) { return x / (v[0] + x); }];
        }, xs, ys, function (v, c) { return [c[0], v[0]]; });
      } },
    { id: 'logistic', name: 'S-shaped (logistic) curve', formula: 'L/(1 + exp(-k*(x - x_0)))', params: ['L', 'k', 'x_0'],
      help: 'Slow start, fast middle and levelling off at L; x₀ is the midpoint.',
      guess: function (xs, ys) {
        var r = range(xs);
        return gridSearch([linspace(r.lo - r.span * 0.5, r.hi + r.span * 0.5, 30), logspace(0.5 / r.span, 50 / r.span, 25).concat(logspace(0.5 / r.span, 50 / r.span, 25).map(function (v) { return -v; }))],
          function (v) { return [function (x) { return 1 / (1 + Math.exp(-v[1] * (x - v[0]))); }]; },
          xs, ys, function (v, c) { return [c[0], v[1], v[0]]; });
      } },
    { id: 'gauss', name: 'Bell curve (Gaussian)', formula: 'A*exp(-(x - μ)^2/(2*σ^2))', params: ['A', 'μ', 'σ'],
      help: 'A single peak of height A at μ; σ sets its width.',
      guess: function (xs, ys) {
        var r = range(xs);
        return gridSearch([linspace(r.lo, r.hi, 40), logspace(r.span / 60, r.span * 2, 30)], function (v) {
          return [function (x) { return Math.exp(-(x - v[0]) * (x - v[0]) / (2 * v[1] * v[1])); }];
        }, xs, ys, function (v, c) { return [c[0], v[0], v[1]]; });
      } },
    { id: 'gaussc', name: 'Bell curve on a baseline', formula: 'C + A*exp(-(x - μ)^2/(2*σ^2))', params: ['C', 'A', 'μ', 'σ'],
      help: 'A peak standing on a flat baseline C.',
      guess: function (xs, ys) {
        var r = range(xs);
        return gridSearch([linspace(r.lo, r.hi, 40), logspace(r.span / 60, r.span * 2, 30)], function (v) {
          return [one, function (x) { return Math.exp(-(x - v[0]) * (x - v[0]) / (2 * v[1] * v[1])); }];
        }, xs, ys, function (v, c) { return [c[0], c[1], v[0], v[1]]; });
      } },
    { id: 'lorentz', name: 'Sharp peak (Lorentzian)', formula: 'A*γ^2/((x - x_0)^2 + γ^2)', params: ['A', 'x_0', 'γ'],
      help: 'A peak with wider tails than the bell curve; γ is half its width at half height.',
      guess: function (xs, ys) {
        var r = range(xs);
        return gridSearch([linspace(r.lo, r.hi, 40), logspace(r.span / 100, r.span * 2, 30)], function (v) {
          return [function (x) { return v[1] * v[1] / ((x - v[0]) * (x - v[0]) + v[1] * v[1]); }];
        }, xs, ys, function (v, c) { return [c[0], v[0], v[1]]; });
      } },
    { id: 'sine', name: 'Wave (sine)', formula: 'C + A*sin(2*pi*x/T + φ)', params: ['C', 'A', 'T', 'φ'],
      help: 'Repeats every T; A is half the swing, C the middle level.',
      guess: function (xs, ys) {
        var r = range(xs);
        return gridSearch([logspace(r.span / (xs.length / 2), r.span * 3, 200)], function (v) {
          return [one, function (x) { return Math.sin(2 * Math.PI * x / v[0]); }, function (x) { return Math.cos(2 * Math.PI * x / v[0]); }];
        }, xs, ys, function (v, c) { return [c[0], Math.sqrt(c[1] * c[1] + c[2] * c[2]), v[0], Math.atan2(c[2], c[1])]; });
      } },
    { id: 'damped', name: 'Dying wave (damped oscillation)', formula: 'C + A*exp(-x/τ)*sin(2*pi*x/T + φ)', params: ['C', 'A', 'τ', 'T', 'φ'],
      help: 'A wave that dies away with time constant τ, such as a vehicle suspension after a bump.',
      guess: function (xs, ys) {
        var r = range(xs);
        return gridSearch([logspace(r.span / (xs.length / 2), r.span * 2, 80), logspace(r.span / 10, r.span * 20, 12)], function (v) {
          return [one, function (x) { return Math.exp(-(x - r.lo) / v[1]) * Math.sin(2 * Math.PI * x / v[0]); }, function (x) { return Math.exp(-(x - r.lo) / v[1]) * Math.cos(2 * Math.PI * x / v[0]); }];
        }, xs, ys, function (v, c) { var e = Math.exp(r.lo / v[1]); return [c[0], Math.sqrt(c[1] * c[1] + c[2] * c[2]) * e, v[1], v[0], Math.atan2(c[2], c[1])]; });
      } },
    { id: 'custom', name: 'Your own formula', formula: '', params: [], custom: true,
      help: 'Type any formula in x. Every other name in it is a parameter to fit.' }
  ];

  function byId(id) { for (var i = 0; i < MODELS.length; i++) if (MODELS[i].id === id) return MODELS[i]; return null; }
  // The formula with the x variable's own name.
  function formulaFor(m, xName) { return m.formula.replace(/\bx\b/g, xName); }

  return { MODELS: MODELS, byId: byId, formulaFor: formulaFor, linFit: linFit, gridSearch: gridSearch };
});
