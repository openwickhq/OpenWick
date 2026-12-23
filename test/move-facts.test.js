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
  assert.equal(verdictOf(big(-4), { pct: -1.5 }), "partly-market");
  // with the sector's median move too
  assert.equal(verdictOf(big(-4), { pct: 0.5 }, { pct: -3 }), "sector");
  assert.equal(verdictOf(big(-4), { pct: -3 }, { pct: -3.5 }), "market");
  assert.equal(verdictOf(big(-4), { pct: -1.5 }, { pct: -1.5 }), "partly");
  assert.equal(verdictOf(big(-4), { pct: -1.5 }, { pct: 0 }), "partly-market");
  assert.equal(verdictOf(big(-4), { pct: 0 }, { pct: -1.5 }), "partly-sector");
  assert.equal(verdictOf(big(-4), { pct: 0.2 }, { pct: 0.1 }), "own");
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

import { currencySplit, otherMarkets, worldMove } from "../public/js/move-facts.js";
import { convertBars } from "../public/js/fx.js";
import { pickPeers, listId, screenerUniverse, median } from "../public/lib/peers.js";

test("peers: the largest companies of the same industry, or of the sector when the industry is too small", () => {
  const row = (symbol, sector, industry, marketCap) => ({ symbol, name: symbol, sector, industry, marketCap });
  const rows = [
    row("YAHOO:7203.T", "Consumer Cyclical", "Auto Manufacturers", 50), row("YAHOO:7267.T", "Consumer Cyclical", "Auto Manufacturers", 20),
    row("YAHOO:7201.T", "Consumer Cyclical", "Auto Manufacturers", 5), row("YAHOO:7270.T", "Consumer Cyclical", "Auto Manufacturers", 10),
    row("YAHOO:9983.T", "Consumer Cyclical", "Apparel Retail", 60), row("YAHOO:6758.T", "Technology", "Consumer Electronics", 40),
    row("YAHOO:4661.T", "Consumer Cyclical", "Leisure", 0),
  ];
  assert.deepEqual(pickPeers(rows, "YAHOO:7203.T"), { sector: "Auto Manufacturers", peers: ["7267", "7270", "7201"].map((s) => ({ symbol: `YAHOO:${s}.T`, name: `YAHOO:${s}.T` })) });
  // Fast Retailing's industry has no other member: its sector, without companies of no market value
  assert.deepEqual(pickPeers(rows, "YAHOO:9983.T", 2).peers.map((p) => p.symbol), ["YAHOO:7203.T", "YAHOO:7267.T"]);
  assert.equal(pickPeers(rows, "YAHOO:9984.T").sector, "");
  // India's list has sectors only, under the YAHOO:….NS ids
  const nse = [row("YAHOO:TCS.NS", "Information Technology", undefined, 9), row("YAHOO:INFY.NS", "Information Technology", undefined, 6)];
  assert.deepEqual(pickPeers(nse, "NSE:TCS"), { sector: "Information Technology", peers: [{ symbol: "YAHOO:INFY.NS", name: "YAHOO:INFY.NS" }] });
  assert.equal(listId("YAHOO:TCS.BO"), "YAHOO:TCS.NS");
  assert.deepEqual(["NSE:TCS", "US:AAPL", "YAHOO:SHEL.L", "YAHOO:7203.T", "YAHOO:SAP.DE", "YAHOO:0700.HK", "BINANCE:ETHUSDT", "FX:USDINR"].map(screenerUniverse),
    ["nse", "us", "gb", "jp", "de", "hk", null, null]);
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([]), null);
});

test("a move in another currency splits into the symbol's own move and the exchange rate's", () => {
  // US dollar stock shown in rupees: INR per USD goes 80 -> 84 (the dollar +5%), the stock +10%
  const fx = { from: null, to: { times: [0, 86400], closes: [80, 84] } };
  const bars = [{ time: 0, close: 100 }, { time: 86400, close: 110 }];
  const s = currencySplit(bars, 1, fx);
  assert.ok(Math.abs(s.own - 10) < 1e-9 && Math.abs(s.rate - 5) < 1e-9 && Math.abs(s.total - 15.5) < 1e-9);
  // the same total as the converted bars the chart draws
  const shown = convertBars(bars, fx.from, fx.to);
  assert.ok(Math.abs((shown[1].close / shown[0].close - 1) * 100 - s.total) < 1e-9);
  assert.equal(currencySplit(bars, 1, null), null);
  assert.equal(currencySplit(bars, 0, fx), null);
});

test("the other markets that day, and when a move was part of a worldwide one", () => {
  assert.deepEqual(otherMarkets({ symbol: "YAHOO:^GSPC" }).map((b) => b.name), ["Nikkei 225", "Hang Seng", "NIFTY 50", "DAX", "FTSE 100", "Bitcoin"]);
  assert.equal(otherMarkets(null).length, 7);
  const fall = { pct: -3, x: 3 }, big = (pct) => ({ pct, x: 2 }), small = (pct) => ({ pct, x: 0.5 });
  assert.equal(worldMove(fall, [big(-2), big(-1.5), big(-2.5), big(-1), small(0.2), big(-3)]), true);
  assert.equal(worldMove(fall, [big(-2), small(-0.3), big(-2.5), small(0.1), small(0.2), big(-3)]), false);
  // markets closed that day don't count, but at least four must be open
  assert.equal(worldMove(fall, [big(-2), null, big(-2.5), big(-1), null, null]), false);
  assert.equal(worldMove(fall, [big(-2), null, big(-2.5), big(-1), big(-4), null]), true);
  // a normal-sized move is never called worldwide
  assert.equal(worldMove({ pct: -0.5, x: 0.6 }, [big(-2), big(-1.5), big(-2.5), big(-1)]), false);
});

test("world board: weekday moves per market, newest first, with worldwide days", async () => {
  const { worldBoard } = await import("../public/js/move-facts.js");
  // Daily bars from 2026-09-01 (a Tuesday), every day for crypto, weekdays for the others; calm
  // moves of ±1%, then the given moves on the last weekdays (oldest first).
  const start = Date.UTC(2026, 8, 1) / 1000;
  const barsOf = (last, everyDay = false) => {
    const days = [];
    for (let t = start; t < start + 80 * 86400; t += 86400) if (everyDay || ![0, 6].includes(new Date(t * 1000).getUTCDay())) days.push(t);
    const weekdays = days.filter((t) => ![0, 6].includes(new Date(t * 1000).getUTCDay()));
    const special = new Map(last.map((m, k) => [weekdays[weekdays.length - last.length + k], m]));
    let close = 100;
    return days.map((t, i) => { if (i) close *= 1 + (special.has(t) ? special.get(t) : i % 2 ? 1 : -1) / 100; return { time: t, close }; });
  };
  const fall = [-1, 1, -4]; // the last weekday a big fall
  const series = [
    { code: "JP", bars: barsOf(fall) }, { code: "HK", bars: barsOf(fall) }, { code: "IN", bars: barsOf([-1, 1, -3]) },
    { code: "US", bars: barsOf([-1, 1, 1]) }, { code: "CRYPTO", bars: barsOf([1, 1, -5], true) },
  ];
  const b = worldBoard(series, 5);
  assert.equal(b.dates.length, 5);
  assert.ok(b.dates.every((d, i) => i === 0 || d < b.dates[i - 1]), "newest first");
  assert.ok(b.dates.every((d) => ![0, 6].includes(new Date(d).getUTCDay())), "weekdays only");
  const last = b.dates[0];
  assert.equal(Math.round(b.rows[0].cells.get(last).pct), -4);
  assert.ok(b.rows[0].cells.get(last).x > 3);
  assert.equal(b.world[last], "fall", "4 of 5 markets fell hard");
  assert.equal(b.world[b.dates[1]], undefined);
  // Only three markets with a bar that day: never called worldwide.
  const few = worldBoard(series.slice(0, 3), 5);
  assert.equal(few.world[few.dates[0]], undefined);
  assert.deepEqual(worldBoard([], 5), { dates: [], rows: [], world: {} });
});
