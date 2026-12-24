import { test } from "node:test";
import assert from "node:assert/strict";
import { START, PLACEMENT, readRating, rate, rankOf, placed, expected } from "../public/lib/practice-rating.js";

test("a rating starts at the benchmark and cleans bad input", () => {
  assert.deepEqual(readRating(null), { r: START, n: 0, peak: START });
  assert.deepEqual(readRating({ r: "x", n: 3 }), { r: START, n: 0, peak: START });
  assert.equal(expected(START), 0.5);
});

test("wins raise it and losses lower it, faster while placing", () => {
  const a = rate(null, true);
  assert.equal(a.change, 24);
  assert.equal(rate(null, false).change, -24);
  let x = null;
  for (let i = 0; i < PLACEMENT; i++) x = rate(x, i % 2 === 0);
  assert.equal(placed(x), true);
  const w = rate(x, true);
  assert.ok(w.change > 8 && w.change < 14, String(w.change));
  assert.ok(w.peak >= w.r);
});

test("a steady hit rate settles near its expected rating", () => {
  let x = null;
  for (let i = 0; i < 4000; i++) x = rate(x, i % 10 < 6);
  assert.ok(Math.abs(x.r - 1176) < 40, String(x.r));
});

test("ranks have floors, a next rank and progress", () => {
  assert.equal(rankOf(900).name, "Novice");
  assert.equal(rankOf(1000).name, "Apprentice");
  const r = rankOf(1100);
  assert.equal(r.name, "Analyst");
  assert.equal(r.next, "Strategist");
  assert.equal(r.toNext, 50);
  assert.equal(r.progress, 0.5);
  assert.deepEqual([rankOf(1400).name, rankOf(1400).next, rankOf(1400).progress], ["Master", null, 1]);
});
