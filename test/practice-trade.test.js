import { test } from "node:test";
import assert from "node:assert/strict";
import { tradeStart, tradeOver, placeOrder, setExits, stepBar, openPct, equityCurve, tradeSummary } from "../public/lib/practice-trade.js";

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);
const bar = (open, high, low, close) => ({ open, high, low, close });

test("an order fills at the next open and closes at the last close", () => {
  const bars = [bar(100, 100, 100, 100), bar(102, 106, 101, 105), bar(105, 110, 104, 108)];
  const s = tradeStart(bars, 0, 5);
  assert.equal(s.last, 2);
  assert.ok(placeOrder(s, "long"));
  assert.deepEqual(stepBar(s), [{ type: "open", side: "long", price: 102 }]);
  near(openPct(s), (105 / 102 - 1) * 100);
  const ev = stepBar(s);
  assert.equal(ev[0].trade.reason, "end");
  near(ev[0].trade.pct, (108 / 102 - 1) * 100);
  assert.ok(tradeOver(s));
  assert.deepEqual(stepBar(s), []);
  assert.equal(placeOrder(s, "short"), false);
});

test("stop wins when a bar reaches both, and a gap fills at the open", () => {
  const both = [bar(100, 100, 100, 100), bar(100, 110, 90, 100)];
  const s = tradeStart(both, 0, 1);
  placeOrder(s, "long", { stop: 5, target: 5 });
  const ev = stepBar(s);
  assert.equal(ev[1].trade.reason, "stop");
  near(ev[1].trade.exit, 95);
  near(ev[1].trade.r, -1);

  const gap = [bar(100, 100, 100, 100), bar(100, 101, 99, 100), bar(90, 92, 88, 91)];
  const g = tradeStart(gap, 0, 2);
  placeOrder(g, "long", { stop: 5 });
  stepBar(g);
  const t = stepBar(g)[0].trade;
  assert.equal(t.reason, "stop");
  near(t.exit, 90);
});

test("shorts, targets, reversing and closing", () => {
  const bars = [bar(100, 100, 100, 100), bar(100, 101, 97, 98), bar(98, 99, 89, 90), bar(90, 95, 90, 94), bar(94, 96, 93, 95), bar(95, 95, 95, 95)];
  const s = tradeStart(bars, 0, 5);
  placeOrder(s, "short", { target: 10 });
  stepBar(s);
  const t = stepBar(s)[0].trade;
  assert.equal(t.reason, "target");
  near(t.exit, 90);
  near(t.pct, 10);
  assert.equal(t.r, null);
  placeOrder(s, "long");
  assert.equal(placeOrder(s, "close"), false, "nothing to close yet");
  stepBar(s);
  assert.equal(placeOrder(s, "long"), false, "already long");
  placeOrder(s, "short");
  const ev = stepBar(s);
  assert.equal(ev[0].trade.reason, "reverse");
  assert.equal(ev[1].side, "short");
  placeOrder(s, "close");
  assert.equal(stepBar(s)[0].trade.reason, "close");
  assert.equal(s.trades.length, 3);
});

test("exits can be changed on an open trade", () => {
  const bars = [bar(100, 100, 100, 100), bar(100, 101, 99, 100), bar(100, 100, 96, 97)];
  const s = tradeStart(bars, 0, 2);
  placeOrder(s, "long");
  stepBar(s);
  assert.ok(setExits(s, { stop: 3 }));
  near(s.pos.stop, 97);
  assert.equal(stepBar(s)[0].trade.reason, "stop");
  assert.equal(setExits(s, { stop: 3 }), false);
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
