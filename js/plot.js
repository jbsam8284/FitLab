/* JB Fit figures: data with error bars, fitted curves, bands, a residual panel, legend and a results box,
   drawn as SVG with no chart library. The same drawing is used on screen and for the exported SVG and PNG.
   Every element carries a class, so the page can recolour it for the dark theme, and its own colours,
   so the exported file looks right anywhere. */
(function (root) {
  'use strict';

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function f2(v) { return (Math.round(v * 100) / 100).toString(); }

  var FONTS = {
    sans: 'Arial, Helvetica, "Liberation Sans", sans-serif',
    serif: '"Times New Roman", Times, "Liberation Serif", serif',
    system: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'
  };
  var COLOR = { fit: '#c2410c', band: '#c2410c', pband: '#c2410c', data: '#1f2933', grid: '#e3e6ea', axis: '#30363d', text: '#1f2933',
    others: ['#1d6fb8', '#2a9d55', '#8a4fc4', '#c99a06', '#d0457a', '#4b5563'] };
  var MONO = { fit: '#000000', band: '#000000', pband: '#000000', data: '#000000', grid: '#e6e6e6', axis: '#000000', text: '#000000',
    others: ['#000000', '#000000', '#000000', '#000000', '#000000', '#000000'] };
  var DASHES = ['6 4', '2 3', '8 3 2 3', '12 4', '3 6', '1 2'];

  // Tidy tick values covering lo..hi.
  function ticks(lo, hi, n) {
    var span = hi - lo;
    if (!(span > 0)) return { step: 1, list: [lo] };
    var raw = span / (n || 5), p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
    var step = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
    var list = [], start = Math.ceil(lo / step - 1e-9) * step;
    for (var v = start; v <= hi + step * 1e-9; v += step) list.push(Math.abs(v) < step * 1e-9 ? 0 : v);
    return { step: step, list: list };
  }
  function tickText(v, step) {
    if (v === 0) return '0';
    var a = Math.abs(v);
    if (a >= 1e6 || a < 1e-4) {
      var e = Math.floor(Math.log10(a)), mant = v / Math.pow(10, e);
      var dec = Math.max(0, Math.min(4, Math.round(Math.log10(Math.pow(10, e) / step))));
      return mant.toFixed(dec) + '×10' + sup(e);
    }
    var d = 0;
    while (d < 10 && Math.abs(step * Math.pow(10, d) - Math.round(step * Math.pow(10, d))) > 1e-6 * step * Math.pow(10, d)) d++;
    return v.toFixed(Math.min(10, d)).replace('-', '−');
  }
  function sup(e) { return String(e).split('').map(function (ch) { return { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' }[ch]; }).join(''); }
  function logTicks(lo, hi) {
    var a = Math.floor(Math.log10(lo)), b = Math.ceil(Math.log10(hi)), major = [], minor = [];
    var many = b - a > 6, every = Math.ceil((b - a) / 6);
    for (var e = a; e <= b; e++) {
      var v = Math.pow(10, e);
      if (v >= lo * 0.999 && v <= hi * 1.001 && (!many || (e - a) % every === 0)) major.push(v);
      for (var k = 2; k <= 9; k++) { var w = k * v; if (w >= lo && w <= hi) minor.push(w); }
    }
    // few decades: label 2 and 5 as well
    if (b - a <= 1) minor.forEach(function (w) { var k = Math.round(w / Math.pow(10, Math.floor(Math.log10(w) + 1e-9))); if (k === 2 || k === 5) major.push(w); });
    major.sort(function (p, q) { return p - q; });
    return { major: major, minor: minor };
  }
  function logText(v) {
    var e = Math.floor(Math.log10(v) + 1e-9), m = Math.round(v / Math.pow(10, e));
    if (e >= -3 && e <= 4) return String(Number(v.toPrecision(3)));
    return (m === 1 ? '' : m + '×') + '10' + sup(e);
  }
  // A range with a little room on each side.
  function niceRange(vals, log, pad) {
    var v = vals.filter(function (x) { return isFinite(x) && (!log || x > 0); });
    if (!v.length) return log ? [1, 10] : [0, 1];
    var lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
    if (log) {
      var a = Math.log10(lo), b = Math.log10(hi), s = (b - a) || 1;
      return [Math.pow(10, a - s * (pad || 0.05)), Math.pow(10, b + s * (pad || 0.05))];
    }
    var span = hi - lo || Math.abs(hi) || 1;
    return [lo - span * (pad || 0.05), hi + span * (pad || 0.05)];
  }

  function markerPath(shape, x, y, r) {
    if (shape === 'square') return 'M' + f2(x - r) + ' ' + f2(y - r) + 'h' + f2(2 * r) + 'v' + f2(2 * r) + 'h' + f2(-2 * r) + 'z';
    if (shape === 'triangle') return 'M' + f2(x) + ' ' + f2(y - r * 1.15) + 'L' + f2(x + r * 1.05) + ' ' + f2(y + r * 0.75) + 'L' + f2(x - r * 1.05) + ' ' + f2(y + r * 0.75) + 'z';
    if (shape === 'diamond') return 'M' + f2(x) + ' ' + f2(y - r * 1.25) + 'L' + f2(x + r * 1.1) + ' ' + f2(y) + 'L' + f2(x) + ' ' + f2(y + r * 1.25) + 'L' + f2(x - r * 1.1) + ' ' + f2(y) + 'z';
    return 'M' + f2(x - r) + ' ' + f2(y) + 'a' + f2(r) + ' ' + f2(r) + ' 0 1 0 ' + f2(2 * r) + ' 0a' + f2(r) + ' ' + f2(r) + ' 0 1 0 ' + f2(-2 * r) + ' 0z';
  }

  // spec: see JB Fit app.js. Returns { svg, width, height }.
  function figure(spec) {
    var W = spec.width || 640, H = spec.height || 420, fs = spec.fontSize || 13, font = FONTS[spec.font] || FONTS.sans;
    var C = spec.mono ? MONO : COLOR, logx = !!spec.logx, logy = !!spec.logy;
    var pts = (spec.points || []).filter(function (p) { return isFinite(p.x) && isFinite(p.y) && (!logx || p.x > 0) && (!logy || p.y > 0); });
    var res = spec.residuals || null;
    // ranges
    var xs = [], ys = [];
    pts.forEach(function (p) {
      xs.push(p.x); ys.push(p.y);
      if (spec.errorBars !== false) {
        if (p.sx > 0) { xs.push(p.x - p.sx, p.x + p.sx); }
        if (p.sy > 0) { ys.push(p.y - p.sy, p.y + p.sy); }
      }
    });
    (spec.extraX || []).forEach(function (v) { xs.push(v); });
    var xr = spec.xlim && spec.xlim[0] != null && spec.xlim[1] != null && spec.xlim[1] > spec.xlim[0] ? spec.xlim.slice() : niceRange(xs, logx, 0.04);
    if (spec.xFromZero && !logx && xr[0] > 0 && xr[0] < (xr[1] - xr[0]) * 0.6) xr[0] = 0;
    (spec.curves || []).forEach(function (c) { c.pts.forEach(function (q) { if (q.x >= xr[0] && q.x <= xr[1]) ys.push(q.y); }); });
    (spec.bands || []).forEach(function (b) { b.pts.forEach(function (q) { if (q.x >= xr[0] && q.x <= xr[1]) { ys.push(q.lo, q.hi); } }); });
    var yr = spec.ylim && spec.ylim[0] != null && spec.ylim[1] != null && spec.ylim[1] > spec.ylim[0] ? spec.ylim.slice() : niceRange(ys, logy, 0.06);
    if (spec.yFromZero && !logy && yr[0] > 0 && yr[0] < (yr[1] - yr[0]) * 0.6) yr[0] = 0;
    // ticks first, to size the margins
    var tkx = logx ? null : ticks(xr[0], xr[1], W < 420 ? 4 : 6), tky = logy ? null : ticks(yr[0], yr[1], H < 300 ? 4 : 6);
    var lgx = logx ? logTicks(xr[0], xr[1]) : null, lgy = logy ? logTicks(yr[0], yr[1]) : null;
    var yLabels = logy ? lgy.major.map(logText) : tky.list.map(function (v) { return tickText(v, tky.step); });
    var rTicks = null, rLabels = [];
    if (res) {
      var rv = [];
      res.pts.forEach(function (q) { rv.push(q.r); if (q.s > 0) { rv.push(q.r - q.s, q.r + q.s); } });
      var rm = Math.max.apply(null, rv.map(Math.abs).filter(isFinite).concat([1e-300])) * 1.15;
      res.range = [-rm, rm];
      rTicks = ticks(-rm, rm, 3);
      rLabels = rTicks.list.map(function (v) { return tickText(v, rTicks.step); });
    }
    var cw = fs * 0.56, maxLab = Math.max.apply(null, yLabels.concat(rLabels).map(function (s) { return s.length; }).concat([1]));
    var L = Math.round(maxLab * cw + fs * 0.6 + (spec.ylabel ? fs * 1.9 : fs * 0.4) + 6);
    var R = Math.round(fs * 1.1), T = Math.round(spec.title ? fs * 2.4 : fs * 0.9), B = Math.round(fs * 1.4 + 8 + (spec.xlabel ? fs * 1.5 : 0));
    var resH = res ? Math.round((H - T - B) * 0.26) : 0, gap = res ? Math.round(fs * 0.7) : 0;
    var pw = W - L - R, ph = H - T - B - resH - gap;
    if (pw < 60 || ph < 40) { pw = Math.max(pw, 60); ph = Math.max(ph, 40); }
    // Legend and results box: inside the emptiest corner, or above the plot when they would cover the data.
    var lines = [];
    if (spec.legend !== false) {
      if (pts.some(function (p) { return !p.out; })) lines.push({ t: 'data', label: spec.dataLabel || 'Data' });
      (spec.curves || []).forEach(function (c, ci) { if (c.label) lines.push({ t: 'curve', c: c, ci: ci, label: c.label }); });
      (spec.bands || []).forEach(function (b) { if (b.label) lines.push({ t: b.kind === 'pred' ? 'pband' : 'band', label: b.label }); });
    }
    var box = spec.box || [], leg = null;
    if (lines.length || box.length) {
      var lh = fs * 1.35, sw2 = fs * 2.2;
      var widths = lines.map(function (l) { return sw2 + fs * 0.5 + l.label.length * cw; }).concat(box.map(function (s) { return s.length * cw; }));
      var bw = Math.min(pw * 0.92, Math.max.apply(null, widths) + fs * 1.1), bh = (lines.length + box.length) * lh + fs * 0.6 + (lines.length && box.length ? fs * 0.3 : 0);
      var corners = [[L + fs * 0.5, T + fs * 0.5], [L + pw - bw - fs * 0.5, T + fs * 0.5], [L + fs * 0.5, T + ph - bh - fs * 0.5], [L + pw - bw - fs * 0.5, T + ph - bh - fs * 0.5]];
      var pick = 0, bestN = Infinity, mr0 = (spec.markerSize || 1) * fs * 0.3;
      var pref = spec.legendPos === 'tl' ? 0 : spec.legendPos === 'tr' ? 1 : spec.legendPos === 'bl' ? 2 : spec.legendPos === 'br' ? 3 : -1;
      if (pref >= 0) { pick = pref; bestN = 0; }
      else corners.forEach(function (c, i) {
        var n = 0;
        pts.forEach(function (p) { var px = X(p.x), py = Y(p.y); if (px >= c[0] - mr0 && px <= c[0] + bw + mr0 && py >= c[1] - mr0 && py <= c[1] + bh + mr0) n += 3; });
        (spec.curves || []).concat(spec.bands || []).forEach(function (cv) { cv.pts.forEach(function (q, qi) { if (qi % 3) return; [q.y, q.lo, q.hi].forEach(function (v) { if (v == null || !isFinite(v)) return; var px = X(q.x), py = Y(v); if (px >= c[0] && px <= c[0] + bw && py >= c[1] && py <= c[1] + bh) n += 1; }); }); });
        if (n < bestN) { bestN = n; pick = i; }
      });
      var outside = spec.legendPos === 'out' || (pref < 0 && (bestN > 4 || bw > pw * 0.7 || bh > ph * 0.6));
      if (!outside) leg = { inside: true, x: corners[pick][0], y: corners[pick][1], w: bw, h: bh, lh: lh, sw2: sw2 };
      else {
        // Flow the entries in rows across the top, above the plot.
        var items = lines.map(function (l) { return { l: l, w: sw2 + fs * 0.45 + l.label.length * cw + fs * 1.1 }; })
          .concat(box.map(function (s) { return { s: s, w: s.length * cw + fs * 1.1 }; }));
        var rows = [[]], rowW = 0;
        items.forEach(function (it, ii) {
          var firstBox = it.s && ii === lines.length && lines.length;
          if ((firstBox || rowW + it.w > pw) && rows[rows.length - 1].length) { rows.push([]); rowW = 0; }
          rows[rows.length - 1].push(it); rowW += it.w;
        });
        var legH = rows.length * lh + fs * 0.25;
        leg = { inside: false, x: L, y: T, rows: rows, lh: lh, sw2: sw2 };
        T += Math.round(legH + fs * 0.2);
        ph = H - T - B - resH - gap;
        if (ph < 40) ph = 40;
      }
    }
    function X(v) { return L + (logx ? (Math.log10(v) - Math.log10(xr[0])) / (Math.log10(xr[1]) - Math.log10(xr[0])) : (v - xr[0]) / (xr[1] - xr[0])) * pw; }
    function Y(v) { return T + ph - (logy ? (Math.log10(v) - Math.log10(yr[0])) / (Math.log10(yr[1]) - Math.log10(yr[0])) : (v - yr[0]) / (yr[1] - yr[0])) * ph; }
    var rT = T + ph + gap;
    function RY(v) { return rT + resH - (v - res.range[0]) / (res.range[1] - res.range[0]) * resH; }
    var sw = Math.max(1, fs / 13), tickLen = Math.round(fs * 0.35), inward = spec.ticksIn ? -1 : 1;
    var o = [];
    var idp = 'f' + Math.random().toString(36).slice(2, 8);
    o.push('<svg xmlns="http://www.w3.org/2000/svg" class="fig" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" font-family=\'' + font + '\' font-size="' + fs + '" role="img" aria-label="' + esc(spec.aria || spec.title || 'Graph') + '">');
    o.push('<defs><clipPath id="' + idp + 'c"><rect x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '"/></clipPath>' +
      (res ? '<clipPath id="' + idp + 'r"><rect x="' + L + '" y="' + rT + '" width="' + pw + '" height="' + resH + '"/></clipPath>' : '') + '</defs>');
    o.push('<rect class="fig-bg" x="0" y="0" width="' + W + '" height="' + H + '" fill="#ffffff"/>');
    if (spec.title) o.push('<text class="fig-text fig-title" x="' + f2(L + pw / 2) + '" y="' + f2(fs * 1.45) + '" text-anchor="middle" font-size="' + f2(fs * 1.15) + '" font-weight="600" fill="' + C.text + '">' + esc(spec.title) + '</text>');
    // grid and ticks, x
    var xTickVals = logx ? lgx.major : tkx.list;
    function xGrid(y0, h, labels) {
      if (spec.grid !== false) xTickVals.forEach(function (v) { o.push('<line class="fig-grid" x1="' + f2(X(v)) + '" x2="' + f2(X(v)) + '" y1="' + y0 + '" y2="' + (y0 + h) + '" stroke="' + C.grid + '" stroke-width="' + f2(sw * 0.8) + '"/>'); });
      xTickVals.forEach(function (v) {
        o.push('<line class="fig-axis" x1="' + f2(X(v)) + '" x2="' + f2(X(v)) + '" y1="' + (y0 + h) + '" y2="' + (y0 + h + inward * tickLen) + '" stroke="' + C.axis + '" stroke-width="' + f2(sw) + '"/>');
        if (labels) o.push('<text class="fig-text" x="' + f2(X(v)) + '" y="' + f2(y0 + h + tickLen * Math.max(inward, 0) + fs * 1.1) + '" text-anchor="middle" fill="' + C.text + '">' + esc(logx ? logText(v) : tickText(v, tkx.step)) + '</text>');
      });
      if (logx) lgx.minor.forEach(function (v) { o.push('<line class="fig-axis" x1="' + f2(X(v)) + '" x2="' + f2(X(v)) + '" y1="' + (y0 + h) + '" y2="' + (y0 + h + inward * tickLen * 0.55) + '" stroke="' + C.axis + '" stroke-width="' + f2(sw * 0.8) + '"/>'); });
    }
    xGrid(T, ph, !res);
    // y
    var yTickVals = logy ? lgy.major : tky.list;
    if (spec.grid !== false) yTickVals.forEach(function (v) { o.push('<line class="fig-grid" x1="' + L + '" x2="' + (L + pw) + '" y1="' + f2(Y(v)) + '" y2="' + f2(Y(v)) + '" stroke="' + C.grid + '" stroke-width="' + f2(sw * 0.8) + '"/>'); });
    yTickVals.forEach(function (v, i) {
      o.push('<line class="fig-axis" x1="' + L + '" x2="' + (L - inward * tickLen) + '" y1="' + f2(Y(v)) + '" y2="' + f2(Y(v)) + '" stroke="' + C.axis + '" stroke-width="' + f2(sw) + '"/>');
      o.push('<text class="fig-text" x="' + f2(L - tickLen * Math.max(inward, 0) - fs * 0.35) + '" y="' + f2(Y(v) + fs * 0.35) + '" text-anchor="end" fill="' + C.text + '">' + esc(yLabels[i]) + '</text>');
    });
    if (logy) lgy.minor.forEach(function (v) { o.push('<line class="fig-axis" x1="' + L + '" x2="' + (L - inward * tickLen * 0.55) + '" y1="' + f2(Y(v)) + '" y2="' + f2(Y(v)) + '" stroke="' + C.axis + '" stroke-width="' + f2(sw * 0.8) + '"/>'); });
    if (spec.ylabel) o.push('<text class="fig-text" transform="translate(' + f2(fs * 1.1) + ' ' + f2(T + (ph + (res ? gap + resH : 0)) / 2) + ') rotate(-90)" text-anchor="middle" fill="' + C.text + '">' + esc(spec.ylabel) + '</text>');
    // bands
    o.push('<g clip-path="url(#' + idp + 'c)">');
    (spec.bands || []).forEach(function (b, bi) {
      var ok = b.pts.filter(function (q) { return isFinite(q.lo) && isFinite(q.hi) && (!logy || (q.lo > 0 && q.hi > 0)) && (!logx || q.x > 0); });
      if (ok.length < 2) return;
      var d = 'M' + ok.map(function (q) { return f2(X(q.x)) + ' ' + f2(Y(q.hi)); }).join('L') + 'L' + ok.slice().reverse().map(function (q) { return f2(X(q.x)) + ' ' + f2(Y(q.lo)); }).join('L') + 'Z';
      var col = b.kind === 'pred' ? C.pband : C.band;
      if (b.kind === 'pred') {
        o.push('<path class="fig-pband" d="' + 'M' + ok.map(function (q) { return f2(X(q.x)) + ' ' + f2(Y(q.hi)); }).join('L') + '" fill="none" stroke="' + col + '" stroke-width="' + f2(sw) + '" stroke-dasharray="4 3" opacity="0.75"/>');
        o.push('<path class="fig-pband" d="' + 'M' + ok.map(function (q) { return f2(X(q.x)) + ' ' + f2(Y(q.lo)); }).join('L') + '" fill="none" stroke="' + col + '" stroke-width="' + f2(sw) + '" stroke-dasharray="4 3" opacity="0.75"/>');
      } else o.push('<path class="fig-band" d="' + d + '" fill="' + (spec.mono ? '#000000' : col) + '" fill-opacity="' + (spec.mono ? 0.14 : 0.18) + '" stroke="none"/>');
    });
    // curves
    (spec.curves || []).forEach(function (c, ci) {
      var segs = [], cur = [];
      c.pts.forEach(function (q) {
        var ok = isFinite(q.y) && (!logy || q.y > 0) && (!logx || q.x > 0);
        if (ok) { var py = Y(q.y); if (py < -H * 4 || py > H * 5) ok = false; }
        if (ok) cur.push(f2(X(q.x)) + ' ' + f2(Y(q.y))); else if (cur.length) { segs.push(cur); cur = []; }
      });
      if (cur.length) segs.push(cur);
      var col = c.main ? C.fit : C.others[(c.idx != null ? c.idx : ci) % C.others.length];
      var dash = c.main ? '' : (spec.mono ? DASHES[(c.idx != null ? c.idx : ci) % DASHES.length] : (c.dash || ''));
      segs.forEach(function (s) { if (s.length > 1) o.push('<path class="fig-curve' + (c.main ? ' fig-fit' : ' fig-other fig-o' + ((c.idx != null ? c.idx : ci) % 6)) + '" d="M' + s.join('L') + '" fill="none" stroke="' + col + '" stroke-width="' + f2(sw * (c.main ? 2 : 1.6)) + '"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + ' stroke-linejoin="round"/>'); });
    });
    o.push('</g>');
    // data
    var mr = (spec.markerSize || 1) * fs * 0.3, shape = spec.marker || 'circle', open = !!spec.openMarkers;
    pts.forEach(function (p) {
      var px = X(p.x), py = Y(p.y), cls = p.out ? 'fig-out' : 'fig-data', col = C.data;
      if (spec.errorBars !== false) {
        var cap = mr * 0.9;
        if (p.sy > 0) {
          var y1 = logy ? (p.y - p.sy > 0 ? Y(p.y - p.sy) : T + ph) : Y(p.y - p.sy), y2 = Y(p.y + p.sy);
          y1 = Math.min(y1, T + ph + 2); y2 = Math.max(y2, T - 2);
          o.push('<path class="fig-err ' + cls + '" d="M' + f2(px) + ' ' + f2(y1) + 'V' + f2(y2) + 'M' + f2(px - cap) + ' ' + f2(y1) + 'h' + f2(2 * cap) + 'M' + f2(px - cap) + ' ' + f2(y2) + 'h' + f2(2 * cap) + '" stroke="' + col + '" stroke-width="' + f2(sw) + '" fill="none"' + (p.out ? ' opacity="0.45"' : '') + '/>');
        }
        if (p.sx > 0) {
          var x1 = logx ? (p.x - p.sx > 0 ? X(p.x - p.sx) : L) : X(p.x - p.sx), x2 = X(p.x + p.sx);
          o.push('<path class="fig-err ' + cls + '" d="M' + f2(x1) + ' ' + f2(py) + 'H' + f2(x2) + 'M' + f2(x1) + ' ' + f2(py - cap) + 'v' + f2(2 * cap) + 'M' + f2(x2) + ' ' + f2(py - cap) + 'v' + f2(2 * cap) + '" stroke="' + col + '" stroke-width="' + f2(sw) + '" fill="none"' + (p.out ? ' opacity="0.45"' : '') + '/>');
        }
      }
      if (p.out) o.push('<path class="fig-out" d="' + markerPath(shape, px, py, mr) + '" fill="#ffffff" stroke="' + col + '" stroke-width="' + f2(sw) + '" stroke-dasharray="2 2"><title>Left out of the fit</title></path>');
      else o.push('<path class="fig-data' + (open ? ' fig-open' : '') + '" d="' + markerPath(shape, px, py, mr) + '" fill="' + (open ? '#ffffff' : col) + '" stroke="' + col + '" stroke-width="' + f2(sw) + '"/>');
    });
    // frame
    o.push('<rect class="fig-frame" x="' + L + '" y="' + T + '" width="' + pw + '" height="' + ph + '" fill="none" stroke="' + C.axis + '" stroke-width="' + f2(sw) + '"/>');
    // residual panel
    if (res) {
      xGrid(rT, resH, true);
      rTicks.list.forEach(function (v, i) {
        if (spec.grid !== false) o.push('<line class="fig-grid" x1="' + L + '" x2="' + (L + pw) + '" y1="' + f2(RY(v)) + '" y2="' + f2(RY(v)) + '" stroke="' + C.grid + '" stroke-width="' + f2(sw * 0.8) + '"/>');
        o.push('<line class="fig-axis" x1="' + L + '" x2="' + (L - inward * tickLen) + '" y1="' + f2(RY(v)) + '" y2="' + f2(RY(v)) + '" stroke="' + C.axis + '" stroke-width="' + f2(sw) + '"/>');
        o.push('<text class="fig-text" x="' + f2(L - tickLen * Math.max(inward, 0) - fs * 0.35) + '" y="' + f2(RY(v) + fs * 0.35) + '" text-anchor="end" fill="' + C.text + '">' + esc(rLabels[i]) + '</text>');
      });
      o.push('<line class="fig-zero" x1="' + L + '" x2="' + (L + pw) + '" y1="' + f2(RY(0)) + '" y2="' + f2(RY(0)) + '" stroke="' + C.fit + '" stroke-width="' + f2(sw * 1.3) + '"/>');
      o.push('<g clip-path="url(#' + idp + 'r)">');
      res.pts.forEach(function (q) {
        if (!isFinite(q.x) || !isFinite(q.r) || (logx && q.x <= 0)) return;
        var px = X(q.x), py = RY(q.r);
        if (q.s > 0 && spec.errorBars !== false) o.push('<path class="fig-err fig-data" d="M' + f2(px) + ' ' + f2(RY(q.r - q.s)) + 'V' + f2(RY(q.r + q.s)) + '" stroke="' + C.data + '" stroke-width="' + f2(sw) + '"/>');
        o.push('<path class="' + (q.out ? 'fig-out' : 'fig-data') + '" d="' + markerPath(shape, px, py, mr * 0.85) + '" fill="' + (q.out || open ? '#ffffff' : C.data) + '" stroke="' + C.data + '" stroke-width="' + f2(sw) + '"/>');
      });
      o.push('</g><rect class="fig-frame" x="' + L + '" y="' + rT + '" width="' + pw + '" height="' + resH + '" fill="none" stroke="' + C.axis + '" stroke-width="' + f2(sw) + '"/>');
      o.push('<text class="fig-text" x="' + f2(L + fs * 0.4) + '" y="' + f2(rT + fs * 1.05) + '" fill="' + C.text + '" stroke="#ffffff" stroke-width="' + f2(fs * 0.25) + '" stroke-linejoin="round" paint-order="stroke" font-size="' + f2(fs * 0.85) + '">' + esc(res.label || 'Residuals') + '</text>');
    }
    if (spec.xlabel) o.push('<text class="fig-text" x="' + f2(L + pw / 2) + '" y="' + f2(H - fs * 0.45) + '" text-anchor="middle" fill="' + C.text + '">' + esc(spec.xlabel) + '</text>');
    // legend and results box
    function legendKey(l, lx, cy, sw2) {
      if (l.t === 'data') return '<path class="fig-data' + (open ? ' fig-open' : '') + '" d="' + markerPath(shape, lx + sw2 / 2, cy, mr) + '" fill="' + (open ? '#ffffff' : C.data) + '" stroke="' + C.data + '" stroke-width="' + f2(sw) + '"/>';
      if (l.t === 'curve') {
        var c = l.c, k = c.idx != null ? c.idx : l.ci, col = c.main ? C.fit : C.others[k % C.others.length], dash = c.main ? '' : (spec.mono ? DASHES[k % DASHES.length] : (c.dash || ''));
        return '<line class="fig-curve' + (c.main ? ' fig-fit' : ' fig-other fig-o' + (k % 6)) + '" x1="' + f2(lx) + '" x2="' + f2(lx + sw2) + '" y1="' + f2(cy) + '" y2="' + f2(cy) + '" stroke="' + col + '" stroke-width="' + f2(sw * (c.main ? 2 : 1.6)) + '"' + (dash ? ' stroke-dasharray="' + dash + '"' : '') + '/>';
      }
      if (l.t === 'band') return '<rect class="fig-band" x="' + f2(lx) + '" y="' + f2(cy - fs * 0.35) + '" width="' + f2(sw2) + '" height="' + f2(fs * 0.7) + '" fill="' + (spec.mono ? '#000000' : C.band) + '" fill-opacity="' + (spec.mono ? 0.14 : 0.18) + '"/>';
      return '<line class="fig-pband" x1="' + f2(lx) + '" x2="' + f2(lx + sw2) + '" y1="' + f2(cy) + '" y2="' + f2(cy) + '" stroke="' + C.pband + '" stroke-width="' + f2(sw) + '" stroke-dasharray="4 3"/>';
    }
    if (leg && leg.inside) {
      var bx = leg.x, by = leg.y, lh2 = leg.lh, sw2b = leg.sw2;
      o.push('<g class="fig-legend"><rect class="fig-legbg" x="' + f2(bx) + '" y="' + f2(by) + '" width="' + f2(leg.w) + '" height="' + f2(leg.h) + '" fill="#ffffff" fill-opacity="0.9" stroke="' + C.grid + '" stroke-width="' + f2(sw) + '" rx="' + f2(fs * 0.2) + '"/>');
      var yy = by + fs * 0.3 + lh2 * 0.72;
      lines.forEach(function (l) {
        var lx = bx + fs * 0.5, cy = yy - fs * 0.33;
        o.push(legendKey(l, lx, cy, sw2b));
        o.push('<text class="fig-text" x="' + f2(lx + sw2b + fs * 0.45) + '" y="' + f2(yy) + '" fill="' + C.text + '">' + esc(l.label) + '</text>');
        yy += lh2;
      });
      if (lines.length && box.length) yy += fs * 0.3;
      box.forEach(function (s) { o.push('<text class="fig-text" x="' + f2(bx + fs * 0.5) + '" y="' + f2(yy) + '" fill="' + C.text + '">' + esc(s) + '</text>'); yy += lh2; });
      o.push('</g>');
    } else if (leg) {
      o.push('<g class="fig-legend">');
      leg.rows.forEach(function (row, ri) {
        var xx = leg.x, yy2 = leg.y + ri * leg.lh + leg.lh * 0.75;
        row.forEach(function (it) {
          if (it.l) {
            o.push(legendKey(it.l, xx, yy2 - fs * 0.33, leg.sw2));
            o.push('<text class="fig-text" x="' + f2(xx + leg.sw2 + fs * 0.45) + '" y="' + f2(yy2) + '" fill="' + C.text + '">' + esc(it.l.label) + '</text>');
          } else o.push('<text class="fig-text" x="' + f2(xx) + '" y="' + f2(yy2) + '" fill="' + C.text + '">' + esc(it.s) + '</text>');
          xx += it.w;
        });
      });
      o.push('</g>');
    }
    o.push('</svg>');
    return { svg: o.join(''), width: W, height: H, xr: xr, yr: yr };
  }

  // Turn an SVG into a PNG (as a Blob) at the given scale.
  function toPng(svg, w, h, scale) {
    return new Promise(function (resolve, reject) {
      var img = new Image(), url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      img.onload = function () {
        var c = document.createElement('canvas');
        c.width = Math.round(w * scale); c.height = Math.round(h * scale);
        var g = c.getContext('2d');
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { if (b) resolve(b); else reject(new Error('png')); }, 'image/png');
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('svg')); };
      img.src = url;
    });
  }

  var api = { figure: figure, toPng: toPng, esc: esc, FONTS: FONTS, ticks: ticks, tickText: tickText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.FLPlot = api;
})(typeof self !== 'undefined' ? self : this);
