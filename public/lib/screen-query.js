// A screen written as text, as on screener.in:
//
//   Market Capitalization > 500 AND
//   Return on equity > 15 AND
//   Debt to equity < 0.3 OR Price to earning < Industry PE      (field against field works too)
//
// compileQuery(text, fields) reads it once and gives back test(row), true when the row matches.
// It knows AND, OR, NOT, brackets, < > <= >= = != and + - * / between figures and numbers; a line
// break between two conditions counts as AND. A field is named by any of its names (case, spaces and
// punctuation don't matter), and its value is read as `row[key] / scale`, so a number is typed in the
// same unit as the screener's filter boxes (₹ crore for Indian market caps, % for percentages).
// A row without the figure doesn't match a condition on it (NOT included), as on screener.in.
//
// fields: [{ key, names: ["Market Capitalization", "Market cap", …], scale = 1 }]
// Pure: the screener page and the server's screener alerts (lib/screener-alerts.js) share it.

const KEYWORDS = new Set(["and", "or", "not"]);
const OPS = ["<=", ">=", "!=", "<>", "==", "<", ">", "="];
// "Sales growth 3 Years", "sales-growth 3yrs" and "SALES GROWTH 3Y" are one name.
export const norm = (s) =>
  String(s || "").toLowerCase().replace(/&/g, "and").replace(/[^\p{L}\p{N}%]+/gu, "").replace(/(\d)(years|year|yrs|yr)/g, "$1y");

// key: the message as a template ("Unknown field \"{name}\""), vars: what fills it in, so a page can
// translate it; message: the English, filled in.
export class QueryError extends Error {
  constructor(key, vars, at, extra = {}) {
    super(key.replace(/\{(\w+)\}/g, (_, k) => vars?.[k] ?? ""));
    this.key = key;
    this.vars = vars || {};
    this.at = at; // character offset in the text
    Object.assign(this, extra);
  }
}

// Words, numbers, operators and brackets. A word may hold letters, digits and % / . - ' (so "P/E",
// "EV/EBITDA", "52-week" stay one word); "/" and "-" with spaces around them are maths.
function tokenize(text) {
  const out = [];
  let i = 0, line = false;
  const push = (t) => { out.push({ ...t, nl: line }); line = false; };
  while (i < text.length) {
    const c = text[i];
    if (c === "\n") { line = true; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    const op = OPS.find((o) => text.startsWith(o, i));
    if (op) { push({ t: "op", v: op === "==" ? "=" : op === "<>" ? "!=" : op, at: i }); i += op.length; continue; }
    // "-" and "/" are maths at the start of a term or with a space before or after; inside a word
    // ("P/E", "52-week") they belong to it.
    if ("()+*".includes(c) || ((c === "-" || c === "/") && (/\s/.test(text[i - 1] || " ") || !/[\p{L}\p{N}%]/u.test(text[i + 1] || "")))) {
      push({ t: c === "(" || c === ")" ? c : "math", v: c, at: i });
      i++;
      continue;
    }
    // A number (1,000 and 10% read as 1000 and 10), unless it starts a word such as 52-week or 3Years.
    const m = /^(\d[\d,]*(?:\.\d+)?|\.\d+)%?(?![\p{L}\d.%_-])/u.exec(text.slice(i));
    if (m && !/,\d{0,2}(?!\d)/.test(m[1])) { push({ t: "num", v: Number(m[1].replace(/,/g, "")), raw: m[0], at: i }); i += m[0].length; continue; }
    const w = /^[\p{L}\p{N}_%.'’/&-]+/u.exec(text.slice(i));
    if (!w) throw new QueryError('Unexpected "{text}"', { text: c }, i);
    const word = w[0].replace(/[.,]+$/, "") || w[0];
    const kw = word.toLowerCase();
    push(KEYWORDS.has(kw) ? { t: kw, at: i } : { t: "word", v: word, at: i });
    i += w[0].length;
  }
  return out;
}

// The edit distance, for "did you mean".
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

export function fieldIndex(fields) {
  const by = new Map();
  for (const f of fields) for (const n of [f.key, ...(f.names || [])]) if (norm(n) && !by.has(norm(n))) by.set(norm(n), f);
  return by;
}

// The closest names to an unknown one, best first.
export function suggest(name, fields, n = 3) {
  const q = norm(name);
  const all = fields.flatMap((f) => (f.names || []).map((label) => ({ label, f, d: norm(label).startsWith(q) ? 0 : distance(q, norm(label)) / Math.max(q.length, 3) })));
  const seen = new Set();
  return all.sort((a, b) => a.d - b.d).filter((x) => x.d < 0.5 && !seen.has(x.f.key) && seen.add(x.f.key)).slice(0, n).map((x) => x.f.names[0]);
}

// opts.missing: [{ names }] figures people ask for that OpenWick doesn't have, for a plainer message.
export function compileQuery(text, fields, opts = {}) {
  const src = String(text || "");
  const toks = tokenize(src);
  const index = fieldIndex(fields);
  const missing = fieldIndex(opts.missing || []);
  const used = new Set();
  const notes = []; // { at, length, name, used }: a longer span read as the 3-year figure
  let p = 0;
  const peek = () => toks[p];
  const next = () => toks[p++];
  const end = () => p >= toks.length;
  const where = () => (end() ? src.length : peek().at);

  // and := not (AND not | <new line> not)*   or := and (OR and)*
  function or() {
    let a = and();
    while (!end() && peek().t === "or") { next(); const b = and(); const x = a; a = (r) => or3(x(r), b(r)); }
    return a;
  }
  function and() {
    let a = not();
    while (!end() && (peek().t === "and" || (peek().nl && peek().t !== "or" && peek().t !== ")" && peek().t !== "op"))) {
      if (peek().t === "and") next();
      const b = not(); const x = a; a = (r) => and3(x(r), b(r));
    }
    return a;
  }
  function not() {
    if (!end() && peek().t === "not") { next(); const a = not(); return (r) => (a(r) == null ? null : !a(r)); }
    return compare();
  }
  // A comparison, or a bracketed condition.
  function compare() {
    const start = p;
    if (!end() && peek().t === "(") {
      // "(a AND b)" is a condition; "(a + b) > c" is maths: try the condition first.
      next();
      try {
        const inner = or();
        if (!end() && peek().t === ")") {
          next();
          if (end() || (peek().t !== "op" && peek().t !== "math")) return inner;
        }
      } catch { /* not a condition: read it as maths below */ }
      p = start;
    }
    const left = sum();
    if (end() || peek().t !== "op") throw end()
      ? new QueryError("The condition is missing a comparison, such as > 10", {}, where())
      : new QueryError('Expected a comparison such as > or <, not "{text}"', { text: tokText(peek()) }, where());
    const op = next().v;
    const right = sum();
    return (r) => {
      const x = left(r), y = right(r);
      if (x == null || y == null || !Number.isFinite(x) || !Number.isFinite(y)) return null;
      const eq = Math.abs(x - y) <= 1e-9 * Math.max(1, Math.abs(x), Math.abs(y));
      return op === "<" ? x < y && !eq : op === ">" ? x > y && !eq : op === "<=" ? x <= y || eq : op === ">=" ? x >= y || eq : op === "=" ? eq : !eq;
    };
  }
  function sum() {
    let a = prod();
    while (!end() && peek().t === "math" && (peek().v === "+" || peek().v === "-")) {
      const o = next().v, b = prod(), x = a;
      a = o === "+" ? (r) => num2(x(r), b(r), (u, v) => u + v) : (r) => num2(x(r), b(r), (u, v) => u - v);
    }
    return a;
  }
  function prod() {
    let a = unary();
    while (!end() && peek().t === "math" && (peek().v === "*" || peek().v === "/")) {
      const o = next().v, b = unary(), x = a;
      a = o === "*" ? (r) => num2(x(r), b(r), (u, v) => u * v) : (r) => num2(x(r), b(r), (u, v) => (v === 0 ? null : u / v));
    }
    return a;
  }
  function unary() {
    if (!end() && peek().t === "math" && peek().v === "-") { next(); const a = unary(); return (r) => (a(r) == null ? null : -a(r)); }
    return atom();
  }
  function atom() {
    if (end()) throw new QueryError("The query ends too soon: a number or a field name is missing", {}, src.length);
    const t = peek();
    if (t.t === "num") { next(); return () => t.v; }
    if (t.t === "(") {
      next();
      const a = sum();
      if (end() || peek().t !== ")") throw new QueryError("A bracket isn't closed", {}, where());
      next();
      return a;
    }
    if (t.t === "word") return field(t);
    throw new QueryError('Expected a number or a field name, not "{text}"', { text: tokText(t) }, t.at);
  }

  // A field name: the run of words on one line, with numbers after its first word ("3 Years") and
  // "/" between words ("EV / EBITDA"). The longest start of the run that names a field is taken, as
  // long as the next thing isn't another word of the name ("EPS growth" isn't EPS).
  function field(t) {
    const run = [];
    for (let q = p; q < toks.length && (q === p || !toks[q].nl); q++) {
      const k = toks[q];
      if (k.t === "word" || (q > p && k.t === "num") || (q > p && k.t === "math" && k.v === "/" && toks[q + 1]?.t === "word" && !toks[q + 1].nl)) run.push(q);
      else break;
    }
    const text = (q) => String(toks[q].raw ?? toks[q].v);
    const nameOf = (n) => run.slice(0, n).map(text).join(" ");
    const spanOf = (n) => toks[run[n - 1]].at + text(run[n - 1]).length - t.at;
    for (let n = run.length; n >= 1; n--) {
      if (n < run.length && toks[run[n]].t === "word") continue;
      const name = nameOf(n);
      let f = index.get(norm(name));
      // Growth or an average over more years than the figures have: the 3-year one, with a note.
      if (!f) {
        const three = norm(name).replace(/(\d+)y/g, (m, d) => (Number(d) > 3 ? "3y" : m));
        if (three !== norm(name) && (f = index.get(three))) notes.push({ at: t.at, length: spanOf(n), name, used: f.names[0] });
      }
      if (!f) continue;
      p = run[n - 1] + 1;
      used.add(f.key);
      const scale = f.scale || 1;
      return (r) => {
        const v = r?.[f.key];
        return typeof v === "number" && Number.isFinite(v) ? v / scale : null;
      };
    }
    // Unknown: the whole name, without numbers at its end (those are values: "Foo 10").
    let n = run.length;
    while (n > 1 && toks[run[n - 1]].t !== "word") n--;
    const label = nameOf(n);
    const extra = { field: label, length: spanOf(n) };
    if (missing.has(norm(label))) throw new QueryError("{name} isn't in OpenWick's free data", { name: label }, t.at, extra);
    throw new QueryError('Unknown field "{name}"', { name: label }, t.at, { ...extra, ideas: suggest(label, fields) });
  }

  if (!toks.length) throw new QueryError("Write a condition, such as Market cap > 500", {}, 0);
  const fn = or();
  if (!end())
    throw peek().t === ")"
      ? new QueryError("There's a closing bracket without an opening one", {}, where())
      : new QueryError('Expected AND or OR before "{text}"', { text: tokText(peek()) }, where());
  return { test: (row) => fn(row) === true, keys: [...used], notes };
}

// The forgiving way the screener reads a query: when its conditions are all joined by AND (or by line
// breaks), each one is read on its own, the ones that read are applied and the others are listed in
// `skipped`, so one typo doesn't stop the screen. A query with OR at its top level is read as a whole.
// -> { test (null when nothing reads), keys, notes, skipped: [QueryError], text: the conditions that
// read, joined by AND, total: how many conditions }
export function compileLenient(text, fields, opts = {}) {
  const src = String(text || "");
  let toks;
  try {
    toks = tokenize(src);
  } catch (e) {
    if (!(e instanceof QueryError)) throw e;
    return { test: null, keys: [], notes: [], skipped: [e], text: "", total: 1 };
  }
  // Split at AND and at line breaks between conditions, outside brackets.
  const parts = [];
  let depth = 0, start = 0, top = false;
  const close = (q) => q > start && parts.push([start, q]);
  for (let q = 0; q < toks.length; q++) {
    const k = toks[q], prev = toks[q - 1];
    if (k.t === "(") depth++;
    else if (k.t === ")") depth = Math.max(0, depth - 1);
    if (depth > 0 || k.t === "(") continue;
    if (k.t === "or") top = true;
    if (k.t === "and") { close(q); start = q + 1; continue; }
    if (k.nl && q > start && prev && !["op", "math", "and", "or", "not", "("].includes(prev.t) && !["op", "math", ")", "or"].includes(k.t)) { close(q); start = q; }
  }
  close(toks.length);
  const whole = () => {
    try {
      const c = compileQuery(src, fields, opts);
      return { ...c, skipped: [], text: src.trim(), total: 1 };
    } catch (e) {
      if (!(e instanceof QueryError)) throw e;
      return { test: null, keys: [], notes: [], skipped: [e], text: "", total: 1 };
    }
  };
  if (top || parts.length < 2) return whole();
  const ok = [], skipped = [], notes = [], keys = new Set();
  for (const [a, b] of parts) {
    const from = toks[a].at, to = b < toks.length ? toks[b - 1].at + String(toks[b - 1].raw ?? toks[b - 1].v ?? toks[b - 1].t).length : src.length;
    const piece = src.slice(from, to).replace(/\s+(and|AND|And)\s*$/, "");
    try {
      const c = compileQuery(piece, fields, opts);
      ok.push([piece.trim(), c.test]);
      c.keys.forEach((k) => keys.add(k));
      for (const n of c.notes) notes.push({ ...n, at: n.at + from });
    } catch (e) {
      if (!(e instanceof QueryError)) throw e;
      e.at += from;
      skipped.push(e);
    }
  }
  const tests = ok.map((x) => x[1]);
  return {
    test: tests.length ? (row) => tests.every((t) => t(row)) : null,
    keys: [...keys], notes, skipped, total: parts.length,
    text: ok.map((x) => x[0]).join(" AND\n"),
  };
}

const tokText = (t) => (t.t === "word" || t.t === "num" || t.t === "op" || t.t === "math" ? String(t.v) : t.t === "(" || t.t === ")" ? t.t : t.t.toUpperCase());
const num2 = (a, b, f) => (a == null || b == null ? null : f(a, b));
const and3 = (a, b) => (a === false || b === false ? false : a == null || b == null ? null : true);
const or3 = (a, b) => (a === true || b === true ? true : a == null || b == null ? null : false);

// A query that doesn't compile: null, else its error. For a quick check as the user types.
export function queryError(text, fields, opts) {
  try {
    compileQuery(text, fields, opts);
    return null;
  } catch (e) {
    if (e instanceof QueryError) return e;
    throw e;
  }
}
