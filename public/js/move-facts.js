// What the "Why did it move?" card (move-card.js) works out, kept apart from the page so it can be
// tested: each market's benchmark, the benchmark bar for a bar's time, and the one-word verdict.
import { countryOf } from "../lib/markets.js";

// Each market's benchmark: the index the app shows first for it, and Bitcoin for crypto.
export const BENCHMARKS = {
  IN: { symbol: "YAHOO:^NSEI", name: "NIFTY 50" },
  US: { symbol: "YAHOO:^GSPC", name: "S&P 500" },
  GB: { symbol: "YAHOO:^FTSE", name: "FTSE 100" },
  JP: { symbol: "YAHOO:^N225", name: "Nikkei 225" },
  DE: { symbol: "YAHOO:^GDAXI", name: "DAX" },
  HK: { symbol: "YAHOO:^HSI", name: "Hang Seng" },
  CRYPTO: { symbol: "BINANCE:BTCUSDT", name: "Bitcoin" },
};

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
