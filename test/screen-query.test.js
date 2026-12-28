// The screener's written queries (public/lib/screen-query.js) and the figures they use.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileQuery, queryError, norm } from '../public/lib/screen-query.js';
import { parseHoldings, parsePledge } from '../lib/nse-holdings.js';
import { companyRatios } from '../lib/fundamentals.js';

const F = [
  { key: 'marketCap', names: ['Market Capitalization', 'Market cap'], scale: 1e7 },
  { key: 'roce3', names: ['ROCE 3-yr avg', 'Average return on capital employed 3Years'] },
  { key: 'revCagr3', names: ['Sales growth 3Years'] },
  { key: 'de', names: ['Debt to equity', 'D/E'] },
  { key: 'prom', names: ['Promoter holding'] },
  { key: 'pledge', names: ['Pledged percentage'] },
  { key: 'pe', names: ['P/E', 'Price to earning'] },
  { key: 'fromHigh', names: ['From 52-wk high'] },
];
const row = { marketCap: 5000e7, roce3: 25, revCagr3: 19, de: 0.1, prom: 60, pledge: 0, pe: 30, fromHigh: -3 };
const t = (q, r = row) => compileQuery(q, F).test(r);

test('a multi-line query with AND, in the filter boxes\' units', () => {
  const q = 'Market Capitalization > 500 AND\nMarket Capitalization < 10000 AND\nAverage return on capital employed 3 Years > 20 AND\nSales growth 3Yrs > 18 AND\nDebt to equity < 0.3 AND\nPromoter holding > 50 AND\nPledged percentage = 0';
  assert.equal(t(q), true);
  assert.equal(t(q, { ...row, pledge: 1.5 }), false);
  assert.equal(t(q, { ...row, prom: null }), false, 'a missing figure does not match');
  assert.deepEqual(compileQuery(q, F).keys.sort(), ['de', 'marketCap', 'pledge', 'prom', 'revCagr3', 'roce3']);
});

test('line breaks, OR, NOT, brackets and maths', () => {
  assert.equal(t('P/E > 10\nD/E < 1'), true);
  assert.equal(t('P/E > 40\nD/E < 1'), false);
  assert.equal(t('(P/E > 40 OR D/E < 0.2) AND NOT Pledged percentage > 0'), true);
  assert.equal(t('(P/E - 10) * 2 > 39'), true);
  assert.equal(t('Market cap / P/E > 100'), true);
  assert.equal(t('From 52-wk high > -5'), true);
  assert.equal(t('P/E < 1,000 AND P/E < 50%'), true);
  assert.equal(t('NOT Promoter holding > 50', { ...row, prom: null }), false, 'NOT on a missing figure does not match either');
});

test('errors say where and suggest a field', () => {
  const e = queryError('Market cap > 500 AND\nSales growth 5Years > 18', F);
  assert.equal(e.key, 'Unknown field "{name}"');
  assert.equal(e.vars.name, 'Sales growth 5Years');
  assert.equal(e.at, 21);
  assert.equal(e.length, 'Sales growth 5Years'.length);
  assert.equal(e.ideas[0], 'Sales growth 3Years');
  assert.match(queryError('P/E >', F).message, /ends too soon/);
  assert.match(queryError('P/E 10', F).message, /comparison/);
  assert.match(queryError('(P/E > 1', F).message, /bracket/);
  assert.match(queryError('P/E > 10 D/E', F).message, /AND or OR/);
  assert.equal(queryError('P/E > 1', F), null);
  assert.equal(norm('Sales growth 3 Years'), norm('sales-growth 3yrs'));
});

test('NSE shareholding and pledge filings', () => {
  const h = parseHoldings([
    { date: '30-JUN-2026', pr_and_prgrp: '50.48' },
    { date: '30-SEP-2026', pr_and_prgrp: '50.44' },
    { date: 'bad', pr_and_prgrp: '1' },
  ]);
  assert.deepEqual(h, { prom: 50.44, promChg: -0.04, shp: '2026-09' });
  assert.equal(parseHoldings([]), null);
  assert.equal(parsePledge({ data: [{ shp: '30-Sep-2026', percPromoterShares: ' 2.50' }, { shp: '30-Jun-2026', percPromoterShares: '9' }] }), 2.5);
  assert.equal(parsePledge({ comNameList: [], data: [] }), 0, 'no pledge filings: nothing pledged');
  assert.equal(parsePledge(null), null);
});

test('3-year figures from the yearly columns', () => {
  const ann = { dates: ['2023-03', '2024-03', '2025-03', '2026-03'], op: [10, 12, 15, 18], eq: [80, 90, 100, 110], debt: [20, 20, 20, 10], ni: [8, 9, 10, 12] };
  const r = companyRatios({ rev: [100, 110, 120, 133.1], ni: [8, 9, 10, 12], ann, prom: 55, pledge: 0 }, 10, 10);
  assert.equal(r.roce, 15); // 18 / (110 + 10)
  assert.equal(r.roce3, Math.round(((12 / 110 + 15 / 120 + 18 / 120) / 3) * 10000) / 100);
  assert.equal(r.roe3, Math.round(((9 / 90 + 10 / 100 + 12 / 110) / 3) * 10000) / 100);
  assert.equal(r.revCagr3, 10);
  assert.equal(r.profitCagr3, Math.round((Math.pow(12 / 8, 1 / 3) - 1) * 10000) / 100);
  assert.equal(r.prom, 55);
  assert.equal(r.pledge, 0);
  assert.equal(companyRatios({ rev: [1, 2], ann: { dates: ['2025-03', '2026-03'], op: [1, 1], eq: [5, 5] } }, 1, 1).roce3, null);
});
