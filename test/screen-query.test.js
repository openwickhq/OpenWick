// The screener's written queries (public/lib/screen-query.js) and the figures they use.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compileQuery, compileLenient, queryError, norm } from '../public/lib/screen-query.js';
import { parseHoldings, parsePledge } from '../lib/nse-holdings.js';
import { companyRatios, addDerived } from '../lib/fundamentals.js';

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
  const e = queryError('Market cap > 500 AND\nSales grwth 3Years > 18', F);
  assert.equal(e.key, 'Unknown field "{name}"');
  assert.equal(e.vars.name, 'Sales grwth 3Years');
  assert.equal(e.at, 21);
  assert.equal(e.length, 'Sales grwth 3Years'.length);
  assert.equal(e.ideas[0], 'Sales growth 3Years');
  assert.equal(queryError('EPS growth 3Years > 1', [...F, { key: 'eps', names: ['EPS'] }]).vars.name, 'EPS growth 3Years', 'a longer name is not cut to a field');
  assert.match(queryError('Piotroski score > 7', F, { missing: [{ key: 'x', names: ['Piotroski score'] }] }).message, /isn't in OpenWick's free data/);
  assert.match(queryError('P/E >', F).message, /ends too soon/);
  assert.match(queryError('P/E 10', F).message, /comparison/);
  assert.match(queryError('(P/E > 1', F).message, /bracket/);
  assert.match(queryError('P/E > 10 D/E', F).message, /AND or OR/);
  assert.equal(queryError('P/E > 1', F), null);
  assert.equal(norm('Sales growth 3 Years'), norm('sales-growth 3yrs'));
});

test('5Years reads as the 3-year figure, with a note', () => {
  const c = compileQuery('Sales growth 5Years > 18', F);
  assert.equal(c.test(row), true);
  assert.deepEqual(c.notes.map((n) => [n.name, n.used]), [['Sales growth 5Years', 'Sales growth 3Years']]);
});

test('names with a slash between words, and the lenient reading', () => {
  const G = [...F, { key: 'evEbitda', names: ['EV/EBITDA', 'EVEBITDA'] }];
  assert.equal(compileQuery('EV / EBITDA < 10', G).test({ evEbitda: 8 }), true);
  assert.equal(compileQuery('Market cap / P/E > 100', G).test(row), true);
  const l = compileLenient('Market cap > 500 AND\nPiotroski score > 7 AND\nD/E < 0.3\nFoo < 2', F);
  assert.equal(l.total, 4);
  assert.deepEqual(l.skipped.map((e) => e.vars.name), ['Piotroski score', 'Foo']);
  assert.equal(l.skipped[0].at, 'Market cap > 500 AND\n'.length);
  assert.equal(l.text, 'Market cap > 500 AND\nD/E < 0.3');
  assert.equal(l.test(row), true);
  assert.equal(l.test({ ...row, de: 1 }), false);
  const o = compileLenient('P/E > 100 OR Foo > 1', F);
  assert.equal(o.test, null, 'OR at the top is read as a whole');
  assert.equal(compileLenient('(P/E > 10 AND\nD/E < 1) AND Pledged percentage = 0', F).total, 2);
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

test('figures worked out from a whole list', () => {
  const rows = addDerived([
    { sector: 'IT', pe: 20, profitCagr3: 10, eps: 4, bvps: 10, price: 110, vsSma50: 10, vsSma200: -50, fromHigh: -12, fromLow: 30 },
    { sector: 'IT', pe: 30 },
    { sector: 'IT', pe: 40 },
    { sector: 'Auto', pe: 10 },
    { sector: 'IT', pe: -5 },
  ]);
  const r = rows[0];
  assert.equal(r.peg, 2);
  assert.equal(r.earningsYield, 5);
  assert.equal(r.graham, Math.round(Math.sqrt(22.5 * 4 * 10) * 100) / 100);
  assert.equal(r.sma50, 100);
  assert.equal(r.sma200, 220);
  assert.equal(r.downHigh, 12);
  assert.equal(r.upLow, 30);
  assert.equal(r.industryPe, 30, 'the median of the profitable ones');
  assert.equal(rows[3].industryPe, null, 'fewer than 3 in the sector');
  assert.equal(rows[4].peg, null);
});
