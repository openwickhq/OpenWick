import { test } from "node:test";
import assert from "node:assert/strict";
import { positionSize, averagePrice, unitsToAverage, liquidationPrice, riskReward, sip, compound, cagr, currencyReturn } from "../public/lib/calc.js";

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

test("position size: units that lose the risk at the stop, rounded down", () => {
  const p = positionSize({ account: 100000, riskPct: 1, entry: 250, stop: 240 });
  assert.deepEqual([p.riskAmount, p.perUnit, p.qty, p.value, p.risked, p.exceeds], [1000, 10, 100, 25000, 1000, false]);
  // a fixed amount, a short (stop above), and coins that split
  assert.equal(positionSize({ account: 5000, riskAmount: 50, entry: 100, stop: 103 }).qty, 16);
  assert.equal(positionSize({ account: 10000, riskPct: 1, entry: 90000, stop: 88500, decimals: 5 }).qty, 0.06666);
  assert.equal(positionSize({ account: 1000, riskPct: 2, entry: 10, stop: 9.99 }).exceeds, true);
  for (const bad of [{ account: 1000, riskPct: 1, entry: 10, stop: 10 }, { account: 0, riskPct: 1, entry: 10, stop: 9 }, { account: 1000, riskAmount: 2000, entry: 10, stop: 9 }, { account: 1000, riskPct: "", entry: 10, stop: 9 }])
    assert.equal(positionSize(bad), null);
});

test("average price of several buys, and units needed to reach a target average", () => {
  const a = averagePrice([{ price: 100, qty: 10 }, { price: 80, qty: 30 }, { price: "", qty: "" }]);
  assert.deepEqual(a, { qty: 40, cost: 3400, average: 85 });
  assert.equal(averagePrice([]), null);
  assert.equal(averagePrice([{ price: 100, qty: -1 }]), null);
  const u = unitsToAverage({ qty: 10, average: 100, price: 80, target: 90 });
  assert.deepEqual(u, { units: 10, cost: 800, qty: 20 });
  // can't average down below the buying price, or up from below
  assert.equal(unitsToAverage({ qty: 10, average: 100, price: 80, target: 75 }), null);
  assert.equal(unitsToAverage({ qty: 10, average: 100, price: 80, target: 105 }), null);
});

test("liquidation price of an isolated futures position", () => {
  const l = liquidationPrice({ side: "long", entry: 100, leverage: 10, maintenancePct: 0.5 });
  near(l.price, 90.5);
  near(l.movePct, 9.5);
  near(liquidationPrice({ side: "short", entry: 100, leverage: 20, maintenancePct: 0.5 }).price, 104.5);
  assert.equal(liquidationPrice({ side: "long", entry: 100, leverage: 0.5 }), null);
  // a maintenance margin as large as the margin leaves no room
  assert.equal(liquidationPrice({ side: "long", entry: 100, leverage: 100, maintenancePct: 1 }), null);
});

test("risk and reward of a trade, and the win rate it needs to break even", () => {
  const r = riskReward({ entry: 100, stop: 95, target: 115 });
  assert.equal(r.side, "long");
  near(r.ratio, 3);
  near(r.breakEven, 25);
  near(r.riskPct, 5);
  const s = riskReward({ entry: 100, stop: 104, target: 92 });
  assert.equal(s.side, "short");
  near(s.ratio, 2);
  // a stop on the wrong side
  assert.equal(riskReward({ entry: 100, stop: 105, target: 115 }), null);
});

test("SIP and lump-sum growth", () => {
  const s = sip({ monthly: 1000, annualPct: 12, years: 10 });
  assert.equal(s.invested, 120000);
  near(s.value, 232339.08, 0.01);
  assert.equal(s.rows.length, 10);
  near(s.rows.at(-1).value, s.value);
  // a yearly step-up raises the amount after each year
  const up = sip({ monthly: 1000, annualPct: 0, years: 2, stepUpPct: 10 });
  near(up.invested, 12000 + 13200);
  near(up.value, up.invested);
  near(compound({ amount: 1000, annualPct: 10, years: 2 }).value, 1210);
  near(compound({ amount: 1000, annualPct: 12, years: 1, perYear: 12 }).value, 1126.825, 0.001);
  assert.equal(sip({ monthly: 1000, annualPct: 12, years: 0 }), null);
});

test("CAGR and a return across currencies", () => {
  near(cagr({ start: 100, end: 200, years: 5 }).cagr, 14.8698355, 1e-6);
  near(cagr({ start: 100, end: 50, years: 1 }).totalPct, -50);
  assert.equal(cagr({ start: 0, end: 50, years: 1 }), null);
  const c = currencyReturn({ localPct: 10, fxPct: 5 });
  near(c.totalPct, 15.5);
  // from prices: a US stock bought at 100 when 1 USD = 80, sold at 90 when 1 USD = 88
  const p = currencyReturn({ buy: 100, sell: 90, rateBuy: 80, rateSell: 88 });
  near(p.localPct, -10);
  near(p.fxPct, 10);
  near(p.totalPct, -1);
});
