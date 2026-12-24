import { test } from "node:test";
import assert from "node:assert/strict";
import { tradeStart, tradeOver, placeOrder, finishEarly, setExits, setLevel, breakeven, levelPct, winStreak, stepBar, openPct, equityCurve, tradeSummary } from "../public/lib/practice-trade.js";

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
const bar = (open, high, low, close) => ({ open, high, low, close });

test("an order fills at the latest close and closes at the last close", () => {
  const bars = [bar(100, 100, 100, 100), bar(102, 106, 101, 105), bar(105, 110, 104, 108)];
  const s = tradeStart(bars, 0, 5);
  assert.equal(s.last, 2);
  assert.deepEqual(placeOrder(s, "long"), [{ type: "open", side: "long", price: 100 }]);
  assert.deepEqual(placeOrder(s, "long"), [], "already long");
  assert.deepEqual(stepBar(s), []);
  near(openPct(s), 5);
  const ev = stepBar(s);
  assert.equal(ev[0].trade.reason, "end");
  near(ev[0].trade.pct, 8);
  assert.ok(tradeOver(s));
  assert.deepEqual(stepBar(s), []);
  assert.deepEqual(placeOrder(s, "short"), []);
});

test("the stop wins when a bar reaches both, and a gap fills at the open", () => {
  const both = [bar(100, 100, 100, 100), bar(100, 110, 90, 100)];
  const s = tradeStart(both, 0, 1);
  placeOrder(s, "long", { stop: 5, target: 5 });
  const t = stepBar(s)[0].trade;
  assert.equal(t.reason, "stop");
  near(t.exit, 95);
  near(t.r, -1);

  const gap = [bar(100, 100, 100, 100), bar(90, 92, 88, 91)];
  const g = tradeStart(gap, 0, 1);
  placeOrder(g, "long", { stop: 5 });
  const u = stepBar(g)[0].trade;
  assert.equal(u.reason, "stop");
  near(u.exit, 90);
  near(u.r, -2);
});

test("shorts, targets, reversing, closing and finishing early", () => {
  const bars = [bar(100, 100, 100, 100), bar(100, 101, 89, 92), bar(92, 95, 90, 94), bar(94, 96, 93, 95), bar(95, 95, 95, 95)];
  const s = tradeStart(bars, 0, 4);
  placeOrder(s, "short", { target: 10 });
  const t = stepBar(s)[0].trade;
  assert.equal(t.reason, "target");
  near(t.exit, 90);
  near(t.pct, 10);
  assert.equal(t.r, null);
  assert.deepEqual(placeOrder(s, "close"), [], "nothing to close");
  placeOrder(s, "long");
  stepBar(s);
  const ev = placeOrder(s, "short");
  assert.equal(ev[0].trade.reason, "reverse");
  near(ev[0].trade.pct, (94 / 92 - 1) * 100);
  assert.equal(ev[1].side, "short");
  assert.equal(placeOrder(s, "close")[0].trade.reason, "close");
  placeOrder(s, "long");
  stepBar(s);
  assert.equal(finishEarly(s)[0].trade.reason, "end");
  assert.ok(tradeOver(s));
  assert.equal(s.trades.length, 4);
});

test("exits can be changed on an open trade", () => {
  const bars = [bar(100, 100, 100, 100), bar(100, 101, 99, 100), bar(100, 100, 96, 97)];
  const s = tradeStart(bars, 0, 2);
  placeOrder(s, "long");
  stepBar(s);
  assert.equal(setExits(s, { stop: 3 }), null);
  near(s.pos.stop, 97);
  assert.equal(stepBar(s)[0].trade.reason, "stop");
  assert.equal(setExits(s, { stop: 3 }), "flat");
});

test("the stop and target stay at their prices while the market moves", () => {
  const bars = [bar(100, 100, 100, 100), bar(100, 103, 99, 102), bar(102, 105, 101, 104), bar(104, 104, 99, 100)];
  const s = tradeStart(bars, 0, 3);
  placeOrder(s, "long", { stop: 2, target: 6 });
  near(s.pos.stop, 98);
  near(s.pos.target, 106);
  stepBar(s);
  stepBar(s);
  near(s.pos.stop, 98, 1e-9);
  near(s.pos.target, 106, 1e-9);
  near(levelPct(s.pos, s.pos.stop), -2);
  near(levelPct(s.pos, s.pos.target), 6);
});

test("a stop or target can't be moved to the wrong side of the price", () => {
  const bars = [bar(100, 100, 100, 100), bar(100, 101, 95.5, 96), bar(96, 97, 95.5, 96)];
  const s = tradeStart(bars, 0, 2);
  placeOrder(s, "long", { stop: 5 });
  stepBar(s);
  assert.equal(setLevel(s, "stop", 97), "stop-long", "above the latest close of 96");
  near(s.pos.stop, 95);
  assert.equal(setLevel(s, "target", 95), "target-long");
  assert.equal(setLevel(s, "target", 110), null);
  assert.equal(breakeven(s), "stop-long", "not ahead yet");
  assert.equal(setLevel(s, "stop", null), null);
  assert.equal(s.pos.stop, null);

  const t = tradeStart([bar(100, 100, 100, 100), bar(100, 100, 94, 95), bar(95, 95, 95, 95)], 0, 2);
  placeOrder(t, "short");
  stepBar(t);
  assert.equal(setLevel(t, "stop", 94), "stop-short");
  assert.equal(setLevel(t, "target", 96), "target-short");
  assert.equal(breakeven(t), null);
  near(t.pos.stop, 100);
});

test("R stays measured against the first risk after the stop is moved", () => {
  const bars = [bar(100, 100, 100, 100), bar(100, 104, 100, 104), bar(104, 104, 99, 100)];
  const s = tradeStart(bars, 0, 2);
  placeOrder(s, "long", { stop: 2 });
  stepBar(s);
  assert.equal(breakeven(s), null);
  const t = stepBar(s)[0].trade;
  assert.equal(t.reason, "stop");
  near(t.exit, 100);
  near(t.pct, 0);
  near(t.r, 0);
  near(t.stopPct, 2);
});

test("winning streaks", () => {
  assert.deepEqual(winStreak([]), { now: 0, best: 0 });
  assert.deepEqual(winStreak([{ pct: 1 }, { pct: 2 }, { pct: -1 }, { pct: 3 }]), { now: 1, best: 2 });
});

test("the review compounds trades and compares with holding", () => {
  near(equityCurve([{ pct: 10 }, { pct: -10 }])[2], -1);
  const s = { bars: [bar(100, 100, 100, 100), bar(100, 100, 100, 100), bar(120, 120, 120, 120)], from: 0, last: 2,
    trades: [{ pct: 10, r: 2 }, { pct: -5, r: -1 }, { pct: 4, r: null }] };
  const r = tradeSummary(s);
  assert.equal(r.trades, 3);
  near(r.winRate, (2 / 3) * 100);
  near(r.total, (1.1 * 0.95 * 1.04 - 1) * 100);
  near(r.averageR, 0.5);
  near(r.profitFactor, 14 / 5);
  near(r.maxDrawdown, 5);
  near(r.hold, 20);
  assert.equal(tradeSummary({ ...s, trades: [{ pct: 3, r: null }] }).profitFactor, null);
  assert.equal(tradeSummary({ ...s, trades: [] }).winRate, null);
});

test("trading results add up across charts and skip charts without trades", async () => {
  const { emptyTradeStats, addTradeResult, readTradeStats, tradeStatsSummary } = await import("../public/lib/practice-trade.js");
  const bars = [bar(100, 100, 100, 100), bar(100, 106, 99, 104), bar(104, 104, 104, 104)];
  const s = tradeStart(bars, 0, 2);
  placeOrder(s, "long", { stop: 2, target: 5 });
  stepBar(s);
  stepBar(s);
  let st = addTradeResult(emptyTradeStats(), s);
  assert.equal(st.charts, 1);
  assert.equal(st.trades, 1);
  assert.equal(st.wins, 1);
  assert.equal(st.beat, 1, "5% beat holding's 4%");
  near(st.r, 2.5);
  const empty = tradeStart(bars, 0, 2);
  stepBar(empty);
  stepBar(empty);
  assert.deepEqual(addTradeResult(st, empty), st);
  const sum = tradeStatsSummary(st);
  near(sum.winRate, 100);
  near(sum.average, 5);
  near(sum.averageR, 2.5);
  assert.equal(tradeStatsSummary(null).winRate, null);
  assert.equal(readTradeStats({ charts: 1, beat: 5, trades: 2, wins: 9 }).wins, 2);
});

test("today's traded charts: newest first, kept for the day, cleaned when read back", async () => {
  const { readTradeHistory, addTradeHistory } = await import("../public/lib/practice-trade.js");
  let h = addTradeHistory(null, { symbol: "US:AAPL", name: "Apple", market: "US", tf: "1D", t: 1, trades: 2, total: 3.5, hold: 1 }, "2026-12-25");
  h = addTradeHistory(h, { symbol: "US:MSFT", t: 2, trades: 0, total: 9, hold: -1 }, "2026-12-25");
  assert.equal(h.items[0].symbol, "US:MSFT");
  assert.equal(h.items[0].total, null);
  assert.equal(addTradeHistory(h, { symbol: "", t: 3, trades: 1 }, "2026-12-25").items.length, 2);
  assert.equal(readTradeHistory(h, "2026-12-26").items.length, 0);
  assert.equal(readTradeHistory(JSON.parse(JSON.stringify(h)), "2026-12-25").items[1].name, "Apple");
});
