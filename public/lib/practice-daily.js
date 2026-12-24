// The daily challenges on the Practice page: for each horizon (5, 10, 20 or 30 daily bars ahead) the
// same 10 charts for everyone on a given date, picked from the date and the horizon alone so no
// server is needed; each horizon has its own charts, so one doesn't give another away. Each chart has a few candidates (a symbol and a date
// to stop at), in case a symbol's history is too short; which candidates there are depends only on
// the date, the horizon and the symbol list, so it doesn't depend on what loaded. Played as Up or
// Down without skipping. Progress and the streak of days played stay in localStorage.
import { seeded, pickSymbol, MARKETS, BEFORE, AFTER } from "./practice.js";

export const DAILY_CHARTS = 10;
export const DAILY_HORIZONS = [5, 10, 20, 30];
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

// The plan for a day and horizon: DAILY_CHARTS lists of candidates { symbol, name, market, target },
// no symbol twice, each target between one and eight years before the day. (The 10-bar challenge
// keeps the seed it had before there were other horizons.)
export function dailyPlan(day, pool, horizon = DAILY_HORIZON) {
  const rand = seeded(seedOf(horizon === DAILY_HORIZON ? `openwick-daily-${day}` : `openwick-daily-${day}-${horizon}`));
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
export function dailyIndex(bars, target, { before = BEFORE, after = AFTER, horizon = 0 } = {}) {
  after = Math.max(after, horizon);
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
// { day, sets: { 5: [...], 10: [...], 20: [...], 30: [...] } }, the answers of each horizon in the
// order played. A day saved before there were horizons holds the 10-bar answers as `items`.
const numOrNull = (v) => (Number.isFinite(v) ? v : null);
function cleanAnswer(x, horizon) {
  if (!x || typeof x !== "object" || typeof x.symbol !== "string" || !x.symbol || !["up", "down"].includes(x.choice) || !Number.isFinite(x.t)) return null;
  return { symbol: x.symbol, name: typeof x.name === "string" ? x.name : x.symbol, market: typeof x.market === "string" ? x.market : "", tf: "1D", t: x.t, horizon, choice: x.choice, move: numOrNull(x.move), score: numOrNull(x.score) };
}
export function readDaily(raw, day) {
  const sets = Object.fromEntries(DAILY_HORIZONS.map((h) => [h, []]));
  if (!raw || typeof raw !== "object" || raw.day !== day) return { day, sets };
  const from = raw.sets && typeof raw.sets === "object" ? raw.sets : { [DAILY_HORIZON]: raw.items };
  for (const h of DAILY_HORIZONS) {
    if (Array.isArray(from[h])) sets[h] = from[h].map((x) => cleanAnswer(x, h)).filter(Boolean).slice(0, DAILY_CHARTS);
  }
  return { day, sets };
}
export function addDaily(raw, answer, day, horizon = DAILY_HORIZON) {
  const d = readDaily(raw, day);
  const x = cleanAnswer(answer, horizon);
  if (!x || !d.sets[horizon] || d.sets[horizon].length >= DAILY_CHARTS) return d;
  return { day, sets: { ...d.sets, [horizon]: [...d.sets[horizon], x] } };
}
export const dailyDone = (d, horizon = DAILY_HORIZON) => (d.sets[horizon]?.length || 0) >= DAILY_CHARTS;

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
