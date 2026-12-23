import { test } from "node:test";
import assert from "node:assert/strict";
import { positionSize, averagePrice, unitsToAverage, liquidationPrice, riskReward, sip, compound, cagr, currencyReturn } from "../public/lib/calc.js";
import { positionLedger, futuresPosition, tradePlan, sipGoal, compoundGoal, swp, swpLasts, swpMax, xirr } from "../public/lib/calc.js";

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
  // margin 10 a unit: 100 − 10 + (p − 100) = 0.5% × p, so p = 90 / 0.995
  near(l.price, 90 / 0.995);
  near(l.movePct, 100 - 9000 / 99.5);
  near(liquidationPrice({ side: "short", entry: 100, leverage: 20, maintenancePct: 0.5 }).price, 105 / 1.005);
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

import { tradeCharges, CHARGE_MARKETS } from "../public/lib/calc.js";

test("trading charges for a round trip in each market", () => {
  const amount = (r, name) => r.lines.find((l) => l.name === name)?.amount;
  // India delivery: 100 shares bought at 1,000 and sold at 1,100, ₹20 an order
  const d = tradeCharges({ market: "IN-delivery", buy: 1000, sell: 1100, qty: 100, commission: 20 });
  near(amount(d, "Securities transaction tax"), 210);
  near(amount(d, "Stamp duty"), 15);
  near(amount(d, "Exchange transaction charges"), 210000 * 0.0000307);
  near(amount(d, "GST"), 0.18 * (40 + 210000 * 0.0000307 + 210000 * 0.000001));
  near(d.net, 10000 - d.total);
  near(d.breakEven, 1000 + d.total / 100);
  // intraday: STT only on the sale
  near(amount(tradeCharges({ market: "IN-intraday", buy: 1000, sell: 1100, qty: 100 }), "Securities transaction tax"), 110000 * 0.00025);
  // US: SEC fee on the sale; FINRA's fee is paused to the end of 2026 and capped per trade
  const us = (date) => tradeCharges({ market: "US", buy: 100, sell: 110, qty: 100000, date });
  near(amount(us("2026-12-23"), "SEC fee"), 11000000 * 0.0000206);
  assert.equal(amount(us("2026-12-23"), "FINRA trading activity fee"), undefined);
  near(amount(us("2027-01-05"), "FINRA trading activity fee"), 9.79);
  // UK: stamp duty on the buy; the PTM levy only on a side over £10,000
  const gb = tradeCharges({ market: "GB", buy: 50, sell: 40, qty: 210 });
  near(amount(gb, "Stamp duty (UK companies)"), 52.5);
  near(amount(gb, "PTM levy"), 1.5);
  // Hong Kong: stamp duty on both sides, each rounded up to a whole dollar
  near(amount(tradeCharges({ market: "HK", buy: 300.5, sell: 310, qty: 100 }), "Stamp duty"), 31 + 31);
  // Japan: consumption tax on the commission only; Germany and crypto: the commission alone
  near(amount(tradeCharges({ market: "JP", buy: 3000, sell: 3100, qty: 100, commission: 500 }), "Consumption tax"), 100);
  near(tradeCharges({ market: "DE", buy: 100, sell: 100, qty: 10, commission: 1 }).total, 2);
  near(tradeCharges({ market: "CRYPTO", buy: 100, sell: 100, qty: 10, commissionPct: 0.1 }).total, 2);
  assert.equal(tradeCharges({ market: "XX", buy: 1, sell: 1, qty: 1 }), null);
  assert.equal(Object.keys(CHARGE_MARKETS).length, 8);
});

test("position size with lots, costs, stop distance and leverage", () => {
  const p = positionSize({ account: 100000, riskPct: 1, entry: 250, stop: 240, lot: 25, costs: 40, leverage: 5 });
  // (1000 − 40) / 10 = 96 units, so 3 lots of 25
  assert.equal(p.qty, 75);
  assert.equal(p.lots, 3);
  near(p.risked, 750 + 40);
  near(p.margin, 75 * 250 / 5);
  assert.equal(p.side, "long");
  assert.deepEqual(p.targets.map((t) => t.price), [260, 265, 270, 280]);
  near(p.targets[2].profit, 75 * 20 - 40);
  const s = positionSize({ account: 1000, riskAmount: 20, entry: 50, stop: 52, decimals: 3 });
  assert.equal(s.side, "short");
  assert.equal(s.qty, 10);
  assert.deepEqual(s.targets.map((t) => t.price), [48, 47, 46, 44]);
  assert.equal(positionSize({ account: 1000, riskAmount: 20, entry: 50, stop: 49, costs: 20 }), null, "costs eat the whole risk");
});

test("a holding from buys and sells at average cost", () => {
  const l = positionLedger({ trades: [{ side: "buy", price: 100, qty: 10 }, { side: "buy", price: 80, qty: 10 }, {}, { side: "sell", price: 120, qty: 5 }], price: 110 });
  near(l.average, 90);
  assert.equal(l.qty, 15);
  near(l.cost, 1350);
  near(l.realised, 150);
  near(l.unrealised, 300);
  near(l.unrealisedPct, (300 / 1350) * 100);
  assert.deepEqual(l.rows.map((r) => r.holding), [10, 20, 15]);
  const f = positionLedger({ trades: [{ side: "buy", price: 100, qty: 10 }], fees: 20, price: 100 });
  near(f.average, 102);
  near(f.breakEven, 104, 1e-9);
  near(f.unrealised, -40);
  assert.equal(positionLedger({ trades: [{ side: "buy", price: 100, qty: 1 }, { side: "sell", price: 100, qty: 2 }] }), null, "selling more than held");
  assert.equal(positionLedger({ trades: [] }), null);
  const out = positionLedger({ trades: [{ side: "buy", price: 10, qty: 2 }, { side: "sell", price: 12, qty: 2 }], price: 11 });
  assert.equal(out.qty, 0);
  assert.equal(out.average, null);
  near(out.realised, 4);
});

test("futures: liquidation with fees and added margin, margin, ROE and the leverage ladder", () => {
  const f = futuresPosition({ side: "long", entry: 100, leverage: 10, maintenancePct: 0.5, feePct: 0.05, qty: 2, extraMargin: 4, exit: 105 });
  // margin a unit 10 + 2: p = (100 − 12) / (1 − 0.005 − 0.0005)
  near(f.price, 88 / 0.9945);
  near(f.margin, 24);
  near(f.notional, 200);
  near(f.maintenance, 1);
  near(f.pnl, 2 * (5 - 0.0005 * 205));
  near(f.roe, ((5 - 0.0005 * 205) / 12) * 100);
  assert.equal(f.ladder.at(-1).leverage, 125, "1/125 = 0.8% is above the 0.55% margin and fee");
  assert.equal(futuresPosition({ side: "long", entry: 100, leverage: 10, maintenancePct: 1 }).ladder.at(-1).leverage, 75, "100× leaves no room above 1%");
  assert.equal(f.ladder[0].leverage, 2);
  near(futuresPosition({ side: "short", entry: 100, leverage: 1, maintenancePct: 0.5 }).price, 200 / 1.005);
  assert.equal(futuresPosition({ side: "long", entry: 100, leverage: 1, maintenancePct: 0 }).price, 0, "1× long is never liquidated");
});

test("a trade plan with several targets, and its expectancy", () => {
  const t = tradePlan({ entry: 100, stop: 95, targets: [{ price: 105, share: 50 }, { price: 115, share: 50 }], qty: 10, costs: 5, winRate: 40 });
  assert.equal(t.side, "long");
  near(t.ratio, 2);
  near(t.breakEven, 100 / 3);
  assert.deepEqual(t.targets.map((x) => x.r), [1, 3]);
  near(t.loss, 55);
  near(t.profit, 10 * (0.5 * 5 + 0.5 * 15) - 5);
  near(t.evR, 0.4 * 2 - 0.6);
  near(t.ev, 0.4 * 95 - 0.6 * 55);
  const eq = tradePlan({ side: "short", entry: 100, stop: 110, targets: [{ price: 90 }, { price: 70 }] });
  assert.deepEqual(eq.targets.map((x) => x.share), [50, 50]);
  near(eq.ratio, 2);
  assert.equal(eq.loss, null);
  assert.equal(tradePlan({ side: "long", entry: 100, stop: 105, targets: [{ price: 110 }] }), null, "a stop above a long's entry");
  assert.equal(tradePlan({ entry: 100, stop: 95, targets: [{ price: 110 }, { price: 90 }] }), null, "a target on the losing side");
});

test("SIP with a starting sum, inflation and a goal; lump-sum goals", () => {
  const s = sip({ monthly: 1000, annualPct: 12, years: 10, initial: 10000, inflationPct: 5 });
  near(s.value - 10000 * 1.01 ** 120, 232339.08, 0.01);
  near(s.real, s.value / 1.05 ** 10);
  assert.equal(s.rows.length, 10);
  near(s.rows[0].paid, 10000 + 12000);
  near(s.rows[1].paid, 12000);
  const g = sipGoal({ target: 232339.08, annualPct: 12, years: 10 });
  near(g.monthly, 1000, 0.001);
  assert.deepEqual(sipGoal({ target: 100, annualPct: 12, years: 10, initial: 1000 }), { monthly: 0, reached: true });
  const c = compound({ amount: 100000, annualPct: 10, years: 3, inflationPct: 2 });
  assert.deepEqual(c.rows.map((r) => Math.round(r.value)), [110000, 121000, 133100]);
  near(c.doubling, Math.log(2) / Math.log(1.1));
  const goal = compoundGoal({ target: 133100, amount: 100000, annualPct: 10, years: 3 });
  near(goal.amount, 100000, 1e-6);
  near(goal.ratePct, 10, 1e-9);
});

test("CAGR from dates and with income; a currency return in money", () => {
  const c = cagr({ start: 100, end: 110, income: 11, from: "2024-01-01", to: "2026-01-01" });
  near(c.years, 731 / 365.25);
  near(c.multiple, 1.21);
  near(c.cagr, (1.21 ** (365.25 / 731) - 1) * 100);
  assert.deepEqual(c.rows.map((r) => r.year), [1, 2], "a whole year at 1 and 2 (the span is a day past two years)");
  const x = currencyReturn({ buy: 100, sell: 110, rateBuy: 80, rateSell: 84, amount: 8000, years: 2 });
  near(x.totalPct, 15.5);
  near(x.crossPct, 0.5);
  near(x.value, 9240);
  near(x.fromPrice + x.fromRate + x.fromBoth, x.gain);
  near(x.yearlyPct, (1.155 ** 0.5 - 1) * 100);
});

test("trading charges split by side, with a commission cap", () => {
  const c = tradeCharges({ market: "IN-intraday", buy: 1000, sell: 1010, qty: 100, commissionPct: 0.03, commissionMax: 20, date: "2026-12-23" });
  const comm = c.lines.find((l) => l.name === "Commission");
  assert.deepEqual([comm.buy, comm.sell], [20, 20], "0.03% of 1 lakh is 30, capped at 20");
  const stt = c.lines.find((l) => l.name === "Securities transaction tax");
  assert.equal(stt.buy, 0);
  near(stt.sell, 0.00025 * 101000);
  near(c.buyTotal + c.sellTotal, c.total);
  near(c.pctOfTurnover, (c.total / 201000) * 100);
  const gst = c.lines.find((l) => l.name === "GST");
  near(gst.buy, 0.18 * (20 + 0.0000307 * 100000 + 0.000001 * 100000));
});

test("SWP: withdrawals from a corpus, how long it lasts and the most it can take", () => {
  // no growth: 120,000 at 1,000 a month lasts exactly 120 months
  const flat = swp({ corpus: 120000, monthly: 1000, annualPct: 0, years: 20 });
  assert.deepEqual([flat.ranOut, flat.withdrawn, flat.value, flat.rows.length], [120, 120000, 0, 10]);
  // growth that covers the withdrawal: the corpus stays put and never runs out
  const even = swp({ corpus: 1200000, monthly: 10000, annualPct: 10, years: 10 });
  near(even.value, 1200000, 1e-3);
  assert.equal(even.ranOut, null);
  assert.deepEqual(swpLasts({ corpus: 1200000, monthly: 10000, annualPct: 10 }), { months: null, forever: true });
  assert.equal(swpLasts({ corpus: 120000, monthly: 1000, annualPct: 0 }).months, 120);
  // a step-up runs it out sooner
  assert.ok(swpLasts({ corpus: 1200000, monthly: 10000, annualPct: 10, stepUpPct: 10 }).months < 1200);
  // the most it can take: 0% growth over 10 years = corpus ÷ 120; at 12% it matches the annuity formula
  near(swpMax({ corpus: 120000, annualPct: 0, years: 10 }).monthly, 1000);
  const r = 0.01, n = 120, P = 1000000;
  near(swpMax({ corpus: P, annualPct: 12, years: 10 }).monthly, (P * r) / (1 - (1 + r) ** -n), 1e-6);
  // and taking that amount leaves what was asked
  const m = swpMax({ corpus: P, annualPct: 12, years: 10, stepUpPct: 5, leave: 200000 }).monthly;
  near(swp({ corpus: P, monthly: m, annualPct: 12, years: 10, stepUpPct: 5 }).value, 200000, 1e-4);
  for (const bad of [{ corpus: 0, monthly: 1, annualPct: 5, years: 1 }, { corpus: 1, monthly: "", annualPct: 5, years: 1 }, { corpus: 1, monthly: 1, annualPct: 5, years: 0 }])
    assert.equal(swp(bad), null);
  assert.equal(swpMax({ corpus: 1000, annualPct: 0, years: 1, leave: 5000 }), null);
});

test("XIRR of money put in and taken out on different dates", () => {
  // one year apart, 100 in and 110 out: 10%
  near(xirr([{ date: "2025-01-01", amount: -100 }, { date: "2026-01-01", amount: 110 }]).ratePct, 10, 1e-6);
  // two years: 100 → 121 is 10% a year
  near(xirr([{ date: "2024-01-01", amount: -100 }, { date: "2026-01-01", amount: 121 }]).ratePct, (1.21 ** (365 / 731) - 1) * 100, 1e-6);
  // the rate makes the dated flows add up to zero
  const flows = [{ date: "2022-01-10", amount: -50000 }, { date: "2023-03-15", amount: -30000 }, { date: "2025-02-01", amount: 10000 }, { date: "2026-12-24", amount: 120000 }, { date: "", amount: 5 }];
  const x = xirr(flows);
  const t0 = Date.parse("2022-01-10");
  near(flows.slice(0, 4).reduce((s, f) => s + f.amount / (1 + x.ratePct / 100) ** ((Date.parse(f.date) - t0) / 86400000 / 365), 0), 0, 1e-4);
  assert.deepEqual([x.invested, x.received, x.gain, x.from, x.to], [80000, 130000, 50000, "2022-01-10", "2026-12-24"]);
  // a loss
  assert.ok(xirr([{ date: "2025-01-01", amount: -100 }, { date: "2026-01-01", amount: 80 }]).ratePct < 0);
  for (const bad of [[{ date: "2025-01-01", amount: -100 }], [{ date: "2025-01-01", amount: -100 }, { date: "2025-01-01", amount: 120 }], []])
    assert.equal(xirr(bad), null);
});
