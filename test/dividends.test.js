// Dividend income on the portfolio page: the maths (public/lib/dividends.js) and the server's reading
// and caching of Yahoo's dividend and split events (lib/dividends.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { currencyUnit, splitFactor, perTodayShare, unitFix, exMonths, holdingDividends, monthlyEstimate, dividendTotals } from "../public/lib/dividends.js";

process.env.OW_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ow-div-"));
const server = await import("../lib/dividends.js");

const close = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const t = (s) => Date.parse(`${s}T00:00:00Z`) / 1000;
const NOW = t("2026-12-24");

test("price units: London pence are a hundredth of a pound", () => {
  assert.deepEqual(currencyUnit("GBp"), { cur: "GBP", k: 0.01 });
  assert.deepEqual(currencyUnit("GBX"), { cur: "GBP", k: 0.01 });
  assert.deepEqual(currencyUnit("GBP"), { cur: "GBP", k: 1 });
  assert.deepEqual(currencyUnit("JPY"), { cur: "JPY", k: 1 });
  assert.deepEqual(currencyUnit("ZAc"), { cur: "ZAR", k: 0.01 });
  assert.deepEqual(currencyUnit(""), { cur: null, k: 1 });
});

test("split ratios", () => {
  assert.equal(splitFactor("10:1"), 10);
  assert.equal(splitFactor("2/1"), 2);
  assert.ok(close(splitFactor("8:9"), 8 / 9));
  assert.equal(splitFactor("x"), null);
  assert.equal(splitFactor("0:1"), null);
});

test("payments already per today's share stay as they are across a split", () => {
  // NVDA's 10-for-1 split in June 2024, as Yahoo gives it: 0.04 before reads 0.004.
  const d = perTodayShare([{ time: t("2024-03-05"), amount: 0.004 }, { time: t("2024-06-11"), amount: 0.01 }], [{ time: t("2024-06-10"), ratio: "10:1" }]);
  assert.deepEqual(d.map((x) => x.amount), [0.004, 0.01]);
  assert.ok(!d.some((x) => x.adjusted));
});

test("payments as paid before a split are put per today's share", () => {
  // A 2-for-1 bonus issue: 10 a share before, 5.5 after. Before reads 5 per today's share.
  const d = perTodayShare([{ time: t("2026-02-01"), amount: 10 }, { time: t("2026-08-01"), amount: 5.5 }], [{ time: t("2026-05-01"), ratio: "2:1" }]);
  assert.deepEqual(d.map((x) => x.amount), [5, 5.5]);
  assert.equal(d[0].adjusted, true);
  // Two splits: the first payment takes both.
  const e = perTodayShare(
    [{ time: t("2025-01-01"), amount: 12 }, { time: t("2025-07-01"), amount: 4 }, { time: t("2026-07-01"), amount: 1 }],
    [{ time: t("2025-03-01"), ratio: "3:1" }, { time: t("2026-03-01"), ratio: "4:1" }],
  );
  assert.deepEqual(e.map((x) => x.amount), [1, 1, 1]);
  // A small consolidation can't be told from a dividend change: left alone.
  const f = perTodayShare([{ time: t("2025-11-06"), amount: 44.19 }, { time: t("2026-02-26"), amount: 40.52 }], [{ time: t("2025-12-09"), ratio: "8:9" }]);
  assert.deepEqual(f.map((x) => x.amount), [44.19, 40.52]);
  // No payment after the split: nothing to compare with.
  const g = perTodayShare([{ time: t("2026-01-01"), amount: 10 }], [{ time: t("2026-05-01"), ratio: "2:1" }]);
  assert.equal(g[0].amount, 10);
});

test("pence and pounds mixed up are noticed", () => {
  assert.equal(unitFix(1.15, 3821, 0.01), 100); // 1.15 pounds a year on a 3,821p share
  assert.equal(unitFix(115, 3821, 0.01), 1);
  assert.equal(unitFix(4000, 3821, 0.01), 0.01);
  assert.equal(unitFix(1.15, 38.21, 1), 1); // only for prices in pence
  assert.equal(unitFix(0, 3821, 0.01), 1);
});

test("ex-date months, and whether they are usual", () => {
  const divs = [t("2025-03-28"), t("2025-09-29"), t("2026-03-30"), t("2026-09-29")].map((time) => ({ time, amount: 50 }));
  assert.deepEqual(exMonths(divs, NOW), { months: [2, 8], usual: true });
  // A first payment: only last year's month, not "usually".
  assert.deepEqual(exMonths([{ time: t("2026-05-06"), amount: 1 }], NOW), { months: [4], usual: false });
  // A month that moved by one counts as the same.
  assert.equal(exMonths([{ time: t("2025-02-27"), amount: 1 }, { time: t("2026-03-02"), amount: 1 }], NOW).usual, true);
});

const toyota = { status: "ok", currency: "JPY", price: 3595, dividends: [["2025-03-28", 50], ["2025-09-29", 45], ["2026-03-30", 50], ["2026-09-29", 50]].map(([d, amount]) => ({ time: t(d), amount })), splits: [] };
const shell = { status: "ok", currency: "GBp", price: 3821.5, dividends: [["2025-11-13", 26.85], ["2026-02-19", 27.87], ["2026-05-21", 29.18], ["2026-08-13", 28.92], ["2026-11-12", 30.07]].map(([d, amount]) => ({ time: t(d), amount })), splits: [] };

test("a holding's last 12 months with today's quantity, and its yields", () => {
  const r = holdingDividends({ qty: 300, avg: 2850, price: 3600 }, toyota, NOW);
  assert.equal(r.status, "pays");
  assert.equal(r.cur, "JPY");
  assert.equal(r.perShare, 100);
  assert.equal(r.income, 30000);
  assert.ok(close(r.yieldOnCost, (100 / 2850) * 100));
  assert.ok(close(r.currentYield, (100 / 3600) * 100));
  assert.deepEqual(r.payments.map((p) => p.month), [2, 8]);
  assert.deepEqual(r.months, [2, 8]);
  assert.equal(r.usual, true);
});

test("London: pence per share, income in pounds, yields unit-free", () => {
  // 13 Nov 2025 is more than 12 months before 24 Dec 2026: four payments count.
  const r = holdingDividends({ qty: 300, avg: 2780 }, shell, NOW);
  assert.equal(r.cur, "GBP");
  assert.equal(r.payments.length, 4);
  assert.ok(close(r.perShare, 27.87 + 29.18 + 28.92 + 30.07));
  assert.ok(close(r.income, r.perShare * 300 * 0.01));
  assert.ok(close(r.currentYield, (r.perShare / 3821.5) * 100)); // the server's price when the page has none
  assert.ok(close(r.yieldOnCost, (r.perShare / 2780) * 100));
  assert.equal(r.unitsFixed, false);
  // The same payments given in pounds are read as pence.
  const pounds = { ...shell, dividends: shell.dividends.map((d) => ({ ...d, amount: d.amount / 100 })) };
  const p = holdingDividends({ qty: 300, avg: 2780 }, pounds, NOW);
  assert.equal(p.unitsFixed, true);
  assert.ok(close(p.income, r.income, 1e-6));
});

test("shares that paid nothing lately, coins and failures are told apart", () => {
  const old = { status: "ok", currency: "USD", price: 50, dividends: [{ time: t("2025-06-01"), amount: 1 }], splits: [] };
  assert.equal(holdingDividends({ qty: 1 }, old, NOW).status, "none");
  assert.equal(holdingDividends({ qty: 1 }, old, NOW).lastPaid, t("2025-06-01"));
  assert.equal(holdingDividends({ qty: 1 }, { status: "ok", currency: "USD", dividends: [], splits: [] }, NOW).status, "none");
  assert.deepEqual(holdingDividends({ qty: 1 }, { status: "none", reason: "crypto" }, NOW), { status: "nothing", reason: "crypto" });
  assert.equal(holdingDividends({ qty: 1 }, { status: "error" }, NOW).status, "unknown");
  assert.equal(holdingDividends({ qty: 1 }, undefined, NOW).status, "loading");
  // No average price: no yield on cost, but the rest.
  assert.equal(holdingDividends({ qty: 10, avg: 0 }, toyota, NOW).yieldOnCost, null);
});

test("the 12 months ahead repeat each payment in its month, in the home currency", () => {
  const items = [
    { symbol: "YAHOO:7203.T", div: holdingDividends({ qty: 300, avg: 2850 }, toyota, NOW) },
    { symbol: "YAHOO:SHEL.L", div: holdingDividends({ qty: 300, avg: 2780 }, shell, NOW) },
    { symbol: "BINANCE:BTCUSDT", div: holdingDividends({ qty: 1 }, { status: "none", reason: "crypto" }, NOW) },
  ];
  const fx = { JPY: 0.0064, GBP: 1.27 }; // in dollars
  const m = monthlyEstimate(items, fx, 11); // December
  assert.equal(m.length, 12);
  assert.deepEqual(m.map((x) => x.month), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  assert.ok(close(m[2].total, 300 * 50 * 0.0064)); // March: Toyota
  assert.ok(close(m[1].total, 300 * 27.87 * 0.01 * 1.27)); // February: Shell
  assert.equal(m[0].total, 0);
  const all = m.reduce((a, x) => a + x.total, 0);
  assert.ok(close(all, items[0].div.income * 0.0064 + items[1].div.income * 1.27, 1e-6));
  assert.equal(m.missing, 0);
  // Starting in June: July first, June last.
  const j = monthlyEstimate(items, fx, 5);
  assert.equal(j[0].month, 6);
  assert.equal(j[11].month, 5);
  // A rate not loaded yet: left out and counted.
  assert.equal(monthlyEstimate(items, { JPY: 0.0064 }, 11).missing, 4);
});

test("portfolio totals per currency and in the home currency", () => {
  const items = [
    { div: holdingDividends({ qty: 300, avg: 2850 }, toyota, NOW), cost: 300 * 2850 * 0.0064, value: 300 * 3595 * 0.0064 },
    { div: holdingDividends({ qty: 300, avg: 2780 }, shell, NOW), cost: 300 * 27.8 * 1.27, value: 300 * 38.215 * 1.27 },
    { div: holdingDividends({ qty: 1 }, { status: "none", reason: "crypto" }, NOW), cost: 40000, value: 47000 },
    { div: holdingDividends({ qty: 1 }, { status: "error" }, NOW), cost: 999999, value: 999999 },
  ];
  const s = dividendTotals(items, { JPY: 0.0064, GBP: 1.27 });
  assert.equal(s.byCur.JPY, 30000);
  assert.ok(close(s.byCur.GBP, items[1].div.income));
  assert.ok(close(s.income, 30000 * 0.0064 + items[1].div.income * 1.27, 1e-6));
  assert.deepEqual(s.count, { pays: 2, none: 0, nothing: 1, unknown: 1, loading: 0 });
  const cost = items[0].cost + items[1].cost + 40000;
  assert.ok(close(s.yieldOnCost, (s.income / cost) * 100));
  assert.ok(close(s.currentYield, (s.income / (items[0].value + items[1].value + 47000)) * 100));
  assert.equal(dividendTotals([], {}).yieldOnCost, null);
});

test("server: the app's symbols to Yahoo tickers, and those that pay nothing", () => {
  assert.deepEqual(server.yahooTicker("US:AAPL"), { ticker: "AAPL" });
  assert.deepEqual(server.yahooTicker("US:BRK-B"), { ticker: "BRK-B" });
  assert.deepEqual(server.yahooTicker("YAHOO:SHEL.L"), { ticker: "SHEL.L" });
  assert.deepEqual(server.yahooTicker("YAHOO:RELIANCE.NS"), { ticker: "RELIANCE.NS" });
  assert.deepEqual(server.yahooTicker("NSE:TCS"), { ticker: "TCS.NS" });
  assert.deepEqual(server.yahooTicker("YAHOO:^GSPC"), { ticker: null, reason: "index" });
  assert.deepEqual(server.yahooTicker("BINANCE:BTCUSDT"), { ticker: null, reason: "crypto" });
  assert.deepEqual(server.yahooTicker("YAHOO:BTC-USD"), { ticker: null, reason: "crypto" });
  assert.deepEqual(server.yahooTicker("FX:EURUSD"), { ticker: null, reason: "other" });
});

const chart = (meta, events) => ({ chart: { result: [{ meta, events }] } });

test("server: Yahoo's chart events, dated by the exchange's day", () => {
  const r = server.parseChart(chart(
    { currency: "INR", regularMarketPrice: 1235, instrumentType: "EQUITY", gmtoffset: 19800 },
    { dividends: { a: { date: t("2025-08-14") + 3.75 * 3600, amount: 5.5 } }, splits: { b: { date: t("2024-10-28") - 3600, numerator: 2, denominator: 1, splitRatio: "2:1" } } },
  ));
  assert.equal(r.status, "ok");
  assert.equal(r.currency, "INR");
  assert.equal(r.price, 1235);
  assert.deepEqual(r.dividends, [{ time: t("2025-08-14"), amount: 5.5 }]);
  assert.deepEqual(r.splits, [{ time: t("2024-10-28"), ratio: "2:1" }]);
  // Tokyo: 00:00 UTC is 09:00 there, the same day.
  assert.equal(server.parseChart(chart({ gmtoffset: 32400, instrumentType: "EQUITY" }, { dividends: { a: { date: t("2026-03-30") - 9 * 3600, amount: 50 } } })).dividends[0].time, t("2026-03-30"));
  assert.deepEqual(server.parseChart(chart({ instrumentType: "INDEX" }, {})), { status: "none", reason: "index" });
  assert.deepEqual(server.parseChart(chart({ instrumentType: "EQUITY", currency: "USD" }, undefined)).dividends, []);
  assert.equal(server.parseChart({ chart: { error: { description: "Not found" } } }).status, "error");
});

test("server: answers are kept for a day, and yesterday's copy stands in when Yahoo fails", async () => {
  server._reset();
  let calls = 0;
  const ok = async () => (calls++, { status: "ok", currency: "USD", price: 10, dividends: [], splits: [] });
  const now = Date.parse("2026-12-24T10:00:00Z");
  const a = await server.forSymbols(["US:KO", "BINANCE:BTCUSDT", "US:KO"], { fetcher: ok, now });
  assert.equal(calls, 1);
  assert.equal(a["US:KO"].status, "ok");
  assert.deepEqual(a["BINANCE:BTCUSDT"], { status: "none", reason: "crypto" });
  await server.forSymbols(["US:KO"], { fetcher: ok, now: now + 3600e3 });
  assert.equal(calls, 1);
  // Kept on disk too: a fresh start reads it back.
  server._reset();
  await server.forSymbols(["US:KO"], { fetcher: ok, now: now + 7200e3 });
  assert.equal(calls, 1);
  const fail = async () => { throw new Error("timed out"); };
  const b = await server.forSymbols(["US:KO", "US:XYZ"], { fetcher: fail, now: now + 2 * 86400e3 });
  assert.equal(b["US:KO"].status, "ok");
  assert.equal(b["US:KO"].stale, true);
  assert.deepEqual(b["US:XYZ"], { status: "error", error: "timed out" });
});
