// The chart-reading practice game (/practice, js/practice-page.js): picking a round and scoring it.
// Pure, so it can be tested with a seeded random number generator (test/practice.test.js).
//
// A round: a random market (equal chance for each one picked), a random symbol from that market's
// main list (or the top coins), and a random bar with at least BEFORE bars before it and AFTER bars
// after it. The player sees the SHOWN bars up to that bar, with prices rebased so its close is 100
// and no names or dates, and says whether the price will be higher (up) or lower (down) a number of
// bars later, or skips. The score is the percent move in the direction picked.

export const MARKETS = ["US", "GB", "JP", "DE", "HK", "IN", "CRYPTO"];
export const SHOWN = 120;
export const BEFORE = 200;
export const AFTER = 20;
export const HORIZONS = [5, 10, 20];
export const TOP_COINS = 100;

// Exchange names in the browser's symbol index (lib/symbol-index.js) to markets.
const EX_MARKET = { US: "US", LSE: "GB", Tokyo: "JP", Xetra: "DE", HKEX: "HK", NSE: "IN" };
// Coins pegged to a currency or to gold: their charts are flat lines, nothing to read.
const PEGGED = new Set(["USDT", "USDC", "FDUSD", "DAI", "TUSD", "USDE", "USD1", "USDP", "PYUSD", "BUSD", "EUR", "EURI", "AEUR", "USDS", "RLUSD", "XUSD", "BFUSD", "PAXG", "XAUT", "U"]);

// A small seeded random number generator (mulberry32): the same seed gives the same rounds.
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (rand, list) => list[Math.min(list.length - 1, Math.floor(rand() * list.length))];

// The symbols each market draws from, from the rows of /js/symbol-index.js
// ([symbol, name, type, exchange, aliases]): each country's main stock list, and the top coins
// by market cap (the name ends "(#rank)").
export function buildPool(rows, topCoins = TOP_COINS) {
  const pool = Object.fromEntries(MARKETS.map((m) => [m, []]));
  const seen = new Set();
  for (const r of rows || []) {
    const [symbol, name = "", type, exchange, base = ""] = r || [];
    if (!symbol || seen.has(symbol)) continue;
    if (type === "stock" && EX_MARKET[exchange]) {
      seen.add(symbol);
      pool[EX_MARKET[exchange]].push({ symbol, name });
    } else if (type === "crypto") {
      const rank = Number(/\(#(\d+)\)\s*$/.exec(name)?.[1]);
      if (!(rank <= topCoins) || PEGGED.has(String(base).toUpperCase())) continue;
      seen.add(symbol);
      pool.CRYPTO.push({ symbol, name: name.replace(/\s*\(#\d+\)\s*$/, ""), rank });
    }
  }
  return pool;
}

// The markets to draw from: the ones picked that have symbols, or every market with symbols when
// none of the picked ones has any.
export function marketsToUse(pool, picked) {
  const has = (m) => pool?.[m]?.length > 0;
  const want = (picked || []).filter((m) => MARKETS.includes(m) && has(m));
  return want.length ? want : MARKETS.filter(has);
}

// A market with equal chance, then a symbol in it with equal chance. `avoid`: symbols not to pick
// again (the last few rounds'), as long as the market has others.
export function pickSymbol(rand, pool, picked, avoid = []) {
  const markets = marketsToUse(pool, picked);
  if (!markets.length) return null;
  const market = pick(rand, markets);
  const skip = new Set(avoid);
  const list = pool[market].filter((x) => !skip.has(x.symbol));
  const x = pick(rand, list.length ? list : pool[market]);
  return { market, symbol: x.symbol, name: x.name };
}

// Bars a round can use: in time order, with prices above zero.
export function cleanBars(bars) {
  const ok = (v) => Number.isFinite(v) && v > 0;
  const out = (bars || []).filter((b) => b && Number.isFinite(b.time) && ok(b.open) && ok(b.high) && ok(b.low) && ok(b.close));
  out.sort((a, b) => a.time - b.time);
  return out.filter((b, i) => i === 0 || b.time > out[i - 1].time);
}

// The decision bar: an index with at least `before` bars before it and `after` bars after it, or -1
// when the history is too short.
export function pickDecision(rand, n, { before = BEFORE, after = AFTER } = {}) {
  const lo = before, hi = n - 1 - after;
  if (!(hi >= lo)) return -1;
  return lo + Math.min(hi - lo, Math.floor(rand() * (hi - lo + 1)));
}

// What the player sees and what plays in after: `past` (the `shown` bars up to and including the
// decision bar) and `future` (the next `horizon` bars), with prices times 100 / the decision close,
// times counted in bars (1, 2, 3… days from 1970, so no real date shows), and volume as a multiple of
// the shown bars' average (null when there's none).
export function roundView(bars, i, { shown = SHOWN, horizon = 10 } = {}) {
  const k = 100 / bars[i].close;
  const from = Math.max(0, i - shown + 1);
  const seen = bars.slice(from, i + 1);
  const vols = seen.map((b) => b.volume).filter((v) => Number.isFinite(v) && v > 0);
  const avg = vols.length >= seen.length / 2 ? vols.reduce((a, b) => a + b, 0) / vols.length : 0;
  const view = (b, j) => ({
    time: (j + 1) * 86400,
    open: b.open * k,
    high: b.high * k,
    low: b.low * k,
    close: b.close * k,
    volume: avg && Number.isFinite(b.volume) ? b.volume / avg : null,
  });
  const past = seen.map((b, j) => view(b, j));
  const future = bars.slice(i + 1, i + 1 + horizon).map((b, j) => view(b, past.length + j));
  return { past, future };
}

// The percent move from the decision bar's close to the close `horizon` bars later.
export function moveOf(bars, i, horizon) {
  const a = bars[i]?.close, b = bars[i + horizon]?.close;
  return a > 0 && b > 0 ? (b / a - 1) * 100 : null;
}

// The score: the move in the direction picked (up: the move, down: minus the move), null for a skip.
export function scoreOf(choice, move) {
  if (!Number.isFinite(move)) return null;
  if (choice === "up") return move;
  if (choice === "down") return -move;
  return null;
}

// ---------- the running totals (kept in localStorage by the page) ----------
// rounds: answered rounds (skips not counted), hits: rounds whose score was above zero, total: the
// scores added up, streak: hits in a row now, best: the longest streak, skips: rounds skipped.
export const emptyStats = () => ({ rounds: 0, hits: 0, total: 0, streak: 0, best: 0, skips: 0 });

export function readStats(raw) {
  const s = emptyStats();
  if (!raw || typeof raw !== "object") return s;
  for (const k of Object.keys(s)) {
    const v = Number(raw[k]);
    if (Number.isFinite(v)) s[k] = k === "total" ? v : Math.max(0, Math.floor(v));
  }
  s.hits = Math.min(s.hits, s.rounds);
  s.best = Math.max(s.best, s.streak);
  return s;
}

// The totals after one round. A skip keeps the streak as it is.
export function addResult(stats, choice, score) {
  const s = readStats(stats);
  if (choice !== "up" && choice !== "down") {
    s.skips += 1;
    return s;
  }
  if (!Number.isFinite(score)) return s;
  const hit = score > 0;
  s.rounds += 1;
  s.total += score;
  if (hit) s.hits += 1;
  s.streak = hit ? s.streak + 1 : 0;
  s.best = Math.max(s.best, s.streak);
  return s;
}

// Hit rate (percent) and average score (percent), null before the first answered round.
export function summary(stats) {
  const s = readStats(stats);
  return {
    ...s,
    hitRate: s.rounds ? (s.hits / s.rounds) * 100 : null,
    average: s.rounds ? s.total / s.rounds : null,
  };
}

// ---------- today's list (kept in localStorage by the page) ----------
// Each answer of the day, newest first, for the list under the chart. A list from an earlier day
// starts again empty. `day` is the local date as YYYY-MM-DD.
export const HISTORY_MAX = 300;
const CHOICES = ["up", "down", "skip"];
const numOrNull = (v) => (Number.isFinite(v) ? v : null);
function cleanItem(x) {
  if (!x || typeof x !== "object" || typeof x.symbol !== "string" || !x.symbol || !CHOICES.includes(x.choice) || !Number.isFinite(x.t)) return null;
  return {
    symbol: x.symbol,
    name: typeof x.name === "string" ? x.name : x.symbol,
    market: typeof x.market === "string" ? x.market : "",
    tf: x.tf === "1W" ? "1W" : "1D",
    t: x.t,
    horizon: Number.isInteger(x.horizon) && x.horizon > 0 ? x.horizon : null,
    choice: x.choice,
    move: numOrNull(x.move),
    score: x.choice === "skip" ? null : numOrNull(x.score),
  };
}

export function readHistory(raw, day) {
  if (!raw || typeof raw !== "object" || raw.day !== day || !Array.isArray(raw.items)) return { day, items: [] };
  return { day, items: raw.items.map(cleanItem).filter(Boolean).slice(0, HISTORY_MAX) };
}

export function addHistory(raw, item, day) {
  const h = readHistory(raw, day);
  const x = cleanItem(item);
  return x ? { day, items: [x, ...h.items].slice(0, HISTORY_MAX) } : h;
}

// Answered (skips left out), hit rate and average score for a list, as in summary().
export function historySummary(items) {
  const scored = items.filter((x) => x.choice !== "skip" && Number.isFinite(x.score));
  const hits = scored.filter((x) => x.score > 0).length;
  return {
    answered: scored.length,
    hitRate: scored.length ? (hits / scored.length) * 100 : null,
    average: scored.length ? scored.reduce((a, x) => a + x.score, 0) / scored.length : null,
  };
}
