// Portfolio from transactions (public/lib/ledger.js): average cost, splits, partial sells, several
// currencies, dividends, cash accounts, value over time, XIRR and time-weighted return.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  holdingsOf, summary, splitList, splitFactor, splitsFromEvents, createBook, timeline, timelineDays, twr, xirrOf,
  unitFactor, dayOf, holdingSymbol, ownCurrency, usable,
} from '../public/lib/ledger.js';

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} is not ${b}`);
const T = (date, side, symbol, more = {}) => ({ date, side, symbol, account: 'a1', ...more });
const buy = (date, symbol, qty, price, more = {}) => T(date, 'buy', symbol, { qty, price, ...more });
const sell = (date, symbol, qty, price, more = {}) => T(date, 'sell', symbol, { qty, price, ...more });
const USD = { USD: 1, USDT: 1, GBP: 1.25, GBX: 0.0125, JPY: 0.0067, INR: 0.012, EUR: 1.1, HKD: 0.128 };
const flat = (cur) => USD[cur] ?? null;

test('split ratios read as new shares for old', () => {
  assert.equal(splitFactor('4:1'), 4);
  assert.equal(splitFactor('1:10'), 0.1);
  assert.equal(splitFactor('3/2'), 1.5);
  assert.equal(splitFactor(2), 2);
  assert.equal(splitFactor('x'), null);
  assert.equal(splitFactor('0:1'), null);
  assert.deepEqual(splitsFromEvents([{ time: dayOf('2024-06-10'), kind: 'split', ratio: '10:1' }, { time: dayOf('2024-03-01'), kind: 'dividend', amount: 1 }]), [{ date: '2024-06-10', ratio: '10:1' }]);
});

test('symbols and currencies follow the portfolio', () => {
  assert.equal(holdingSymbol('YAHOO:RELIANCE.NS'), 'RELIANCE');
  assert.equal(holdingSymbol('US:AAPL'), 'US:AAPL');
  assert.equal(holdingSymbol('YAHOO:500325.BO'), 'YAHOO:500325.BO');
  assert.equal(ownCurrency('RELIANCE'), 'INR');
  assert.equal(ownCurrency('YAHOO:SHEL.L'), 'GBX');
  assert.equal(ownCurrency('YAHOO:7203.T'), 'JPY');
  assert.equal(ownCurrency('YAHOO:0700.HK'), 'HKD');
  assert.equal(ownCurrency('YAHOO:SAP.DE'), 'EUR');
  assert.equal(ownCurrency('BINANCE:BTCUSDT'), 'USDT');
  assert.equal(unitFactor('GBP', 'GBX'), 100);
  assert.equal(unitFactor('GBX', 'GBP'), 0.01);
  assert.equal(unitFactor('USD', 'USDT'), 1);
  assert.equal(unitFactor('USD', 'EUR'), null);
});

test('average cost with fees, and a partial sale', () => {
  const tx = [buy('2024-01-02', 'US:AAPL', 10, 100, { fees: 10 }), buy('2024-02-01', 'US:AAPL', 10, 120), sell('2024-03-01', 'US:AAPL', 5, 130, { fees: 5 })];
  const h = holdingsOf(tx);
  assert.equal(h.length, 1);
  assert.equal(h[0].symbol, 'US:AAPL');
  assert.equal(h[0].qty, 15);
  near(h[0].avg, 110.5);
  assert.deepEqual(Object.keys(h[0]), ['symbol', 'qty', 'avg']);
  const s = summary(tx, { rate: flat, prices: { 'US:AAPL': 140 }, today: '2024-04-01' });
  near(s.totals.realised, 5 * 130 - 5 - 5 * 110.5); // 92.5
  near(s.totals.unrealised, 15 * 140 - 15 * 110.5);
  near(s.totals.value, 15 * 140);
  near(s.holdings[0].realisedOwn, 92.5);
});

test('selling everything closes the holding; selling more than held is counted and capped', () => {
  const tx = [buy('2024-01-02', 'US:MSFT', 4, 300), sell('2024-01-10', 'US:MSFT', 4, 310), sell('2024-01-11', 'US:MSFT', 2, 320)];
  assert.deepEqual(holdingsOf(tx), []);
  const s = summary(tx, { rate: flat, today: '2024-02-01' });
  near(s.totals.realised, 40);
  assert.equal(s.notes.oversold, 1);
  assert.equal(s.holdings[0].qty, 0);
});

test('accounts keep their own average; holdings merge across accounts', () => {
  const tx = [buy('2024-01-02', 'US:KO', 10, 50), { ...buy('2024-01-03', 'US:KO', 10, 70), account: 'a2' }, { ...sell('2024-02-01', 'US:KO', 10, 80), account: 'a2' }];
  const s = summary(tx, { rate: flat, prices: { 'US:KO': 80 }, today: '2024-03-01' });
  near(s.totals.realised, 100); // a2's own average of 70, not the pooled 60
  assert.deepEqual(holdingsOf(tx), [{ symbol: 'US:KO', qty: 10, avg: 50 }]);
  assert.deepEqual(s.holdings[0].accounts.sort(), ['a1', 'a2']);
});

test('splits from the price data change units, not cost', () => {
  const tx = [buy('2024-01-02', 'US:NVDA', 10, 400), sell('2024-07-01', 'US:NVDA', 20, 150)];
  const splits = splitList(tx, { 'US:NVDA': [{ date: '2024-06-10', ratio: '4:1' }] });
  const h = holdingsOf(tx, { splits });
  assert.equal(h[0].qty, 20);
  near(h[0].avg, 100);
  const s = summary(tx, { splits, rate: flat, prices: { 'US:NVDA': 120 }, today: '2024-08-01' });
  near(s.totals.realised, 20 * 150 - 20 * 100);
  // Without the split, the sale of 20 would be more than the 10 held.
  assert.equal(summary(tx, { rate: flat, today: '2024-08-01' }).notes.oversold, 1);
});

test('a split row and the same split in the price data count once', () => {
  const tx = [buy('2024-01-02', 'RELIANCE', 10, 2400), T('2024-10-28', 'split', 'RELIANCE', { ratio: '2:1' })];
  const splits = splitList(tx, { RELIANCE: [{ date: '2024-10-28', ratio: '2:1' }] });
  assert.equal(splits.RELIANCE.length, 1);
  assert.deepEqual(holdingsOf(tx, { splits }), [{ symbol: 'RELIANCE', qty: 20, avg: 1200 }]);
  // A split before the first purchase changes nothing.
  assert.deepEqual(holdingsOf([buy('2025-01-02', 'RELIANCE', 10, 1200)], { splits }), [{ symbol: 'RELIANCE', qty: 10, avg: 1200 }]);
  // A reverse split.
  assert.deepEqual(holdingsOf([buy('2024-01-02', 'US:XYZ', 100, 1), T('2024-02-01', 'split', 'US:XYZ', { ratio: '1:10' })], { splits: splitList([T('2024-02-01', 'split', 'US:XYZ', { ratio: '1:10' })]) }), [{ symbol: 'US:XYZ', qty: 10, avg: 10 }]);
});

test('trades on a split day are after the split', () => {
  const tx = [buy('2024-01-02', 'US:AVGO', 1, 1600), buy('2024-07-15', 'US:AVGO', 10, 160)];
  const h = holdingsOf(tx, { splits: splitList(tx, { 'US:AVGO': [{ date: '2024-07-15', ratio: '10:1' }] }) });
  assert.equal(h[0].qty, 20);
  near(h[0].avg, 160);
});

test('London prices in pounds or pence, and several currencies into the home one', () => {
  // Home currency: US dollar. The pound is 1.25 on the purchase and 1.30 on the sale.
  const rate = (cur, d) => (cur === 'GBP' || cur === 'GBX' ? (d < dayOf('2024-06-01') ? 1.25 : 1.3) * (cur === 'GBX' ? 0.01 : 1) : flat(cur));
  const tx = [
    buy('2024-01-02', 'YAHOO:SHEL.L', 100, 25.5, { fees: 5, currency: 'GBP' }), // pounds
    sell('2024-07-01', 'YAHOO:SHEL.L', 50, 2700, { fees: 500, currency: 'GBX' }), // pence
    buy('2024-01-05', 'YAHOO:7203.T', 100, 2800, { currency: 'JPY' }),
    buy('2024-01-05', 'BINANCE:BTCUSDT', 0.5, 40000, { currency: 'USD' }),
  ];
  const h = Object.fromEntries(holdingsOf(tx).map((x) => [x.symbol, x]));
  near(h['YAHOO:SHEL.L'].avg, 2555); // pence, as the portfolio keeps London prices
  assert.equal(h['YAHOO:SHEL.L'].qty, 50);
  near(h['YAHOO:7203.T'].avg, 2800);
  near(h['BINANCE:BTCUSDT'].avg, 40000);
  const s = summary(tx, { rate, prices: { 'YAHOO:SHEL.L': 2800, 'YAHOO:7203.T': 3000, 'BINANCE:BTCUSDT': 50000 }, today: '2024-08-01' });
  const shel = s.holdings.find((x) => x.symbol === 'YAHOO:SHEL.L');
  near(shel.realisedOwn, 50 * 2700 - 500 - 50 * 2555); // 6,750 pence
  near(shel.realisedHome, (50 * 2700 - 500) * 0.013 - 50 * 2555 * 0.0125); // the pound's rise counts in dollars
  near(shel.valueOwn, 50 * 2800);
  near(shel.unrealisedHome, 50 * 2800 * 0.013 - 50 * 2555 * 0.0125);
  near(s.totals.value, 50 * 2800 * 0.013 + 100 * 3000 * 0.0067 + 0.5 * 50000);
  assert.deepEqual(s.notes.missingRates, []);
});

test('a price in another currency than the holding is converted at that day’s rate', () => {
  const s = summary([buy('2024-01-02', 'YAHOO:SAP.DE', 10, 110, { currency: 'USD' })], { rate: flat, prices: { 'YAHOO:SAP.DE': 100 }, today: '2024-02-01' });
  near(s.holdings[0].avgOwn, 100); // 110 dollars = 100 euros at 1.1
  // With no rates (the server), it is counted as unconverted.
  const b = createBook([buy('2024-01-02', 'YAHOO:SAP.DE', 10, 110, { currency: 'USD' })]).advance('2025-01-01');
  assert.equal(b.unconverted, 1);
});

test('dividends: received money counts in the gain and as money taken out', () => {
  const tx = [buy('2023-01-01', 'US:KO', 100, 60), T('2023-06-15', 'dividend', 'US:KO', { amount: 46, fees: 6, currency: 'USD' })];
  const s = summary(tx, { rate: flat, prices: { 'US:KO': 62 }, today: '2024-01-01' });
  near(s.totals.dividends, 40);
  near(s.holdings[0].divOwn, 40);
  near(s.totals.gain, 200 + 40);
  assert.deepEqual(s.flows, [{ date: '2023-01-01', amount: 6000 }, { date: '2023-06-15', amount: -40 }]);
  near(s.totals.invested, 5960);
  assert.ok(s.totals.xirr.ratePct > 3.9 && s.totals.xirr.ratePct < 4.1, String(s.totals.xirr.ratePct));
  // A dividend paid in another currency than the share's.
  const d = summary([buy('2023-01-01', 'YAHOO:SHEL.L', 10, 2500), T('2023-06-15', 'dividend', 'YAHOO:SHEL.L', { amount: 10, currency: 'USD' })], { rate: flat, today: '2024-01-01' });
  near(d.holdings[0].divOwn, 800); // 10 dollars = 8 pounds = 800 pence
  near(d.totals.dividends, 10);
});

test('an account with deposits keeps cash; only deposits and withdrawals are money in and out', () => {
  const tx = [
    T('2024-01-01', 'deposit', '', { amount: 10000, currency: 'USD' }),
    buy('2024-01-02', 'US:AAPL', 10, 150, { fees: 1 }),
    T('2024-02-01', 'dividend', 'US:AAPL', { amount: 2.4, currency: 'USD' }),
    T('2024-03-01', 'fee', '', { amount: 5, currency: 'USD' }),
    sell('2024-04-01', 'US:AAPL', 5, 170, { fees: 1 }),
    T('2024-05-01', 'withdrawal', '', { amount: 1000, currency: 'USD' }),
  ];
  const s = summary(tx, { rate: flat, prices: { 'US:AAPL': 180 }, today: '2024-06-01' });
  near(s.totals.cash, 10000 - 1501 + 2.4 - 5 + 849 - 1000);
  near(s.totals.value, s.totals.cash + 5 * 180);
  assert.deepEqual(s.flows, [{ date: '2024-01-01', amount: 10000 }, { date: '2024-05-01', amount: -1000 }]);
  near(s.totals.fees, 5);
  near(s.totals.realised, 849 - 750.5);
  assert.deepEqual(s.notes.cashAccounts, ['a1']);
});

test('without deposits a standalone fee is money put in', () => {
  const s = summary([buy('2024-01-02', 'US:AAPL', 1, 100), T('2024-03-01', 'fee', 'US:AAPL', { amount: 2, currency: 'USD' })], { rate: flat, prices: { 'US:AAPL': 100 }, today: '2024-04-01' });
  assert.deepEqual(s.flows.map((f) => f.amount), [100, 2]);
  near(s.totals.gain, -2);
  near(s.holdings[0].feesOwn, 2);
});

test('value over time uses split-adjusted closes, and the money put in', () => {
  const tx = [buy('2024-06-03', 'US:NVDA', 10, 1150)];
  const splits = splitList(tx, { 'US:NVDA': [{ date: '2024-06-10', ratio: '10:1' }] });
  // Adjusted closes, as the price data gives them: 115 before the split is 1,150 then.
  const closes = { 'US:NVDA': { times: ['2024-06-03', '2024-06-07', '2024-06-10', '2024-06-11'].map(dayOf), closes: [115, 120, 121, 125] } };
  const days = timelineDays(tx, closes, '2024-06-11');
  assert.deepEqual(days, ['2024-06-03', '2024-06-07', '2024-06-10', '2024-06-11']);
  const pts = timeline(tx, { splits, rate: flat, closes, days });
  assert.deepEqual(pts.map((p) => Math.round(p.value)), [11500, 12000, 12100, 12500]);
  assert.deepEqual(pts.map((p) => p.invested), [11500, 11500, 11500, 11500]);
  assert.equal(pts[0].in, 11500);
});

test('a holding without a price that day counts at its cost', () => {
  const tx = [buy('2024-01-02', 'US:NEW', 10, 20)];
  const pts = timeline(tx, { rate: flat, closes: {}, days: ['2024-01-02', '2024-01-03'] });
  assert.deepEqual(pts.map((p) => [p.value, p.unpriced]), [[200, 1], [200, 1]]);
});

test('time-weighted return chains each day and ignores when money went in', () => {
  const tx = [buy('2024-01-01', 'US:A', 10, 100), buy('2024-01-03', 'US:A', 10, 110), sell('2024-01-04', 'US:A', 20, 121)];
  const closes = { 'US:A': { times: ['2024-01-01', '2024-01-02', '2024-01-03', '2024-01-04'].map(dayOf), closes: [100, 110, 121, 121] } };
  const pts = timeline(tx, { rate: flat, closes, days: ['2024-01-01', '2024-01-02', '2024-01-03', '2024-01-04'] });
  assert.deepEqual(pts.map((p) => p.value), [1000, 1100, 2420, 0]);
  const r = twr(pts);
  near(r.pct, 21);
  assert.equal(r.yearlyPct, null);
  assert.equal(r.from, '2024-01-01');
  // Money taken out on a day counts at its end: a dividend day's growth includes it.
  const d = twr([{ date: '2024-01-01', value: 100, in: 100, out: 0 }, { date: '2024-01-02', value: 100, in: 0, out: 5 }]);
  near(d.pct, 5);
  assert.equal(twr([]), null);
});

test('XIRR from the money put in and taken out and today’s value', () => {
  near(xirrOf([{ date: '2023-01-01', amount: 1000 }], 1100, '2024-01-01').ratePct, 10, 1e-6);
  assert.equal(xirrOf([], 0, '2024-01-01'), null);
});

test('rows that can’t be used are left out', () => {
  assert.equal(usable(buy('2024-01-01', 'US:A', 0, 10)), false);
  assert.equal(usable(buy('2024-1-1', 'US:A', 1, 10)), false);
  assert.equal(usable(T('2024-01-01', 'dividend', '', { amount: 3 })), false);
  assert.equal(usable(T('2024-01-01', 'deposit', '', { amount: 3 })), true);
  assert.equal(usable(T('2024-01-01', 'split', 'US:A', { ratio: 'two' })), false);
  assert.equal(usable({ date: '2024-01-01', side: 'short', symbol: 'US:A', qty: 1, price: 1 }), false);
});

// ---------- the saved file and /api/portfolio (lib/ledger.js) ----------
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
process.env.OW_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ow-ledger-'));
const server = await import('../lib/ledger.js');
const store = await import('../lib/store.js');

test('the saved ledger keeps only sane rows', () => {
  const d = server.clean({
    accounts: [{ id: 'ibkr', name: 'Interactive Brokers', broker: 'ibkr' }, { id: 'bad id!', name: 'x' }],
    txns: [
      buy('2024-01-02', 'us:aapl', 10, 100, { account: 'ibkr', currency: 'usd', fees: -1, note: 'first' }),
      buy('2024-01-02', 'US:AAPL', 0, 100),
      T('2024-01-03', 'dividend', '', { amount: 5 }),
      T('2024-01-03', 'split', 'US:AAPL', { ratio: '4 : 1' }),
      T('2024-01-04', 'deposit', '', { amount: 100, account: 'nope' }),
      { date: '2024-01-05', side: 'short', symbol: 'US:AAPL', qty: 1, price: 1 },
    ],
    splits: { 'US:NVDA': [{ date: '2024-06-10', ratio: '10:1' }, { date: 'x', ratio: '1:1' }] },
    settings: { autoSplits: false },
  });
  assert.deepEqual(d.accounts, [{ id: 'ibkr', name: 'Interactive Brokers', broker: 'ibkr' }]);
  assert.equal(d.txns.length, 3);
  assert.deepEqual({ ...d.txns[0], id: undefined }, { id: undefined, date: '2024-01-02', account: 'ibkr', symbol: 'US:AAPL', side: 'buy', currency: 'USD', qty: 10, price: 100, fees: 1, note: 'first' });
  assert.equal(d.txns[1].ratio, '4:1');
  assert.equal(d.txns[2].account, 'ibkr');
  assert.deepEqual(d.splits, { 'US:NVDA': [{ date: '2024-06-10', ratio: '10:1' }] });
  assert.equal(d.settings.autoSplits, false);
  assert.throws(() => server.clean({}), /txns/);
});

test('/api/portfolio: a snapshot stays as it was; transactions mode gives the same shape', () => {
  const snap = { holdings: [{ symbol: 'RELIANCE', qty: 5, avg: 1200 }], source: 'file.csv · holdings', realised: 10 };
  assert.equal(server.portfolioView(snap), snap);
  const doc = { txns: [buy('2024-01-02', 'US:NVDA', 10, 400), buy('2024-01-03', 'RELIANCE', 2, 1300)], splits: { 'US:NVDA': [{ date: '2024-06-10', ratio: '4:1' }] }, settings: { autoSplits: true } };
  const v = server.portfolioView({ ...snap, mode: 'transactions' }, doc);
  assert.deepEqual(v.holdings, [{ symbol: 'US:NVDA', qty: 40, avg: 100 }, { symbol: 'RELIANCE', qty: 2, avg: 1300 }]);
  assert.equal(v.source, 'transactions');
  assert.equal(v.snapshotCount, 1);
  // Splits from the price data can be turned off (a file already after the split).
  assert.equal(server.portfolioView({ mode: 'transactions', holdings: [] }, { ...doc, settings: { autoSplits: false } }).holdings[0].qty, 10);
});

test('switching modes keeps the snapshot underneath', () => {
  server.saveSnapshot({ holdings: [{ symbol: 'tcs', qty: 3, avg: 3000 }], source: 'typed in' });
  server.save({ accounts: [{ id: 'a1', name: 'Main' }], txns: [buy('2024-01-02', 'US:MSFT', 2, 400)] });
  const t = server.setMode('transactions');
  assert.deepEqual(t.holdings, [{ symbol: 'US:MSFT', qty: 2, avg: 400 }]);
  // A snapshot saved while in transactions mode is kept, and the mode with it.
  const again = server.saveSnapshot({ holdings: [{ symbol: 'TCS', qty: 4, avg: 3000 }] });
  assert.equal(again.mode, 'transactions');
  assert.equal(store.read('portfolio').holdings[0].qty, 4);
  const s = server.setMode('snapshot');
  assert.deepEqual(s.holdings, [{ symbol: 'TCS', qty: 4, avg: 3000 }]);
  assert.equal('mode' in store.read('portfolio'), false);
  assert.throws(() => server.setMode('other'), /snapshot/);
});

// ---------- import ----------
import { readFills } from '../public/lib/journal.js';
import { parseCsv } from '../public/js/holdings-import.js';
import { fillsToTxns, readLedgerRows, readTransactions, isLedgerFile, mergeTxns, toCsv, sideOf } from '../public/lib/ledger.js';
const rowsOf = (text) => parseCsv(text.split('\n').map((l) => l.trim()).join('\n'));

test('a broker file read by the journal’s parsers fills the ledger', () => {
  const rows = rowsOf(`Action,Time,ISIN,Ticker,Name,No. of shares,Price / share,Currency (Price / share),Exchange rate,Total,Currency (Total),Stamp duty reserve tax,ID
    Deposit,2026-11-17 09:00:00,,,,,,,,1000,GBP,,d1
    Market buy,2026-11-18 09:15:00,GB00BP6MXD84,SHEL,Shell,10,2650,GBX,1,265.00,GBP,1.33,EOF1
    Limit sell,2026-11-19 14:00:00,US0378331005,AAPL,Apple,2.5,233.5,USD,0.79,461.20,GBP,,EOF2`);
  const r = readTransactions(rows, { fallbackAccount: 't212', imp: 'i1' });
  assert.equal(r.broker, 'trading212');
  assert.equal(r.skipped.length, 1); // the deposit row, which the trade parser leaves out
  const { txns } = fillsToTxns(readFills(rows).fills, 't212', 'i1');
  assert.deepEqual(r.txns, txns);
  assert.deepEqual(txns[0], { date: '2026-11-18', account: 't212', symbol: 'YAHOO:SHEL.L', side: 'buy', qty: 10, price: 26.5, fees: 1.33, currency: 'GBP', ref: 'EOF1', imp: 'i1' });
  // Pounds in the file, pence in the holding.
  near(holdingsOf(txns.slice(0, 1))[0].avg, 2650 + 13.3);
  // Indian shares keep the portfolio's plain symbol; the date is the exchange's own day.
  const z = fillsToTxns([{ sym: 'YAHOO:TCS.NS', t: Date.UTC(2026, 10, 18, 20, 0) / 1000, side: 1, qty: 1, price: 3000, fee: 0, cur: 'INR' }, { sym: 'NFO:NIFTY26NOVFUT', t: 1, side: 1, qty: 1, price: 1, kind: 'fut' }], 'z');
  assert.deepEqual(z.txns.map((t) => [t.symbol, t.date]), [['TCS', '2026-11-19']]);
  assert.equal(z.skipped, 1);
});

test('the ledger’s own CSV: dividends, splits, fees and cash', () => {
  const rows = rowsOf(`Date,Account,Symbol,Type,Quantity,Price,Amount,Fees,Currency,Ratio,Note
    2024-01-02,Main,NASDAQ:AAPL,Buy,10,185.5,,1,USD,,first
    2024-02-15,Main,NASDAQ:AAPL,Dividend,,,2.4,0.36,USD,,
    2024-06-10,Main,NASDAQ:NVDA,Split,,,,,,10:1,
    2024-03-01,Main,LSE:SHEL,Buy,100,2550,,,GBX,,
    2024-03-04,Main,NSE:TCS,Sell,2,4000,,20,INR,,
    2024-01-01,Main,,Deposit,,,5000,,USD,,
    2024-01-01,Main,,Interest,,,3,,USD,,
    2024-04-01,Main,XYZ:ABC,Buy,1,1,,,USD,,`);
  assert.equal(isLedgerFile(rows), true);
  const { txns, skipped, broker } = readTransactions(rows, { account: (n) => (n === 'Main' ? 'm' : '') });
  assert.equal(broker, 'ledger');
  assert.deepEqual(txns.map((t) => [t.date, t.symbol, t.side]), [
    ['2024-01-02', 'US:AAPL', 'buy'], ['2024-02-15', 'US:AAPL', 'dividend'], ['2024-06-10', 'US:NVDA', 'split'],
    ['2024-03-01', 'YAHOO:SHEL.L', 'buy'], ['2024-03-04', 'TCS', 'sell'], ['2024-01-01', '', 'deposit'],
  ]);
  assert.deepEqual(txns[0], { date: '2024-01-02', account: 'm', symbol: 'US:AAPL', side: 'buy', currency: 'USD', qty: 10, price: 185.5, fees: 1, note: 'first' });
  assert.equal(txns[1].amount, 2.4);
  assert.equal(txns[1].fees, 0.36);
  assert.equal(txns[2].ratio, '10:1');
  assert.equal(skipped.length, 2);
  // It reads back what it writes.
  const doc = { accounts: [{ id: 'm', name: 'Main' }], txns };
  const again = readLedgerRows(rowsOf(toCsv(doc)), { account: (n) => (n === 'Main' ? 'm' : '') }).txns;
  assert.deepEqual(again, txns);
});

test('dates, sides and amounts as files write them', () => {
  const rows = rowsOf(`Trade date,Action,Ticker,Shares,Total,Currency
    03/14/2024,Market buy,AAPL,2,"$370.00",USD
    03/15/2024,Cash dividend,AAPL,,1.00,USD
    03/16/2024,SELL,AAPL,-1,190,USD`);
  const { txns } = readLedgerRows(rows);
  assert.equal(isLedgerFile(rows), true);
  assert.deepEqual(txns.map((t) => [t.date, t.side, t.qty, t.price, t.amount]), [['2024-03-14', 'buy', 2, 185, undefined], ['2024-03-15', 'dividend', undefined, undefined, 1], ['2024-03-16', 'sell', 1, 190, undefined]]);
  assert.equal(sideOf('Stock split'), 'split');
  assert.equal(sideOf('Withdrawal'), 'withdrawal');
  assert.equal(sideOf('', -3), 'sell');
  assert.equal(sideOf('Transfer'), null);
});

test('importing the same file twice adds nothing; equal rows in one file are kept', () => {
  const a = [buy('2024-01-02', 'US:A', 1, 10), buy('2024-01-02', 'US:A', 1, 10), { ...buy('2024-01-03', 'US:A', 1, 10), ref: 'x1' }];
  const m1 = mergeTxns([], a);
  assert.equal(m1.added, 3);
  const m2 = mergeTxns(m1.txns, a);
  assert.equal(m2.added, 0);
  assert.equal(m2.dupes, 3);
  // The same trade in another account is another trade.
  assert.equal(mergeTxns(m1.txns, [{ ...a[0], account: 'a2' }]).added, 1);
});

test('a trades CSV without a Type column goes through the journal’s generic reader', () => {
  const rows = rowsOf(`Date,Symbol,Quantity,Price,Currency
    2024-05-02,7203.T,100,3500,JPY
    2024-05-03,0700.HK,-0,1,HKD
    2024-06-03,7203.T,-40,3600,JPY`);
  const r = readTransactions(rows, { fallbackAccount: 'x' });
  assert.equal(r.broker, 'generic');
  assert.deepEqual(r.txns.map((t) => [t.date, t.symbol, t.side, t.qty, t.account]), [['2024-05-02', 'YAHOO:7203.T', 'buy', 100, 'x'], ['2024-06-03', 'YAHOO:7203.T', 'sell', 40, 'x']]);
  assert.deepEqual(holdingsOf(r.txns), [{ symbol: 'YAHOO:7203.T', qty: 60, avg: 3500 }]);
  assert.throws(() => readTransactions(rowsOf('a,b\n1,2')), /header/i);
});
