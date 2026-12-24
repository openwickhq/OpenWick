import { test } from "node:test";
import assert from "node:assert/strict";
import { shiftDay, readDays, addDay, clearMode, lastDays, KEEP_DAYS } from "../public/lib/practice-progress.js";

test("days shift across months and years", () => {
  assert.equal(shiftDay("2026-12-31", 1), "2027-01-01");
  assert.equal(shiftDay("2026-03-01", -1), "2026-02-28");
});

test("the record adds up per day and mode, drops old days and clears one mode", () => {
  let r = addDay(null, "2026-12-24", "guess", true);
  r = addDay(r, "2026-12-25", "guess", false);
  r = addDay(r, "2026-12-25", "guess", true);
  r = addDay(r, "2026-12-25", "trade", true);
  assert.deepEqual(r["2026-12-25"], { guess: [1, 2], trade: [1, 1] });
  assert.deepEqual(addDay(r, "2026-12-25", "nope", true), r);
  const later = addDay(r, shiftDay("2026-12-24", KEEP_DAYS + 1), "guess", true);
  assert.equal(later["2026-12-24"], undefined);
  const g = clearMode(r, "guess");
  assert.equal(g["2026-12-24"], undefined);
  assert.deepEqual(g["2026-12-25"], { trade: [1, 1] });
  assert.deepEqual(readDays({ "x": { guess: [1, 1] }, "2026-12-01": { guess: [5, 2], trade: [1, 0] } }), { "2026-12-01": { guess: [2, 2] } });
});

test("the last days come oldest first with gaps left empty", () => {
  let r = addDay(null, "2026-12-20", "daily", true);
  r = addDay(r, "2026-12-25", "daily", false);
  const { list, average, played } = lastDays(r, "2026-12-25", "daily", 7);
  assert.equal(list.length, 7);
  assert.equal(list[0].day, "2026-12-19");
  assert.equal(list[1].rate, 100);
  assert.equal(list[2].rate, null);
  assert.equal(list[6].rate, 0);
  assert.equal(average, 50);
  assert.equal(played, 2);
});
