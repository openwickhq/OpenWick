import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "ow-earnings-alerts-"));
process.env.OW_DATA_DIR = dir;
const alerts = await import("../lib/alerts.js");
const store = await import("../lib/store.js");
after(() => rmSync(dir, { recursive: true, force: true }));

const noon = (ymd) => new Date(`${ymd}T12:00:00`).getTime(); // the reader's own noon
const report = (from, estimate = false) => ({ status: "ok", earnings: { from, to: from, estimate } });
const load = () => { throw new Error("no candles needed"); };
const events = (a) => alerts.history().filter((e) => e.alertId === a.id);

test("an earnings reminder fires once per report, when it is close enough", async () => {
  let answer = { "US:AAPL": report("2027-01-28", true) };
  const dates = async (syms) => Object.fromEntries(syms.map((s) => [s, answer[s] || { status: "none" }]));
  const a = alerts.add({ kind: "earnings", symbol: "US:AAPL", daysBefore: 3 });
  try {
    await alerts.evaluate({ load, dates, now: () => noon("2027-01-24") }); // 4 days off
    assert.equal(events(a).length, 0);
    await alerts.evaluate({ load, dates, now: () => noon("2027-01-25") + 31 * 60e3 }); // 3 days off
    assert.equal(events(a).length, 1);
    assert.equal(events(a)[0].text, "Alert: AAPL reports earnings in 3 days, on 2027-01-28 (expected)");
    assert.equal(events(a)[0].kind, "earnings");
    await alerts.evaluate({ load, dates, now: () => noon("2027-01-27") + 62 * 60e3 }); // same report: quiet
    assert.equal(events(a).length, 1);
    assert.equal(a.active, true); // it stays on for the next quarter
    answer = { "US:AAPL": report("2027-04-29") };
    await alerts.evaluate({ load, dates, now: () => noon("2027-04-28") + 93 * 60e3 });
    assert.equal(events(a).length, 2);
    assert.match(events(a)[0].text, /reports earnings tomorrow, on 2027-04-29$/);
  } finally {
    alerts.remove(a.id);
  }
});

test("a watchlist earnings reminder covers each stock on the list", async () => {
  store.write("state", { watchlists: { Main: ["###Banks", "NSE:HDFCBANK", "US:MSFT", "BINANCE:BTCUSDT"] } });
  const dates = async (syms) => Object.fromEntries(syms.map((s) => [s, s === "BINANCE:BTCUSDT" ? { status: "none" } : report("2027-01-16")]));
  const a = alerts.add({ kind: "earnings", watchlist: "Main", daysBefore: 0, message: "check the results" });
  try {
    await alerts.evaluate({ load, dates, now: () => noon("2027-01-15") });
    assert.equal(events(a).length, 0);
    await alerts.evaluate({ load, dates, now: () => noon("2027-01-16") + 31 * 60e3 });
    assert.deepEqual(events(a).map((e) => e.symbol).sort(), ["NSE:HDFCBANK", "US:MSFT"]);
    assert.match(events(a)[0].text, /reports earnings today, on 2027-01-16\. check the results$/);
  } finally {
    alerts.remove(a.id);
  }
});

test("earnings reminders are checked for their settings", () => {
  assert.throws(() => alerts.add({ kind: "earnings", symbol: "US:AAPL", daysBefore: 45 }), /daysBefore/);
  assert.throws(() => alerts.add({ kind: "earnings", symbol: "US:AAPL", daysBefore: 2.5 }), /daysBefore/);
  assert.throws(() => alerts.add({ kind: "news", symbol: "US:AAPL", left: "close", op: ">", right: 1 }), /kind/);
  assert.throws(() => alerts.add({ kind: "earnings" }), /symbol or a watchlist/);
});
