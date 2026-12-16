/* FitLab formulas (shared with MeasureLab): a small, safe expression language (no eval).
   Parses a formula such as  4*pi^2*L/T^2  into a tree, finds its variables, evaluates it,
   differentiates it symbolically (for sensitivity coefficients) and prints it neatly.
   Operators: + - * / ^ (or **), brackets. Constant: pi (or π).
   Functions: sqrt, exp, ln, log (base 10), abs, sin, cos, tan, asin, acos, atan, sinh, cosh, tanh
   (angles in radians), and sind, cosd, tand (angles in degrees). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FLExpr = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var D2R = Math.PI / 180;
  var FUNCS = {
    sqrt: Math.sqrt, exp: Math.exp, ln: Math.log, log: Math.log10, abs: Math.abs,
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
    sind: function (x) { return Math.sin(x * D2R); },
    cosd: function (x) { return Math.cos(x * D2R); },
    tand: function (x) { return Math.tan(x * D2R); }
  };
  var CONSTS = { pi: Math.PI, 'π': Math.PI };

  function ParseError(msg, pos) { this.message = msg; this.pos = pos; }

  // ---------- tokens ----------
  function tokenize(src) {
    var s = String(src).replace(/[−–]/g, '-').replace(/[×·⋅]/g, '*').replace(/÷/g, '/').replace(/\*\*/g, '^');
    var out = [], i = 0, idRe = /[\p{L}_][\p{L}\p{N}_]*/uy, numRe = /(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/y;
    while (i < s.length) {
      var ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      numRe.lastIndex = i;
      var m = numRe.exec(s);
      if (m) { out.push({ k: 'num', v: Number(m[0]), pos: i }); i += m[0].length; continue; }
      idRe.lastIndex = i;
      m = idRe.exec(s);
      if (m) { out.push({ k: 'id', v: m[0], pos: i }); i += m[0].length; continue; }
      if ('+-*/^(),'.indexOf(ch) >= 0) { out.push({ k: ch, pos: i }); i++; continue; }
      throw new ParseError('The sign “' + ch + '” is not understood.', i);
    }
    out.push({ k: 'end', pos: s.length });
    return out;
  }

  // ---------- tree ----------
  function N(v) { return { t: 'num', v: v }; }
  function V(name) { return { t: 'var', name: name }; }
  function K(name) { return { t: 'const', name: name, v: CONSTS[name] }; }
  function B(t, a, b) { return { t: t, a: a, b: b }; }
  function Neg(a) { return { t: 'neg', a: a }; }
  function F(f, a) { return { t: 'fn', f: f, a: a }; }

  function parse(src) {
    var toks = tokenize(src), p = 0;
    function peek() { return toks[p]; }
    function take(k) {
      var t = toks[p];
      if (k && t.k !== k) throw new ParseError(k === ')' ? 'A closing bracket “)” is missing.' : 'Expected “' + k + '”.', t.pos);
      p++; return t;
    }
    function expr() {
      var a = term();
      while (peek().k === '+' || peek().k === '-') { var op = take().k; a = B(op === '+' ? 'add' : 'sub', a, term()); }
      return a;
    }
    function term() {
      var a = unary();
      for (;;) {
        var k = peek().k;
        if (k === '*' || k === '/') { take(); a = B(k === '*' ? 'mul' : 'div', a, unary()); continue; }
        if (k === 'num' || k === 'id' || k === '(') throw new ParseError('Put a * sign between the two terms.', peek().pos);
        return a;
      }
    }
    function unary() {
      if (peek().k === '-') { take(); return Neg(unary()); }
      if (peek().k === '+') { take(); return unary(); }
      return power();
    }
    function power() {
      var a = primary();
      if (peek().k === '^') { take(); return B('pow', a, unary()); }
      return a;
    }
    function primary() {
      var t = peek();
      if (t.k === 'num') { take(); return N(t.v); }
      if (t.k === '(') { take(); var e = expr(); take(')'); return e; }
      if (t.k === 'id') {
        take();
        if (peek().k === '(') {
          if (!FUNCS[t.v]) throw new ParseError('“' + t.v + '” is not a known function.', t.pos);
          take('(');
          var arg = expr();
          if (peek().k === ',') throw new ParseError('“' + t.v + '” takes one value.', peek().pos);
          take(')');
          return F(t.v, arg);
        }
        if (FUNCS[t.v]) throw new ParseError('“' + t.v + '” needs brackets, like ' + t.v + '(x).', t.pos);
        if (CONSTS.hasOwnProperty(t.v)) return K(t.v);
        return V(t.v);
      }
      if (t.k === 'end') throw new ParseError('The formula ends too early.', t.pos);
      if (t.k === ')') throw new ParseError('There is a “)” without a matching “(”.', t.pos);
      throw new ParseError('Something is missing before “' + t.k + '”.', t.pos);
    }
    if (peek().k === 'end') throw new ParseError('Type a formula.', 0);
    var tree = expr();
    if (peek().k !== 'end') {
      var t = peek();
      throw new ParseError(t.k === ')' ? 'There is a “)” without a matching “(”.' : 'Something is wrong near position ' + (t.pos + 1) + '.', t.pos);
    }
    return tree;
  }

  // Parse without throwing: { ok, tree, vars, error, pos }
  function tryParse(src) {
    try {
      var tree = parse(src);
      return { ok: true, tree: tree, vars: variables(tree) };
    } catch (e) {
      if (e instanceof ParseError) return { ok: false, error: e.message, pos: e.pos };
      throw e;
    }
  }

  // Variables in order of first appearance.
  function variables(n, out) {
    out = out || [];
    if (n.t === 'var') { if (out.indexOf(n.name) < 0) out.push(n.name); }
    else { if (n.a) variables(n.a, out); if (n.b) variables(n.b, out); }
    return out;
  }

  // ---------- evaluation ----------
  // Compile to a fast function of an array of values, in the order of `names`.
  function compile(n, names) {
    var idx = {};
    names.forEach(function (nm, i) { idx[nm] = i; });
    function c(n) {
      switch (n.t) {
        case 'num': case 'const': var v = n.v; return function () { return v; };
        case 'var':
          if (!(n.name in idx)) throw new Error('Unknown variable ' + n.name);
          var i = idx[n.name]; return function (x) { return x[i]; };
        case 'neg': var a0 = c(n.a); return function (x) { return -a0(x); };
        case 'fn': var f = FUNCS[n.f], a1 = c(n.a); return function (x) { return f(a1(x)); };
      }
      var a = c(n.a), b = c(n.b);
      switch (n.t) {
        case 'add': return function (x) { return a(x) + b(x); };
        case 'sub': return function (x) { return a(x) - b(x); };
        case 'mul': return function (x) { return a(x) * b(x); };
        case 'div': return function (x) { return a(x) / b(x); };
        case 'pow':
          if (n.b.t === 'num' && n.b.v === 2) return function (x) { var y = a(x); return y * y; };
          return function (x) { return Math.pow(a(x), b(x)); };
      }
      throw new Error('Bad node ' + n.t);
    }
    return c(n);
  }

  function evaluate(n, scope) {
    var names = Object.keys(scope);
    return compile(n, names)(names.map(function (k) { return scope[k]; }));
  }

  // ---------- symbolic derivative ----------
  function isNum(n, v) { return n.t === 'num' && (v === undefined || n.v === v); }
  function has(n, x) {
    if (n.t === 'var') return n.name === x;
    return (n.a ? has(n.a, x) : false) || (n.b ? has(n.b, x) : false);
  }

  // Light simplification so derivatives read well.
  function add(a, b) {
    if (isNum(a, 0)) return b; if (isNum(b, 0)) return a;
    if (isNum(a) && isNum(b)) return N(a.v + b.v);
    if (b.t === 'neg') return sub(a, b.a);
    return B('add', a, b);
  }
  function sub(a, b) {
    if (isNum(b, 0)) return a; if (isNum(a, 0)) return neg(b);
    if (isNum(a) && isNum(b)) return N(a.v - b.v);
    if (b.t === 'neg') return add(a, b.a);
    return B('sub', a, b);
  }
  function neg(a) {
    if (isNum(a)) return N(-a.v);
    if (a.t === 'neg') return a.a;
    return Neg(a);
  }
  function mul(a, b) {
    if (isNum(a, 0) || isNum(b, 0)) return N(0);
    if (isNum(a, 1)) return b; if (isNum(b, 1)) return a;
    if (isNum(a, -1)) return neg(b); if (isNum(b, -1)) return neg(a);
    if (isNum(a) && isNum(b)) return N(a.v * b.v);
    if (a.t === 'neg') return neg(mul(a.a, b));
    if (b.t === 'neg') return neg(mul(a, b.a));
    if (isNum(b) && !isNum(a)) return mul(b, a);               // numbers first
    if (isNum(a) && b.t === 'mul' && isNum(b.a)) return mul(N(a.v * b.a.v), b.b);
    if (b.t === 'div' && isNum(b.a, 1)) return div(a, b.b);
    return B('mul', a, b);
  }
  function div(a, b) {
    if (isNum(a, 0)) return N(0);
    if (isNum(b, 1)) return a;
    if (isNum(a) && isNum(b) && b.v !== 0 && Number.isInteger(a.v / b.v)) return N(a.v / b.v);
    if (a.t === 'neg') return neg(div(a.a, b));
    if (b.t === 'neg') return neg(div(a, b.a));
    if (a.t === 'div') return div(a.a, mul(a.b, b));
    return B('div', a, b);
  }
  function pow(a, b) {
    if (isNum(b, 0)) return N(1);
    if (isNum(b, 1)) return a;
    if (isNum(a) && isNum(b)) return N(Math.pow(a.v, b.v));
    if (a.t === 'pow' && isNum(a.b) && isNum(b)) return pow(a.a, N(a.b.v * b.v));
    return B('pow', a, b);
  }
  function fn(f, a) { return F(f, a); }

  function diff(n, x) {
    if (!has(n, x)) return N(0);
    var a = n.a, b = n.b;
    switch (n.t) {
      case 'var': return N(1);
      case 'neg': return neg(diff(a, x));
      case 'add': return add(diff(a, x), diff(b, x));
      case 'sub': return sub(diff(a, x), diff(b, x));
      case 'mul':
        if (!has(a, x)) return mul(a, diff(b, x));
        if (!has(b, x)) return mul(diff(a, x), b);
        return add(mul(diff(a, x), b), mul(a, diff(b, x)));
      case 'div':
        if (!has(b, x)) return div(diff(a, x), b);
        if (!has(a, x) && b.t === 'pow' && isNum(b.b) && !has(b.b, x)) return neg(div(mul(mul(N(b.b.v), a), diff(b.a, x)), pow(b.a, N(b.b.v + 1))));
        if (!has(a, x)) return neg(div(mul(a, diff(b, x)), pow(b, N(2))));
        return div(sub(mul(diff(a, x), b), mul(a, diff(b, x))), pow(b, N(2)));
      case 'pow':
        if (!has(b, x)) {
          var e = isNum(b) ? N(b.v - 1) : sub(b, N(1));
          return mul(mul(b, pow(a, e)), diff(a, x));
        }
        if (!has(a, x)) return mul(mul(n, fn('ln', a)), diff(b, x));
        return mul(n, add(mul(diff(b, x), fn('ln', a)), div(mul(b, diff(a, x)), a)));
      case 'fn':
        var da = diff(a, x), r;
        switch (n.f) {
          case 'sqrt': return div(da, mul(N(2), n));
          case 'exp': r = n; break;
          case 'ln': return div(da, a);
          case 'log': return div(da, mul(a, fn('ln', N(10))));
          case 'abs': return mul(div(a, n), da);
          case 'sin': r = fn('cos', a); break;
          case 'cos': r = neg(fn('sin', a)); break;
          case 'tan': return div(da, pow(fn('cos', a), N(2)));
          case 'asin': return div(da, fn('sqrt', sub(N(1), pow(a, N(2)))));
          case 'acos': return neg(div(da, fn('sqrt', sub(N(1), pow(a, N(2))))));
          case 'atan': return div(da, add(N(1), pow(a, N(2))));
          case 'sinh': r = fn('cosh', a); break;
          case 'cosh': r = fn('sinh', a); break;
          case 'tanh': return div(da, pow(fn('cosh', a), N(2)));
          case 'sind': return mul(mul(fn('cosd', a), div(K('pi'), N(180))), da);
          case 'cosd': return neg(mul(mul(fn('sind', a), div(K('pi'), N(180))), da));
          case 'tand': return div(mul(div(K('pi'), N(180)), da), pow(fn('cosd', a), N(2)));
        }
        return mul(r, da);
    }
    return N(0);
  }

  // Central-difference derivative, used to check the symbolic one and as a fallback.
  function numDiff(f, vals, i) {
    var x = vals[i], h = (Math.abs(x) > 1e-12 ? Math.abs(x) : 1) * 1e-6;
    var v = vals.slice();
    v[i] = x + h; var fp = f(v);
    v[i] = x - h; var fm = f(v);
    return (fp - fm) / (2 * h);
  }

  // ---------- printing ----------
  var PREC = { add: 1, sub: 1, mul: 2, div: 2, neg: 3, pow: 4, num: 5, var: 5, const: 5, fn: 5 };
  function numText(v) {
    if (Number.isInteger(v) && Math.abs(v) < 1e15) return String(v);
    var s = String(Math.round(v * 1e12) / 1e12);
    return s;
  }

  // Plain text, the way it can be typed back in.
  function toText(n) {
    function w(c, minPrec, rightAssoc) {
      var s = toText(c), p = PREC[c.t];
      if (c.t === 'num' && c.v < 0) p = 3;
      return p < minPrec || (rightAssoc && p === minPrec) ? '(' + s + ')' : s;
    }
    switch (n.t) {
      case 'num': return numText(n.v);
      case 'const': case 'var': return n.name;
      case 'neg': return '-' + w(n.a, 3);
      case 'fn': return n.f + '(' + toText(n.a) + ')';
      case 'add': return w(n.a, 1) + ' + ' + w(n.b, 1);
      case 'sub': return w(n.a, 1) + ' - ' + w(n.b, 1, true);
      case 'mul': return w(n.a, 2) + '*' + w(n.b, 2);
      case 'div': return w(n.a, 2) + '/' + w(n.b, 2, true);
      case 'pow': return w(n.a, 5) + '^' + w(n.b, 4);
    }
    return '';
  }

  function escH(s) { return String(s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function varHtml(name) {
    var m = /^([^_]+)_(.+)$/.exec(name);
    return m ? '<var>' + escH(m[1]) + '</var><sub>' + escH(m[2]) + '</sub>' : '<var>' + escH(name) + '</var>';
  }

  // Typeset HTML: italic variables, π, superscript powers, √ for square roots.
  function toHtml(n) {
    function w(c, minPrec, rightAssoc) {
      var s = toHtml(c), p = PREC[c.t];
      if (c.t === 'num' && c.v < 0) p = 3;
      return p < minPrec || (rightAssoc && p === minPrec) ? '(' + s + ')' : s;
    }
    switch (n.t) {
      case 'num': return numText(n.v).replace('-', '−');
      case 'const': return 'π';
      case 'var': return varHtml(n.name);
      case 'neg': return '−' + w(n.a, 3);
      case 'fn':
        if (n.f === 'sqrt') return '√(' + toHtml(n.a) + ')';
        if (n.f === 'abs') return '|' + toHtml(n.a) + '|';
        return '<span class="fn">' + n.f + '</span>(' + toHtml(n.a) + ')';
      case 'add': return w(n.a, 1) + ' + ' + w(n.b, 1);
      case 'sub': return w(n.a, 1) + ' − ' + w(n.b, 1, true);
      case 'mul':
        var l = w(n.a, 2), r = w(n.b, 2);
        // 4π²L reads better than 4·π²·L when a number or π leads
        var tight = (n.a.t === 'num' || n.a.t === 'const' || (n.a.t === 'pow' && n.a.a.t === 'const')) && n.b.t !== 'num' && !(n.b.t === 'mul' && n.b.a.t === 'num');
        return l + (tight ? '' : '·') + r;
      case 'div': return w(n.a, 2) + '/' + w(n.b, 2, true);
      case 'pow': return w(n.a, 5) + '<sup>' + toHtml(n.b) + '</sup>';
    }
    return '';
  }

  return {
    FUNCS: FUNCS, CONSTS: CONSTS, parse: parse, tryParse: tryParse, variables: variables,
    compile: compile, evaluate: evaluate, diff: diff, numDiff: numDiff, toText: toText, toHtml: toHtml,
    varHtml: varHtml, escHtml: escH
  };
});
