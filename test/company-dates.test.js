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
    }],
    error: null,
  },
};

test("Yahoo's calendar events become dates, estimates and the ex-dividend date", () => {
  assert.deepEqual(parseEvents(YAHOO), {
    status: "ok",
    earnings: { from: "2027-01-15", to: "2027-01-15", estimate: true, eps: 17.99853, epsLow: 17.2, epsHigh: 19.1, revenue: 3325712666670 },
    exDividend: "2026-08-07",
    dividendDate: null,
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
