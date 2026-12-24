import { test } from "node:test";
import assert from "node:assert/strict";
import { seedOf, dayStart, dailyPlan, dailyIndex, readDaily, addDaily, dailyDone, dailyResult, readStreak, addStreak, currentStreak, DAILY_CHARTS, DAILY_HORIZONS } from "../public/lib/practice-daily.js";

const POOL = {
  US: Array.from({ length: 30 }, (_, i) => ({ symbol: `US:S${i}`, name: `S${i}` })),
  GB: Array.from({ length: 30 }, (_, i) => ({ symbol: `YAHOO:G${i}.L`, name: `G${i}` })),
  JP: [], DE: [], HK: [], IN: [],
  CRYPTO: Array.from({ length: 30 }, (_, i) => ({ symbol: `BINANCE:C${i}USDT`, name: `C${i}` })),
};

test("the plan depends on the date only, with no symbol twice", () => {
  const a = dailyPlan("2026-12-25", POOL), b = dailyPlan("2026-12-25", POOL), c = dailyPlan("2026-12-26", POOL);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  assert.equal(a.length, DAILY_CHARTS);
  const all = a.flat().map((x) => x.symbol);
  assert.equal(new Set(all).size, all.length);
  const start = dayStart("2026-12-25");
  for (const x of a.flat()) assert.ok(x.target < start - 360 * 86400 && x.target > start - 8.1 * 365.25 * 86400);
  assert.notEqual(seedOf("a"), seedOf("b"));
});

test("the decision bar is the last one at or before the target, away from both ends", () => {
  const bars = Array.from({ length: 300 }, (_, i) => ({ time: i * 86400 }));
  assert.equal(dailyIndex(bars, 250 * 86400 + 5), 250);
  assert.equal(dailyIndex(bars, 0), 200, "kept 200 bars from the start");
  assert.equal(dailyIndex(bars, 299 * 86400), 279, "kept 20 bars from the end");
  assert.equal(dailyIndex(bars.slice(0, 210), 0), -1);
});

test("each horizon has its own charts, and the 30-bar one keeps 30 bars after its stop", () => {
  const plans = DAILY_HORIZONS.map((h) => dailyPlan("2026-12-25", POOL, h).flat().map((x) => x.symbol).join());
  assert.equal(new Set(plans).size, DAILY_HORIZONS.length);
  assert.deepEqual(dailyPlan("2026-12-25", POOL, 10), dailyPlan("2026-12-25", POOL));
  const bars = Array.from({ length: 300 }, (_, i) => ({ time: i * 86400 }));
  assert.equal(dailyIndex(bars, 299 * 86400, { horizon: 30 }), 269);
});

test("today's progress: per horizon, in order, at most ten, cleaned and reset each day", () => {
  let d = readDaily(null, "2026-12-25");
  for (let k = 0; k < 12; k++) d = addDaily(d, { symbol: `US:S${k}`, t: k, choice: k % 3 ? "up" : "down", move: 1, score: k % 2 ? 1 : -1 }, "2026-12-25", 20);
  assert.equal(d.sets[20].length, DAILY_CHARTS);
  assert.ok(dailyDone(d, 20));
  assert.ok(!dailyDone(d, 5));
  assert.equal(d.sets[20][0].symbol, "US:S0");
  assert.equal(d.sets[20][0].horizon, 20);
  assert.equal(addDaily(readDaily(null, "x"), { symbol: "US:A", t: 1, choice: "skip" }, "x", 5).sets[5].length, 0);
  assert.equal(readDaily(d, "2026-12-26").sets[20].length, 0);
  const old = readDaily({ day: "2026-12-25", items: [{ symbol: "US:A", t: 1, choice: "up", score: 2 }] }, "2026-12-25");
  assert.equal(old.sets[10].length, 1, "a day saved before horizons keeps its 10-bar answers");
  const r = dailyResult(d.sets[20]);
  assert.equal(r.right, 5);
  assert.equal(r.squares, "□■□■□■□■□■");
});

test("the streak counts days in a row and breaks after a missed day", () => {
  let s = addStreak(null, "2026-12-24");
  s = addStreak(s, "2026-12-25");
  assert.equal(addStreak(s, "2026-12-25").played, 2, "same day twice counts once");
  assert.equal(s.streak, 2);
  assert.equal(currentStreak(s, "2026-12-26"), 2);
  assert.equal(currentStreak(s, "2026-12-27"), 0);
  s = addStreak(s, "2026-12-28");
  assert.equal(s.streak, 1);
  assert.equal(s.best, 2);
  assert.equal(s.played, 3);
  assert.equal(readStreak({ last: "nope", streak: -3 }).last, null);
});
