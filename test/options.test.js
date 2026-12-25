// Option chains: the math (public/lib/options-math.js) and reading Yahoo's and Deribit's answers (lib/options.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { bsPrice, greeks, impliedVol, maxPain, chainSummary, normCdf, payoffAt, valueAt, strategyStats } from "../public/lib/options-math.js";
import { optionSource, parseInstrument, parseDeribit, parseYahoo, parseNse, nseExpiry } from "../lib/options.js";

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg}: ${a} vs ${b}`);

test("Black-Scholes prices and Greeks match the textbook values", () => {
  near(normCdf(0), 0.5, 1e-7, "N(0)");
  near(normCdf(1.96), 0.975, 1e-4, "N(1.96)");
  // S 100, K 100, one year, 20% volatility, 5% rate (Hull's example values).
  near(bsPrice("call", 100, 100, 1, 0.2, 0.05), 10.4506, 1e-3, "call");
  near(bsPrice("put", 100, 100, 1, 0.2, 0.05), 5.5735, 1e-3, "put");
  // Put-call parity: C - P = S - K e^(-rT).
  near(bsPrice("call", 100, 110, 0.5, 0.3, 0.04) - bsPrice("put", 100, 110, 0.5, 0.3, 0.04), 100 - 110 * Math.exp(-0.02), 1e-9, "parity");
  const g = greeks("call", 100, 100, 1, 0.2, 0.05);
  near(g.delta, 0.6368, 1e-3, "delta");
  near(g.gamma, 0.01876, 1e-4, "gamma");
  near(g.vega, 0.3752, 1e-3, "vega per point");
  near(g.theta, -6.414 / 365, 1e-4, "theta per day");
  near(greeks("put", 100, 100, 1, 0.2, 0.05).delta, 0.6368 - 1, 1e-3, "put delta");
  assert.equal(greeks("call", 100, 100, 0, 0.2), null);
  assert.equal(bsPrice("call", 100, 90, 0, 0.2), 10);
});

test("implied volatility comes back from a price, and isn't made up for impossible prices", () => {
  for (const [type, K, sigma] of [["call", 95, 0.18], ["put", 105, 0.6], ["call", 130, 1.2]]) {
    const p = bsPrice(type, 100, K, 0.25, sigma, 0.04);
    near(impliedVol(p, type, 100, K, 0.25, 0.04), sigma, 1e-4, `${type} ${K}`);
  }
  assert.equal(impliedVol(5, "call", 100, 90, 0.25), null, "under intrinsic value");
  assert.equal(impliedVol(150, "call", 100, 90, 0.25), null, "more than the stock");
  assert.equal(impliedVol(0, "call", 100, 90, 0.25), null);
});

test("max pain and the chain summary", () => {
  const rows = [
    { strike: 90, call: { oi: 100, volume: 10, iv: 0.3 }, put: { oi: 500, volume: 50, iv: 0.35 } },
    { strike: 100, call: { oi: 300, volume: 30, iv: 0.25 }, put: { oi: 300, volume: 20, iv: 0.27 } },
    { strike: 110, call: { oi: 600, volume: 40, iv: 0.22 }, put: { oi: 50, volume: 5, iv: 0.3 } },
  ];
  // At 100: calls pay 100*10 = 1000, puts pay 50*10 = 500 -> 1500; at 90: 300*10+600*20 = 15000; at 110: 100*20+300*10 + 500*20+300*10 ... more.
  assert.equal(maxPain(rows), 100);
  const s = chainSummary(rows, 101, 30 / 365);
  assert.deepEqual([s.callOi, s.putOi, s.atmStrike, s.maxPain], [1000, 850, 100, 100]);
  near(s.pcrOi, 0.85, 1e-9, "put/call");
  near(s.atmIv, 0.26, 1e-9, "ATM volatility");
  near(s.expectedMove, 101 * 0.26 * Math.sqrt(30 / 365), 1e-9, "expected move");
  assert.equal(maxPain([]), null);
});

test("each symbol's options come from the right place", () => {
  assert.deepEqual(optionSource("US:AAPL"), { source: "Yahoo", ticker: "AAPL" });
  assert.deepEqual(optionSource("YAHOO:^GSPC"), { source: "Yahoo", ticker: "^SPX" });
  assert.deepEqual(optionSource("BINANCE:BTCUSDT"), { source: "Deribit", coin: "BTC" });
  assert.deepEqual(optionSource("BINANCE:ETHUSDT.P"), { source: "Deribit", coin: "ETH" });
  assert.equal(optionSource("BINANCE:SOLUSDT"), null);
  assert.deepEqual(optionSource("YAHOO:RELIANCE.NS"), { source: "NSE", nse: "RELIANCE", type: "Equity" });
  assert.deepEqual(optionSource("YAHOO:M&M.NS"), { source: "NSE", nse: "M&M", type: "Equity" });
  assert.deepEqual(optionSource("YAHOO:^NSEI"), { source: "NSE", nse: "NIFTY", type: "Indices" });
  assert.deepEqual(optionSource("YAHOO:^NSEBANK"), { source: "NSE", nse: "BANKNIFTY", type: "Indices" });
  assert.equal(optionSource("YAHOO:RELIANCE.BO"), null);
  assert.equal(optionSource("YAHOO:SHEL.L"), null);
  assert.equal(optionSource(""), null);
});

test("Deribit's list becomes one expiry's chain in dollars", () => {
  assert.deepEqual(parseInstrument("BTC-29JAN27-36000-P"), { expiry: Date.UTC(2027, 0, 29, 8) / 1000, strike: 36000, type: "put" });
  assert.equal(parseInstrument("BTC-PERPETUAL"), null);
  const now = Date.UTC(2027, 0, 1);
  const list = [
    { instrument_name: "BTC-29JAN27-50000-C", underlying_price: 50000, estimated_delivery_price: 49900, mark_price: 0.05, bid_price: 0.049, ask_price: 0.051, open_interest: 12.5, volume: 3, mark_iv: 50 },
    { instrument_name: "BTC-29JAN27-50000-P", underlying_price: 50000, estimated_delivery_price: 49900, mark_price: 0.048, bid_price: null, ask_price: 0.05, open_interest: 8, volume: 1, mark_iv: 52 },
    { instrument_name: "BTC-26FEB27-60000-C", underlying_price: 51000, mark_price: 0.03, open_interest: 1, mark_iv: 55 },
    { instrument_name: "BTC-25DEC26-40000-C", underlying_price: 50000, mark_price: 0.2, open_interest: 1, mark_iv: 55 },
  ];
  const c = parseDeribit(list, "BINANCE:BTCUSDT", "BTC", null, now);
  assert.equal(c.expiries.length, 2, "an expired one is left out");
  assert.equal(c.expiry, Date.UTC(2027, 0, 29, 8) / 1000);
  assert.deepEqual([c.underlying, c.spot, c.rows.length], [50000, 49900, 1]);
  const { call, put } = c.rows[0];
  assert.deepEqual([call.mark, call.bid, call.oi, call.iv], [2500, 2450, 12.5, 0.5]);
  assert.equal(put.bid, null);
  near(call.delta, 0.5, 0.05, "ATM call delta");
  assert.equal(parseDeribit(list, "BINANCE:BTCUSDT", "BTC", Date.UTC(2027, 1, 26, 8) / 1000, now).rows[0].strike, 60000);
});

test("Yahoo's chain gets volatility and Greeks from the bid/ask middle, never from a stale trade", () => {
  const now = Date.UTC(2027, 0, 4, 15);
  const expiry = Date.UTC(2027, 1, 19) / 1000;
  const T = (expiry + 21 * 3600 - now / 1000) / (365 * 86400); // 16:00 New York in winter
  const callMid = bsPrice("call", 200, 200, T, 0.3, 0.04);
  const j = { optionChain: { result: [{ expirationDates: [expiry, expiry + 7 * 86400], quote: { regularMarketPrice: 200, currency: "USD", regularMarketTime: now / 1000 }, options: [{ expirationDate: expiry,
    calls: [{ contractSymbol: "X270219C00200000", strike: 200, bid: callMid - 0.1, ask: callMid + 0.1, lastPrice: 9, volume: 10, openInterest: 100, impliedVolatility: 0.00001 }],
    puts: [{ contractSymbol: "X270219P00210000", strike: 210, bid: 0, ask: 0, lastPrice: 14, volume: 2, openInterest: 40, impliedVolatility: 0.28 }] }] }] } };
  const c = parseYahoo(j, "US:X", now);
  assert.deepEqual([c.source, c.delayed, c.underlying, c.expiries.length, c.rows.length], ["Yahoo", true, 200, 2, 2]);
  near(c.rows[0].call.iv, 0.3, 1e-3, "from the middle, not Yahoo's broken 0.00001");
  assert.equal(c.expiresAt, expiry + 21 * 3600);
  assert.deepEqual([c.rows[1].put.iv, c.rows[1].put.delta, c.rows[1].put.mark, c.rows[1].put.stale], [null, null, 14, true], "no bid/ask: the last trade is shown, but no volatility from it");
  assert.equal(c.rows[1].put.itm, true);
  assert.throws(() => parseYahoo({ optionChain: { result: [{ expirationDates: [] }] } }, "US:X"), /No options/);
});

test("NSE's chain keeps its volatility, works out Greeks and keeps the change in open interest", () => {
  const expiry = nseExpiry("29-Dec-2026");
  assert.equal(expiry, Date.UTC(2026, 11, 29, 10) / 1000);
  assert.equal(nseExpiry("2026-12-29"), null);
  const now = Date.UTC(2026, 11, 24, 10);
  const j = { records: { underlyingValue: 25280.4, timestamp: "24-Dec-2026 15:45:00", data: [
    { strikePrice: 25300, CE: { identifier: "OPTIDXNIFTY29-12-2026CE25300.00", buyPrice1: 93, sellPrice1: 94.75, lastPrice: 95, impliedVolatility: 7.8, openInterest: 117022, changeinOpenInterest: 77947, totalTradedVolume: 900000 },
      PE: { buyPrice1: 0, sellPrice1: 0, lastPrice: 120, impliedVolatility: 0, openInterest: 50, changeinOpenInterest: -2627.2, totalTradedVolume: 3 } },
    { strikePrice: 25200, CE: { buyPrice1: 150, sellPrice1: 152, impliedVolatility: 8.4, openInterest: 10 } },
  ] } };
  const c = parseNse(j, "YAHOO:^NSEI", [expiry], expiry, now);
  assert.deepEqual([c.source, c.currency, c.underlying, c.rows.map((r) => r.strike)], ["NSE", "INR", 25280.4, [25200, 25300]]);
  assert.equal(c.asOf, Date.UTC(2026, 11, 24, 10, 15), "15:45 India time");
  const { call, put } = c.rows[1];
  assert.deepEqual([call.mark, call.oiChange, call.itm, c.expiresAt], [93.875, 77947, false, expiry]);
  // No put quotes, so no parity forward: S e^(rT). The put is out of the money there but has no quote,
  // so the call's middle sets the strike's volatility, for both sides.
  near(c.forward, 25280.4 * Math.exp(0.065 * (expiry - now / 1000) / (365 * 86400)), 1e-6, "forward");
  near(call.iv, impliedVol(93.875, "call", 25280.4, 25300, (expiry - now / 1000) / (365 * 86400), 0.065, c.carry), 1e-12, "from the middle");
  near(call.delta, 0.49, 0.05, "ATM call delta");
  assert.deepEqual([put.mark, put.stale, put.iv], [120, true, call.iv]);
  assert.equal(c.rows[0].put, null);
  assert.throws(() => parseNse({ records: { data: [] } }, "YAHOO:^NSEI", [], expiry), /No options/);
});

test("a strategy's cost, best and worst case and breakevens", () => {
  const C = (strike, qty, price) => ({ type: "call", strike, qty, price, iv: 0.3 }), P = (strike, qty, price) => ({ type: "put", strike, qty, price, iv: 0.3 });
  assert.deepEqual(strategyStats([C(100, 1, 5)]), { cost: 5, maxProfit: null, maxLoss: -5, breakevens: [105] });
  assert.deepEqual(strategyStats([C(100, -2, 3)]), { cost: -6, maxProfit: 6, maxLoss: null, breakevens: [103] });
  assert.deepEqual(strategyStats([P(100, -1, 4)]), { cost: -4, maxProfit: 4, maxLoss: -96, breakevens: [96] });
  assert.deepEqual(strategyStats([C(100, 1, 5), C(110, -1, 2)]), { cost: 3, maxProfit: 7, maxLoss: -3, breakevens: [103] });
  assert.deepEqual(strategyStats([C(100, 1, 5), P(100, 1, 4)]), { cost: 9, maxProfit: null, maxLoss: -9, breakevens: [91, 109] });
  assert.deepEqual(strategyStats([P(90, 1, 1), P(95, -1, 2.5), C(105, -1, 2.5), C(110, 1, 1)]), { cost: -3, maxProfit: 3, maxLoss: -2, breakevens: [92, 108] });
  assert.equal(strategyStats([]), null);
  assert.equal(payoffAt([C(100, 1, 5), C(110, -1, 2)], 120), 7);
  // Before expiry the value is the Black-Scholes price less what was paid; at expiry, the payoff.
  near(valueAt([C(100, 1, 5)], 100, 0.25, 0.04), bsPrice("call", 100, 100, 0.25, 0.3, 0.04) - 5, 1e-12, "today");
  assert.equal(valueAt([C(100, 1, 5)], 120, 0), 15);
});

test("the forward comes from put-call parity, so dividends needn't be guessed", async () => {
  const { parityForward, withVolatility, usClose } = await import("../lib/options.js");
  // A market priced with a 2% dividend yield: the forward is S e^((r-q)T), and every strike's call and
  // put give back the same 25% volatility, from the out-of-the-money side.
  const S = 100, T = 0.5, r = 0.04, q = 0.02, sig = 0.25;
  const quote = (type, K) => { const p = bsPrice(type, S, K, T, sig, r, q); return { bid: p - 0.01, ask: p + 0.01, mid: p, mark: p }; };
  const rows = [90, 95, 100, 105, 110].map((K) => ({ strike: K, call: quote("call", K), put: quote("put", K) }));
  near(parityForward(rows, S, T, r), S * Math.exp((r - q) * T), 1e-9, "forward");
  const { carry } = withVolatility(rows, S, T, r);
  near(carry, q, 1e-9, "the dividend yield it implies");
  for (const x of rows) {
    near(x.call.iv, sig, 1e-6, `${x.strike} call`);
    assert.equal(x.put.iv, x.call.iv);
    near(x.call.delta, greeks("call", S, x.strike, T, sig, r, q).delta, 1e-6, "delta");
  }
  // A quote wider than its time value says nothing about volatility: none is read from it.
  const wide = [{ strike: 100, call: { bid: 0.5, ask: 9, mid: 4.75 }, put: { bid: 0.5, ask: 9, mid: 4.75 } }];
  withVolatility(wide, S, T, r);
  assert.equal(wide[0].call.iv, null);
  // 16:00 New York: 21:00 UTC in winter, 20:00 UTC in summer.
  assert.equal(usClose(Date.UTC(2027, 0, 15) / 1000), Date.UTC(2027, 0, 15, 21) / 1000);
  assert.equal(usClose(Date.UTC(2027, 6, 16) / 1000), Date.UTC(2027, 6, 16, 20) / 1000);
});

test("theta per day is never more than the time value left", () => {
  // A cheap put a day from expiry: the textbook rate says it loses more than it's worth in a day.
  const S = 49400, K = 46000, T = 1.2 / 365, sig = 0.9;
  const price = bsPrice("put", S, K, T, sig);
  const g = greeks("put", S, K, T, sig);
  assert.ok(g.theta >= -price - 1e-12 && g.theta < 0, `${g.theta} vs ${price}`);
  near(g.theta, -price, 1e-9, "capped at its whole value");
  // Long-dated, the cap doesn't touch it: Hull's example keeps its textbook theta (checked above).
});
