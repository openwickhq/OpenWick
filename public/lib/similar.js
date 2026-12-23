// "Find similar past moments" (public/js/similar-card.js): the stretches of a symbol's own history
// whose closes took the most similar path to the last `length` bars up to a chosen bar, and what
// followed each one over the next `ahead` bars. Pure: bars in, numbers out.
//
// A path is each close as a percent move from the window's first close, so price level doesn't
// matter, and volume isn't used (indices and some feeds have none). Paths are compared with the
// Pearson correlation, which looks at shape only: a match can be bigger or smaller than the
// reference. Matches never overlap the reference window or each other, and each has its `ahead`
// bars after it, so every one has an outcome. These are past patterns, not predictions.
import { median } from "./peers.js";

export const MIN_BARS = 300;
export const LENGTH = { min: 10, max: 60, def: 20 };
export const AHEAD = { min: 1, max: 60, def: 10 };
export const COUNT = 10;

const clamp = (v, { min, max, def }) => (Number.isFinite(+v) ? Math.min(max, Math.max(min, Math.round(+v))) : def);
const okClose = (b) => b && Number.isFinite(b.close) && b.close > 0;

// Each close from start to start + len - 1 as a percent from the first.
export function pathOf(bars, start, len) {
  const c0 = bars[start].close, out = new Array(len);
  for (let k = 0; k < len; k++) out[k] = (bars[start + k].close / c0 - 1) * 100;
  return out;
}

// Pearson correlation of two paths of the same length; null when either is flat.
export function correlation(a, b) {
  const n = a.length;
  let ma = 0, mb = 0;
  for (let k = 0; k < n; k++) { ma += a[k]; mb += b[k]; }
  ma /= n; mb /= n;
  let sab = 0, saa = 0, sbb = 0;
  for (let k = 0; k < n; k++) {
    const da = a[k] - ma, db = b[k] - mb;
    sab += da * db; saa += da * da; sbb += db * db;
  }
  if (saa <= 1e-12 || sbb <= 1e-12) return null;
  return sab / Math.sqrt(saa * sbb);
}

// bars: oldest first, each with a close. end: the index of the chosen bar.
// Returns { error: "short" | "start" | "flat", have, need } when it can't search (too little
// history, too few bars before the chosen one, or closes that don't move or are missing), or
// { ref: { start, end, path }, length, ahead, matches, stats } with up to `count` matches, best first:
// { start, end, corr, path (the window, percent from its first close), after (the next `ahead`
// closes on the same scale), change (percent from the window's last close to `ahead` bars later) }.
// stats: { n, up, best, median, worst } of the matches' changes (null with no matches).
export function findSimilar(bars, end, opts = {}) {
  const length = clamp(opts.length, LENGTH), ahead = clamp(opts.ahead, AHEAD);
  const count = opts.count ?? COUNT, minBars = opts.minBars ?? MIN_BARS;
  const n = bars?.length || 0;
  if (n < minBars) return { error: "short", have: n, need: minBars };
  if (!(end >= length - 1 && end < n)) return { error: "start", have: end + 1, need: length };
  const r0 = end - length + 1;
  for (let k = r0; k <= end; k++) if (!okClose(bars[k])) return { error: "flat" };
  const refPath = pathOf(bars, r0, length);
  if (correlation(refPath, refPath) == null) return { error: "flat" }; // no move at all to match
  // A bar with no usable close can't be in any window or outcome: the last bad bar so far, by index.
  const lastBad = new Int32Array(n);
  for (let k = 0, bad = -1; k < n; k++) lastBad[k] = okClose(bars[k]) ? bad : (bad = k);
  const cands = [];
  for (let s = 0; s + length - 1 + ahead < n; s++) {
    const e = s + length - 1;
    if (e >= r0 && s <= end) continue; // overlaps the reference window
    if (lastBad[e + ahead] >= s) continue;
    const corr = correlation(refPath, pathOf(bars, s, length));
    if (corr != null) cands.push({ s, corr });
  }
  cands.sort((a, b) => b.corr - a.corr || b.s - a.s);
  // Best first, skipping any window that overlaps one already taken.
  const taken = [];
  for (const c of cands) {
    if (taken.length >= count) break;
    if (taken.some((t) => c.s <= t.s + length - 1 && t.s <= c.s + length - 1)) continue;
    taken.push(c);
  }
  const matches = taken.map(({ s, corr }) => {
    const e = s + length - 1, c0 = bars[s].close;
    const after = [];
    for (let k = 1; k <= ahead; k++) after.push((bars[e + k].close / c0 - 1) * 100);
    return { start: s, end: e, corr, path: pathOf(bars, s, length), after, change: (bars[e + ahead].close / bars[e].close - 1) * 100 };
  });
  return { ref: { start: r0, end, path: refPath }, length, ahead, matches, stats: statsOf(matches.map((m) => m.change)) };
}

export function statsOf(changes) {
  const v = changes.filter(Number.isFinite);
  if (!v.length) return null;
  return { n: v.length, up: v.filter((x) => x > 0).length, best: Math.max(...v), median: median(v), worst: Math.min(...v) };
}
