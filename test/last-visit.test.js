// "Since you were last here": the visit record (public/js/last-visit.js) and the moves since then
// (movesSince in public/js/big-moves.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { touchVisit, visitFrom, GAP, MAX_BACK } from "../public/js/last-visit.js";
import { movesSince, NOTABLE_X } from "../public/js/big-moves.js";

const memory = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

test("a visit starts after more than two hours away", () => {
  const st = memory(), T = 1_800_000_000;
  assert.deepEqual(touchVisit(T, st), { from: null, seen: T }, "first visit: nothing to look back to");
  assert.deepEqual(touchVisit(T + 600, st), { from: null, seen: T + 600 });
  const next = touchVisit(T + 600 + GAP + 1, st);
  assert.deepEqual(next, { from: T + 600, seen: T + 601 + GAP }, "a new visit looks back to the last page open");
  assert.equal(touchVisit(T + 700 + GAP, st).from, T + 600, "reloading keeps the same look back");
  st.setItem("ow.visit", "{broken");
  assert.equal(touchVisit(T, st).from, null);
  st.setItem("ow.visit", JSON.stringify({ from: null, seen: T + 99999 }));
  assert.equal(touchVisit(T, st).from, null, "a time in the future (clock changed) starts over");
});

test("the look back stops at two weeks", () => {
  const now = 1_800_000_000;
  assert.equal(visitFrom({ from: now - 3 * 86400 }, now), now - 3 * 86400);
  assert.equal(visitFrom({ from: now - 40 * 86400 }, now), now - MAX_BACK);
  assert.equal(visitFrom({ from: null }, now), null);
  assert.equal(visitFrom(null, now), null);
});

// Daily bars from moves in percent, starting at 100.
const barsOf = (moves) => {
  let close = 100;
  const bars = [{ time: 0, close }];
  moves.forEach((m, i) => { close *= 1 + m / 100; bars.push({ time: (i + 1) * 86400, close }); });
  return bars;
};
const calm = (n) => Array.from({ length: n }, (_, i) => (i % 2 ? 1 : -1));

test("moves since: each symbol's biggest unusual bar after the last visit", () => {
  const a = barsOf([...calm(40), 5, 1, -3]); // bars 41 (+5%, 5x), 42, 43 (-3%, 3x)
  const b = barsOf([...calm(40), 1, -1, 2]); // 2x at most: not unusual
  const c = barsOf([...calm(40), -1, 8, 1]); // bar 42: +8%
  const since = 41 * 86400 + 3600; // during bar 41: it still counts, it hadn't ended
  const out = movesSince({ A: a, B: b, C: c }, since);
  assert.deepEqual(out.map((m) => [m.symbol, m.time / 86400, Math.round(m.pct)]), [["C", 42, 8], ["A", 41, 5]]);
  assert.ok(out.every((m) => m.x >= NOTABLE_X));
  assert.deepEqual(movesSince({ A: a }, 42 * 86400).map((m) => m.time / 86400), [43], "bar 41 had ended by then");
  assert.deepEqual(movesSince({ A: a }, 44 * 86400), []);
  assert.deepEqual(movesSince({ A: [], B: null }, 0), []);
});
