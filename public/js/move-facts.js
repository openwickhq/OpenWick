// What the "Why did it move?" card (move-card.js) works out, kept apart from the page so it can be
// tested: each market's benchmark, the benchmark bar for a bar's time, the one-word verdict, and a
// move split into the symbol's own part and the exchange rate's when the chart shows another currency.
import { countryOf } from "../lib/markets.js";
import { crossRate } from "./fx.js";
import { moveAt } from "./big-moves.js";

// Each market's benchmark: the index the app shows first for it, and Bitcoin for crypto.
export const BENCHMARKS = {
  IN: { symbol: "YAHOO:^NSEI", name: "NIFTY 50", exchange: "NSE" },
  US: { symbol: "YAHOO:^GSPC", name: "S&P 500", exchange: "US" },
  GB: { symbol: "YAHOO:^FTSE", name: "FTSE 100", exchange: "LSE" },
  JP: { symbol: "YAHOO:^N225", name: "Nikkei 225", exchange: "TSE" },
  DE: { symbol: "YAHOO:^GDAXI", name: "DAX", exchange: "XETRA" },
  HK: { symbol: "YAHOO:^HSI", name: "Hang Seng", exchange: "HKEX" },
  CRYPTO: { symbol: "BINANCE:BTCUSDT", name: "Bitcoin" },
};

// The other markets on the same date, in the order their trading day starts: Tokyo, Hong Kong,
// Mumbai, Frankfurt, London, New York, then Bitcoin, which trades all day. `bench`: the symbol's own
// benchmark (benchmarkOf), left out; null keeps them all.
export const DAY_ORDER = ["JP", "HK", "IN", "DE", "GB", "US", "CRYPTO"];
export const otherMarkets = (bench) => DAY_ORDER.map((c) => BENCHMARKS[c]).filter((b) => b.symbol !== bench?.symbol);

// True when the move was part of a worldwide one: a big move (1.5× usual or more) that at least two
// thirds of the other markets with a bar that day matched, each with a big move the same way, and at
// least four of them open. moves: [{ pct, x } or null for a market closed that day].
export function worldMove(stock, moves) {
  if (!stock?.pct || !(stock.x >= 1.5)) return false;
  const open = moves.filter(Boolean);
  const same = open.filter((m) => m.x >= 1.5 && Math.sign(m.pct) === Math.sign(stock.pct));
  return open.length >= 4 && same.length >= Math.ceil((open.length * 2) / 3);
}

// The benchmark a symbol is compared with: null for forex and the like, and { self: true } for the
// benchmark itself (and any Bitcoin pair).
export function benchmarkOf(symbol) {
  const c = /^(NSE|BSE):/.test(symbol) ? { code: "IN" } : countryOf(symbol);
  const b = c && BENCHMARKS[c.code];
  if (!b) return null;
  if (symbol === b.symbol || (c.code === "CRYPTO" && /^BTC(USDT?|USDC|FDUSD|EUR|GBP|JPY|INR)?$/.test(String(symbol).split(":").pop()))) return { ...b, self: true };
  return b;
}

// The index bar covering the time t (the last one starting at or before it, if t falls inside it),
// or -1. Index bars can start at slightly different times (weekly bars, another feed), and a day
// can be missing from one of them.
export function barCovering(bars, t, tfSec) {
  let lo = 0, hi = bars.length - 1, at = -1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (bars[m].time <= t) { at = m; lo = m + 1; } else hi = m - 1;
  }
  return at >= 0 && t < bars[at].time + tfSec ? at : -1;
}

// What the market and the symbol's sector did against its move, in one word (see the card's
// sentences): "normal" a move of a usual size; "market" the market moved the same way by most of it;
// "sector" its sector's stocks did while the market didn't; "partly-market" or "partly-sector" one of
// them moved part of it, "partly" both did; "own" neither moved much; "against" the market moved the
// other way.
export function verdictOf(stock, market, sector = null) {
  if (!stock) return null;
  if (stock.x != null && stock.x < 1.5) return "normal";
  if (!market || !stock.pct) return null;
  const rm = market.pct / stock.pct, rs = sector ? sector.pct / stock.pct : null;
  if (rm >= 0.6) return "market";
  if (rs != null && rs >= 0.6) return "sector";
  const pm = rm >= 0.25, ps = rs != null && rs >= 0.25;
  if (pm && ps) return "partly";
  if (pm) return "partly-market";
  if (ps) return "partly-sector";
  return rm > -0.25 ? "own" : "against";
}

// Bar i's close-to-close move, in % of bars in their own currency, as the chart shows it in another
// one (fx: the chart's { from, to } USD rate series, fx.js): { total, own, rate }, where rate is how
// much the symbol's currency moved against the shown one, so (1 + total) = (1 + own) × (1 + rate).
export function currencySplit(bars, i, fx) {
  const b = bars?.[i], prev = bars?.[i - 1];
  if (!fx || !b || !(prev?.close > 0)) return null;
  const k0 = crossRate(fx.from, fx.to, prev.time), k1 = crossRate(fx.from, fx.to, b.time);
  if (!(k0 > 0) || !(k1 > 0)) return null;
  const own = b.close / prev.close - 1, rate = k1 / k0 - 1;
  return { total: ((1 + own) * (1 + rate) - 1) * 100, own: own * 100, rate: rate * 100 };
}

// The World board (world-page.js): each market's daily move (moveAt: percent and times its usual
// move) on the last `days` weekdays that any of them has a bar for, newest first, and the days that
// were a worldwide rise or fall by worldMove's rule (four or more markets with a bar, at least two
// thirds of them a big move the same way). series: [{ code, bars }] in the order to show.
export function worldBoard(series, days = 15) {
  const rows = series.map(({ code, bars }) => {
    const cells = new Map();
    for (let i = (bars?.length || 0) - 1; i >= 1 && cells.size < days * 2; i--) {
      const d = new Date(bars[i].time * 1000), day = d.getUTCDay();
      if (day === 0 || day === 6) continue;
      const m = moveAt(bars, i);
      if (m) cells.set(d.toISOString().slice(0, 10), { ...m, time: bars[i].time });
    }
    return { code, cells };
  });
  const dates = [...new Set(rows.flatMap((r) => [...r.cells.keys()]))].sort().reverse().slice(0, days);
  const world = {};
  for (const date of dates) {
    const open = rows.map((r) => r.cells.get(date)).filter(Boolean);
    for (const sign of [1, -1])
      if (open.length >= 4 && open.filter((m) => m.x >= 1.5 && Math.sign(m.pct) === sign).length >= (2 / 3) * open.length) world[date] = sign > 0 ? "rise" : "fall";
  }
  return { dates, rows, world };
}
