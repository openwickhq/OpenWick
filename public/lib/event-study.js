// "What usually happens next?": an event study. For every past bar where a condition held, the move
// from that bar's close to the close 1, 5 and 20 bars later, summed up (median, average, share up,
// quartiles, worst, best) next to the same moves from every bar of the same symbols.
//
// - No look-ahead: a condition is read on a bar's close from that bar and the ones before it, and the
//   move starts at that close.
// - A case without enough later bars is left out of that horizon (it may still count for a shorter one).
// - Repeats: once a case is counted, the condition holding again within the next `window` bars (the
//   longest horizon) is not a new case, so one move isn't counted twice. They are counted as `repeats`.
//
// A condition is one of PRESETS ({ preset: "fall", pct: 5 }) or the strategy tester's rules
// ({ rules: [{ left, op, right }], indicators }, all must hold; the format of lib/backtest.js).

import { conditionFn } from "./backtest.js";
import { bigMoves } from "../js/big-moves.js";

export const HORIZONS = [1, 5, 20];
export const FEW = 20; // fewer cases than this, and the result says plainly that it's too few
const YEAR = 365 * 86400;

// Labels are English keys for loc() where they are shown. `pct` = the editable size in percent.
export const PRESETS = [
  { id: "fall", label: "Fell {pct}% or more in one bar", pct: 5 },
  { id: "rise", label: "Rose {pct}% or more in one bar", pct: 5 },
  { id: "gapUp", label: "Opened {pct}% or more above the last close", pct: 3 },
  { id: "gapDown", label: "Opened {pct}% or more below the last close", pct: 3 },
  { id: "rsiLow", label: "RSI (14) under 30" },
  { id: "rsiHigh", label: "RSI (14) over 70" },
  { id: "high52", label: "New 52-week high" },
  { id: "low52", label: "New 52-week low" },
  { id: "bigMove", label: "Big move (far larger than usual for the symbol)" },
];
export const PRESET_BY_ID = Object.fromEntries(PRESETS.map((p) => [p.id, p]));

// A bar's high (or low) beyond every one of the bars in the year before it. Only bars with a full
// year of history before them can qualify, so the first year of data never counts as "new highs".
function yearExtreme(bars, high) {
  const n = bars.length, out = new Array(n).fill(false);
  const val = (b) => (high ? b.high ?? b.close : b.low ?? b.close);
  const beats = (a, b) => (high ? a > b : a < b);
  const dq = []; // indices of bars inside the window, their values strictly worsening
  let head = 0;
  for (let i = 0; i < n; i++) {
    const t = bars[i].time, v = val(bars[i]);
    while (head < dq.length && bars[dq[head]].time < t - YEAR) head++;
    if (bars[0].time <= t - YEAR && head < dq.length && Number.isFinite(v) && beats(v, val(bars[dq[head]]))) out[i] = true;
    if (!Number.isFinite(v)) continue;
    while (dq.length > head && !beats(val(bars[dq.at(-1)]), v)) dq.pop();
    dq.push(i);
  }
  return out;
}

const change = (a, b) => (a > 0 && Number.isFinite(b) ? b / a - 1 : NaN);

// (i) => did the condition hold on bar i.
export function matcher(bars, cond = {}) {
  if (cond.rules) {
    const make = conditionFn(bars, cond.indicators || {});
    const fns = cond.rules.map(make);
    return (i) => fns.length > 0 && fns.every((f) => f(i));
  }
  const p = PRESET_BY_ID[cond.preset];
  if (!p) throw new Error(`Unknown condition "${cond.preset}"`);
  const x = Math.abs(Number(cond.pct ?? p.pct ?? 0)) / 100;
  const rsi = (op, v) => conditionFn(bars, { rsi: { id: "rsi", params: { length: 14 } } })({ left: "rsi", op, right: v });
  switch (p.id) {
    case "fall": return (i) => i > 0 && change(bars[i - 1].close, bars[i].close) <= -x;
    case "rise": return (i) => i > 0 && change(bars[i - 1].close, bars[i].close) >= x;
    case "gapUp": return (i) => i > 0 && change(bars[i - 1].close, bars[i].open) >= x;
    case "gapDown": return (i) => i > 0 && change(bars[i - 1].close, bars[i].open) <= -x;
    case "rsiLow": return rsi("<", 30);
    case "rsiHigh": return rsi(">", 70);
    case "high52": { const h = yearExtreme(bars, true); return (i) => h[i]; }
    case "low52": { const l = yearExtreme(bars, false); return (i) => l[i]; }
    case "bigMove": { const m = bigMoves(bars); return (i) => m.has(bars[i].time); }
  }
  return () => false;
}

// One symbol: its cases and the moves of every bar ("any bar"), in percent.
export function studyBars(bars, cond, { horizons = HORIZONS, window = Math.max(...horizons) } = {}) {
  const n = bars?.length || 0;
  const out = { cases: [], any: Object.fromEntries(horizons.map((h) => [h, []])), repeats: 0 };
  if (!n) return out;
  const hit = matcher(bars, cond);
  const move = (i, h) => (i + h < n ? change(bars[i].close, bars[i + h].close) * 100 : NaN);
  let next = 0; // the first bar that can be a new case
  for (let i = 0; i < n; i++) {
    for (const h of horizons) {
      const m = move(i, h);
      if (Number.isFinite(m)) out.any[h].push(m);
    }
    if (!hit(i)) continue;
    if (i < next) {
      out.repeats++;
      continue;
    }
    next = i + window;
    const moves = {};
    for (const h of horizons) {
      const m = move(i, h);
      moves[h] = Number.isFinite(m) ? m : null;
    }
    out.cases.push({ index: i, time: bars[i].time, close: bars[i].close, moves });
  }
  return out;
}

// Quartiles by linear interpolation between the closest ranks (sorted ascending).
const quantile = (s, q) => {
  if (!s.length) return null;
  const at = (s.length - 1) * q, lo = Math.floor(at), hi = Math.ceil(at);
  return s[lo] + (s[hi] - s[lo]) * (at - lo);
};

export function summary(values) {
  const s = values.filter(Number.isFinite).sort((a, b) => a - b);
  const n = s.length;
  if (!n) return { n: 0, median: null, mean: null, upPct: null, q1: null, q3: null, min: null, max: null };
  return {
    n,
    median: quantile(s, 0.5),
    mean: s.reduce((a, v) => a + v, 0) / n,
    upPct: (s.filter((v) => v > 0).length / n) * 100,
    q1: quantile(s, 0.25),
    q3: quantile(s, 0.75),
    min: s[0],
    max: s[n - 1],
  };
}

// Many symbols: parts = [{ symbol, bars }] (or already studied: { symbol, study }). Returns the
// summaries per horizon for the cases ("held") and for every bar ("any"), every case newest first
// with its symbol, and how many repeats were left out.
export function eventStudy(parts, cond, { horizons = HORIZONS, window = Math.max(...horizons) } = {}) {
  const cases = [], held = {}, any = {}, anyVals = Object.fromEntries(horizons.map((h) => [h, []]));
  let repeats = 0, symbols = 0, bars = 0;
  for (const p of parts) {
    const st = p.study || studyBars(p.bars, cond, { horizons, window });
    if (p.bars) bars += p.bars.length;
    else bars += p.barCount || 0;
    symbols++;
    repeats += st.repeats;
    for (const c of st.cases) cases.push({ symbol: p.symbol, ...c });
    for (const h of horizons) for (const v of st.any[h]) anyVals[h].push(v);
  }
  for (const h of horizons) {
    held[h] = summary(cases.map((c) => c.moves[h]).filter((v) => v != null));
    any[h] = summary(anyVals[h]);
  }
  cases.sort((a, b) => b.time - a.time);
  const measured = Math.max(0, ...horizons.map((h) => held[h].n));
  return { horizons, window, cases, held, any, repeats, symbols, bars, few: measured < FEW };
}
