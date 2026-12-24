// Trade mode for the Practice page: a hidden chart is replayed one bar at a time and traded long or
// short, with an optional stop and target. Prices are the rebased ones from roundView() in
// practice.js. An order placed after a bar has closed fills at the next bar's open. A stop or target
// can be reached from the bar the trade opened on; when one bar reaches both, the stop wins (the
// strategy tester's cautious rule), and a bar that opens past either fills at its open. Each trade
// uses the whole account, without leverage or costs, so the account return is the trades' returns
// compounded. The page keeps the state object and passes it to these functions, which change it.

export const LENGTHS = [40, 80, 120];
export const STOPS = [1, 2, 3, 5, 8];
export const TARGETS = [2, 4, 6, 10, 15];
const SIDES = { long: 1, short: -1 };
const okPct = (v) => (Number.isFinite(v) && v > 0 && v < 100 ? v : null);

// `bars`: the rebased bars, `from`: the index of the last bar shown before trading starts, `length`:
// how many bars are traded after it (cut to the bars there are).
export function tradeStart(bars, from, length) {
  const last = Math.min(bars.length - 1, from + Math.max(1, length));
  return { bars, from, at: from, last, pos: null, pending: null, trades: [] };
}

export const tradeOver = (s) => s.at >= s.last && !s.pos;

// Queues an order for the next bar's open: "long", "short", "close", or null to cancel. `stop` and
// `target` are percent distances from the fill price. An order for the side already held changes
// nothing; the other side closes the trade and opens the new one at the same price.
export function placeOrder(s, action, { stop = null, target = null } = {}) {
  if (s.at >= s.last) return false;
  if (action == null) return (s.pending = null), true;
  if (action === "close") {
    if (!s.pos) return false;
    s.pending = { action };
    return true;
  }
  if (!SIDES[action] || s.pos?.side === action) return false;
  s.pending = { action, stop: okPct(stop), target: okPct(target) };
  return true;
}

// New stop and target distances for the open trade, measured from its fill price; null removes one.
export function setExits(s, { stop = null, target = null } = {}) {
  if (!s.pos) return false;
  const { entry, dir } = s.pos;
  s.pos.stopPct = okPct(stop);
  s.pos.targetPct = okPct(target);
  s.pos.stop = s.pos.stopPct ? entry * (1 - (dir * s.pos.stopPct) / 100) : null;
  s.pos.target = s.pos.targetPct ? entry * (1 + (dir * s.pos.targetPct) / 100) : null;
  return true;
}

function open(s, action, price, stop, target) {
  const dir = SIDES[action];
  s.pos = { side: action, dir, entry: price, entryAt: s.at };
  setExits(s, { stop, target });
}

function exit(s, price, reason) {
  const p = s.pos;
  const pct = p.dir * (price / p.entry - 1) * 100;
  const trade = { side: p.side, entryAt: p.entryAt, entry: p.entry, exitAt: s.at, exit: price, pct, r: p.stopPct ? pct / p.stopPct : null, reason, stopPct: p.stopPct, targetPct: p.targetPct };
  s.trades.push(trade);
  s.pos = null;
  return trade;
}

// Plays the next bar. Returns what happened: [{ type: "open", side, price } | { type: "exit", trade }].
// On the last bar a trade still open is closed at its close.
export function stepBar(s) {
  if (s.at >= s.last) return [];
  s.at += 1;
  const b = s.bars[s.at];
  const events = [];
  const order = s.pending;
  s.pending = null;
  if (order) {
    if (s.pos && (order.action === "close" || order.action !== s.pos.side)) events.push({ type: "exit", trade: exit(s, b.open, order.action === "close" ? "close" : "reverse") });
    if (SIDES[order.action] && !s.pos) {
      open(s, order.action, b.open, order.stop, order.target);
      events.push({ type: "open", side: order.action, price: b.open });
    }
  }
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

// The review of a finished chart. `hold` is the move from the first traded open to the last close,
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
  const first = s.bars[s.from + 1], last = s.bars[s.last];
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
    hold: first && last ? (last.close / first.open - 1) * 100 : null,
    curve,
  };
}
