// Next earnings and ex-dividend dates (lib/company-dates.js, public/js/company-dates.js).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ow-dates-"));
process.env.OW_DATA_DIR = dir;
const { parseEvents, forSymbols, _reset } = await import("../lib/company-dates.js");
const { nextEarnings, exDividend, daysBetween, todayYmd } = await import("../public/js/company-dates.js");
after(() => fs.rmSync(dir, { recursive: true, force: true }));

// Yahoo's answer for Reliance on 25 Dec 2026, cut down.
const YAHOO = {
  quoteSummary: {
    result: [{
      calendarEvents: {
        earnings: {
          earningsDate: [{ raw: 1800007200, fmt: "2027-01-15" }],
          isEarningsDateEstimate: true,
          earningsAverage: { raw: 17.99853, fmt: "18.00" },
          earningsLow: { raw: 17.2 },
          earningsHigh: { raw: 19.1 },
          revenueAverage: { raw: 3325712666670 },
        },
        exDividendDate: { raw: 1786060800, fmt: "2026-08-07" },
      },
      earnings: {
        earningsChart: {
          quarterly: [
            { date: "3Q2026", actual: { raw: 18.88 }, estimate: { raw: 17.30714 }, reportedDate: { raw: 1793318400, fmt: "2026-10-30" } },
            { date: "2Q2026", actual: { raw: 15.48 }, estimate: { raw: 14.97444 }, reportedDate: { raw: 1784246400, fmt: "2026-07-17" } },
            { date: "1Q2026", actual: { raw: 12.54 }, estimate: { raw: 15.39111 } },
          ],
        },
      },
    }],
    error: null,
  },
};

test("Yahoo's calendar becomes dates, estimates, past reports (oldest first, undated ones left out) and the ex-dividend date", () => {
  assert.deepEqual(parseEvents(YAHOO), {
    status: "ok",
    earnings: { from: "2027-01-15", to: "2027-01-15", estimate: true, eps: 17.99853, epsLow: 17.2, epsHigh: 19.1, revenue: 3325712666670 },
    exDividend: "2026-08-07",
    dividendDate: null,
    reports: [
      { date: "2026-07-17", quarter: "2Q2026", eps: 15.48, estimate: 14.97444 },
      { date: "2026-10-30", quarter: "3Q2026", eps: 18.88, estimate: 17.30714 },
    ],
  });
  // A window of two days, out of order, and no dividend.
  const w = parseEvents({ quoteSummary: { result: [{ calendarEvents: { earnings: { earningsDate: [{ raw: 1801735200 }, { raw: 1801130400, fmt: "2027-01-28" }] } } }] } });
  assert.deepEqual([w.earnings.from, w.earnings.to, w.earnings.estimate, w.exDividend], ["2027-01-28", "2027-02-04", false, null]);
  assert.equal(parseEvents({ quoteSummary: { result: [{ calendarEvents: {} }] } }).earnings, null);
  assert.deepEqual(parseEvents({ quoteSummary: { result: null, error: { description: "Quote not found" } } }), { status: "error", error: "Quote not found" });
});

test("a date that has passed is unknown; the ex-dividend date says whether it's still to come", () => {
  const d = parseEvents(YAHOO);
  assert.equal(nextEarnings(d, "2026-12-25").days, 21);
  assert.equal(nextEarnings(d, "2027-01-15").days, 0);
  assert.equal(nextEarnings(d, "2027-01-16"), null, "the report has passed and Yahoo hasn't the next one yet");
  assert.deepEqual(exDividend(d, "2026-12-25"), { date: "2026-08-07", upcoming: false, days: -140 });
  assert.equal(exDividend(d, "2026-08-01").upcoming, true);
  assert.equal(nextEarnings({ status: "error" }), null);
  assert.equal(exDividend({ status: "none" }), null);
  // Inside a window: still to come until its last day.
  assert.equal(nextEarnings({ status: "ok", earnings: { from: "2027-01-28", to: "2027-02-04" } }, "2027-02-01").days, 0);
  assert.equal(daysBetween("2026-12-31", "2027-01-01"), 1);
  assert.equal(todayYmd(new Date(2026, 0, 5)), "2026-01-05");
});

test("each market's stocks are asked for once and kept; coins, indices and forex aren't asked", async () => {
  _reset();
  const asked = [];
  const fetcher = async (t) => {
    asked.push(t);
    return parseEvents(YAHOO);
  };
  const now = Date.parse("2026-12-25T10:00:00Z");
  const syms = ["US:AAPL", "YAHOO:SHEL.L", "YAHOO:7203.T", "YAHOO:SAP.DE", "YAHOO:0700.HK", "NSE:RELIANCE", "BINANCE:BTCUSDT", "YAHOO:^NSEI", "YAHOO:EURUSD=X"];
  const out = await forSymbols(syms, { fetcher, now, offline: false });
  assert.deepEqual(asked.sort(), ["0700.HK", "7203.T", "AAPL", "RELIANCE.NS", "SAP.DE", "SHEL.L"]);
  assert.equal(out["NSE:RELIANCE"].earnings.from, "2027-01-15");
  assert.deepEqual([out["BINANCE:BTCUSDT"].status, out["YAHOO:^NSEI"].reason, out["YAHOO:EURUSD=X"].status], ["none", "index", "none"]);
  // Kept for 12 hours, on disk too.
  await forSymbols(["US:AAPL"], { fetcher, now: now + 11 * 3600e3, offline: false });
  assert.equal(asked.length, 6);
  assert.ok(fs.existsSync(path.join(dir, "company-dates-cache.json")));
  // Yahoo refusing: the older copy, marked stale; with none, an error the page leaves out.
  const refuse = async () => {
    throw new Error("Yahoo gave no crumb (HTTP 401)");
  };
  const later = await forSymbols(["US:AAPL", "US:MSFT"], { fetcher: refuse, now: now + 13 * 3600e3, offline: false });
  assert.equal(later["US:AAPL"].stale, true);
  assert.equal(later["US:AAPL"].earnings.from, "2027-01-15");
  assert.deepEqual(later["US:MSFT"], { status: "error", error: "Yahoo gave no crumb (HTTP 401)" });
  // Offline: nothing is fetched.
  const off = await forSymbols(["US:NVDA"], { fetcher, now, offline: true });
  assert.equal(off["US:NVDA"].status, "error");
  assert.equal(asked.length, 6);
});

test("earnings marks sit under the report's bar, coloured by the result, and the next one after the last bar", async () => {
  const { barsAhead, earningsMarkers, nextMark, reportsIn, dayTime } = await import("../public/js/earnings-mark.js");
  // Thursday 24 Dec 2026 is the last daily bar.
  const last = dayTime("2026-12-24");
  assert.equal(barsAhead(last, "2026-12-25", "1D"), 1, "Friday");
  assert.equal(barsAhead(last, "2026-12-28", "1D"), 2, "the weekend is skipped");
  assert.equal(barsAhead(last, "2027-01-15", "1D"), 16);
  assert.equal(barsAhead(last, "2027-01-15", "2D"), 8);
  assert.equal(barsAhead(last, "2026-12-24", "1D"), 0);
  assert.equal(barsAhead(dayTime("2026-12-21"), "2027-01-15", "1W"), 3, "weekly bars start on Monday");
  assert.equal(barsAhead(dayTime("2026-12-01"), "2027-02-04", "1M"), 2);
  assert.equal(barsAhead(last, "2027-01-15", "4h"), null);
  assert.equal(barsAhead(last, "2029-01-15", "1D"), null, "too far out");

  const bars = ["2026-07-16", "2026-07-17", "2026-07-20", "2026-10-29", "2026-10-30", "2026-12-24"].map((d) => ({ time: dayTime(d) }));
  const dates = { status: "ok", earnings: { from: "2027-01-15", to: "2027-01-15", estimate: true }, reports: [
    { date: "2026-04-24", eps: 12.54, estimate: 15.39 }, // before the bars
    { date: "2026-07-17", eps: 15.48, estimate: 16 },
    { date: "2026-10-30", eps: 18.88, estimate: 17.31 },
  ] };
  const C = { up: "green", down: "red", flat: "grey" };
  const ms = earningsMarkers(dates, bars, C, "2026-12-25");
  assert.deepEqual(ms.map((m) => [m.time, m.color, m.text]), [[dayTime("2026-07-17"), "red", "E"], [dayTime("2026-10-30"), "green", "E"]]);
  assert.deepEqual(nextMark(dates, bars, "1D", "2026-12-25"), { index: 5 + 16, date: "2027-01-15", estimate: true });
  // Report day with its bar already drawn: marked on that bar, not after it.
  const today = earningsMarkers({ ...dates, earnings: { from: "2026-12-24", to: "2026-12-24" } }, bars, C, "2026-12-24");
  assert.deepEqual(today.at(-1), { time: dayTime("2026-12-24"), position: "belowBar", shape: "circle", color: "grey", text: "E", size: 0.6 });
  assert.equal(nextMark({ ...dates, earnings: { from: "2026-12-24", to: "2026-12-24" } }, bars, "1D", "2026-12-24"), null);
  assert.deepEqual(reportsIn(dates, dayTime("2026-10-30"), dayTime("2026-12-24")).map((r) => r.eps), [18.88]);
  assert.deepEqual(earningsMarkers({ status: "error" }, bars, C), []);
});

test("the reports due this week, soonest first, from a set of answers", async () => {
  const { reportsWithin } = await import("../public/js/company-dates.js");
  const on = (from, extra = {}) => ({ status: "ok", earnings: { from, to: from, estimate: false, ...extra } });
  const due = reportsWithin({
    "US:MSFT": on("2027-01-01"), // the 8th day: next week
    "US:NVDA": on("2026-12-31"),
    "US:AAPL": on("2026-12-28", { eps: 2.1 }),
    "NSE:TCS": on("2026-12-25"),
    "YAHOO:SHEL.L": on("2026-12-20"), // passed
    "BINANCE:BTCUSDT": { status: "none" },
  }, 7, "2026-12-25");
  assert.deepEqual(due.map((r) => [r.symbol, r.days]), [["NSE:TCS", 0], ["US:AAPL", 3], ["US:NVDA", 6]]);
  assert.equal(due[1].eps, 2.1);
  assert.deepEqual(reportsWithin({}, 7), []);
});

test("coming up: each holding's next report and ex-dividend date within 90 days, soonest first", async () => {
  const { comingUp } = await import("../public/js/company-dates.js");
  const ans = (from, ex, extra = {}) => ({ status: "ok", earnings: from ? { from, to: from, estimate: true, eps: 2 } : null, exDividend: ex, ...extra });
  const c = comingUp({
    "YAHOO:7203.T": ans("2027-02-04", "2027-03-30"),
    "US:AAPL": ans("2027-01-28", "2026-11-12"), // the ex-dividend date has passed
    "YAHOO:SHEL.L": ans("2027-04-30", "2027-02-04"), // the report is past 90 days
    "NSE:TCS": ans(null, "2027-02-04"),
    "BINANCE:BTCUSDT": { status: "none" },
  }, 90, "2026-12-25");
  assert.deepEqual(c.map((e) => [e.symbol, e.kind, e.date]), [
    ["US:AAPL", "earnings", "2027-01-28"],
    ["YAHOO:7203.T", "earnings", "2027-02-04"],
    ["NSE:TCS", "exdiv", "2027-02-04"],
    ["YAHOO:SHEL.L", "exdiv", "2027-02-04"],
  ]);
  assert.deepEqual([c[0].days, c[0].estimate, c[0].eps], [34, true, 2]);
  // Toyota's ex-dividend date is 95 days off: in a wider window only.
  assert.ok(comingUp({ "YAHOO:7203.T": ans(null, "2027-03-30") }, 100, "2026-12-25").length === 1);
  assert.equal(comingUp({ "YAHOO:7203.T": ans(null, "2027-03-30") }, 90, "2026-12-25").length, 0);
});
