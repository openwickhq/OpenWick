// "Why did my portfolio move today?" (public/js/portfolio-why.js): the day's change of a portfolio in
// its home currency, split by each holding's value into what its market did (its home benchmark),
// what its sector did beyond that (the median of its largest peers, less the benchmark), the rest
// (its own part), and its currency's move against the home currency. Pure maths, no fetching.
// It says what moved at the same time, never what caused it.

// The parts, in the order they're shown. "unsplit": the move of a holding whose benchmark had no
// bar for the same session, so it can't be split.
export const PARTS = ["market", "sector", "own", "currency", "unsplit"];

// Whether a holding's market has traded today: its latest daily bar's date (`date`, YYYY-MM-DD)
// against the date now on its exchange (`today`). "today" it has; "later" not yet (it opens later
// today, or it's open with no bar in yet); "closed" it doesn't trade today (a weekend or holiday).
export function marketDay({ date, today, open = false, opensToday = false }) {
  if (date && date === today) return "today";
  return open || opensToday ? "later" : "closed";
}

// One holding's move over a session, in percent of its value before it. own: its move in its own
// currency; rate: its currency's move against the home currency over the same session (0 or null
// when it's the same currency); market: its benchmark's move (null when there's no bar for that
// session); sector: the median move of its peers (null when unknown); self: it is the benchmark.
// The parts add up to the total: (1 + total) = (1 + own) × (1 + rate), and the currency part is
// total − own (the exchange rate's move on the whole value, the holding's move included).
export function splitHolding({ own, rate = 0, market = null, sector = null, self = false }) {
  if (!Number.isFinite(own)) return null;
  const r = Number.isFinite(rate) ? rate : 0;
  const total = ((1 + own / 100) * (1 + r / 100) - 1) * 100;
  const out = { total, market: 0, sector: 0, own: 0, currency: total - own, unsplit: 0 };
  if (self) out.market = own;
  else if (!Number.isFinite(market)) out.unsplit = own;
  else {
    out.market = market;
    out.sector = Number.isFinite(sector) ? sector - market : 0;
    out.own = own - market - out.sector;
  }
  return out;
}

// The whole portfolio. holdings: [{ key, value (now, in the home currency), own, rate, market,
// sector, self, date, today, state? (marketDay's, worked out from date and today when left out),
// ...anything else, passed through }]. Counted: the holdings whose market traded today; when none
// has (a weekend), every holding's latest session ("latest" mode). Holdings not counted (their
// market is closed or not open yet, or there's no move for them) stay in the total value unchanged,
// so the percentage is of the whole portfolio. Each holding weighs by its value before the move
// (value / (1 + total)), so the money parts add up to the change.
export function attribute(holdings) {
  const all = holdings.filter((h) => h.value > 0);
  const withMove = [], missing = [];
  for (const h of all) {
    const split = splitHolding(h);
    if (!split) missing.push(h);
    else withMove.push({ ...h, split, state: h.state || marketDay(h) });
  }
  const traded = withMove.filter((h) => h.state === "today");
  const mode = traded.length || !withMove.length ? "today" : "latest";
  const counted = mode === "today" ? traded : withMove;
  const notCounted = mode === "today" ? withMove.filter((h) => h.state !== "today") : [];
  const parts = Object.fromEntries(PARTS.map((p) => [p, 0]));
  const rows = counted.map((h) => {
    const prev = h.value / (1 + h.split.total / 100);
    const money = Object.fromEntries(PARTS.map((p) => [p, (prev * h.split[p]) / 100]));
    for (const p of PARTS) parts[p] += money[p];
    return { ...h, prev, change: h.value - prev, pct: h.split.total, money };
  });
  const base = rows.reduce((a, r) => a + r.prev, 0) + [...notCounted, ...missing].reduce((a, h) => a + h.value, 0);
  const change = rows.reduce((a, r) => a + r.change, 0);
  const pcts = Object.fromEntries(PARTS.map((p) => [p, base ? (parts[p] / base) * 100 : 0]));
  rows.sort((a, b) => b.change - a.change);
  return { mode, base, change, pct: base ? (change / base) * 100 : 0, parts, pcts, rows, closed: notCounted, missing };
}

// The holdings that added the most and took away the most: up to n of each, biggest first.
export function movers(result, n = 3) {
  const rows = result?.rows || [];
  return {
    up: rows.filter((r) => r.change > 0).slice(0, n),
    down: rows.filter((r) => r.change < 0).reverse().slice(0, n),
  };
}

// What move-facts.js verdictOf compares, for the portfolio as a whole: the stocks' part of the move
// (market, sector and own, without currency), the markets' part and, when any holding had a sector
// to compare with, the markets' and sectors' parts together (as a sector median includes its
// market). x is null: a portfolio has no "usual move" here. `flat` when the stocks' part is under
// FLAT percent, too small for the ratios to say anything. Null when most of the move couldn't be
// split.
export const FLAT = 0.1;
export function verdictInputs(result, { hasSector = false } = {}) {
  if (!result?.rows?.length) return null;
  const p = result.pcts;
  const stock = p.market + p.sector + p.own;
  if (Math.abs(p.unsplit) > Math.abs(stock)) return null;
  return { stock: { pct: stock, x: null }, market: { pct: p.market }, sector: hasSector ? { pct: p.market + p.sector } : null, flat: Math.abs(stock) < FLAT };
}

// True when the exchange rates made most of the move: at least 0.1% of the portfolio and more than
// the stocks' own part.
export function mostlyCurrency(result) {
  if (!result?.rows?.length) return false;
  const p = result.pcts, stock = p.market + p.sector + p.own + p.unsplit;
  return Math.abs(p.currency) >= 0.1 && Math.abs(p.currency) > Math.abs(stock);
}
