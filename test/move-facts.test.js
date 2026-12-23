// The "Why did it move?" card's facts (public/js/move-facts.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { benchmarkOf, barCovering, verdictOf, BENCHMARKS } from "../public/js/move-facts.js";
import { moveAt } from "../public/js/big-moves.js";

test("every market is compared with its own benchmark, and a benchmark with nothing", () => {
  const want = { "YAHOO:RELIANCE.NS": "IN", "NSE:RELIANCE": "IN", "YAHOO:^NSEBANK": "IN", "US:AAPL": "US", "YAHOO:SHEL.L": "GB",
    "YAHOO:7203.T": "JP", "YAHOO:SAP.DE": "DE", "YAHOO:0700.HK": "HK", "BINANCE:ETHUSDT": "CRYPTO" };
  for (const [sym, code] of Object.entries(want)) assert.equal(benchmarkOf(sym)?.symbol, BENCHMARKS[code].symbol, sym);
  for (const b of Object.values(BENCHMARKS)) assert.equal(benchmarkOf(b.symbol).self, true, b.symbol);
  assert.equal(benchmarkOf("COINBASE:BTCUSD").self, true);
  assert.equal(benchmarkOf("FX:USDINR"), null);
  assert.equal(benchmarkOf("CSV:MINE"), null);
});

test("the benchmark bar is the one covering the bar's time, and none when that day is missing", () => {
  const D = 86400, bars = [0, 1, 2, 4].map((d) => ({ time: d * D }));
  assert.equal(barCovering(bars, 2 * D, D), 2);
  assert.equal(barCovering(bars, 2 * D + 3600, D), 2); // another feed's start time on the same day
  assert.equal(barCovering(bars, 3 * D, D), -1); // day 3 is missing
  assert.equal(barCovering(bars, -D, D), -1);
  assert.equal(barCovering([], 0, D), -1);
});

test("the verdict says how the market moved against the symbol, and a normal move is just normal", () => {
  const big = (pct) => ({ pct, x: 4 });
  assert.equal(verdictOf({ pct: -1, x: 1.2 }, { pct: -1 }), "normal");
  assert.equal(verdictOf(big(-4), { pct: -3 }), "market");
  assert.equal(verdictOf(big(-4), { pct: -1.5 }), "partly");
  assert.equal(verdictOf(big(-4), { pct: 0.2 }), "own");
  assert.equal(verdictOf(big(-4), { pct: 2 }), "against");
  assert.equal(verdictOf(big(-4), null), null);
  assert.equal(verdictOf(null, { pct: 1 }), null);
  // too little history to say what's usual: judged on the market alone
  assert.equal(verdictOf({ pct: 5, x: null }, { pct: 4 }), "market");
});

test("moveAt gives any bar's move, its size against the usual one and its volume", () => {
  let close = 100;
  const bars = [{ time: 0, close, volume: 100 }];
  for (let i = 1; i <= 30; i++) bars.push({ time: i, close: (close *= i % 2 ? 1.01 : 0.99), volume: 100 });
  bars.push({ time: 31, close: close * 1.05, volume: 300 });
  const m = moveAt(bars, 31);
  assert.ok(Math.abs(m.pct - 5) < 1e-9 && Math.abs(m.x - 5) < 1e-9 && Math.abs(m.vol - 3) < 1e-9);
  assert.equal(moveAt(bars, 5).x, null); // fewer than MIN_BARS before it
  assert.equal(moveAt(bars, 0), null);
  assert.equal(moveAt(bars, 99), null);
});
