// The weekly review's sums (public/js/week-review.js): week boundaries in several time zones, the
// week's price moves, the portfolio's value change, and the journal, notes and calendar for a week.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  weekOf, weekFromKey, shiftWeek, defaultWeek, reviewReady, inWeek, weekOpen, dateKey,
  closeAsOf, weekMove, dayMoves, watchlistMoves, portfolioWeek, journalWeek, journalBase, notesWeek, calendarWeek, journalInsights, journalBefore, beatMarket,
} from "../public/js/week-review.js";

// Runs fn with the computer's time zone set to tz (Node reads TZ again whenever it changes).
function inZone(tz, fn) {
  const was = process.env.TZ;
  process.env.TZ = tz;
  try { return fn(); } finally { if (was === undefined) delete process.env.TZ; else process.env.TZ = was; }
}
const ZONES = ["UTC", "America/New_York", "Asia/Kolkata", "Asia/Tokyo", "Europe/London", "Pacific/Auckland", "America/Los_Angeles"];

test("a week runs Monday to Sunday in local time, whatever the zone", () => {
  for (const tz of ZONES) inZone(tz, () => {
    const w = weekOf(new Date(2026, 11, 24, 15, 0)); // Thursday 24 Dec 2026
    assert.equal(w.key, "2026-12-21", tz);
    assert.equal(w.last, "2026-12-27", tz);
    assert.deepEqual(w.days, ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"], tz);
    assert.equal(w.start.getDay(), 1, tz);
    assert.equal(w.start.getHours(), 0, tz);
    assert.equal(w.end.getDay(), 1, tz);
    assert.equal(dateKey(w.end), "2026-12-28", tz);
    // The edges: Monday 00:00 is in, the next Monday 00:00 is out, Sunday 23:59 is in.
    assert.ok(inWeek(new Date(2026, 11, 21, 0, 0).getTime(), w), tz);
    assert.ok(inWeek(new Date(2026, 11, 27, 23, 59, 59).getTime(), w), tz);
    assert.ok(!inWeek(new Date(2026, 11, 28, 0, 0).getTime(), w), tz);
    assert.ok(!inWeek(new Date(2026, 11, 20, 23, 59, 59).getTime(), w), tz);
    // A Sunday belongs to the week that started six days before; a Monday starts a new one.
    assert.equal(weekOf(new Date(2026, 11, 27, 23, 30)).key, "2026-12-21", tz);
    assert.equal(weekOf(new Date(2026, 11, 28, 0, 0)).key, "2026-12-28", tz);
  });
});

test("the same moment falls in different weeks in different zones", () => {
  const t = Date.UTC(2026, 11, 20, 20, 0); // Sunday 20 Dec 20:00 UTC
  assert.equal(inZone("America/New_York", () => weekOf(new Date(t)).key), "2026-12-14", "Sunday afternoon in New York");
  assert.equal(inZone("Asia/Tokyo", () => weekOf(new Date(t)).key), "2026-12-21", "already Monday in Tokyo");
  assert.equal(inZone("Asia/Kolkata", () => weekOf(new Date(t)).key), "2026-12-21", "Monday 01:30 in Mumbai");
});

test("weeks across a clock change, a month end and a year end", () => {
  inZone("Europe/London", () => {
    const w = weekOf(new Date(2026, 9, 25, 12)); // Sunday 25 Oct 2026, the clocks go back
    assert.equal(w.key, "2026-10-19");
    assert.equal(w.end.getTime() - w.start.getTime(), (7 * 24 + 1) * 3600e3, "an hour longer");
    assert.equal(shiftWeek(w, 1).key, "2026-10-26");
    assert.equal(shiftWeek(w, 1).start.getHours(), 0);
  });
  inZone("America/New_York", () => {
    const w = weekOf(new Date(2026, 2, 9)); // Monday 9 Mar 2026, the day after the clocks went forward
    assert.equal(w.key, "2026-03-09");
    assert.equal(shiftWeek(w, -1).end.getTime(), w.start.getTime(), "weeks follow on without a gap");
    assert.equal(shiftWeek(w, -1).end.getTime() - shiftWeek(w, -1).start.getTime(), (7 * 24 - 1) * 3600e3, "an hour shorter");
  });
  inZone("Asia/Tokyo", () => {
    const w = weekOf(new Date(2027, 0, 1)); // Friday 1 Jan 2027
    assert.equal(w.key, "2026-12-28");
    assert.equal(w.last, "2027-01-03");
    assert.equal(shiftWeek(w, -52).key, "2025-12-29");
  });
});

test("the default week, the home page line and week keys", () => {
  inZone("Asia/Kolkata", () => {
    assert.equal(defaultWeek(new Date(2026, 11, 24, 10)).key, "2026-12-14", "Thursday: last week");
    assert.equal(defaultWeek(new Date(2026, 11, 21, 0, 5)).key, "2026-12-14", "Monday: last week");
    assert.equal(defaultWeek(new Date(2026, 11, 26, 9)).key, "2026-12-21", "Saturday: the week just ending");
    assert.equal(defaultWeek(new Date(2026, 11, 27, 23)).key, "2026-12-21", "Sunday too");
    assert.deepEqual([20, 21, 22, 23, 24, 25, 26].map((d) => reviewReady(new Date(2026, 11, d, 12))), [true, true, false, false, false, false, true]);
    assert.equal(weekFromKey("2026-12-17").key, "2026-12-14", "any day of the week");
    assert.equal(weekFromKey("2026-02-30"), null);
    assert.equal(weekFromKey("soon"), null);
    assert.equal(weekFromKey(null), null);
    const w = weekFromKey("2026-12-21");
    assert.ok(weekOpen(w, new Date(2026, 11, 27, 23)));
    assert.ok(!weekOpen(w, new Date(2026, 11, 28, 0)));
  });
});

// Daily bars dated 00:00 UTC on each trading day, like the server's.
const day = (key) => Date.UTC(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, Number(key.slice(8, 10))) / 1000;
function dailyBars(from, n, close, { weekends = false } = {}) {
  const out = [];
  for (let t = day(from); out.length < n; t += 86400) {
    const wd = new Date(t * 1000).getUTCDay();
    if (!weekends && (wd === 0 || wd === 6)) continue;
    const c = close(out.length, t);
    out.push({ time: t, open: c, high: c, low: c, close: c, volume: 100 });
  }
  return out;
}

test("a symbol's week: last close of the week against the last close before it", () => {
  // Weekdays from Mon 2 Nov 2026, alternating +1% / -1%, then a +5% Friday 18 Dec.
  let p = 100;
  const bars = dailyBars("2026-11-02", 40, (i, t) => (p = t === day("2026-12-18") ? p * 1.05 : p * (i % 2 ? 1.01 : 0.99)));
  for (const tz of ["UTC", "Pacific/Auckland", "America/Los_Angeles"]) inZone(tz, () => {
    const w = weekFromKey("2026-12-14");
    const m = weekMove(bars, w);
    const fri = bars.find((b) => b.time === day("2026-12-18")).close, prevFri = bars.find((b) => b.time === day("2026-12-11")).close;
    assert.equal(m.close, fri, tz);
    assert.equal(m.prev, prevFri, tz);
    assert.ok(Math.abs(m.pct - (fri / prevFri - 1) * 100) < 1e-9, tz);
    assert.equal(m.time, day("2026-12-14"), "the week bar starts Monday 00:00 UTC");
    assert.equal(m.x, null, "too few weeks before it for a usual move");
    const d = dayMoves(bars, w);
    assert.deepEqual(d.map((x) => x.key), ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"], tz);
    assert.ok(Math.abs(d.at(-1).pct - 5) < 1e-9);
    assert.equal(closeAsOf(bars, "2026-12-13"), prevFri, "Sunday: Friday's close");
    assert.equal(closeAsOf(bars, "2026-11-01"), null, "before the first bar");
  });
  assert.equal(weekMove(bars, weekFromKey("2026-11-02")), null, "no week before the first");
  assert.equal(weekMove(bars, weekFromKey("2027-03-01")), null, "no bar that week");
  assert.equal(weekMove(null, weekFromKey("2026-12-14")), null);
});

test("crypto's week includes Saturday and Sunday", () => {
  const bars = dailyBars("2026-11-02", 60, (i) => 100 + i, { weekends: true });
  const m = weekMove(bars, weekFromKey("2026-12-14"));
  assert.equal(m.close, bars.find((b) => b.time === day("2026-12-20")).close, "Sunday's close");
  assert.equal(m.prev, bars.find((b) => b.time === day("2026-12-13")).close);
  assert.equal(dayMoves(bars, weekFromKey("2026-12-14")).length, 7);
});

test("the usual weekly move needs twenty weeks before it", () => {
  let p = 100;
  const bars = dailyBars("2026-01-05", 250, (i) => (p *= i % 5 === 4 ? (Math.floor(i / 5) % 2 ? 1.02 : 0.98) : 1));
  const m = weekMove(bars, weekFromKey("2026-12-14"));
  assert.ok(m.x > 0.9 && m.x < 1.1, `a week like the others is about 1x (${m.x})`);
});

test("watchlist moves come biggest first, up or down", () => {
  const w = weekFromKey("2026-12-14");
  const mk = (pct) => dailyBars("2026-11-30", 15, (i, t) => (t >= day("2026-12-14") ? 100 * (1 + pct / 100) : 100));
  const list = watchlistMoves(["A", "B", "C", "D"], { A: mk(2), B: mk(-7), C: mk(4), D: [] }, w);
  assert.deepEqual(list.map((r) => r.symbol), ["B", "C", "A"]);
  assert.ok(Math.abs(list[0].m.pct + 7) < 1e-9);
});

test("the portfolio's week in the home currency, exchange rates included", () => {
  const w = weekFromKey("2026-12-14");
  const flat = (a, b) => dailyBars("2026-11-30", 15, (i, t) => (t >= day("2026-12-14") ? b : a));
  const bars = { "US:AAPL": flat(200, 210), "YAHOO:SHEL.L": flat(2500, 2400), "YAHOO:RELIANCE.NS": flat(1500, 1500), "US:GONE": [] };
  const fx = { USD: flat(80, 82), GBP: flat(100, 100) };
  const holdings = [
    { symbol: "US:AAPL", qty: 10, unit: 1, cur: "USD" },
    { symbol: "YAHOO:SHEL.L", qty: 100, unit: 0.01, cur: "GBP" }, // London prices are in pence
    { symbol: "YAHOO:RELIANCE.NS", qty: 4, unit: 1, cur: "INR" },
    { symbol: "US:GONE", qty: 1, unit: 1, cur: "USD" },
  ];
  const r = portfolioWeek(holdings, bars, fx, w, "INR");
  assert.equal(r.start, 10 * 200 * 80 + 100 * 25 * 100 + 4 * 1500);
  assert.equal(r.end, 10 * 210 * 82 + 100 * 24 * 100 + 4 * 1500);
  assert.equal(r.change, r.end - r.start);
  assert.ok(Math.abs(r.pct - (r.end / r.start - 1) * 100) < 1e-9);
  assert.deepEqual(r.missing, ["US:GONE"]);
  assert.deepEqual(r.rows.map((x) => x.symbol), ["US:AAPL", "YAHOO:SHEL.L", "YAHOO:RELIANCE.NS"], "biggest money change first");
  assert.ok(Math.abs(r.rows[0].pct - 5) < 1e-9, "the price move, in its own currency");
  assert.equal(portfolioWeek([], {}, {}, w, "USD").pct, null);
  assert.equal(portfolioWeek([holdings[0]], bars, {}, w, "INR").missing.length, 1, "no rate: left out");
});

test("the journal's week: trades closed in it, by local time", () => {
  inZone("America/New_York", () => {
    const w = weekFromKey("2026-12-14");
    const t = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime() / 1000;
    const fill = (sym, at, side, price) => ({ sym, t: at, side, qty: 10, price, fee: 0, cur: "USD", src: "generic" });
    const fills = [
      fill("US:AAA", t(10, 10), 1, 100), fill("US:AAA", t(15, 11), -1, 110), // opened before, closed in the week: +100
      fill("US:BBB", t(16, 10), 1, 50), fill("US:BBB", t(16, 15), -1, 45), // in the week: -50
      fill("US:CCC", t(18, 10), -1, 20), fill("US:CCC", t(21, 9, 30), 1, 18), // closed the next Monday: out
      fill("US:DDD", t(17, 10), 1, 10), // still open
      fill("US:EEE", t(20, 23), 1, 10), fill("US:EEE", t(20, 23) + 1800, -1, 12), // Sunday 23:00-23:30: in
    ];
    const id = (sym, at) => `${sym}@${at}@L`;
    const doc = { fills, settings: {}, meta: {
      [id("US:AAA", t(10, 10))]: { stop: 95, setup: "Breakout" },
      [id("US:BBB", t(16, 10))]: { stop: 47.5, mistakes: ["FOMO entry", "Oversized"] },
      [id("US:EEE", t(20, 23))]: { stop: 8, mistakes: ["FOMO entry"] }, // +20 on a risk of 20: 1R
    } };
    const j = journalWeek(doc, w);
    assert.equal(j.stats.trades, 3);
    assert.equal(j.stats.wins, 2);
    assert.equal(j.stats.byCur.USD.net, 100 - 50 + 20);
    assert.equal(j.opened, 4, "BBB, CCC, DDD and EEE opened in the week");
    assert.ok(Math.abs(j.best.r - 2) < 1e-9, "AAA: +10 on a risk of 5 is 2R");
    assert.ok(Math.abs(j.worst.r + 2) < 1e-9, "BBB: -5 on a risk of 2.5 is -2R");
    assert.deepEqual(j.mistakes.map((m) => [m.key, m.trades]), [["FOMO entry", 2], ["Oversized", 1]]);
    assert.equal(journalBase(j.rows, j.settings), "USD");
    assert.equal(journalBase(j.rows, { base: "EUR" }), "EUR");
    // Tokyo is 14 hours ahead: EEE closed on Monday 21 Dec there.
    assert.equal(inZone("Asia/Tokyo", () => journalWeek(doc, weekFromKey("2026-12-14")).stats.trades), 2);
    assert.equal(journalWeek({}, w).stats.trades, 0);
  });
});

test("notes and calendar events in the week", () => {
  inZone("Europe/Berlin", () => {
    const w = weekFromKey("2026-12-14");
    const notes = [
      { id: "a", title: "Later", created: "2026-12-18T09:00:00.000Z" },
      { id: "b", title: "Early", created: "2026-12-13T23:30:00.000Z" }, // 00:30 Monday in Berlin
      { id: "c", title: "Out", created: "2026-12-20T23:30:00.000Z" }, // 00:30 the next Monday
      { id: "d", title: "No date" },
    ];
    assert.deepEqual(notesWeek(notes, w).map((n) => n.id), ["b", "a"]);
    const ev = [
      { title: "CPI", date: "2026-12-22T13:30:00Z", impact: "High", country: "USD" },
      { title: "CPI", date: "2026-12-22T13:30:00Z", impact: "High", country: "USD" },
      { title: "Rates", date: "2026-12-21T12:00:00+01:00", impact: "High", country: "EUR" },
      { title: "Small", date: "2026-12-22T10:00:00Z", impact: "Low", country: "USD" },
      { title: "Old", date: "2026-12-18T10:00:00Z", impact: "High", country: "USD" },
    ];
    assert.deepEqual(calendarWeek(ev, shiftWeek(w, 1)).map((e) => e.title), ["Rates", "CPI"]);
    assert.deepEqual(calendarWeek(null, w), []);
  });
});

test("the journal's week: setups, mistakes cost, days, and the weeks before", () => {
  inZone("America/New_York", () => {
    const w = weekFromKey("2026-12-14");
    const t = (d, h) => new Date(2026, 11, d, h).getTime() / 1000;
    const fill = (sym, at, side, price) => ({ sym, t: at, side, qty: 10, price, fee: 0, cur: "USD", src: "generic" });
    const id = (sym, at) => `${sym}@${at}@L`;
    const fills = [
      fill("US:AAA", t(15, 10), 1, 100), fill("US:AAA", t(15, 15), -1, 110), // +2R Breakout, Tuesday
      fill("US:BBB", t(16, 10), 1, 50), fill("US:BBB", t(16, 15), -1, 45), // -2R Pullback, mistake, Wednesday
      fill("US:CCC", t(16, 11), 1, 20), fill("US:CCC", t(16, 14), -1, 21), // +1R Pullback, Wednesday
      fill("US:OLD", t(8, 10), 1, 10), fill("US:OLD", t(8, 15), -1, 11), // the week before: +1R
      fill("US:OLD", t(1, 10), 1, 10), fill("US:OLD", t(1, 15), -1, 9), // two weeks before: -1R
    ];
    const doc = { fills, settings: {}, days: { "2026-12-15": { mood: "good" }, "2026-12-16": { note: "Chased the open" }, "2026-12-08": { note: "out of the week" } }, meta: {
      [id("US:AAA", t(15, 10))]: { stop: 95, setup: "Breakout" },
      [id("US:BBB", t(16, 10))]: { stop: 47.5, setup: "Pullback", mistakes: ["Chased"] },
      [id("US:CCC", t(16, 11))]: { stop: 19, setup: "Pullback" },
      [id("US:OLD", t(8, 10))]: { stop: 9 },
      [id("US:OLD", t(1, 10))]: { stop: 9 },
    } };
    const j = journalWeek(doc, w);
    const ins = journalInsights(doc, j, w);
    assert.equal(ins.bestSetup.key, "Breakout");
    assert.equal(ins.worstSetup.key, "Pullback");
    assert.ok(Math.abs(ins.mistakeCost + 2) < 1e-9, "the tagged trade lost 2R");
    assert.deepEqual(Object.keys(ins.days).sort(), ["2026-12-15", "2026-12-16"]);
    assert.ok(Math.abs(ins.days["2026-12-16"].r + 1) < 1e-9, "Wednesday: -2R and +1R");
    assert.deepEqual(ins.notes.map((d) => d.key), ["2026-12-15", "2026-12-16"]);
    const before = journalBefore(doc, w);
    assert.equal(before.last.trades, 1);
    assert.equal(before.four.trades, 2);
    assert.equal(before.four.winRate, 0.5);
    assert.equal(journalBefore({ fills: [] }, w).last, null);
    // a mistake-free week with one setup has no worst setup and no cost
    const clean = journalInsights({}, { rows: j.rows.filter((x) => x.meta.setup === "Breakout") }, w);
    assert.equal(clean.worstSetup, null);
    assert.equal(clean.mistakeCost, null);
  });
});

test("watchlist symbols against their own market", () => {
  const rows = [{ symbol: "US:A", m: { pct: 3 } }, { symbol: "US:B", m: { pct: -1 } }, { symbol: "NSE:C", m: { pct: 2 } }, { symbol: "YAHOO:^GSPC", m: { pct: 1 } }, { symbol: "X:D", m: { pct: 9 } }];
  const benchOf = (s) => (s === "YAHOO:^GSPC" ? { symbol: s, self: true } : s.startsWith("US:") ? { symbol: "SPX" } : s.startsWith("NSE:") ? { symbol: "NIFTY" } : null);
  const moves = { SPX: { pct: 1 }, NIFTY: { pct: 2.5 } };
  assert.deepEqual(beatMarket(rows, benchOf, (b) => moves[b] || null), { beat: 1, of: 3 });
});
