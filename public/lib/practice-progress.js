// The Practice page's day-by-day record, for the 30-day chart under Your results: for each local
// date and mode, how many charts counted and how many of them were a success (Guess: a right
// answer; daily challenges: a right answer; Trading: a chart whose return beat holding). Kept in
// localStorage by the page; days older than KEEP_DAYS are dropped.
import { dayStart } from "./practice-daily.js";

export const KEEP_DAYS = 120;
const MODES = ["guess", "trade", "daily"];
const isDay = (d) => Number.isFinite(dayStart(d));
// The YYYY-MM-DD date `n` days after `day` (before it when n is negative).
export function shiftDay(day, n) {
  const d = new Date((dayStart(day) + n * 86400) * 1000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

// { "YYYY-MM-DD": { guess: [wins, count], trade: [...], daily: [...] } }, cleaned.
export function readDays(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [day, v] of Object.entries(raw)) {
    if (!isDay(day) || !v || typeof v !== "object") continue;
    for (const m of MODES) {
      const [w, n] = Array.isArray(v[m]) ? v[m].map(Number) : [];
      if (Number.isInteger(n) && n > 0 && Number.isInteger(w) && w >= 0) (out[day] ??= {})[m] = [Math.min(w, n), n];
    }
  }
  return out;
}

// One more chart for `mode` on `day`, a success or not; days before the kept window go.
export function addDay(raw, day, mode, win) {
  const out = readDays(raw);
  if (!MODES.includes(mode) || !isDay(day)) return out;
  const [w, n] = out[day]?.[mode] || [0, 0];
  (out[day] ??= {})[mode] = [w + (win ? 1 : 0), n + 1];
  const oldest = shiftDay(day, -KEEP_DAYS);
  for (const d of Object.keys(out)) if (d < oldest) delete out[d];
  return out;
}

// The record without one mode (Reset game clears only the mode in use).
export function clearMode(raw, mode) {
  const out = readDays(raw);
  for (const d of Object.keys(out)) {
    delete out[d][mode];
    if (!Object.keys(out[d]).length) delete out[d];
  }
  return out;
}

// The last `n` days up to `end` for a mode, oldest first: { day, wins, count, rate } with rate a
// percent, null on a day without charts. `average` is over all the charts in those days.
export function lastDays(raw, end, mode, n = 30) {
  const days = readDays(raw);
  const list = [];
  let w = 0, c = 0;
  for (let i = n - 1; i >= 0; i--) {
    const day = shiftDay(end, -i);
    const [wins, count] = days[day]?.[mode] || [0, 0];
    w += wins;
    c += count;
    list.push({ day, wins, count, rate: count ? (wins / count) * 100 : null });
  }
  return { list, average: c ? (w / c) * 100 : null, played: list.filter((x) => x.count).length };
}
