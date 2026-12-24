// Trade mode for the Practice page: a hidden chart is replayed one bar at a time and traded long or
// short, with an optional stop and target. Prices are the rebased ones from roundView() in
// practice.js. An order fills at once at the latest close, as in the chart's bar replay. The stop and
// target are prices: set as percent distances from the fill when the order goes in, they stay where
// they are while the market moves, and change only when moved on purpose (setLevel, setExits,
// breakeven), never to the wrong side of the latest close. They work from the next bar; a bar that
// opens past one fills at its open, and when one bar reaches both, the stop wins (the strategy
// tester's cautious rule). R is measured against the risk taken when the stop was first set, so
// moving it later doesn't change what 1R was. Each trade uses the whole account, without leverage or
// costs, so the account return is the trades' returns compounded. The page keeps the state object and
// passes it to these functions, which change it.

export const LENGTHS = [40, 80, 120];
export const STOPS = [1, 2, 3, 5, 8];
export const TARGETS = [2, 4, 6, 10, 15];
const SIDES = { long: 1, short: -1 };
const okPct = (v) => (Number.isFinite(v) && v > 0 && v < 100 ? v : null);

// `bars`: the rebased bars, `from`: the index of the last bar shown before trading starts, `length`:
// how many bars are traded after it (cut to the bars there are).
export function tradeStart(bars, from, length) {
  const last = Math.min(bars.length - 1, from + Math.max(1, length));
  return { bars, from, at: from, last, pos: null, trades: [] };
}

export const tradeOver = (s) => s.at >= s.last && !s.pos;
export const lastClose = (s) => s.bars[s.at].close;

// Where a stop or target `pct` percent from `price` sits for a trade in direction `dir` (1 long, -1 short).
export const levelAt = (price, dir, kind, pct) => price * (1 + ((kind === "stop" ? -dir : dir) * pct) / 100);

// Trades at the latest close: "long", "short" or "close". `stop` and `target` are percent distances
// from that price. An order for the side already held does nothing; the other side closes the trade
// and opens the new one. Returns what happened, as stepBar() does.
export function placeOrder(s, action, { stop = null, target = null } = {}) {
  if (s.at >= s.last) return [];
  const price = lastClose(s);
  const events = [];
  if (action === "close") return s.pos ? [{ type: "exit", trade: exit(s, price, "close") }] : [];
  if (!SIDES[action] || s.pos?.side === action) return [];
  if (s.pos) events.push({ type: "exit", trade: exit(s, price, "reverse") });
  const dir = SIDES[action];
  s.pos = { side: action, dir, entry: price, entryAt: s.at, stop: null, target: null, risk: null };
  if (okPct(stop)) setLevel(s, "stop", levelAt(price, dir, "stop", stop));
  if (okPct(target)) setLevel(s, "target", levelAt(price, dir, "target", target));
  events.push({ type: "open", side: action, price });
  return events;
}

// Ends the chart early: a trade still open closes at the latest close.
export function finishEarly(s) {
  const events = s.pos ? [{ type: "exit", trade: exit(s, lastClose(s), "end") }] : [];
  s.last = s.at;
  return events;
}

// Why a stop or target at `price` can't go in now, or null when it can: a long's stop goes below the
// latest close and its target above it, a short's the other way round.
export function levelProblem(s, kind, price) {
  if (!s.pos) return "flat";
  if (!Number.isFinite(price) || price <= 0) return "bad";
  const below = price < lastClose(s), above = price > lastClose(s);
  const wantBelow = (kind === "stop") === (s.pos.dir > 0);
  return (wantBelow ? below : above) ? null : `${kind}-${s.pos.side}`;
}

// Moves the open trade's stop or target to `price` (null removes it). Returns null when done, or the
// reason from levelProblem() and nothing changes.
export function setLevel(s, kind, price) {
  if (kind !== "stop" && kind !== "target") return "bad";
  if (!s.pos) return "flat";
  if (price == null) return (s.pos[kind] = null), null;
  const why = levelProblem(s, kind, price);
  if (why) return why;
  s.pos[kind] = price;
  if (kind === "stop" && s.pos.risk == null) s.pos.risk = Math.abs(price / s.pos.entry - 1) * 100;
  return null;
}

// New stop and target distances for the open trade, in percent from its fill price; null removes
// one. Each is checked as setLevel() does; returns the first problem, or null.
export function setExits(s, { stop = null, target = null } = {}) {
  if (!s.pos) return "flat";
  const { entry, dir } = s.pos;
  const a = setLevel(s, "stop", okPct(stop) ? levelAt(entry, dir, "stop", stop) : null);
  const b = setLevel(s, "target", okPct(target) ? levelAt(entry, dir, "target", target) : null);
  return a || b;
}

// Moves the stop to the entry price, once the trade is far enough ahead for that to be a valid stop.
export const breakeven = (s) => (s.pos ? setLevel(s, "stop", s.pos.entry) : "flat");

// A level as percent from the entry, in the trade's favour (a stop below a long's entry is negative).
export const levelPct = (p, price) => (price == null ? null : p.dir * (price / p.entry - 1) * 100);

function exit(s, price, reason) {
  const p = s.pos;
  const pct = p.dir * (price / p.entry - 1) * 100;
  const trade = { side: p.side, entryAt: p.entryAt, entry: p.entry, exitAt: s.at, exit: price, pct, r: p.risk ? pct / p.risk : null, reason, stopPct: p.risk, targetPct: levelPct(p, p.target) };
  s.trades.push(trade);
  s.pos = null;
  return trade;
}

// Plays the next bar. Returns what happened: [{ type: "exit", trade }]. On the last bar a trade still
// open is closed at its close.
export function stepBar(s) {
  if (s.at >= s.last) return [];
  s.at += 1;
  const b = s.bars[s.at];
  const events = [];
  const p = s.pos;
  if (p) {
    const up = p.dir > 0;
    const hitStop = p.stop != null && (up ? b.low <= p.stop : b.high >= p.stop);
    const hitTarget = p.target != null && (up ? b.high >= p.target : b.low <= p.target);
    if (hitStop) events.push({ type: "exit", trade: exit(s, up ? Math.min(b.open, p.stop) : Math.max(b.open, p.stop), "stop") });
    else if (hitTarget) events.push({ type: "exit", trade: exit(s, up ? Math.max(b.open, p.target) : Math.min(b.open, p.target), "target") });
  }
  if (s.at >= s.last && s.pos) events.push({ type: "exit", trade: exit(s, b.close, "end") });
  return events;
}

// Winning trades in a row at the end of the list, and the longest such run.
export function winStreak(trades) {
  let now = 0, best = 0;
  for (const t of trades) (now = t.pct > 0 ? now + 1 : 0), (best = Math.max(best, now));
  return { now, best };
}

// The open trade's percent gain or loss at the latest close, null when flat.
export function openPct(s) {
  if (!s.pos) return null;
  return s.pos.dir * (s.bars[s.at].close / s.pos.entry - 1) * 100;
}

// The account's percent return after each closed trade, compounded, starting at 0.
export function equityCurve(trades) {
  let eq = 1;
  return [0, ...trades.map((t) => ((eq *= 1 + t.pct / 100) - 1) * 100)];
}

// The review of a finished chart. `hold` is the move from the close trading started at to the last close,
// what buying at the start and holding would have made. Profit factor is null without a losing
// trade; average R counts only trades with a stop.
export function tradeSummary(s) {
  const t = s.trades;
  const wins = t.filter((x) => x.pct > 0), losses = t.filter((x) => x.pct < 0);
  const sum = (a) => a.reduce((n, x) => n + x.pct, 0);
  const curve = equityCurve(t);
  let peak = 1, maxDrawdown = 0;
  for (const v of curve) {
    const eq = 1 + v / 100;
    peak = Math.max(peak, eq);
    maxDrawdown = Math.max(maxDrawdown, (1 - eq / peak) * 100);
  }
  const withR = t.filter((x) => Number.isFinite(x.r));
  const first = s.bars[s.from], last = s.bars[s.last];
  return {
    trades: t.length,
    wins: wins.length,
    winRate: t.length ? (wins.length / t.length) * 100 : null,
    total: curve[curve.length - 1],
    average: t.length ? sum(t) / t.length : null,
    averageR: withR.length ? withR.reduce((n, x) => n + x.r, 0) / withR.length : null,
    profitFactor: losses.length ? sum(wins) / -sum(losses) : null,
    maxDrawdown,
    best: t.length ? Math.max(...t.map((x) => x.pct)) : null,
    worst: t.length ? Math.min(...t.map((x) => x.pct)) : null,
    hold: first && last ? (last.close / first.close - 1) * 100 : null,
    curve,
  };
}

// ---------- results kept by the page (localStorage) ----------
// charts: charts with at least one trade, trades and wins: all their trades, beat: charts whose
// return was above holding, total: the chart returns added up, r: the R of trades with a stop added
// up, rTrades: how many trades that is.
export const emptyTradeStats = () => ({ charts: 0, trades: 0, wins: 0, beat: 0, total: 0, r: 0, rTrades: 0 });
const COUNTS = ["charts", "trades", "wins", "beat", "rTrades"];
export function readTradeStats(raw) {
  const s = emptyTradeStats();
  if (!raw || typeof raw !== "object") return s;
  for (const k of Object.keys(s)) {
    const v = Number(raw[k]);
    if (Number.isFinite(v)) s[k] = COUNTS.includes(k) ? Math.max(0, Math.floor(v)) : v;
  }
  s.wins = Math.min(s.wins, s.trades);
  s.beat = Math.min(s.beat, s.charts);
  s.rTrades = Math.min(s.rTrades, s.trades);
  return s;
}

// The totals after a finished chart (its state); a chart without trades changes nothing.
export function addTradeResult(stats, s) {
  const out = readTradeStats(stats);
  const sum = tradeSummary(s);
  if (!sum.trades) return out;
  const withR = s.trades.filter((x) => Number.isFinite(x.r));
  out.charts += 1;
  out.trades += sum.trades;
  out.wins += sum.wins;
  if (Number.isFinite(sum.hold) && sum.total > sum.hold) out.beat += 1;
  out.total += sum.total;
  out.r += withR.reduce((n, x) => n + x.r, 0);
  out.rTrades += withR.length;
  return out;
}

// Win rate, the share of charts that beat holding and the average return per chart (percents), and
// the average R; null until there is something to count.
export function tradeStatsSummary(stats) {
  const s = readTradeStats(stats);
  return {
    ...s,
    winRate: s.trades ? (s.wins / s.trades) * 100 : null,
    beatRate: s.charts ? (s.beat / s.charts) * 100 : null,
    average: s.charts ? s.total / s.charts : null,
    averageR: s.rTrades ? s.r / s.rTrades : null,
  };
}

// Today's traded charts, newest first; a list from an earlier day starts again empty. `day` is the
// local date as YYYY-MM-DD.
export const TRADE_HISTORY_MAX = 200;
const num = (v) => (Number.isFinite(v) ? v : null);
function cleanTradeItem(x) {
  if (!x || typeof x !== "object" || typeof x.symbol !== "string" || !x.symbol || !Number.isFinite(x.t) || !Number.isInteger(x.trades) || x.trades < 0) return null;
  return {
    symbol: x.symbol,
    name: typeof x.name === "string" ? x.name : x.symbol,
    market: typeof x.market === "string" ? x.market : "",
    tf: x.tf === "1W" ? "1W" : "1D",
    t: x.t,
    trades: x.trades,
    total: x.trades ? num(x.total) : null,
    hold: num(x.hold),
  };
}
export function readTradeHistory(raw, day) {
  if (!raw || typeof raw !== "object" || raw.day !== day || !Array.isArray(raw.items)) return { day, items: [] };
  return { day, items: raw.items.map(cleanTradeItem).filter(Boolean).slice(0, TRADE_HISTORY_MAX) };
}
export function addTradeHistory(raw, item, day) {
  const h = readTradeHistory(raw, day);
  const x = cleanTradeItem(item);
  return x ? { day, items: [x, ...h.items].slice(0, TRADE_HISTORY_MAX) } : h;
}
