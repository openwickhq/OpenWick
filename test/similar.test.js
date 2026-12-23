// "Find similar past moments": the pure search (public/lib/similar.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { findSimilar, pathOf, correlation, statsOf, MIN_BARS } from "../public/lib/similar.js";

const D = 86400;
const barsOf = (closes) => closes.map((close, i) => ({ time: i * D, open: close, high: close, low: close, close }));
// A wandering series that never repeats exactly (seeded, so the test is the same every run).
function noise(n, seed = 7) {
  let x = seed, p = 100;
  const out = [];
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) % 2147483648;
    p *= 1 + ((x / 2147483648) - 0.5) * 0.02;
    out.push(p);
  }
  return out;
}

test("a path is the percent move from the window's first close", () => {
  const bars = barsOf([50, 55, 45, 100]);
  assert.deepEqual(pathOf(bars, 0, 3).map((v) => +v.toFixed(6)), [0, 10, -10]);
  assert.deepEqual(pathOf(bars, 2, 2).map((v) => +v.toFixed(6)), [0, 122.222222]);
});

test("correlation looks at shape, not size, and is null for a flat path", () => {
  assert.equal(+correlation([0, 1, 2, 3], [0, 10, 20, 30]).toFixed(12), 1);
  assert.equal(+correlation([0, 1, 2, 3], [5, 4, 3, 2]).toFixed(12), -1);
  assert.equal(correlation([0, 0, 0], [1, 2, 3]), null);
});

test("too little history or too few bars before the chosen one says so", () => {
  const short = barsOf(noise(MIN_BARS - 1));
  assert.deepEqual(findSimilar(short, short.length - 1), { error: "short", have: MIN_BARS - 1, need: MIN_BARS });
  const bars = barsOf(noise(400));
  assert.equal(findSimilar(bars, 5).error, "start");
  assert.equal(findSimilar(barsOf(new Array(400).fill(10)), 399).error, "flat");
});

test("a planted copy of the reference shape, at another size, is the best match, and what followed it is measured", () => {
  const c = noise(600);
  // The last 20 bars: a dip and recovery. Plant the same shape at 3 times the size at bars 200-219,
  // followed by a 10-bar climb of 5%.
  const shape = [0, -1, -2, -3, -2.5, -4, -5, -4, -3, -3.5, -2, -1, -1.5, 0, 1, 0.5, 2, 3, 2.5, 4];
  for (let k = 0; k < 20; k++) c[580 + k] = 80 * (1 + shape[k] / 100);
  const base = c[199];
  for (let k = 0; k < 20; k++) c[200 + k] = base * (1 + (3 * shape[k]) / 100);
  const endPlant = c[219];
  for (let k = 1; k <= 10; k++) c[219 + k] = endPlant * (1 + (0.5 * k) / 100);
  const bars = barsOf(c);
  const r = findSimilar(bars, 599, { length: 20, ahead: 10 });
  assert.equal(r.ref.start, 580);
  assert.equal(r.matches.length, 10);
  const best = r.matches[0];
  assert.equal(best.start, 200);
  assert.ok(best.corr > 0.999);
  assert.equal(+best.change.toFixed(6), 5);
  assert.equal(best.after.length, 10);
  assert.equal(best.path.length, 20);
  // Best first, none overlapping each other or the reference, each with its 10 bars after.
  for (let i = 1; i < r.matches.length; i++) assert.ok(r.matches[i].corr <= r.matches[i - 1].corr);
  for (const m of r.matches) {
    assert.ok(m.end < r.ref.start || m.start > r.ref.end);
    assert.ok(m.end + 10 < bars.length);
    for (const o of r.matches) if (o !== m) assert.ok(m.end < o.start || o.end < m.start);
  }
  assert.equal(r.stats.n, 10);
  assert.equal(r.stats.best, Math.max(...r.matches.map((m) => m.change)));
});

test("a chosen bar in the past can be matched by windows after it, and length and ahead are kept in range", () => {
  const bars = barsOf(noise(500, 3));
  const r = findSimilar(bars, 100, { length: 500, ahead: 0 });
  assert.equal(r.length, 60);
  assert.equal(r.ahead, 1);
  assert.ok(r.matches.some((m) => m.start > 100));
  const d = findSimilar(bars, 499, {});
  assert.equal(d.length, 20);
  assert.equal(d.ahead, 10);
});

test("bars with no usable close are kept out of every window and outcome", () => {
  const c = noise(400, 11);
  c[150] = NaN;
  const r = findSimilar(barsOf(c), 399, { length: 20, ahead: 10 });
  for (const m of r.matches) assert.ok(m.end + 10 < 150 || m.start > 150);
});

test("stats count how many went up and give best, median and worst", () => {
  assert.deepEqual(statsOf([3, -1, 2, 0, -4]), { n: 5, up: 2, best: 3, median: 0, worst: -4 });
  assert.equal(statsOf([]), null);
});
