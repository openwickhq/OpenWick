// The share card's figures (public/js/share-card-data.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { atOrBefore, viewSpan, rangeChange, dayChange, dayChangeFromDaily, barFacts, pctText, cardLayout, wrapParts, SIZES } from "../public/js/share-card-data.js";

const D = 86400;
const bar = (time, close, open = close) => ({ time, open, high: close, low: close, close, volume: 100 });

test("the bars in view are cut to the bars there are", () => {
  assert.deepEqual(viewSpan(100, { from: -5.2, to: 108 }), { from: 0, to: 99 });
  assert.deepEqual(viewSpan(100, { from: 40.4, to: 60.4 }), { from: 40, to: 60 });
  assert.deepEqual(viewSpan(10, null), { from: 0, to: 9 });
  assert.equal(viewSpan(0, { from: 0, to: 5 }), null);
  assert.equal(viewSpan(10, { from: 20, to: 30 }), null);
});

test("the change in view runs from the close before the first bar to the last close", () => {
  const bars = [bar(0, 100, 90), bar(D, 110), bar(2 * D, 121)];
  assert.equal(atOrBefore(bars, 1.5 * D), 1);
  assert.equal(atOrBefore(bars, -1), -1);
  const r = rangeChange(bars, D, 2 * D);
  assert.ok(Math.abs(r.pct - 21) < 1e-9);
  assert.equal(r.first, D);
  assert.equal(r.last, 2 * D);
  // from the very first bar: its open is the base
  assert.ok(Math.abs(rangeChange(bars, 0, 2 * D).pct - (121 / 90 - 1) * 100) < 1e-9);
  assert.equal(rangeChange(bars, 3 * D, 4 * D), null);
});

test("the day's change uses the previous day's last close, in the exchange's day", () => {
  const H = 3600;
  const intraday = [bar(D + 20 * H, 50), bar(2 * D + 14 * H, 100), bar(2 * D + 15 * H, 102)];
  assert.ok(Math.abs(dayChange(intraday, false).pct - 104) < 1e-9);
  // a New York day shifted back 5 hours: 01:00 UTC still belongs to the day before
  const ny = [bar(D + 15 * H, 100), bar(2 * D + 1 * H, 101), bar(2 * D + 15 * H, 99)];
  const r = dayChange(ny, false, (t) => Math.floor((t - 5 * H) / D));
  assert.ok(Math.abs(r.pct - (99 / 101 - 1) * 100) < 1e-9);
  assert.ok(Math.abs(dayChange([bar(0, 100), bar(D, 95)], true).pct + 5) < 1e-9);
  assert.equal(dayChange([bar(0, 100)], true), null);
  assert.ok(Math.abs(dayChangeFromDaily(110, [bar(0, 90), bar(D, 100), bar(2 * D, 108)]).pct - 10) < 1e-9);
  assert.equal(dayChangeFromDaily(110, [bar(0, 90)]), null);
});

test("a bar's facts: its move, its size against the usual move, and the benchmark's move", () => {
  let close = 100;
  const bars = [bar(0, close)], bench = [bar(0, 1000)];
  for (let i = 1; i <= 30; i++) {
    bars.push(bar(i * D, (close *= i % 2 ? 1.01 : 0.99)));
    bench.push(bar(i * D, 1000));
  }
  bars.push({ ...bar(31 * D, close * 1.05), volume: 300 });
  bench.push(bar(31 * D, 1004));
  const f = barFacts(bars, 31, bench, D);
  assert.ok(Math.abs(f.pct - 5) < 1e-9 && Math.abs(f.x - 5) < 1e-9 && Math.abs(f.vol - 3) < 1e-9);
  assert.ok(Math.abs(f.market - 0.4) < 1e-9);
  assert.equal(barFacts(bars, 31, null, D).market, null);
  assert.equal(barFacts(bars, 0), null);
});

test("percents, layout and wrapping", () => {
  assert.equal(pctText(6.2), "+6.20%");
  assert.equal(pctText(-1.049), "−1.05%");
  assert.equal(pctText(0.001), "0.00%");
  for (const { w, h } of Object.values(SIZES)) {
    const one = cardLayout(w, h), more = cardLayout(w, h, { headLines: 2, footLines: 2 }), none = cardLayout(w, h, { footLines: 0 });
    assert.equal(one.foot.y + one.foot.h, h - one.pad);
    assert.ok(more.chart.h < one.chart.h && none.chart.h > one.chart.h && none.foot === null);
  }
  const width = (t) => t.length;
  assert.deepEqual(wrapParts(["aaa", "bbb", "", "ccc"], 20, width, " · "), ["aaa · bbb · ccc"]);
  assert.deepEqual(wrapParts(["aaa", "bbb", "ccc"], [9, 3], width, " · "), ["aaa · bbb", "ccc"]);
  assert.deepEqual(wrapParts(["aaa", "bbb", "ccc", "ddd"], 3, width, " · ", 2), ["aaa", "bbb · ccc · ddd"]);
});
