// Event study (public/lib/event-study.js): what the price did 1, 5 and 20 bars after a condition held.
import { test } from "node:test";
import assert from "node:assert/strict";
import { matcher, studyBars, summary, eventStudy, PRESETS, HORIZONS, FEW } from "../public/lib/event-study.js";

const DAY = 86400;
// Bars from a list of closes, one a day; open = previous close unless given.
const barsOf = (closes, opens = []) =>
  closes.map((c, i) => ({ time: i * DAY, open: opens[i] ?? closes[i - 1] ?? c, high: c, low: c, close: c, volume: 1000 }));
const flat = (n, v = 100) => Array.from({ length: n }, () => v);

test("summary: median, average, share up, quartiles, worst and best", () => {
  const s = summary([3, -1, 2, 5, 0, NaN]);
  assert.equal(s.n, 5);
  assert.equal(s.median, 2);
  assert.equal(s.mean, 9 / 5);
  assert.equal(s.upPct, 60); // 0 is not up
  assert.equal(s.q1, 0);
  assert.equal(s.q3, 3);
  assert.equal(s.min, -1);
  assert.equal(s.max, 5);
  assert.equal(summary([]).n, 0);
  assert.equal(summary([]).median, null);
  // interpolates between ranks
  assert.equal(summary([1, 2, 3, 4]).median, 2.5);
  assert.equal(summary([1, 2, 3, 4]).q1, 1.75);
});

test("fell 5%: moves measured from that close, after 1, 5 and 20 bars", () => {
  const closes = [100, 100, 94, 98.7, 98.7, 98.7, 98.7, 103.4, ...flat(25, 103.4)]; // +5% one bar later, +10% after five
  const bars = barsOf(closes);
  const st = studyBars(bars, { preset: "fall", pct: 5 });
  assert.equal(st.cases.length, 1);
  const c = st.cases[0];
  assert.equal(c.index, 2);
  assert.ok(Math.abs(c.moves[1] - 5) < 1e-9);
  assert.ok(Math.abs(c.moves[5] - 10) < 1e-9);
  assert.ok(Math.abs(c.moves[20] - 10) < 1e-9);
  // 4.9% doesn't count; a bigger threshold drops it
  assert.equal(studyBars(bars, { preset: "fall", pct: 7 }).cases.length, 0);
  assert.equal(studyBars(bars, { preset: "rise", pct: 5 }).cases.length, 1); // 94 -> 98.7
});

test("no look-ahead and no case without enough later bars", () => {
  // the fall is on the second-to-last bar: one later bar, so only the 1-bar move is measured
  const bars = barsOf([...flat(30), 90, 99]);
  const st = studyBars(bars, { preset: "fall", pct: 5 });
  assert.equal(st.cases.length, 1);
  assert.ok(Math.abs(st.cases[0].moves[1] - 10) < 1e-9);
  assert.equal(st.cases[0].moves[5], null);
  assert.equal(st.cases[0].moves[20], null);
  // "any bar" only counts bars with that many bars after them
  assert.equal(st.any[1].length, bars.length - 1);
  assert.equal(st.any[5].length, bars.length - 5);
  assert.equal(st.any[20].length, bars.length - 20);
  // the condition is read from bars up to i only: changing a later bar doesn't change what held
  const later = barsOf([...flat(30), 90, 50]);
  const st2 = studyBars(later, { preset: "fall", pct: 5 });
  assert.deepEqual(st2.cases.map((c) => c.index), [30]);
  assert.equal(st2.repeats, 1); // the second fall is inside the first one's 20 bars
});

test("repeats within the window are not counted twice", () => {
  // falls on bars 5, 6, 7 (one move) and again on bar 40 (a new case)
  const closes = flat(70);
  let c = 100;
  for (let i = 0; i < 70; i++) {
    if ([5, 6, 7, 40].includes(i)) c *= 0.9;
    closes[i] = c;
  }
  const st = studyBars(barsOf(closes), { preset: "fall", pct: 5 });
  assert.deepEqual(st.cases.map((x) => x.index), [5, 40]);
  assert.equal(st.repeats, 2);
  // a window of 1 counts each bar
  assert.equal(studyBars(barsOf(closes), { preset: "fall", pct: 5 }, { window: 1 }).cases.length, 4);
});

test("gap up and down read the open against the last close", () => {
  const closes = flat(30);
  const opens = [];
  opens[10] = 104; // gap up 4%, closes back at 100
  opens[20] = 96;
  const bars = barsOf(closes, opens);
  assert.deepEqual(studyBars(bars, { preset: "gapUp", pct: 3 }).cases.map((x) => x.index), [10]);
  assert.deepEqual(studyBars(bars, { preset: "gapDown", pct: 3 }).cases.map((x) => x.index), [20]);
  assert.equal(studyBars(bars, { preset: "gapUp", pct: 5 }).cases.length, 0);
});

test("new 52-week high needs a full year before it", () => {
  // rising every day: the first year can't count, every bar after it is a new high
  const rising = barsOf(Array.from({ length: 400 }, (_, i) => 100 + i));
  const hit = matcher(rising, { preset: "high52" });
  assert.equal(hit(100), false);
  assert.equal(hit(364), false);
  assert.equal(hit(365), true);
  assert.equal(hit(399), true);
  // a dip and a recovery that stays under the old high is not a new high
  const closes = [...Array.from({ length: 380 }, (_, i) => 100 + i), 300, 310, 470, 490];
  const h = matcher(barsOf(closes), { preset: "high52" });
  assert.equal(h(381), false);
  assert.equal(h(382), false);
  assert.equal(h(383), true);
  const low = matcher(barsOf(Array.from({ length: 400 }, (_, i) => 500 - i)), { preset: "low52" });
  assert.equal(low(370), true);
  assert.equal(low(300), false);
});

test("RSI presets and rules from the strategy tester", () => {
  // a long slide pushes RSI under 30
  const closes = [...flat(20), ...Array.from({ length: 30 }, (_, i) => 100 - i * 2), ...flat(30, 40)];
  const bars = barsOf(closes);
  const low = studyBars(bars, { preset: "rsiLow" });
  assert.ok(low.cases.length >= 1);
  assert.ok(low.cases[0].index > 20 && low.cases[0].index < 50);
  // the same as a rule written for the tester
  const rules = studyBars(bars, { indicators: { r: { id: "rsi", params: { length: 14 } } }, rules: [{ left: "r", op: "<", right: 30 }] });
  assert.deepEqual(rules.cases.map((c) => c.index), low.cases.map((c) => c.index));
  // an empty rule list never holds
  assert.equal(studyBars(bars, { rules: [] }).cases.length, 0);
  assert.throws(() => matcher(bars, { preset: "nope" }));
});

test("big move uses the chart's big-move dots", () => {
  const closes = [];
  let c = 100;
  for (let i = 0; i < 80; i++) {
    c *= i === 60 ? 1.2 : i % 2 ? 1.01 : 0.99;
    closes.push(c);
  }
  const st = studyBars(barsOf(closes), { preset: "bigMove" });
  assert.deepEqual(st.cases.map((x) => x.index), [60]);
});

test("many symbols: summaries next to every bar, newest first, few cases flagged", () => {
  const a = barsOf([...flat(30), 90, ...flat(25, 99)]); // -10%, then +10% on every horizon
  const b = barsOf([...flat(10), 95, ...flat(25, 90.25)]); // -5%, then -5%
  const r = eventStudy([{ symbol: "A", bars: a }, { symbol: "B", bars: b }], { preset: "fall", pct: 5 });
  assert.deepEqual(r.horizons, HORIZONS);
  assert.equal(r.symbols, 2);
  assert.equal(r.bars, a.length + b.length);
  assert.deepEqual(r.cases.map((c) => c.symbol), ["A", "B"]);
  assert.equal(r.held[1].n, 2);
  assert.ok(Math.abs(r.held[1].median - 2.5) < 1e-9);
  assert.equal(r.held[1].upPct, 50);
  assert.ok(Math.abs(r.held[20].min + 5) < 1e-9);
  assert.ok(Math.abs(r.held[20].max - 10) < 1e-9);
  assert.equal(r.any[1].n, a.length - 1 + b.length - 1);
  assert.equal(r.few, true);
  assert.ok(FEW === 20);
  // an empty scan
  const none = eventStudy([], { preset: "fall" });
  assert.equal(none.cases.length, 0);
  assert.equal(none.held[5].n, 0);
  assert.equal(none.few, true);
});

test("every preset runs on a short or empty series", () => {
  for (const p of PRESETS) {
    assert.equal(studyBars([], { preset: p.id }).cases.length, 0);
    assert.ok(Array.isArray(studyBars(barsOf([100, 101, 99]), { preset: p.id }).cases));
  }
});
