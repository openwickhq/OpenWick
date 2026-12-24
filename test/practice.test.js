import { test } from "node:test";
import assert from "node:assert/strict";
import { MARKETS, seeded, buildPool, marketsToUse, pickSymbol, cleanBars, pickDecision, roundView, moveOf, scoreOf, emptyStats, readStats, addResult, summary, readHistory, addHistory, historySummary, HISTORY_MAX } from "../public/lib/practice.js";

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

const ROWS = [
  ["YAHOO:^NSEI", "NIFTY 50", "index", "NSE", "NIFTY"],
  ["YAHOO:RELIANCE.NS", "Reliance Industries Ltd.", "stock", "NSE", ""],
  ["YAHOO:TCS.NS", "Tata Consultancy Services Ltd.", "stock", "NSE", ""],
  ["US:AAPL", "Apple Inc.", "stock", "US", ""],
  ["US:XLK", "Technology Select Sector", "etf", "US", ""],
  ["YAHOO:SHEL.L", "Shell plc", "stock", "LSE", "SHEL"],
  ["YAHOO:7203.T", "Toyota Motor Corporation", "stock", "Tokyo", "7203"],
  ["YAHOO:SAP.DE", "SAP SE", "stock", "Xetra", "SAP"],
  ["YAHOO:0700.HK", "Tencent Holdings Ltd.", "stock", "HKEX", "0700"],
  ["BINANCE:BTCUSDT", "Bitcoin (#1)", "crypto", "BINANCE", "BTC"],
  ["BINANCE:USDCUSDT", "USDC (#5)", "crypto", "BINANCE", "USDC"],
  ["BINANCE:ETHUSDT", "Ethereum (#2)", "crypto", "BINANCE", "ETH"],
  ["BINANCE:TINYUSDT", "Tiny (#420)", "crypto", "BINANCE", "TINY"],
  ["FX:USDINR", "US dollar / Indian rupee", "forex", "FX", ""],
];

// Made-up daily bars with a steady rise of 1 a day from 50.
const bars = (n, start = 50) => Array.from({ length: n }, (_, i) => ({ time: 1e9 + i * 86400, open: start + i - 0.5, high: start + i + 1, low: start + i - 1, close: start + i, volume: 1000 + (i % 2) * 1000 }));

test("pool: each country's main list and the top coins, without indices, funds, forex or pegged coins", () => {
  const p = buildPool(ROWS);
  assert.deepEqual(Object.keys(p), MARKETS);
  assert.deepEqual(p.IN.map((x) => x.symbol), ["YAHOO:RELIANCE.NS", "YAHOO:TCS.NS"]);
  assert.deepEqual(p.US.map((x) => x.symbol), ["US:AAPL"]);
  assert.deepEqual([p.GB.length, p.JP.length, p.DE.length, p.HK.length], [1, 1, 1, 1]);
  assert.deepEqual(p.CRYPTO, [{ symbol: "BINANCE:BTCUSDT", name: "Bitcoin", rank: 1 }, { symbol: "BINANCE:ETHUSDT", name: "Ethereum", rank: 2 }]);
  assert.equal(buildPool(ROWS, 500).CRYPTO.length, 3);
  assert.deepEqual(buildPool(null).US, []);
});

test("markets: the picked ones that have symbols, else every market with symbols", () => {
  const p = buildPool(ROWS);
  assert.deepEqual(marketsToUse(p, ["JP", "CRYPTO", "XX"]), ["JP", "CRYPTO"]);
  assert.deepEqual(marketsToUse(p, []), MARKETS);
  const noJapan = { ...p, JP: [] };
  assert.deepEqual(marketsToUse(noJapan, ["JP"]), ["US", "GB", "DE", "HK", "IN", "CRYPTO"]);
  assert.equal(pickSymbol(Math.random, Object.fromEntries(MARKETS.map((m) => [m, []])), []), null);
});

test("each market has an equal chance, whatever the size of its list", () => {
  const p = buildPool(ROWS);
  // India has two symbols and the others one: the market is drawn first, so that doesn't matter.
  const rand = seeded(42), n = 14000, count = {};
  for (let i = 0; i < n; i++) {
    const r = pickSymbol(rand, p, MARKETS);
    count[r.market] = (count[r.market] || 0) + 1;
    assert.ok(p[r.market].some((x) => x.symbol === r.symbol));
  }
  for (const m of MARKETS) assert.ok(Math.abs(count[m] - n / 7) < (n / 7) * 0.08, `${m}: ${count[m]}`);
  // Only the picked markets.
  const r2 = seeded(7);
  for (let i = 0; i < 200; i++) assert.ok(["DE", "HK"].includes(pickSymbol(r2, p, ["DE", "HK"]).market));
});

test("the same seed gives the same rounds", () => {
  const p = buildPool(ROWS);
  const run = (seed) => { const r = seeded(seed); return Array.from({ length: 20 }, () => [pickSymbol(r, p, MARKETS).symbol, pickDecision(r, 900)]); };
  assert.deepEqual(run(123), run(123));
  assert.notDeepEqual(run(123), run(124));
  const r = seeded(1);
  for (let i = 0; i < 1000; i++) { const v = r(); assert.ok(v >= 0 && v < 1); }
});

test("recent symbols are avoided while the market has others", () => {
  const p = buildPool(ROWS), rand = seeded(5);
  for (let i = 0; i < 100; i++) assert.equal(pickSymbol(rand, p, ["IN"], ["YAHOO:RELIANCE.NS"]).symbol, "YAHOO:TCS.NS");
  // A market with one symbol still gives it.
  assert.equal(pickSymbol(rand, p, ["US"], ["US:AAPL"]).symbol, "US:AAPL");
});

test("decision bar: at least 200 bars before and 20 after", () => {
  assert.equal(pickDecision(seeded(1), 220), -1);
  assert.equal(pickDecision(seeded(1), 221), 200);
  assert.equal(pickDecision(() => 0.999999, 221), 200);
  const rand = seeded(9);
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < 5000; i++) {
    const d = pickDecision(rand, 300);
    lo = Math.min(lo, d);
    hi = Math.max(hi, d);
  }
  assert.deepEqual([lo, hi], [200, 279]);
  assert.equal(pickDecision(() => 0.5, 50, { before: 10, after: 5 }), 27);
  assert.equal(pickDecision(seeded(1), 0), -1);
});

test("bars: bad and repeated ones are dropped, in time order", () => {
  const b = bars(5);
  const out = cleanBars([b[3], b[0], { ...b[1], close: 0 }, b[2], { ...b[2] }, null, { ...b[4], high: NaN }]);
  assert.deepEqual(out.map((x) => x.time), [b[0].time, b[2].time, b[3].time]);
});

test("view: 120 bars rebased to 100 at the decision close, with no real dates or prices", () => {
  const b = bars(400), i = 300;
  const v = roundView(b, i, { horizon: 10 });
  assert.equal(v.past.length, 120);
  assert.equal(v.future.length, 10);
  near(v.past.at(-1).close, 100);
  near(v.past[0].close, (b[181].close * 100) / b[300].close);
  near(v.future.at(-1).close, (b[310].close * 100) / b[300].close);
  assert.deepEqual(v.past.slice(0, 3).map((x) => x.time), [86400, 172800, 259200]);
  assert.equal(v.future[0].time, 121 * 86400);
  // Volume as a multiple of the shown bars' average (1000 and 2000 alternate: average 1500).
  near(v.past[0].volume + v.past[1].volume, 2);
  for (const x of [...v.past, ...v.future]) assert.ok(x.high >= x.close && x.low <= x.close);
  // Fewer bars than asked for near the start, and no volume.
  const nv = bars(50).map(({ volume, ...x }) => x);
  const v2 = roundView(nv, 30, { shown: 120, horizon: 5 });
  assert.equal(v2.past.length, 31);
  assert.equal(v2.past[0].volume, null);
});

test("move and score: the percent move in the direction picked", () => {
  const b = bars(400);
  near(moveOf(b, 100, 10), (160 / 150 - 1) * 100);
  near(scoreOf("up", 4.2), 4.2);
  near(scoreOf("down", 4.2), -4.2);
  near(scoreOf("down", -3), 3);
  assert.equal(scoreOf("skip", 4.2), null);
  assert.equal(scoreOf("up", null), null);
  assert.equal(moveOf(b, 395, 10), null);
});

test("totals: rounds, hit rate, average and streak; a skip keeps the streak", () => {
  let s = emptyStats();
  s = addResult(s, "up", 2);
  s = addResult(s, "down", 1);
  s = addResult(s, "skip", null);
  assert.deepEqual([s.rounds, s.hits, s.streak, s.best, s.skips], [2, 2, 2, 2, 1]);
  s = addResult(s, "up", -4);
  assert.deepEqual([s.rounds, s.hits, s.streak, s.best], [3, 2, 0, 2]);
  s = addResult(s, "down", 0);
  assert.equal(s.streak, 0);
  const sm = summary(s);
  near(sm.hitRate, 50);
  near(sm.average, (2 + 1 - 4 + 0) / 4);
  assert.deepEqual([summary(emptyStats()).hitRate, summary(emptyStats()).average], [null, null]);
  // Not changed in place.
  const before = emptyStats();
  addResult(before, "up", 1);
  assert.equal(before.rounds, 0);
});

test("totals read back from storage safely", () => {
  assert.deepEqual(readStats(null), emptyStats());
  assert.deepEqual(readStats("x"), emptyStats());
  const s = readStats({ rounds: "4", hits: 9, total: -3.5, streak: 3, best: 1, skips: -2 });
  assert.deepEqual(s, { rounds: 4, hits: 4, total: -3.5, streak: 3, best: 3, skips: 0 });
});

test("today's list: newest first, kept for the day, cleaned when read back", () => {
  const a = { symbol: "AAPL", name: "Apple", market: "US", tf: "1D", t: 1600000000, horizon: 10, choice: "up", move: 3, score: 3 };
  const b = { symbol: "BTC-USD", name: "Bitcoin", market: "CRYPTO", tf: "1W", t: 1500000000, horizon: 5, choice: "skip", move: -2, score: 7 };
  let h = addHistory(null, a, "2026-12-24");
  h = addHistory(h, b, "2026-12-24");
  assert.deepEqual(h.items.map((x) => x.symbol), ["BTC-USD", "AAPL"]);
  // A skip has no score.
  assert.equal(h.items[0].score, null);
  // Another day starts again.
  assert.deepEqual(readHistory(h, "2026-12-25").items, []);
  assert.deepEqual(addHistory(h, a, "2026-12-25").items.map((x) => x.symbol), ["AAPL"]);
  // Broken entries are dropped, the rest kept.
  const raw = { day: "2026-12-24", items: [a, null, { symbol: "X", choice: "maybe", t: 1 }, { ...a, t: "x" }, "y"] };
  assert.equal(readHistory(raw, "2026-12-24").items.length, 1);
  assert.deepEqual(readHistory("junk", "2026-12-24"), { day: "2026-12-24", items: [] });
  // An invalid new entry changes nothing.
  assert.equal(addHistory(h, { symbol: "" }, "2026-12-24").items.length, 2);
  // At most HISTORY_MAX are kept.
  let big = null;
  for (let i = 0; i < HISTORY_MAX + 5; i++) big = addHistory(big, { ...a, t: i }, "2026-12-24");
  assert.equal(big.items.length, HISTORY_MAX);
  assert.equal(big.items[0].t, HISTORY_MAX + 4);
});

test("today's summary leaves out skips", () => {
  const it = (choice, score) => ({ choice, score });
  const s = historySummary([it("up", 2), it("down", -1), it("skip", null), it("up", 5)]);
  assert.equal(s.answered, 3);
  near(s.hitRate, (2 / 3) * 100);
  near(s.average, 2);
  assert.deepEqual(historySummary([it("skip", null)]), { answered: 0, hitRate: null, average: null });
});
