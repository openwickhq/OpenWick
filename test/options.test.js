// Option chains: the math (public/lib/options-math.js) and reading Yahoo's and Deribit's answers (lib/options.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { bsPrice, greeks, impliedVol, maxPain, chainSummary, normCdf } from "../public/lib/options-math.js";
import { optionSource, parseInstrument, parseDeribit, parseYahoo } from "../lib/options.js";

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
  assert.equal(optionSource("YAHOO:RELIANCE.NS"), null);
  assert.equal(optionSource("YAHOO:^NSEI"), null);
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

test("Yahoo's chain gets volatility and Greeks worked out from the bid/ask middle", () => {
  const now = Date.UTC(2027, 0, 4, 15);
  const expiry = Date.UTC(2027, 1, 19) / 1000;
  const T = (expiry + 21 * 3600 - now / 1000) / (365 * 86400);
  const callMid = bsPrice("call", 200, 200, T, 0.3, 0.04);
  const j = { optionChain: { result: [{ expirationDates: [expiry, expiry + 7 * 86400], quote: { regularMarketPrice: 200, currency: "USD", regularMarketTime: now / 1000 }, options: [{ expirationDate: expiry,
    calls: [{ contractSymbol: "X270219C00200000", strike: 200, bid: callMid - 0.1, ask: callMid + 0.1, lastPrice: 9, volume: 10, openInterest: 100, impliedVolatility: 0.00001 }],
    puts: [{ contractSymbol: "X270219P00210000", strike: 210, bid: 0, ask: 0, lastPrice: 14, volume: 2, openInterest: 40, impliedVolatility: 0.28 }] }] }] } };
  const c = parseYahoo(j, "US:X", now);
  assert.deepEqual([c.source, c.delayed, c.underlying, c.expiries.length, c.rows.length], ["Yahoo", true, 200, 2, 2]);
  near(c.rows[0].call.iv, 0.3, 1e-3, "from the middle, not Yahoo's broken 0.00001");
  near(c.rows[1].put.iv, impliedVol(14, "put", 200, 210, T, 0.04), 1e-9, "no bid/ask: from the last trade, which is the mark shown");
  assert.equal(c.rows[1].put.mark, 14);
  assert.equal(c.rows[1].put.itm, true);
  assert.throws(() => parseYahoo({ optionChain: { result: [{ expirationDates: [] }] } }, "US:X"), /No options/);
});
