// Position sizing on the long and short position tools (public/js/position-size.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanSizing, parseAmount, readSizing, qtyDigits, moneyOf, positionSize, fmtQty, fmtMoney } from "../public/js/position-size.js";

const close = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

test("percentage risk: 1% of 10,000 over a 2.50 stop is 40 shares", () => {
  const r = positionSize({ entry: 100, stop: 97.5, target: 105, account: 10000, risk: 1, riskUnit: "percent" });
  assert.equal(r.riskAmount, 100);
  assert.equal(r.qty, 40);
  assert.ok(close(r.atStop, 100));
  assert.ok(close(r.atTarget, 200));
  assert.equal(r.cost, 4000);
  assert.equal(r.exceeds, false);
});

test("fixed-amount risk, and whole shares rounded down", () => {
  const r = positionSize({ entry: 100, stop: 97, target: 106, account: 10000, risk: 250, riskUnit: "amount" });
  assert.equal(r.riskAmount, 250);
  assert.equal(r.qty, 83); // 83.33 shares, never rounded up
  assert.ok(close(r.atStop, 249));
  assert.ok(close(r.atTarget, 498));
  // Too little risk for one share: 0, shown as such.
  assert.equal(positionSize({ entry: 500, stop: 400, account: 1000, risk: 5 }).qty, 0);
});

test("a short position: the stop above the entry, the target below", () => {
  const r = positionSize({ entry: 200, stop: 210, target: 170, account: 50000, risk: 2, riskUnit: "percent" });
  assert.equal(r.riskAmount, 1000);
  assert.equal(r.qty, 100);
  assert.ok(close(r.atStop, 1000));
  assert.ok(close(r.atTarget, 3000));
  assert.equal(r.cost, 20000);
});

test("zero, negative or missing inputs give no size", () => {
  const base = { entry: 100, stop: 95, target: 110, account: 10000, risk: 1 };
  for (const bad of [{ account: 0 }, { account: -5 }, { risk: 0 }, { risk: -1 }, { account: NaN }, { risk: "x" },
    { account: undefined }, { risk: 101 }, { risk: 20000, riskUnit: "amount" }, { entry: NaN }, { stop: undefined }])
    assert.equal(positionSize({ ...base, ...bad }), null, JSON.stringify(bad));
  assert.equal(positionSize({ ...base, target: undefined }).atTarget, null);
});

test("the stop at the entry gives no size", () => {
  assert.equal(positionSize({ entry: 100, stop: 100, target: 110, account: 10000, risk: 1 }), null);
});

test("crypto can be split, stocks and indices trade in whole units", () => {
  assert.equal(qtyDigits("BINANCE:BTCUSDT", 90000), 5);
  assert.equal(qtyDigits("COINBASE:ETH-USD", 3000), 4);
  assert.equal(qtyDigits("BINANCE:DOGEUSDT", 0.15), 0);
  assert.equal(qtyDigits("BINANCE:BTCUSDT", NaN), 0);
  assert.equal(qtyDigits("FX:EURUSD", 1.08), 1);
  assert.equal(qtyDigits("FX:USDJPY", 150), 2); // forex stops at 2
  for (const s of ["US:AAPL", "YAHOO:RELIANCE.NS", "YAHOO:^NSEI", "YAHOO:7203.T", "CSV:mine", ""]) assert.equal(qtyDigits(s, 90000), 0, s);
  // 1% of 10,000 USDT over a 1,500 stop on BTC: 0.06666 BTC, rounded down to 5 decimals.
  const btc = positionSize({ entry: 90000, stop: 88500, target: 93000, account: 10000, risk: 1, digits: qtyDigits("BINANCE:BTCUSDT", 90000) });
  assert.equal(btc.qty, 0.06666);
  assert.ok(btc.atStop <= 100 && close(btc.atStop, 99.99));
  // The same numbers on a stock: no share at all.
  assert.equal(positionSize({ entry: 90000, stop: 88500, account: 10000, risk: 1, digits: 0 }).qty, 0);
});

test("a stop close to the entry can cost more than the account: still sized, and flagged", () => {
  const r = positionSize({ entry: 100, stop: 99.9, target: 100.2, account: 10000, risk: 1 });
  assert.equal(r.qty, 1000);
  assert.equal(r.cost, 100000);
  assert.equal(r.exceeds, true);
});

test("London prices in pence: amounts in pounds", () => {
  assert.deepEqual(moneyOf("GBX"), { code: "GBP", unit: 0.01 });
  assert.deepEqual(moneyOf("USD"), { code: "USD", unit: 1 });
  assert.deepEqual(moneyOf(null), { code: "", unit: 1 });
  // 1% of 10,000 GBP over a 20p stop: 500 shares, 200 GBP at a 40p target, 2,500 GBP to buy.
  const r = positionSize({ entry: 500, stop: 480, target: 540, account: 10000, risk: 1, unit: 0.01 });
  assert.equal(r.qty, 500);
  assert.ok(close(r.atTarget, 200));
  assert.ok(close(r.cost, 2500));
});

test("sizing values saved on a drawing are checked when read back", () => {
  assert.deepEqual(cleanSizing({ account: 10000, risk: 1, riskUnit: "percent" }), { account: 10000, risk: 1, riskUnit: "percent" });
  assert.deepEqual(cleanSizing({ account: "5000", risk: "50", riskUnit: "amount" }), { account: 5000, risk: 50, riskUnit: "amount" });
  assert.deepEqual(cleanSizing({ account: 5000, risk: 1, riskUnit: "odd" }), { account: 5000, risk: 1, riskUnit: "percent" });
  for (const bad of [null, undefined, {}, { type: "long", points: [] }, { account: 1000 }, { account: Infinity, risk: 1 }, { account: 100, risk: 200, riskUnit: "amount" }])
    assert.equal(cleanSizing(bad), null, JSON.stringify(bad));
});

test("what's typed in the sizing box", () => {
  assert.equal(parseAmount("10000"), 10000);
  assert.equal(parseAmount(" 10,000 "), 10000);
  assert.equal(parseAmount("1,234,567.5"), 1234567.5);
  assert.equal(parseAmount("10 000"), 10000);
  assert.equal(parseAmount("2,5"), 2.5);
  assert.equal(parseAmount(".5"), 0.5);
  assert.equal(parseAmount(""), null);
  for (const bad of ["-5", "abc", "1e3", "1.2.3", "10,00,0"]) assert.ok(Number.isNaN(parseAmount(bad)), bad);
  assert.deepEqual(readSizing({ account: "", risk: "1", riskUnit: "percent" }), { off: true });
  assert.deepEqual(readSizing({ account: "10000", risk: "1", riskUnit: "percent" }), { sizing: { account: 10000, risk: 1, riskUnit: "percent" } });
  assert.deepEqual(readSizing({ account: "10000", risk: "150", riskUnit: "amount" }), { sizing: { account: 10000, risk: 150, riskUnit: "amount" } });
  assert.deepEqual(readSizing({ account: "0", risk: "1" }), { error: "account" });
  assert.deepEqual(readSizing({ account: "-100", risk: "1" }), { error: "account" });
  assert.deepEqual(readSizing({ account: "ten", risk: "1" }), { error: "account" });
  assert.deepEqual(readSizing({ account: "1000", risk: "" }), { error: "risk" });
  assert.deepEqual(readSizing({ account: "1000", risk: "0" }), { error: "risk" });
  assert.deepEqual(readSizing({ account: "1000", risk: "101", riskUnit: "percent" }), { error: "risk" });
  assert.deepEqual(readSizing({ account: "1000", risk: "1001", riskUnit: "amount" }), { error: "risk" });
});

test("quantities and amounts as text", () => {
  assert.equal(fmtQty(40, 0, "en-US"), "40");
  assert.equal(fmtQty(0.06666, 5, "en-US"), "0.06666");
  assert.equal(fmtQty(0.5, 5, "en-US"), "0.5");
  assert.equal(fmtQty(12345, 0, "en-US"), "12,345");
  assert.equal(fmtMoney(1234.4, "USD", "en-US"), "1,234 USD");
  assert.equal(fmtMoney(99.99, "USDT", "en-US"), "99.99 USDT");
  assert.equal(fmtMoney(0.012345, "BTC", "en-US"), "0.0123 BTC");
  assert.equal(fmtMoney(250, "", "en-US"), "250.00");
  assert.equal(fmtMoney(0, "INR", "en-US"), "0 INR");
  assert.equal(fmtMoney(NaN, "USD"), "—");
});

import { paperTicket } from "../public/js/position-size.js";

test("paper ticket: the order type fills at the plan's entry from where the price is now", () => {
  const long = { dir: 1, entry: 100, stop: 95, target: 110 };
  assert.equal(paperTicket({ ...long, current: 104 }).type, "limit"); // price comes back down to buy
  assert.equal(paperTicket({ ...long, current: 97 }).type, "stop"); // price breaks up through it
  assert.equal(paperTicket({ ...long, current: 100.03 }).type, "market"); // already there
  assert.equal(paperTicket({ ...long }).type, "market"); // no current price known
  const short = { dir: -1, entry: 100, stop: 105, target: 90 };
  assert.equal(paperTicket({ ...short, current: 96 }).type, "limit"); // price rallies up to sell
  assert.equal(paperTicket({ ...short, current: 103 }).type, "stop"); // price breaks down through it
  assert.equal(paperTicket({ ...short, current: 96 }).side, "sell");
  assert.equal(paperTicket({ ...long, current: 96 }).side, "buy");
});

test("paper ticket: stop and target as percentages from the entry, amount from the sized quantity", () => {
  const t = paperTicket({ dir: 1, entry: 250, stop: 240, target: 275.5, current: 250, qty: 12 });
  assert.deepEqual(t, { side: "buy", type: "market", price: 250, sl: 4, tp: 10.2, amount: 3000 });
  const s = paperTicket({ dir: -1, entry: 3, stop: 3.1, target: 2.7, current: 3 });
  assert.equal(s.sl, 3.3333);
  assert.equal(s.tp, 10);
  assert.equal(s.amount, null); // without sizing the ticket keeps its own amount
  assert.equal(paperTicket({ dir: 1, entry: 100, stop: NaN, target: 110 }), null);
  assert.equal(paperTicket({ dir: 1, entry: 0, stop: 95, target: 110 }), null);
});
