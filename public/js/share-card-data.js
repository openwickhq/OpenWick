// The figures on a share card (share-card.js), kept apart from the page so they can be tested:
// which bars the chart shows, the change over them and over the last day, and the facts of one
// bar's move. Every price here comes from the chart's own bars in the currency it shows
// (pane.tradeBars()), so the card says what the chart says.
import { moveAt } from "./big-moves.js";
import { barCovering } from "./move-facts.js";

// The index of the last bar starting at or before t, or -1.
export function atOrBefore(bars, t) {
  let lo = 0, hi = (bars?.length || 0) - 1, at = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (bars[m].time <= t) { at = m; lo = m + 1; } else hi = m - 1;
  }
  return at;
}

// The bars inside the chart's visible logical range (the library's { from, to }, which can reach
// past either end into empty space): { from, to } indices into a list of n bars, or null.
export function viewSpan(n, range) {
  if (!n) return null;
  if (!range || !Number.isFinite(range.from) || !Number.isFinite(range.to)) return { from: 0, to: n - 1 };
  const from = Math.max(0, Math.ceil(range.from - 0.5)), to = Math.min(n - 1, Math.floor(range.to + 0.5));
  return from <= to ? { from, to } : null;
}

// The change over the bars from fromTime to toTime: from the close before the first of them (its
// open when it's the first bar there is) to the last one's close. { pct, abs, base, close, first,
// last } with first and last the bar times, or null.
export function rangeChange(bars, fromTime, toTime) {
  const j = atOrBefore(bars, toTime);
  let i = atOrBefore(bars, fromTime);
  if (i < 0 || bars[i].time < fromTime) i++;
  if (j < 0 || i > j) return null;
  const base = i > 0 ? bars[i - 1].close : bars[i].open, close = bars[j].close;
  if (!(base > 0) || !Number.isFinite(close)) return null;
  return { pct: (close / base - 1) * 100, abs: close - base, base, close, first: bars[i].time, last: bars[j].time };
}

// The last bar's change from the previous day's close: on a daily chart the bar before; on an
// intraday one the last close of an earlier day, where dayOf(t) says which day a bar belongs to
// (the exchange's trading day). { pct, abs, day } (day: the last bar's dayOf), or null.
export function dayChange(bars, daily, dayOf = (t) => Math.floor(t / 86400)) {
  const n = bars?.length || 0, last = bars?.[n - 1];
  if (!last || !Number.isFinite(last.close)) return null;
  let prev = null;
  if (daily) prev = bars[n - 2]?.close;
  else {
    const today = dayOf(last.time);
    for (let i = n - 2; i >= 0; i--) if (dayOf(bars[i].time) < today) { prev = bars[i].close; break; }
  }
  if (!(prev > 0)) return null;
  return { pct: (last.close / prev - 1) * 100, abs: last.close - prev, day: dayOf(last.time) };
}

// The same from a separate list of daily bars (for weekly and monthly charts): the latest close
// (the chart's own, so the two agree) against the close of the daily bar before the latest one.
// Only for a chart at its latest bar (not in replay), since the daily bars end today.
export function dayChangeFromDaily(lastClose, daily) {
  const j = (daily?.length || 0) - 1;
  if (j < 1 || !Number.isFinite(lastClose)) return null;
  const prev = daily[j - 1].close;
  if (!(prev > 0)) return null;
  return { pct: (lastClose / prev - 1) * 100, abs: lastClose - prev, day: Math.floor(daily[j].time / 86400) };
}

// The facts line for bar i: its move (percent and times its usual move, big-moves.js moveAt), its
// volume against the average when that was heavy, and the benchmark's move over the same bar
// (benchBars: the benchmark's own bars on the same interval, or null). Facts only, no verdict.
export function barFacts(bars, i, benchBars = null, tfSec = 86400) {
  const m = moveAt(bars, i);
  if (!m) return null;
  let market = null;
  if (benchBars?.length) {
    const j = barCovering(benchBars, bars[i].time, tfSec);
    const bm = j > 0 ? moveAt(benchBars, j) : null;
    if (bm) market = bm.pct;
  }
  return { time: bars[i].time, pct: m.pct, x: m.x, vol: m.vol != null && m.vol >= 1.5 ? m.vol : null, market };
}

// A percent as the card writes it: +6.20%, −1.05% (a real minus sign), 0.00%.
export const pctText = (v) => (Math.abs(v) < 0.005 ? "0.00%" : `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}%`);

// The card's sizes: the wide one for posts and the square one.
export const SIZES = { wide: { w: 1600, h: 900 }, square: { w: 1200, h: 1200 } };

// Where things go on a card w × h: the header (headLines lines of text under the symbol), the
// chart's box, and the footer (footLines lines: the facts and the mark; 0 for none). Card pixels.
export const LINE = 40;
export function cardLayout(w, h, { headLines = 1, footLines = 1 } = {}) {
  const pad = Math.round(w * 0.03), head = 88 + LINE * headLines, foot = footLines ? 24 + LINE * footLines : 0;
  const chart = { x: pad, y: pad + head, w: w - 2 * pad, h: h - 2 * pad - head - foot };
  return { pad, head: { x: pad, y: pad, w: w - 2 * pad, h: head }, chart, foot: footLines ? { x: pad, y: chart.y + chart.h, w: w - 2 * pad, h: foot } : null };
}

// Parts of a line spread over at most `max` lines (width(text) measures; room: the pixels a line
// has, or a list of them per line, the last one for the rest), joined with `sep`. Whatever still
// doesn't fit stays on the last line, to be cut there.
export function wrapParts(parts, room, width, sep = "  ·  ", max = 2) {
  const lines = [];
  const roomOf = (k) => (Array.isArray(room) ? room[Math.min(k, room.length - 1)] : room);
  for (const p of parts.filter(Boolean)) {
    const cur = lines.at(-1);
    if (cur != null && (width(cur + sep + p) <= roomOf(lines.length - 1) || lines.length >= max)) lines[lines.length - 1] = cur + sep + p;
    else lines.push(p);
  }
  return lines;
}
