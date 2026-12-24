// The portfolio page's "how your holdings move together" maths (public/lib/correlation.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  dateOf, closesByDate, convertCloses, crossRates, alignReturns, pearson, correlationMatrix,
  clusters, averageCorrelation, extremes, analyse, mapLimit,
} from '../public/lib/correlation.js';

const T0 = Date.UTC(2026, 0, 5) / 1000; // a Monday
const day = (k) => dateOf(T0 + k * 86400);
const close = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);
// Closes on weekdays only (k = days after T0), skipping the days in `shut`.
const weekdays = (n, price, shut = []) => {
  const m = new Map();
  for (let k = 0; k < n; k++) {
    const dow = new Date((T0 + k * 86400) * 1000).getUTCDay();
    if (dow === 0 || dow === 6 || shut.includes(k)) continue;
    m.set(day(k), price(k));
  }
  return m;
};
// A wiggle that doesn't repeat for a long while, so correlations are well defined.
const noise = (k, s = 1) => Math.sin(k * 1.7 * s + s) + 0.5 * Math.cos(k * 0.37 * s + 2 * s);

test('closes by date: sorted, bad closes skipped, a later bar on the same date wins', () => {
  const m = closesByDate([
    { time: T0 + 86400, close: 11 }, { time: T0, close: 10 }, { time: T0 + 2 * 86400, close: NaN },
    { time: T0 + 86400 + 3600, close: 12 }, { time: T0 + 3 * 86400, close: 0 },
  ]);
  assert.deepEqual([...m], [[day(0), 10], [day(1), 12]]);
  assert.equal(closesByDate(null).size, 0);
});

test('currency: last rate on or before each date, the first rate before the series starts', () => {
  const closes = new Map([[day(0), 100], [day(1), 100], [day(3), 100], [day(5), 100]]);
  const rates = new Map([[day(1), 2], [day(4), 3]]);
  assert.deepEqual([...convertCloses(closes, rates).values()], [200, 200, 200, 300]);
  assert.equal(convertCloses(closes, null), closes);
  // EUR -> JPY from units per dollar: (JPY per USD) / (EUR per USD).
  const eur = new Map([[day(0), 0.5], [day(2), 0.8]]), jpy = new Map([[day(0), 100], [day(1), 120]]);
  assert.deepEqual([...crossRates(eur, jpy)], [[day(0), 200], [day(1), 240], [day(2), 150]]);
  assert.deepEqual([...crossRates(null, jpy)], [[day(0), 100], [day(1), 120]]);
  assert.deepEqual([...crossRates(eur, null)].map(([, v]) => v), [2, 1.25]);
  assert.equal(crossRates(null, null), null);
});

test('alignment: only dates every symbol traded, so holidays and weekends drop out for all', () => {
  const us = weekdays(30, (k) => 100 + k, [9]); // a US holiday on day 9
  const jp = weekdays(30, (k) => 50 + k, [8, 15]); // two Tokyo holidays
  const btc = new Map(Array.from({ length: 30 }, (_, k) => [day(k), 1000 + k])); // every day
  const a = alignReturns([{ id: 'US', closes: us }, { id: 'JP', closes: jp }, { id: 'BTC', closes: btc }]);
  assert.deepEqual(a.ids, ['US', 'JP', 'BTC']);
  assert.ok(!a.dates.includes(day(8)) && !a.dates.includes(day(9)) && !a.dates.includes(day(15)));
  assert.ok(!a.dates.includes(day(5))); // a Saturday: crypto only
  assert.equal(a.returns[0].length, a.dates.length - 1);
  // The return across the holidays spans them, the same span for every symbol.
  const i = a.dates.indexOf(day(10));
  assert.equal(a.dates[i - 1], day(7));
  close(a.returns[2][i - 1], Math.log(1010 / 1007));
  close(a.returns[0][i - 1], Math.log(110 / 107));
});

test('alignment: a window start, and a short or empty history left out instead of shortening everyone', () => {
  const long = weekdays(200, (k) => 100 + noise(k));
  const young = weekdays(200, (k) => 100 + noise(k, 2));
  for (const d of [...young.keys()].slice(0, 120)) young.delete(d);
  const a = alignReturns([{ id: 'A', closes: long }, { id: 'B', closes: long }, { id: 'NEW', closes: young }, { id: 'NONE', closes: new Map() }]);
  assert.deepEqual(a.ids, ['A', 'B']);
  assert.deepEqual(a.left, [{ id: 'NEW', why: 'short' }, { id: 'NONE', why: 'none' }]);
  const b = alignReturns([{ id: 'A', closes: long }], { from: day(100) });
  assert.ok(b.dates[0] >= day(100));
});

test('pearson: known values, and null when a side does not vary or is too short', () => {
  close(pearson([1, 2, 3, 4], [2, 4, 6, 8]), 1);
  close(pearson([1, 2, 3, 4], [8, 6, 4, 2]), -1);
  close(pearson([1, 2, 3, 4, 5], [2, 1, 4, 3, 5]), 0.8);
  assert.equal(pearson([1, 1, 1, 1], [1, 2, 3, 4]), null);
  assert.equal(pearson([1, 2], [1, 2]), null);
  const m = correlationMatrix([[1, 2, 3, 5], [2, 4, 6, 9], [5, 1, 4, 2]]);
  assert.equal(m[0][0], 1);
  assert.equal(m[0][1], m[1][0]);
  assert.ok(m[0][1] > 0.99);
});

test('clustering: average linkage joins only above the threshold, heaviest group first', () => {
  // Two tight pairs (0.9) that are 0.1 apart, and a loner.
  const m = [
    [1, 0.9, 0.1, 0.1, 0],
    [0.9, 1, 0.1, 0.1, 0],
    [0.1, 0.1, 1, 0.85, 0],
    [0.1, 0.1, 0.85, 1, 0],
    [0, 0, 0, 0, 1],
  ];
  const c = clusters(m, 0.5, [1, 1, 5, 5, 1]);
  assert.deepEqual(c.groups.map((g) => [...g].sort()), [[2, 3], [0, 1], [4]]);
  assert.deepEqual(c.order.length, 5);
  assert.equal(clusters(m, 0.05).groups.length, 2); // everything joins but the loner (0 < 0.05)
  assert.equal(clusters(m, -1).groups.length, 1);
  assert.equal(clusters(m, 0.95).groups.length, 5);
  // Average linkage, not single: A–B 0.9, B–C 0.6, A–C 0.2 → C's average with {A,B} is 0.4.
  const chain = [[1, 0.9, 0.2], [0.9, 1, 0.6], [0.2, 0.6, 1]];
  assert.equal(clusters(chain, 0.5).groups.length, 2);
});

test('average correlation is value-weighted; extremes find the most and least alike pair', () => {
  const m = [[1, 0.8, 0.2], [0.8, 1, -0.4], [0.2, -0.4, 1]];
  close(averageCorrelation(m), (0.8 + 0.2 - 0.4) / 3);
  // Weights 2,1,1: pairs weigh 2, 2, 1.
  close(averageCorrelation(m, [2, 1, 1]), (2 * 0.8 + 2 * 0.2 + 1 * -0.4) / 5);
  assert.equal(averageCorrelation([[1]]), null);
  const e = extremes(m);
  assert.deepEqual(e.most, { i: 0, j: 1, r: 0.8 });
  assert.deepEqual(e.least, { i: 1, j: 2, r: -0.4 });
});

test('analyse: one symbol, flat prices and too few days are said, not guessed', () => {
  const a = weekdays(120, (k) => 100 + noise(k));
  const one = analyse([{ id: 'A', closes: a }]);
  assert.equal(one.ok, false); assert.equal(one.why, 'few');
  const flat = analyse([{ id: 'A', closes: a }, { id: 'FLAT', closes: weekdays(120, () => 50) }]);
  assert.equal(flat.ok, false); assert.equal(flat.why, 'few');
  assert.deepEqual(flat.left, [{ id: 'FLAT', why: 'flat' }]);
  const short = analyse([{ id: 'A', closes: weekdays(10, (k) => 100 + noise(k)) }, { id: 'B', closes: weekdays(10, (k) => 100 + noise(k, 3)) }]);
  assert.equal(short.ok, false); assert.equal(short.why, 'days');
  assert.equal(analyse([]).why, 'few');
});

test('analyse: groups, order, weights and extremes on a mixed set', () => {
  const base = (s) => (k) => 100 * Math.exp(0.01 * noise(k, s));
  const tech = base(1), coin = base(5);
  const series = [
    { id: 'AAPL', closes: weekdays(260, tech), weight: 3000 },
    { id: 'MSFT', closes: weekdays(260, (k) => tech(k) * (1 + 0.001 * noise(k, 9))), weight: 2000 },
    { id: 'BTC', closes: weekdays(260, coin), weight: 500 },
    { id: 'ETH', closes: weekdays(260, (k) => coin(k) * (1 + 0.002 * noise(k, 11))), weight: 0 },
    { id: 'FLAT', closes: weekdays(260, () => 7), weight: 100 },
  ];
  const r = analyse(series);
  assert.equal(r.ok, true);
  assert.deepEqual(r.ids, ['AAPL', 'MSFT', 'BTC', 'ETH']);
  assert.deepEqual(r.weights, [3000, 2000, 500, 0]);
  assert.equal(r.weighted, true);
  assert.deepEqual(r.left, [{ id: 'FLAT', why: 'flat' }]);
  assert.equal(r.groups.length, 2);
  assert.deepEqual(r.groups.map((g) => g.map((i) => r.ids[i]).sort()), [['AAPL', 'MSFT'], ['BTC', 'ETH']]);
  assert.deepEqual(r.order.map((i) => r.ids[i]).slice(0, 2).sort(), ['AAPL', 'MSFT']);
  assert.ok(r.most.r > 0.9);
  assert.ok(r.least.r < r.most.r);
  // Without values every symbol counts the same.
  const eq = analyse(series.map(({ weight, ...s }) => s));
  assert.equal(eq.weighted, false);
  assert.deepEqual(eq.weights, [1, 1, 1, 1]);
});

test('mapLimit keeps order, caps how many run at once and reports progress', async () => {
  let running = 0, peak = 0;
  const seen = [];
  const out = await mapLimit([1, 2, 3, 4, 5, 6, 7], 3, async (x) => {
    running++; peak = Math.max(peak, running);
    await new Promise((r) => setTimeout(r, 5 * (8 - x)));
    running--;
    if (x === 4) throw new Error('nope');
    return x * 10;
  }, (d, n) => seen.push(`${d}/${n}`));
  assert.equal(peak, 3);
  assert.deepEqual(out, [10, 20, 30, { error: 'nope' }, 50, 60, 70]);
  assert.equal(seen.at(-1), '7/7');
  assert.deepEqual(await mapLimit([], 4, async () => 1), []);
});
