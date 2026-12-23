// Big moves (public/js/big-moves.js): bars that moved far more than usual for their symbol.
import { test } from "node:test";
import assert from "node:assert/strict";
import { bigMoves, LOOKBACK, MIN_BARS, PRICE_X, VOL_X, VOL_PRICE_X } from "../public/js/big-moves.js";

// Bars from a list of moves in percent, starting at 100, one a day, with an optional volume each.
const barsOf = (moves, volumes = []) => {
  let close = 100;
  const bars = [{ time: 0, close, volume: volumes[0] ?? 1000 }];
  moves.forEach((m, i) => {
    close *= 1 + m / 100;
    bars.push({ time: (i + 1) * 86400, close, volume: volumes[i + 1] ?? 1000 });
  });
  return bars;
};
const quiet = (k) => Array.from({ length: k }, (_, i) => (i % 2 ? -1 : 1)); // ±1% every bar

test("a move far bigger than the usual one is marked, with its size and direction", () => {
  const bars = barsOf([...quiet(40), PRICE_X + 1, ...quiet(5), -(PRICE_X + 0.5)]);
  const got = bigMoves(bars);
  assert.deepEqual([...got.keys()], [41 * 86400, 47 * 86400]);
  const up = got.get(41 * 86400);
  assert.ok(Math.abs(up.pct - (PRICE_X + 1)) < 1e-9 && Math.abs(up.x - (PRICE_X + 1)) < 1e-9 && up.vol === 1);
  assert.ok(got.get(47 * 86400).pct < 0);
});

test("ordinary moves, and too short a history, are never marked", () => {
  assert.equal(bigMoves(barsOf(quiet(200))).size, 0);
  // the same big move with fewer than MIN_BARS bars before it
  assert.equal(bigMoves(barsOf([...quiet(MIN_BARS - 2), PRICE_X + 1])).size, 0);
  assert.equal(bigMoves([]).size, 0);
  assert.equal(bigMoves(null).size, 0);
  // just under the line: 0.99 of the threshold times the usual 1%
  assert.equal(bigMoves(barsOf([...quiet(40), 0.99 * PRICE_X])).size, 0);
});

test("a smaller move counts when the volume is far above average", () => {
  const moves = [...quiet(40), VOL_PRICE_X + 0.5];
  const vols = Array(41).fill(1000).concat((VOL_X + 0.5) * 1000);
  const got = bigMoves(barsOf(moves, vols));
  assert.equal(got.size, 1);
  assert.ok(Math.abs(got.get(41 * 86400).vol - (VOL_X + 0.5)) < 1e-9);
  // the same move on ordinary volume, and heavy volume on an ordinary move, are not marked
  assert.equal(bigMoves(barsOf(moves)).size, 0);
  assert.equal(bigMoves(barsOf([...quiet(40), 1], vols)).size, 0);
  // no volume at all (an index): only the price counts
  assert.equal(bigMoves(barsOf(moves, Array(42).fill(0))).size, 0);
});

test("the usual move only looks back LOOKBACK bars, so a calm spell after a wild one is judged on its own", () => {
  const wild = Array.from({ length: 80 }, (_, i) => (i % 2 ? -5 : 5));
  const calm = Array.from({ length: LOOKBACK }, (_, i) => (i % 2 ? -0.5 : 0.5));
  const got = bigMoves(barsOf([...wild, ...calm, 3]));
  assert.deepEqual([...got.keys()], [(80 + LOOKBACK + 1) * 86400]);
});
