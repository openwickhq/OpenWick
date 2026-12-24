// The weekly review's sums (review-page.js), kept apart from the page so they can be tested. A week
// runs from Monday 00:00 to the next Monday 00:00 in this computer's own time zone. Price bars are
// dated by their trading day (daily bars start at 00:00 UTC on the exchange's date), so a market's
// week is its bars dated Monday to Sunday; journal trades and notes are placed by their own time.
import { resample } from "../lib/series.js";
import { moveAt } from "./big-moves.js";
import { matchTrades, applyCharges, rOf, tradeStats, breakdown, DEFAULT_SETTINGS } from "../lib/journal.js";

const pad = (n) => String(n).padStart(2, "0");
// A local date as "2026-12-14".
export const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

// The week holding the moment `d`: { start (Monday 00:00), end (the next Monday 00:00), key (Monday's
// date), last (Sunday's date), days (the seven dates) }. Built from calendar dates, so a week with a
// clock change still runs Monday to Sunday (it is then an hour shorter or longer).
export function weekOf(d) {
  const start = addDays(d, -((d.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => dateKey(addDays(start, i)));
  return { start, end: addDays(start, 7), key: days[0], last: days[6], days };
}
// "2026-12-14" (any day of the week) -> that week, or null for anything else.
export function weekFromKey(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ""));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return dateKey(d) === key ? weekOf(d) : null;
}
// The week n weeks after w (before it when n is negative).
export const shiftWeek = (w, n) => weekOf(addDays(w.start, 7 * n));
// The week the page opens on: on a Saturday or Sunday the one ending then (stock markets have closed
// for it), on other days the one before.
export function defaultWeek(now = new Date()) {
  const w = weekOf(now);
  return now.getDay() === 0 || now.getDay() === 6 ? w : shiftWeek(w, -1);
}
// The home page mentions the review from Saturday to Monday.
export const reviewReady = (now = new Date()) => [6, 0, 1].includes(now.getDay());
// A moment (ms) inside the week.
export const inWeek = (ms, w) => Number.isFinite(ms) && ms >= w.start.getTime() && ms < w.end.getTime();
// The week hasn't ended yet at `now`.
export const weekOpen = (w, now = new Date()) => now.getTime() < w.end.getTime();

// ---------- prices ----------
const utcDay = (key) => Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10))) / 1000;
const barKey = (b) => new Date(b.time * 1000).toISOString().slice(0, 10);
// The last close on or before the date `key`, from daily bars (oldest first), or null.
export function closeAsOf(bars, key) {
  const t = utcDay(key) + 86399;
  for (let i = (bars?.length || 0) - 1; i >= 0; i--) if (bars[i].time <= t && bars[i].close > 0) return bars[i].close;
  return null;
}
// The week's move of one symbol from its daily bars: { pct, x (times its usual weekly move, or null),
// close, prev, time (the week bar's start), weekly (the weekly bars), i (the week's index) }, or null
// when it had no bar that week or none before it.
export function weekMove(daily, w) {
  const weekly = resample(daily || [], "1W");
  const t = utcDay(w.key), i = weekly.findIndex((b) => b.time === t);
  if (i < 1) return null;
  const m = moveAt(weekly, i);
  return m && { pct: m.pct, x: m.x, close: weekly[i].close, prev: weekly[i - 1].close, time: t, weekly, i };
}
// Each day's move inside the week: [{ key, time, pct, x }] for the days with a bar.
export function dayMoves(daily, w) {
  const out = [];
  const days = new Set(w.days);
  for (let i = 1; i < (daily?.length || 0); i++) {
    const k = barKey(daily[i]);
    if (!days.has(k)) continue;
    const m = moveAt(daily, i);
    if (m) out.push({ key: k, time: daily[i].time, pct: m.pct, x: m.x });
  }
  return out;
}
// The watchlist's moves for the week, biggest first (by size, up or down). bars: { symbol: daily bars }.
export function watchlistMoves(symbols, bars, w) {
  return symbols.map((symbol) => ({ symbol, m: weekMove(bars[symbol], w) }))
    .filter((r) => r.m)
    .sort((a, b) => Math.abs(b.m.pct) - Math.abs(a.m.pct));
}

// The holdings' value at the end of the week before and at the end of this one, in the home currency,
// at those days' closes and exchange rates. holdings: [{ symbol (the chart's), qty, unit (what one unit
// of the price is worth in cur: 0.01 for pence), cur }]; bars: { symbol: daily bars }; fx: { cur: daily
// bars of that currency in the home one } (the home currency itself needs none). Holdings without a
// price or a rate for both days are left out and listed in `missing`. These are today's holdings: what
// was bought or sold during the week isn't known.
export function portfolioWeek(holdings, bars, fx, w, base) {
  const before = dateKey(addDays(w.start, -1));
  const rate = (cur, key) => (cur === base ? 1 : closeAsOf(fx[cur], key));
  const rows = [], missing = [];
  for (const h of holdings) {
    const p0 = closeAsOf(bars[h.symbol], before), p1 = closeAsOf(bars[h.symbol], w.last);
    const r0 = rate(h.cur, before), r1 = rate(h.cur, w.last);
    if (!(p0 > 0 && p1 > 0 && r0 > 0 && r1 > 0 && h.qty)) {
      missing.push(h.symbol);
      continue;
    }
    const v0 = h.qty * p0 * (h.unit || 1) * r0, v1 = h.qty * p1 * (h.unit || 1) * r1;
    rows.push({ symbol: h.symbol, start: v0, end: v1, change: v1 - v0, pct: (p1 / p0 - 1) * 100 });
  }
  const start = rows.reduce((a, r) => a + r.start, 0), end = rows.reduce((a, r) => a + r.end, 0);
  rows.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  return { start, end, change: end - start, pct: start > 0 ? (end / start - 1) * 100 : null, rows, missing };
}

// ---------- your own data ----------
// The journal's trades closed during the week (public/lib/journal.js does the matching and the
// stats): { stats (tradeStats), mistakes ([{ key, trades, totalR, byCur }] most used first), best,
// worst (by R, else by P&L), opened (trades opened in the week, still open or not), rows }.
export function journalWeek(doc, w) {
  const settings = { ...DEFAULT_SETTINGS, ...(doc?.settings || {}) };
  const trades = applyCharges(matchTrades(doc?.fills || []), settings);
  const meta = doc?.meta || {};
  const all = trades.map((trade) => ({ trade, meta: meta[trade.id] || {}, r: rOf(trade, meta[trade.id] || {}, settings) }));
  const rows = all.filter((x) => !x.trade.open && inWeek(x.trade.exitTime * 1000, w));
  const opened = all.filter((x) => inWeek(x.trade.entryTime * 1000, w)).length;
  const score = (x) => (x.r != null ? x.r : null);
  const byScore = [...rows].sort((a, b) => (score(b) ?? -Infinity) - (score(a) ?? -Infinity) || b.trade.net - a.trade.net);
  const mistakes = breakdown(rows, "mistake").filter((g) => g.key !== "No mistake");
  return { stats: tradeStats(rows), mistakes, best: byScore[0] || null, worst: byScore.length > 1 ? byScore.at(-1) : null, opened, rows, settings };
}
// The currency the journal's totals are shown in: its setting, or the one most of the trades are in.
export function journalBase(rows, settings) {
  if (settings?.base) return settings.base;
  const n = {};
  for (const x of rows) n[x.trade.cur] = (n[x.trade.cur] || 0) + 1;
  return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] || "USD";
}
// Notes written during the week, oldest first.
export const notesWeek = (notes, w) => (notes || []).filter((n) => inWeek(Date.parse(n.created), w)).sort((a, b) => Date.parse(a.created) - Date.parse(b.created));
// The calendar's high-impact events in the week, in time order, without repeats (the same release
// can come from two markets' calendars). events: [{ title, date, impact, country, … }].
export function calendarWeek(events, w) {
  const seen = new Set();
  return (events || [])
    .filter((e) => e.impact === "High" && inWeek(Date.parse(e.date), w))
    .filter((e) => { const k = `${e.title}|${e.date}|${e.country}`; return !seen.has(k) && seen.add(k); })
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}
