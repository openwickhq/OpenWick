// The morning brief and evening recap (lib/brief.js) on made-up quotes, lists, dates and alerts.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

process.env.OW_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ow-brief-"));
const brief = await import("../lib/brief.js");

// 29 Dec 2026, 08:30 in India (03:00 UTC), before NSE opens at 09:15; and 16:30, after it closes.
const MORNING = Date.parse("2026-12-29T03:00:00Z"), EVENING = Date.parse("2026-12-29T11:00:00Z");
const QUOTES = {
  "YAHOO:^NSEI": { price: 26000, changePct: -0.4, kind: "index", label: "NIFTY 50" },
  "YAHOO:^GSPC": { price: 7400, changePct: 0.8, kind: "index", label: "S&P 500" },
  "BINANCE:BTCUSDT": { price: 90000, changePct: -3.2, kind: "crypto", label: "BTCUSDT" },
  "YAHOO:RELIANCE.NS": { price: 1250, changePct: 2.5, kind: "stock", label: "RELIANCE" },
  "YAHOO:TCS.NS": { price: 3000, changePct: -0.3, kind: "stock", label: "TCS" },
  "YAHOO:INFY.NS": { price: 1600, changePct: -1.8, kind: "stock", label: "INFY" },
};
const deps = (over = {}) => ({
  quotes: async (syms) => Object.fromEntries(syms.filter((s) => QUOTES[s]).map((s) => [s, QUOTES[s]])),
  dates: async () => ({ "YAHOO:TCS.NS": { earnings: { from: "2026-12-29", estimate: false } }, "YAHOO:INFY.NS": { earnings: { from: "2026-12-30", estimate: true } } }),
  calendar: async () => [
    { date: "2026-12-29T15:30:00+05:30", title: "Monthly F&O expiry (NSE)", impact: "Low", kind: "expiry" },
    { date: "2026-12-29T10:00:00+05:30", title: "Minor data", impact: "Low" },
    { date: "2026-12-30T10:00:00+05:30", title: "RBI minutes", impact: "Medium" },
  ],
  state: () => ({ watchlists: { Main: ["YAHOO:^NSEI", "###Banks", "YAHOO:RELIANCE.NS", "YAHOO:TCS.NS", "YAHOO:INFY.NS", "BINANCE:BTCUSDT"] } }),
  portfolio: () => ({ holdings: [{ symbol: "YAHOO:RELIANCE.NS", qty: 10, avg: 1000 }] }),
  alerts: () => [
    { id: "a", active: true, symbol: "YAHOO:RELIANCE.NS", left: "close", op: "crossesAbove", right: 1270 },
    { id: "b", active: true, symbol: "YAHOO:TCS.NS", left: "close", op: "crossesBelow", right: 2000 },
    { id: "c", active: false, symbol: "YAHOO:INFY.NS", left: "close", op: "crossesAbove", right: 1610 },
    { id: "d", active: true, watchlist: "Main", left: "close", op: ">", right: 1 },
  ],
  log: () => [{ symbol: "YAHOO:RELIANCE.NS", text: "Alert: RELIANCE crosses 1250", at: "2026-12-29T07:00:00Z" }, { symbol: "X", text: "old", at: "2026-12-27T07:00:00Z" }],
  ...over,
});

test("the hour picks the brief: morning before the open, the recap after it", () => {
  assert.equal(brief.dayOf("IN", MORNING).kind, "morning");
  assert.equal(brief.dayOf("IN", EVENING).kind, "evening");
  assert.equal(brief.dayOf("IN", EVENING).next, "2026-12-30");
  assert.equal(brief.dayOf("IN", Date.parse("2027-01-02T05:00:00Z")).trading, false); // a Saturday
});

test("morning brief: the world, your moves, what's due today and alerts close to firing", async () => {
  const b = await brief.build({ home: "IN", now: MORNING, deps: deps() });
  assert.equal(b.kind, "morning");
  assert.equal(b.target, "2026-12-29");
  assert.deepEqual(b.world.map((w) => w.code), ["IN", "US", "CRYPTO"]); // home first, Bitcoin last
  assert.deepEqual(b.movers.map((m) => m.label), ["BTCUSDT", "RELIANCE", "INFY"]); // 1% and up, biggest first
  assert.deepEqual(b.earnings.map((e) => e.label), ["TCS"]);
  assert.deepEqual(b.events.map((e) => e.title), ["Monthly F&O expiry (NSE)"]);
  assert.deepEqual(b.near.map((n) => n.id), ["a"]); // 1.6% away; TCS's is far, INFY's is off, d is a list alert
  assert.ok(Math.abs(b.near[0].awayPct - 1.6) < 1e-9);
  assert.deepEqual(b.fired, []);
});

test("evening recap: alerts fired today, the holdings' day and the next day's dates", async () => {
  const b = await brief.build({ home: "IN", now: EVENING, deps: deps() });
  assert.equal(b.kind, "evening");
  assert.equal(b.target, "2026-12-30");
  assert.deepEqual(b.earnings.map((e) => e.label), ["INFY"]);
  assert.deepEqual(b.events.map((e) => e.title), ["RBI minutes"]);
  assert.deepEqual(b.fired.map((e) => e.text), ["Alert: RELIANCE crosses 1250"]);
  const [t] = b.holdings.totals;
  assert.equal(t.currency, "INR");
  assert.ok(Math.abs(t.changePct - 2.5) < 1e-9);
  assert.ok(Math.abs(t.change - (12500 - 12500 / 1.025)) < 1e-6);
});

test("a source that fails leaves its part empty", async () => {
  const fail = async () => { throw new Error("down"); };
  const b = await brief.build({ home: "US", now: MORNING, deps: deps({ quotes: fail, dates: fail, calendar: fail }) });
  assert.deepEqual([b.world, b.movers, b.earnings, b.events, b.near], [[], [], [], [], []]);
  assert.equal(b.holdings, null);
});

test("the message: sections with aligned figures, as Telegram HTML, Discord Markdown and plain text", async () => {
  const { briefMessage, table } = await import("../public/js/brief-text.js");
  const m = briefMessage(await brief.build({ home: "IN", now: MORNING, deps: deps() }));
  assert.equal(m.title, "Morning brief · NSE");
  assert.match(m.telegram, /^<b>Morning brief · NSE<\/b>\n<i>Tuesday, December 29 · opens 09:15 IST<\/i>\n\n<b>Overnight<\/b>\n<pre>S&amp;P 500   7,400.00  \+0\.80%\nBitcoin  90,000.00  -3\.20%<\/pre>/);
  assert.match(m.telegram, /<b>Due today<\/b>\n15:30  Monthly F&amp;O expiry \(NSE\)\nTCS reports earnings/);
  assert.match(m.telegram, /<b>Alerts close to firing<\/b>\n<pre>RELIANCE  1,250\.00 → 1,270\.00  1\.6%<\/pre>/);
  assert.match(m.discord, /\*\*Overnight\*\*\n```\nS&P 500   7,400\.00  \+0\.80%/);
  assert.match(m.body, /^Tuesday, December 29 · opens 09:15 IST\n\nOvernight\nS&P 500  7,400\.00  \+0\.80%/);
  assert.equal(table([["A", "1.00"], ["Longer", "10.00"]]), "A        1.00\nLonger  10.00");
  const e = briefMessage(await brief.build({ home: "IN", now: EVENING, deps: deps() }));
  assert.equal(e.title, "Evening recap · NSE");
  assert.match(e.telegram, /<b>Markets<\/b>\n<pre>NIFTY 50  26,000\.00  -0\.40%/); // home first
  assert.match(e.telegram, /<b>Alerts fired today \(1\)<\/b>\n12:30  RELIANCE crosses 1250/);
  assert.match(e.telegram, /<b>Next session · Wednesday, December 30<\/b>\n10:00  RBI minutes\nINFY reports earnings \(date expected\)/);
  assert.match(e.telegram, /<b>Your holdings today<\/b>\n<pre>INR/);
});

test("on the phone: due once a day, before the open and after the close, never at a weekend", () => {
  const on = { morning: true, evening: true, before: 30, after: 30 };
  const at = (iso, cfg = on) => brief.due("IN", cfg, Date.parse(iso));
  assert.deepEqual(at("2026-12-29T03:20:00Z"), { kind: "morning", date: "2026-12-29" }); // 08:50 IST
  assert.equal(at("2026-12-29T03:00:00Z"), null); // 08:30, too early
  assert.equal(at("2026-12-29T03:50:00Z"), null); // 09:20, open
  assert.equal(at("2026-12-29T03:20:00Z", { ...on, sent: { morning: "2026-12-29" } }), null); // sent already
  assert.equal(at("2026-12-29T03:20:00Z", { ...on, morning: false }), null); // switched off
  assert.deepEqual(at("2026-12-29T10:35:00Z"), { kind: "evening", date: "2026-12-29" }); // 16:05 IST
  assert.equal(at("2026-12-29T13:00:00Z"), null); // 18:30, past the two hours
  assert.equal(at("2027-01-02T03:20:00Z"), null); // a Saturday
});

test("settings keep what they're given within bounds", () => {
  assert.deepEqual(brief.settings(), { morning: false, evening: false, before: 30, after: 30 });
  const s = brief.saveSettings({ morning: true, before: 45, after: 999, evening: "yes" });
  assert.deepEqual(s, { morning: true, evening: false, before: 45, after: 30 });
});

test("the line under the title follows the clock whichever brief is asked for", async () => {
  const { briefSections } = await import("../public/js/brief-text.js");
  const sub = async (kind, iso) => briefSections(await brief.build({ kind, home: "IN", now: Date.parse(iso), deps: deps() })).sub;
  assert.equal(await sub("evening", "2026-12-28T20:30:00Z"), "Tuesday, December 29 · opens 09:15 IST"); // 02:00 IST
  assert.equal(await sub("morning", "2026-12-29T05:00:00Z"), "Tuesday, December 29 · open until 15:30 IST");
  assert.equal(await sub("morning", "2026-12-29T11:00:00Z"), "Tuesday, December 29 · closed 15:30 IST");
  assert.equal(await sub("morning", "2027-01-02T05:00:00Z"), "Saturday, January 2 · closed today");
});
