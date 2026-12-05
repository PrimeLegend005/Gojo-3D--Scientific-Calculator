// Math engine: math.js parser (no eval), DEG/RAD aware, live preview, graph compiler.
const m = window.math.create(window.math.all);

export class Calculator {
  constructor() {
    this.deg = true; this.ans = 0;
    this.expr = ''; this.result = '0'; this.note = '';
    this.error = false; this.done = false;

    // Override trig so DEG/RAD toggle works everywhere (typed, spoken, graphed).
    const names = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan'], base = {}, o = {};
    names.forEach(k => (base[k] = m[k]));
    const toR = x => (this.deg && typeof x === 'number' ? (x * Math.PI) / 180 : x);
    const toD = r => (this.deg && typeof r === 'number' ? (r * 180) / Math.PI : r);
    names.slice(0, 3).forEach(k => (o[k] = x => base[k](toR(x))));
    names.slice(3).forEach(k => (o[k] = x => toD(base[k](x))));
    m.import(o, { override: true });
  }

  scope() { return { ans: this.ans }; }
  fmt(v) { return m.format(v, { precision: 12, lowerExp: -6, upperExp: 12 }); }

  preview() {
    try {
      const v = m.evaluate(this.expr, this.scope());
      if (v === undefined || typeof v === 'function' || (typeof v === 'number' && !Number.isFinite(v))) return '';
      return this.fmt(v);
    } catch { return ''; }
  }

  input(s) {
    if (this.done) { this.expr = /^[+\-*/^!]/.test(s) ? 'ans' : ''; this.done = false; }
    this.note = ''; this.error = false;
    this.expr += s;
    this.result = this.preview();
  }

  del() {
    if (this.done) return this.clear();
    this.expr = this.expr.replace(/[a-z]+\d*\($|.$/i, ''); // removes a whole "sin(" token at once
    this.error = false;
    this.result = this.expr ? this.preview() : '0';
  }

  clear() { this.expr = ''; this.result = '0'; this.note = ''; this.error = false; this.done = false; }
  setExpr(s) { this.expr = s; this.note = ''; this.error = false; this.done = false; }

  equals() {
    if (!this.expr.trim()) return;
    try {
      const v = m.evaluate(this.expr, this.scope());
      if (typeof v === 'number' && !Number.isFinite(v)) {
        throw new Error(/[\/%]/.test(this.expr) ? 'Division by zero' : 'Math error');
      }
      if (v === undefined) return;
      this.result = this.fmt(v); this.ans = v; this.error = false; this.done = true;
    } catch (e) {
      this.result = this.err(e);
      this.error = this.result !== 'Plotted ▲';
      this.done = false;
    }
  }

  err(e) {
    const t = String(e && e.message);
    if (/Undefined symbol [xy]$/.test(t)) return 'Plotted ▲'; // expression is a function of x / y
    if (/division by zero/i.test(t)) return 'Division by Zero';
    if (e instanceof SyntaxError) return 'Syntax Error';
    return 'Math Error';
  }

  /** true if the expression contains x or y as variables */
  usesVars(expr) {
    try { return m.parse(expr).filter(n => n.isSymbolNode && /^[xy]$/.test(n.name)).length > 0; }
    catch { return false; }
  }

  /** compile "expr" into a fast (x, y) => number function for the 3D plotter */
  compile(expr) {
    const node = m.compile(expr), s = { x: 0, y: 0, ans: this.ans };
    return (x, y) => {
      s.x = x; s.y = y;
      const v = node.evaluate(s);
      return typeof v === 'number' ? v : NaN;
    };
  }

  derivative(expr) { return m.derivative(expr, 'x').toString(); }
}
