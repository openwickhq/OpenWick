import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { goldUsd, totals, signedValue, holdingsValue, monthsBetween, goalStatus, snapshotDue, withSnapshot, clean, counts } from "../public/lib/networth.js";
import { sip, sipGoal } from "../public/lib/calc.js";

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

test("gold by weight: grams, ounces, tola and carats at the price of a troy ounce", () => {
  near(goldUsd({ weight: 31.1034768, unit: "g" }, 2000), 2000);
  near(goldUsd({ weight: 1, unit: "oz", karat: 22 }, 2400), 2200);
  near(goldUsd({ weight: 1, unit: "kg", karat: 18 }, 3110.34768), 75000);
  near(goldUsd({ weight: 1, unit: "tola" }, 31.1034768), 11.6638038);
  for (const bad of [[{ weight: 0 }, 2000], [{ weight: 5, unit: "lb" }, 2000], [{ weight: 5 }, null], [{ weight: 5, karat: 30 }, 2000]]) assert.equal(goldUsd(...bad), null);
});

test("totals: debts count against, a line without a rate is left out and counted as missing", () => {
  assert.equal(signedValue("loan", 5000), -5000);
  assert.equal(signedValue("card", -300), -300);
  assert.equal(signedValue("bank", 1200), 1200);
  assert.equal(signedValue("bank", null), null);
  const t = totals([{ kind: "bank", base: 10000 }, { kind: "bank", base: 2500 }, { kind: "property", base: 300000 }, { kind: "loan", base: -200000 }, { kind: "card", base: -1500 }, { kind: "gold", base: null }]);
  assert.deepEqual(t, { total: 111000, assets: 312500, owed: 201500, byKind: { bank: 12500, property: 300000, loan: -200000, card: -1500 }, missing: 1 });
  assert.deepEqual(totals([]), { total: 0, assets: 0, owed: 0, byKind: {}, missing: 0 });
});

test("portfolio line: price × quantity × rate, at cost without a price, nothing without a rate", () => {
  const h = [{ symbol: "US:AAPL", qty: 10, avg: 150 }, { symbol: "YAHOO:SHEL.L", qty: 100, avg: 2500 }, { symbol: "US:MSFT", qty: 2, avg: 300 }];
  const price = { "US:AAPL": 200, "YAHOO:SHEL.L": 2800 };
  const rate = { "US:AAPL": 1, "US:MSFT": 1, "YAHOO:SHEL.L": 0.01 * 1.25 };
  const v = holdingsValue(h, (s) => price[s] ?? null, (s) => rate[s] ?? null);
  near(v.value, 2000 + 3500 + 600);
  assert.deepEqual([v.priced, v.count], [2, 3]);
  assert.equal(holdingsValue(h, () => 1, () => null).value, null);
  assert.equal(holdingsValue([], () => 1, () => 1).value, null);
});

test("whole months between two days", () => {
  assert.equal(monthsBetween("2026-12-24", "2027-06-24"), 6);
  assert.equal(monthsBetween("2026-12-24", "2027-06-23"), 5);
  assert.equal(monthsBetween("2026-01-31", "2026-02-28"), 0);
  assert.equal(monthsBetween("2026-12-24", "2026-11-01"), -2);
  assert.ok(Number.isNaN(monthsBetween("2026-12", "2027-01-01")));
});

test("goals use calc.js's SIP: on track, behind with the monthly amount needed, reached, passed", () => {
  const today = "2026-12-24";
  const s = goalStatus({ target: 2500000, current: 100000, monthly: 10000, ratePct: 12, date: "2036-12-24", today });
  near(s.projected, sip({ monthly: 10000, initial: 100000, annualPct: 12, years: 10 }).value);
  assert.equal(s.status, "on-track");
  assert.equal(s.months, 120);
  near(s.needed, sipGoal({ target: 2500000, initial: 100000, annualPct: 12, years: 10 }).monthly);
  near(s.progress, 0.04);
  // Putting in exactly what's needed is on track; a little less is behind.
  assert.equal(goalStatus({ target: 2500000, current: 100000, monthly: s.needed, ratePct: 12, date: "2036-12-24", today }).status, "on-track");
  assert.equal(goalStatus({ target: 2500000, current: 100000, monthly: s.needed - 1, ratePct: 12, date: "2036-12-24", today }).status, "behind");
  // Nothing saved, nothing yet, no return: the needed amount is the target spread over the months.
  const zero = goalStatus({ target: 12000, current: 0, monthly: 0, ratePct: 0, date: "2027-12-24", today });
  assert.deepEqual([zero.status, zero.projected, zero.needed], ["behind", 0, 1000]);
  // Money owed in the counted accounts is taken off, not grown.
  const owed = goalStatus({ target: 12000, current: -1200, monthly: 1100, ratePct: 0, date: "2027-12-24", today });
  near(owed.projected, 1100 * 12 - 1200);
  near(owed.needed, 1100);
  assert.equal(owed.progress, 0);
  assert.equal(goalStatus({ target: 5000, current: 6000, date: "2030-01-01", today }).status, "reached");
  assert.equal(goalStatus({ target: 5000, current: 1000, date: "2026-12-30", today }).status, "passed");
  assert.equal(goalStatus({ target: 5000, current: 1000, date: "2025-01-01", today }).status, "passed");
  assert.equal(goalStatus({ target: 0, current: 1000, date: "2030-01-01", today }), null);
});

test("which accounts a goal counts", () => {
  assert.equal(counts({ counts: "all" }, "x"), true);
  assert.equal(counts({ counts: ["a", "portfolio"] }, "portfolio"), true);
  assert.equal(counts({ counts: ["a"] }, "b"), false);
});

test("snapshots: one a month, the first stays unless replaced", () => {
  const a = [{ month: "2026-10", total: 1 }, { month: "2026-11", total: 2 }];
  assert.equal(snapshotDue(a, "2026-12"), true);
  assert.equal(snapshotDue(a, "2026-11"), false);
  assert.equal(withSnapshot(a, { month: "2026-11", total: 9 }), a);
  assert.deepEqual(withSnapshot(a, { month: "2026-11", total: 9 }, true).map((s) => s.total), [1, 9]);
  assert.deepEqual(withSnapshot(a, { month: "2026-09", total: 0 }).map((s) => s.month), ["2026-09", "2026-10", "2026-11"]);
});

test("clean: known kinds and fields only, debts stored as the amount owed, gold by weight", () => {
  const d = clean({
    accounts: [
      { id: "a1", name: " Savings ", kind: "bank", currency: "eur", value: "12,500.50", updated: "2026-12-01" },
      { id: "x<script>", name: "", kind: "yacht", value: 3, currency: "EURO" },
      { id: "l", name: "Car loan", kind: "loan", value: -8000, currency: "GBP" },
      { id: "g", name: "Coins", kind: "gold", by: "weight", weight: "20", unit: "oz", karat: "22", value: 99 },
      { id: "g2", name: "Ring", kind: "gold", by: "weight", unit: "stone", karat: 23, weight: 5 },
    ],
    goals: [{ id: "h", name: "House", target: 50000, currency: "INR", date: "2030-06-01", counts: ["a1", "a1", "portfolio"], monthly: -5, ratePct: 400 }, { name: "x", counts: "nope" }],
    snapshots: [{ month: "2026-11", day: "2026-11-02", currency: "USD", total: 10, byKind: { bank: 10, nonsense: 5, investments: 3 } }, { month: "2026-13", total: 1, day: "2026-10-05" }],
  }, "2026-12-24");
  assert.deepEqual(d.accounts[0], { id: "a1", name: "Savings", kind: "bank", currency: "EUR", value: 12500.5, updated: "2026-12-01" });
  assert.deepEqual([d.accounts[1].id, d.accounts[1].name, d.accounts[1].kind, d.accounts[1].currency, d.accounts[1].updated], ["xscript", "Account", "other", "USD", "2026-12-24"]);
  assert.equal(d.accounts[2].value, 8000);
  assert.deepEqual([d.accounts[3].by, d.accounts[3].weight, d.accounts[3].unit, d.accounts[3].karat, d.accounts[3].value, d.accounts[3].currency], ["weight", 20, "oz", 22, null, "USD"]);
  assert.deepEqual([d.accounts[4].unit, d.accounts[4].karat], ["g", 24]);
  assert.deepEqual(d.goals[0], { id: "h", name: "House", target: 50000, currency: "INR", date: "2030-06-01", counts: ["a1", "portfolio"], monthly: 0, ratePct: 50 });
  assert.equal(d.goals[1].counts, "all");
  assert.deepEqual(d.snapshots.map((s) => s.month), ["2026-10", "2026-11"]);
  assert.deepEqual(d.snapshots[1].byKind, { bank: 10, investments: 3 });
  assert.deepEqual(clean(null), { accounts: [], goals: [], snapshots: [] });
});

// ---------- the store, through the server ----------
process.env.OW_OFFLINE = "1";
process.env.OW_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ow-networth-"));
const { start } = await import("../server.js");
let server, base;
const H = { "x-ow": "1", "Content-Type": "application/json" };
before(async () => { const s = await start(39000 + Math.floor(Math.random() * 1000)); server = s.server; base = `http://127.0.0.1:${s.port}`; });
after(() => server.close());

test("the page and the store: save, snapshot once a month, replace, remove, and writes need x-ow", async () => {
  const page = await fetch(`${base}/net-worth`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /networth-page\.js/);
  assert.deepEqual(await (await fetch(`${base}/api/networth`)).json(), { accounts: [], goals: [], snapshots: [] });
  const body = JSON.stringify({ accounts: [{ id: "b", name: "Bank", kind: "bank", currency: "USD", value: 1000 }], goals: [{ id: "g", name: "Trip", target: 5000, date: "2028-01-01" }] });
  assert.equal((await fetch(`${base}/api/networth`, { method: "PUT", headers: { "Content-Type": "application/json" }, body })).status, 403);
  const saved = await (await fetch(`${base}/api/networth`, { method: "PUT", headers: H, body })).json();
  assert.equal(saved.accounts[0].value, 1000);
  assert.equal(saved.goals[0].name, "Trip");
  const snap = (total, replace) => fetch(`${base}/api/networth/snapshot`, { method: "POST", headers: H, body: JSON.stringify({ month: "2026-12", day: "2026-12-24", currency: "USD", total, byKind: { bank: total }, replace }) }).then((r) => r.json());
  assert.equal((await snap(1000)).snapshots.length, 1);
  assert.equal((await snap(2000)).snapshots[0].total, 1000);
  assert.equal((await snap(3000, true)).snapshots[0].total, 3000);
  // Saving accounts keeps the snapshots.
  assert.equal((await (await fetch(`${base}/api/networth`, { method: "PUT", headers: H, body })).json()).snapshots.length, 1);
  const file = JSON.parse(fs.readFileSync(path.join(process.env.OW_DATA_DIR, "networth.json"), "utf8"));
  assert.equal(file.snapshots[0].total, 3000);
  const gone = await (await fetch(`${base}/api/networth/snapshot/2026-12`, { method: "DELETE", headers: H })).json();
  assert.equal(gone.snapshots.length, 0);
  assert.equal(gone.accounts.length, 1);
});
