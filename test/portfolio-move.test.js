// "Why did my portfolio move today?" maths (public/lib/portfolio-move.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { splitHolding, attribute, movers, marketDay, verdictInputs, mostlyCurrency, PARTS } from "../public/lib/portfolio-move.js";
import { verdictOf, currencySplit } from "../public/js/move-facts.js";

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg}: ${a} vs ${b}`);
const sum = (o) => PARTS.reduce((a, p) => a + o[p], 0);
const TODAY = { date: "2026-12-23", today: "2026-12-23" };

test("a holding's move splits into market, sector, own and currency, adding up to the total", () => {
  const s = splitHolding({ own: 3, rate: 0, market: 1, sector: 2 });
  near(s.total, 3, "total");
  near(s.market, 1, "market");
  near(s.sector, 1, "sector beyond the market");
  near(s.own, 1, "own");
  near(s.currency, 0, "currency");
  // in another currency: (1 + 2%) × (1 − 1%) − 1
  const f = splitHolding({ own: 2, rate: -1, market: 0.5 });
  near(f.total, (1.02 * 0.99 - 1) * 100, "total with the rate");
  near(f.currency, f.total - 2, "currency is total less own");
  near(f.sector, 0, "no sector: nothing for it");
  near(f.own, 1.5, "own is the rest");
  near(sum(f), f.total, "parts add up");
  // no benchmark bar: the stock's move can't be split
  const u = splitHolding({ own: -2, rate: 0.5, market: null, sector: -1 });
  near(u.unsplit, -2, "unsplit");
  near(u.market + u.sector + u.own, 0, "nothing in market, sector or own");
  near(sum(u), u.total, "parts add up");
  // the benchmark itself (Bitcoin, an index): all market
  const b = splitHolding({ own: -4, market: -4, self: true });
  near(b.market, -4, "self");
  near(b.own, 0, "self has no own part");
  assert.equal(splitHolding({ own: null }), null);
  near(splitHolding({ own: 1, rate: null, market: 1 }).currency, 0, "unknown rate counts as none");
});

test("holdings weigh by their value before the move, so the money parts add up to the change", () => {
  // A worth 1,100 after +10%, B worth 1,980 after −1% (prev 1,000 and 2,000)
  const r = attribute([
    { key: "A", value: 1100, own: 10, market: 2, sector: 5, ...TODAY },
    { key: "B", value: 1980, own: -1, market: -1, ...TODAY },
  ]);
  near(r.base, 3000, "base is the value before");
  near(r.change, 80, "change");
  near(r.pct, (80 / 3000) * 100, "pct of the portfolio");
  near(r.parts.market, 1000 * 0.02 + 2000 * -0.01, "market money");
  near(r.parts.sector, 1000 * 0.03, "sector money");
  near(r.parts.own, 1000 * 0.05, "own money");
  near(sum(r.parts), r.change, "parts add up to the change");
  near(sum(r.pcts), r.pct, "part percentages add up");
  assert.deepEqual(r.rows.map((x) => x.key), ["A", "B"]);
  const m = movers(r);
  assert.deepEqual(m.up.map((x) => x.key), ["A"]);
  assert.deepEqual(m.down.map((x) => x.key), ["B"]);
  near(m.down[0].change, -20, "B lost 20");
});

test("the currency part is the exchange rate's move between the holding's currency and the home one", () => {
  // A US stock in a portfolio kept in rupees: flat in dollars, the dollar up 0.5% against the rupee.
  const D = 86400;
  const bars = [{ time: 0, close: 100 }, { time: D, close: 100 }];
  const usd = null, inr = { times: [0, D], closes: [92, 92.46] };
  const fx = currencySplit(bars, 1, { from: usd, to: inr });
  near(fx.rate, 0.5, "rate from the USD series");
  const r = attribute([{ key: "US:AAPL", value: 9246, own: fx.own, rate: fx.rate, market: 0.2, ...TODAY }]);
  near(r.pcts.currency, 0.5, "all of it currency");
  near(r.pcts.market, 0.2, "market");
  near(r.pcts.own, -0.2, "own: flat while the index rose");
  assert.equal(mostlyCurrency(r), true);
  // rate and move compound: +10% in a currency that fell 10% is −1%
  const c = attribute([{ key: "X", value: 99, own: 10, rate: -10, market: 10, ...TODAY }]);
  near(c.pct, -1, "compounded");
  near(c.parts.currency, -11, "currency on the whole value");
  near(c.parts.market, 10, "market");
  assert.equal(mostlyCurrency(c), true);
});

test("markets closed today, or not open yet, aren't counted and aren't zero moves", () => {
  assert.equal(marketDay({ date: "2026-12-23", today: "2026-12-23" }), "today");
  assert.equal(marketDay({ date: "2026-12-23", today: "2026-12-24", opensToday: true }), "later");
  assert.equal(marketDay({ date: "2026-12-23", today: "2026-12-24", open: true }), "later");
  assert.equal(marketDay({ date: "2026-12-19", today: "2026-12-20" }), "closed");
  const r = attribute([
    { key: "US", value: 1010, own: 1, market: 1, ...TODAY },
    { key: "JP", value: 5000, own: 3, market: 2, date: "2026-12-23", today: "2026-12-24", state: "later" },
    { key: "HK", value: 2000, own: -2, market: -1, date: "2026-12-22", today: "2026-12-24" },
  ]);
  assert.equal(r.mode, "today");
  assert.deepEqual(r.rows.map((x) => x.key), ["US"]);
  assert.deepEqual(r.closed.map((x) => [x.key, x.state]), [["JP", "later"], ["HK", "closed"]]);
  near(r.change, 10, "only the market that traded");
  near(r.base, 1000 + 5000 + 2000, "closed holdings stay in the total at their value");
  near(r.closed[0].split.total, 3, "JP's last session is kept for showing");
  // a weekend with no market open today: every holding's latest session
  const w = attribute([
    { key: "US", value: 1010, own: 1, market: 1, date: "2026-12-18", today: "2026-12-20" },
    { key: "JP", value: 990, own: -1, market: -1, date: "2026-12-18", today: "2026-12-20" },
  ]);
  assert.equal(w.mode, "latest");
  assert.equal(w.rows.length, 2);
  assert.equal(w.closed.length, 0);
  near(w.change, 0, "latest sessions");
  // a coin trades every day, so on a weekend it alone moves today
  const c = attribute([
    { key: "US", value: 1010, own: 1, market: 1, date: "2026-12-18", today: "2026-12-19" },
    { key: "ETH", value: 98, own: -2, market: -1, date: "2026-12-19", today: "2026-12-19" },
  ]);
  assert.equal(c.mode, "today");
  assert.deepEqual(c.rows.map((x) => x.key), ["ETH"]);
  near(c.base, 1010 + 100, "base");
});

test("holdings without a price or a move count as unchanged", () => {
  const r = attribute([
    { key: "A", value: 1010, own: 1, market: 1, ...TODAY },
    { key: "B", value: 500, own: null, ...TODAY },
    { key: "C", value: null, own: 2, ...TODAY },
  ]);
  assert.deepEqual(r.missing.map((x) => x.key), ["B"]);
  near(r.base, 1500, "B at its value, C left out");
  near(r.change, 10, "change");
  const none = attribute([]);
  assert.equal(none.rows.length, 0);
  assert.equal(none.pct, 0);
  assert.equal(verdictInputs(none), null);
  assert.equal(mostlyCurrency(none), false);
});

test("the portfolio's verdict uses the same rule as a single stock's card", () => {
  const verdict = (r, hasSector = false) => {
    const v = verdictInputs(r, { hasSector });
    return verdictOf(v.stock, v.market, v.sector);
  };
  const withMarket = attribute([{ key: "A", value: 1020, own: 2, market: 1.8, ...TODAY }]);
  assert.equal(verdict(withMarket), "market");
  assert.equal(verdict(attribute([{ key: "A", value: 1030, own: 3, market: 0.1, ...TODAY }])), "own");
  assert.equal(verdict(attribute([{ key: "A", value: 1030, own: 3, market: 0.2, sector: 2.5, ...TODAY }]), true), "sector");
  assert.equal(verdict(attribute([{ key: "A", value: 1030, own: 3, market: -1.5, ...TODAY }])), "against");
  // the stocks' part too small to compare: flat
  const flat = verdictInputs(attribute([{ key: "A", value: 2000, own: 0.05, market: 1, ...TODAY }, { key: "B", value: 1000, own: 0, market: -1, ...TODAY }]));
  assert.equal(flat.flat, true);
  assert.equal(verdictInputs(withMarket).flat, false);
  // most of it unsplit: no verdict
  assert.equal(verdictInputs(attribute([{ key: "A", value: 1030, own: 3, market: null, ...TODAY }])), null);
});
