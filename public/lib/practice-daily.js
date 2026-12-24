// The daily challenge on the Practice page: the same 10 charts for everyone on a given date, picked
// from the date alone so no server is needed. Each chart has a few candidates (a symbol and a date
// to stop at), in case a symbol's history is too short; which candidates there are depends only on
// the date and the symbol list, so it doesn't depend on what loaded. Played as Up or Down over the
// next 10 daily bars, without skipping. Progress and the streak of days played stay in localStorage.
import { seeded, pickSymbol, MARKETS, BEFORE, AFTER } from "./practice.js";

export const DAILY_CHARTS = 10;
export const DAILY_HORIZON = 10;
const CANDIDATES = 4;
const YEAR = 365.25 * 86400;

// FNV-1a: a 32-bit seed from a string.
export function seedOf(text) {
  let h = 0x811c9dc5;
  for (const c of String(text)) {
    h ^= c.codePointAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

// Seconds at 00:00 UTC of a YYYY-MM-DD date, or NaN.
export function dayStart(day) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day || "");
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 1000 : NaN;
}

// The plan for a day: DAILY_CHARTS lists of candidates { symbol, name, market, target }, no symbol
// twice, each target between one and eight years before the day.
export function dailyPlan(day, pool) {
  const rand = seeded(seedOf(`openwick-daily-${day}`));
  const start = dayStart(day);
  const used = [];
  const plan = [];
  for (let k = 0; k < DAILY_CHARTS; k++) {
    const list = [];
    for (let c = 0; c < CANDIDATES; c++) {
      const s = pickSymbol(rand, pool, MARKETS, used);
      const target = Math.round(start - (1 + rand() * 7) * YEAR);
      if (!s) continue;
      used.push(s.symbol);
      list.push({ ...s, target });
    }
    plan.push(list);
  }
  return plan;
}

// The decision bar for a candidate: the last bar at or before its target, kept far enough from both
// ends of the history; -1 when the history is too short.
export function dailyIndex(bars, target, { before = BEFORE, after = AFTER } = {}) {
  const lo = before, hi = bars.length - 1 - after;
  if (!(hi >= lo)) return -1;
  let at = -1;
  let a = 0, b = bars.length - 1;
  while (a <= b) {
    const m = (a + b) >> 1;
    if (bars[m].time <= target) (at = m), (a = m + 1);
    else b = m - 1;
  }
  return Math.min(hi, Math.max(lo, at));
}

// ---------- today's progress ----------
const numOrNull = (v) => (Number.isFinite(v) ? v : null);
function cleanAnswer(x) {
  if (!x || typeof x !== "object" || typeof x.symbol !== "string" || !x.symbol || !["up", "down"].includes(x.choice) || !Number.isFinite(x.t)) return null;
  return { symbol: x.symbol, name: typeof x.name === "string" ? x.name : x.symbol, market: typeof x.market === "string" ? x.market : "", tf: "1D", t: x.t, horizon: DAILY_HORIZON, choice: x.choice, move: numOrNull(x.move), score: numOrNull(x.score) };
}
export function readDaily(raw, day) {
  if (!raw || typeof raw !== "object" || raw.day !== day || !Array.isArray(raw.items)) return { day, items: [] };
  return { day, items: raw.items.map(cleanAnswer).filter(Boolean).slice(0, DAILY_CHARTS) };
}
// Answers are kept in the order played.
export function addDaily(raw, answer, day) {
  const d = readDaily(raw, day);
  const x = cleanAnswer(answer);
  return x && d.items.length < DAILY_CHARTS ? { day, items: [...d.items, x] } : d;
}
export const dailyDone = (d) => d.items.length >= DAILY_CHARTS;

// Right answers (a score above zero), the scores added up, and a row of squares for sharing: a
// filled one for right, an empty one for wrong.
export function dailyResult(items) {
  const right = items.filter((x) => x.score > 0).length;
  return { right, total: items.reduce((n, x) => n + (x.score || 0), 0), squares: items.map((x) => (x.score > 0 ? "■" : "□")).join("") };
}

// ---------- the streak of days played ----------
// last: the last day finished, streak: days in a row up to it, best: the longest run, played: days
// finished.
export function readStreak(raw) {
  const ok = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0);
  const r = raw && typeof raw === "object" ? raw : {};
  const s = { last: typeof r.last === "string" && Number.isFinite(dayStart(r.last)) ? r.last : null, streak: ok(r.streak), best: ok(r.best), played: ok(r.played) };
  s.best = Math.max(s.best, s.streak);
  return s;
}
// After finishing `day`: one more day in a row if the last was the day before, else a new run.
// Finishing the same day again changes nothing.
export function addStreak(raw, day) {
  const s = readStreak(raw);
  if (s.last === day) return s;
  const gap = Math.round((dayStart(day) - dayStart(s.last)) / 86400);
  s.streak = s.last && gap === 1 ? s.streak + 1 : 1;
  s.best = Math.max(s.best, s.streak);
  s.played += 1;
  s.last = day;
  return s;
}
// The streak as it stands on `day`: broken when the last day finished is before yesterday.
export function currentStreak(raw, day) {
  const s = readStreak(raw);
  const gap = s.last ? Math.round((dayStart(day) - dayStart(s.last)) / 86400) : Infinity;
  return gap <= 1 ? s.streak : 0;
}
