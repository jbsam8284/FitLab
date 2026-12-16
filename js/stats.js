/* JB Fit statistics: special functions, distributions and rounding.
   Pure maths, no page code, so it can be tested on its own with Node.
   The special functions are shared with JB Measure. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FLStats = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- special functions ----------
  function lnGamma(x) {
    var g = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    var y = x, tmp = x + 5.5;
    tmp -= (x + 0.5) * Math.log(tmp);
    var ser = 1.000000000190015;
    for (var j = 0; j < 6; j++) ser += g[j] / ++y;
    return -tmp + Math.log(2.5066282746310005 * ser / x);
  }
  // Continued fraction for the incomplete beta function (Numerical Recipes).
  function betacf(a, b, x) {
    var qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
    if (Math.abs(d) < 1e-300) d = 1e-300;
    d = 1 / d;
    var h = d;
    for (var m = 1; m <= 300; m++) {
      var m2 = 2 * m, aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300;
      c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300;
      d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < 1e-300) d = 1e-300;
      c = 1 + aa / c; if (Math.abs(c) < 1e-300) c = 1e-300;
      d = 1 / d;
      var del = d * c; h *= del;
      if (Math.abs(del - 1) < 3e-16) break;
    }
    return h;
  }
  // Regularised incomplete beta I_x(a, b).
  function betai(a, b, x) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    var bt = Math.exp(lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    if (x < (a + 1) / (a + b + 2)) return bt * betacf(a, b, x) / a;
    return 1 - bt * betacf(b, a, 1 - x) / b;
  }
  // Complementary error function, accurate to about 1e-7 relative (Numerical Recipes erfcc, refined).
  function erfc(x) {
    var z = Math.abs(x), t = 1 / (1 + 0.5 * z);
    var r = t * Math.exp(-z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 + t * (-0.18628806 +
      t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 + t * (-0.82215223 + t * 0.17087277)))))))));
    return x >= 0 ? r : 2 - r;
  }
  function normCdf(z) { return 0.5 * erfc(-z / Math.SQRT2); }
  // Inverse of the standard normal distribution (Acklam), polished with one Newton step.
  function normInv(p) {
    if (p <= 0) return -Infinity;
    if (p >= 1) return Infinity;
    var a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.383577518672690e2, -3.066479806614716e1, 2.506628277459239],
      b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1],
      c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783],
      d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
    var q, r, x;
    if (p < 0.02425) { q = Math.sqrt(-2 * Math.log(p)); x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    else if (p > 1 - 0.02425) { q = Math.sqrt(-2 * Math.log(1 - p)); x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
    else { q = p - 0.5; r = q * q; x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
    var e = normCdf(x) - p, u = e * Math.sqrt(2 * Math.PI) * Math.exp(x * x / 2);
    return x - u / (1 + x * u / 2);
  }

  // Chance that |T| <= t for Student's t with nu degrees of freedom.
  function tCoverage(t, nu) {
    if (!isFinite(nu) || nu > 1e7) return 1 - 2 * normCdf(-Math.abs(t));
    return 1 - betai(nu / 2, 0.5, nu / (nu + t * t));
  }
  // Coverage factor k: P(|T| <= k) = p. nu = Infinity gives the normal value.
  function tFactor(p, nu) {
    if (!isFinite(nu) || nu > 1e7) return normInv(0.5 + p / 2);
    var lo = 0, hi = 1;
    while (tCoverage(hi, nu) < p && hi < 1e12) hi *= 2;
    for (var i = 0; i < 200; i++) {
      var mid = (lo + hi) / 2;
      if (tCoverage(mid, nu) < p) lo = mid; else hi = mid;
      if (hi - lo < 1e-12 * hi) break;
    }
    return (lo + hi) / 2;
  }

  // ---------- Type B evaluation ----------
  var DISTS = {
    rect: { name: 'Rectangular', div: Math.sqrt(3), help: 'Equally likely anywhere within ± a. Use for resolution, a tolerance or a specification.' },
    tri: { name: 'Triangular', div: Math.sqrt(6), help: 'Values near the middle more likely than near ± a.' },
    u: { name: 'U-shaped', div: Math.SQRT2, help: 'Values near ± a more likely, as for a quantity that swings between limits.' },
    norm: { name: 'Normal (from U and k)', div: null, help: 'An expanded uncertainty U with coverage factor k, as on a calibration certificate.' },
    std: { name: 'Standard uncertainty', div: 1, help: 'A standard uncertainty you already know, such as one from earlier repeated measurements.' }
  };

  // Regularised upper incomplete gamma Q(a, x) (Numerical Recipes gser / gcf).
  function gammaQ(a, x) {
    if (!(x > 0)) return 1;
    var gln = lnGamma(a), i;
    if (x < a + 1) {
      var ap = a, sum = 1 / a, del = sum;
      for (i = 0; i < 1000; i++) { ap++; del *= x / ap; sum += del; if (Math.abs(del) < Math.abs(sum) * 1e-15) break; }
      return 1 - sum * Math.exp(-x + a * Math.log(x) - gln);
    }
    var b = x + 1 - a, c = 1 / 1e-300, d = 1 / b, h = d;
    for (i = 1; i < 1000; i++) {
      var an = -i * (i - a);
      b += 2;
      d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300;
      c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300;
      d = 1 / d;
      var dl = d * c; h *= dl;
      if (Math.abs(dl - 1) < 1e-15) break;
    }
    return Math.exp(-x + a * Math.log(x) - gln) * h;
  }
  // Chance that chi-square with nu degrees of freedom is at least x.
  function chi2Upper(x, nu) { return nu > 0 ? gammaQ(nu / 2, x / 2) : NaN; }
  // Chance that F(d1, d2) is at least f.
  function fUpper(f, d1, d2) { return f > 0 ? betai(d2 / 2, d1 / 2, d2 / (d2 + d1 * f)) : 1; }

  // ---------- rounding the result ----------
  // GUM 7.2.6: the uncertainty to at most two significant digits, the value to the same decimal place.
  function roundResult(y, U, sig) {
    sig = sig || 2;
    if (!(U > 0) || !isFinite(U) || !isFinite(y)) return { ok: false };
    var e = Math.floor(Math.log10(U)), place = e - sig + 1;
    var Ur = Math.round(U / Math.pow(10, place)) * Math.pow(10, place);
    if (Ur >= Math.pow(10, e + 1)) { e++; place = e - sig + 1; Ur = Math.round(U / Math.pow(10, place)) * Math.pow(10, place); }
    var yr = Math.round(y / Math.pow(10, place)) * Math.pow(10, place);
    // Scientific notation when the numbers are very large or very small.
    var mag = Math.floor(Math.log10(Math.max(Math.abs(yr), Ur)));
    var pow10 = 0;
    if (mag >= 6 || mag <= -4) pow10 = 3 * Math.floor(mag / 3);
    if (mag <= -4 && pow10 > mag) pow10 -= 3;
    var dec = Math.max(0, pow10 - place);
    function fmt(v) { var s = (v / Math.pow(10, pow10)).toFixed(dec); return s === '-0' || /^-0\.0*$/.test(s) ? s.slice(1) : s; }
    var digits = Math.round(Ur / Math.pow(10, place));
    return { ok: true, y: fmt(yr), U: fmt(Ur), pow10: pow10, place: place, yv: yr, Uv: Ur, concise: fmt(yr) + '(' + digits + ')' };
  }

  // Significant figures for showing a number in a table.
  function sigfig(v, n) {
    if (v == null || !isFinite(v)) return '–';
    if (v === 0) return '0';
    n = n || 3;
    v = Number(v.toPrecision(n));
    var a = Math.abs(v), e = Math.floor(Math.log10(a) + 1e-12);
    if (e >= 6 || e <= -5) return (v / Math.pow(10, e)).toFixed(n - 1) + '×10' + supNum(e);
    return v.toFixed(Math.max(0, Math.min(12, n - 1 - e)));
  }
  function supNum(e) {
    return String(e).split('').map(function (ch) { return { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' }[ch]; }).join('');
  }


  return {
    lnGamma: lnGamma, betai: betai, normCdf: normCdf, normInv: normInv, tCoverage: tCoverage, tFactor: tFactor,
    gammaQ: gammaQ, chi2Upper: chi2Upper, fUpper: fUpper, roundResult: roundResult, sigfig: sigfig, supNum: supNum
  };
});
