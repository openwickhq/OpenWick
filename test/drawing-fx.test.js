// Drawings on a chart shown in another currency (public/js/drawing-fx.js and the chart and app
// methods that use it): saved in the symbol's own currency, shown in the chart's, alerts in own.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { drawingsToShown, drawingsToOwn, ownPoint, ownPrice, rateTime, factorAt } from "../public/js/drawing-fx.js";
import { convertBars, crossRate, fiatOf, canConvert } from "../public/js/fx.js";
import { POSITION_TOOLS, drawingSizing, cleanLevelColors } from "../public/js/drawings.js";
import { cleanSizing, moneyOf } from "../public/js/position-size.js";
import { currencyOf } from "../public/js/currency.js";

// Units per US dollar: INR 80 then 90 from t=200; EUR 0.9 throughout.
const INR = { times: [100, 200], closes: [80, 90] };
const EUR = { times: [100], closes: [0.9] };
const toUsd = { from: INR, to: null, code: "USD" };
const toEur = { from: INR, to: EUR, code: "EUR" };
const hline = (price, time = 150) => ({ id: "h", type: "hline", points: [{ time, price }] });

test("conversion both ways, each point at the rate of its own time", () => {
  const trend = { id: "t", type: "trend", points: [{ time: 150, price: 1600 }, { time: 250, price: 1800 }] };
  const [shown] = drawingsToShown([trend], toUsd);
  assert.equal(shown.points[0].price, 20); // 1600 / 80
  assert.equal(shown.points[1].price, 20); // 1800 / 90
  assert.deepEqual(trend.points, [{ time: 150, price: 1600 }, { time: 250, price: 1800 }]); // input untouched
  const [own] = drawingsToOwn([shown], toUsd);
  assert.deepEqual(own.points, trend.points); // no markers left
  // A point moved on the chart converts back at its rate.
  shown.points[1] = { ...shown.points[1], price: 21 };
  assert.equal(drawingsToOwn([shown], toUsd)[0].points[1].price, 21 * 90);
  // Before the first rate, the first one is used, as for candles; an unreadable rate leaves prices.
  assert.equal(drawingsToShown([hline(800, 10)], toUsd)[0].points[0].price, 10);
  assert.equal(factorAt({ from: { times: [], closes: [] }, to: null }, 150), 1);
  assert.ok(Number.isNaN(drawingsToShown([hline(NaN)], toUsd)[0].points[0].price));
  assert.equal(ownPrice(20, 150, toUsd), 1600);
  assert.equal(ownPrice(20, 150, null), 20);
});

test("a point on a candle's high stays on it in any currency", () => {
  const bars = [{ time: 150, open: 1500, high: 1620.37, low: 1490, close: 1600 }, { time: 250, open: 1600, high: 1811.11, low: 1590, close: 1800 }];
  for (const fx of [toUsd, toEur]) {
    const shownBars = convertBars(bars, fx.from, fx.to);
    const d = { id: "x", type: "trend", points: bars.map((b) => ({ time: b.time, price: b.high })) };
    const [shown] = drawingsToShown([d], fx);
    shown.points.forEach((p, i) => assert.equal(p.price, shownBars[i].high));
  }
});

test("no drift: an unchanged point saves back exactly, through copies and several switches", () => {
  const d = { id: "h", type: "rect", points: [{ time: 150, price: 1246 }, { time: 250, price: 1246.37 }] };
  let own = [d];
  for (const fx of [toUsd, toEur, toUsd, toEur, null, toEur]) {
    const shown = drawingsToShown(own, fx);
    // The exact-points dialog and clones copy points; the remembered price goes with the copy.
    shown[0].points = shown[0].points.map((p) => ({ ...p }));
    own = drawingsToOwn(structuredClone(shown), fx);
  }
  assert.deepEqual(own[0].points, d.points);
  // Without the marker the division would not come back exact for every price.
  const shown = drawingsToShown([hline(1246)], toEur)[0];
  assert.equal(ownPoint(shown, 0, toEur).price, 1246);
});

test("position tools convert all their prices at the entry's rate, keeping the stop distance", () => {
  const long = { id: "l", type: "long", points: [{ time: 150, price: 1600 }, { time: 250, price: 1520 }], rr: 2 };
  assert.equal(rateTime(long, 1), 150);
  const [shown] = drawingsToShown([long], toUsd);
  assert.deepEqual(shown.points.map((p) => p.price), [20, 19]); // both at 80, not 1520 / 90
  assert.deepEqual(drawingsToOwn([shown], toUsd)[0].points, long.points);
});

test("without conversion nothing changes", () => {
  const items = [hline(1246.123456789), { id: "b", type: "brush", points: [{ time: 1, price: 2 }, { time: 3, price: 4 }] }];
  assert.deepEqual(drawingsToShown(items, null), items);
  assert.deepEqual(drawingsToOwn(items, null), items);
});

// ----- the real chart and app methods, loaded from their source with the names they import -----
const chartSrc = readFileSync(new URL("../public/js/chart.js", import.meta.url), "utf8");
const paneMethods = chartSrc.slice(chartSrc.indexOf("  setDrawingItems(own) {"), chartSrc.indexOf("  openCurrencyMenu(anchor) {"));
const Pane = Function("drawingsToShown", "drawingsToOwn", "ownPrice", "rateTime", "moneyOf", "currencyOf", "fiatOf", "canConvert", "crossRate",
  `return class { ${paneMethods} }`)(drawingsToShown, drawingsToOwn, ownPrice, rateTime, moneyOf, currencyOf, fiatOf, canConvert, crossRate);
const appSrc = readFileSync(new URL("../public/js/app.js", import.meta.url), "utf8");
const slice = (from, to) => appSrc.slice(appSrc.indexOf(from), appSrc.indexOf(to));
const App = Function("POSITION_TOOLS", "cleanSizing", "cleanLevelColors", "moneyOf", "currencyOf", "ticker", "loc", "api", "ask",
  `return class { ${slice("  getDrawings(symbol) {", "  // ---------- custom indicators")} ${slice("  alertCurrencyNote(", "  // ---------- replay across charts")} }`);

function setup() {
  const posts = [];
  const app = new (App(POSITION_TOOLS, cleanSizing, cleanLevelColors, moneyOf, currencyOf, (s) => s.split(":").pop(),
    (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]), { post: async (url, body) => posts.push(body) }, async () => true))();
  app.state = { drawings: {} };
  app.persist = () => {};
  app.toast = () => {};
  app.panels = { showSide() {}, openAlertDialog: (preset) => posts.push(preset) };
  app.rateSeries = (code) => ({ USD: null, INR, EUR })[code];
  const pane = (fx) => {
    const p = Object.assign(new Pane(), {
      app, fx, cfg: { symbol: "YAHOO:RELIANCE.NS", tf: "1D" }, times: [150, 250],
      timeOfLogical: (i) => [150, 250][i], extOn: () => true,
      shownCurrency() { return this.fx ? this.fx.code : "INR"; },
    });
    p.drawings = { items: [], temp: null, setItems(items) { this.items = items; }, update() {} };
    return p;
  };
  app.panes = [pane(null), pane(toUsd), pane(toEur)];
  return { app, posts, panes: app.panes };
}

test("the same symbol in three charts, in INR, USD and EUR: each converts with its own rates", () => {
  const { app, panes: [inr, usd, eur] } = setup();
  // An hline drawn on the USD chart at 20 (1,600 INR at t=150).
  usd.setDrawingItems([]);
  usd.drawings.items.push({ id: "h", type: "hline", points: [{ time: 150, price: 20 }] });
  app.saveDrawings("YAHOO:RELIANCE.NS", usd.drawings.items);
  assert.deepEqual(app.state.drawings["YAHOO:RELIANCE.NS"][0].points, [{ time: 150, price: 1600 }]);
  assert.equal(inr.drawings.items[0].points[0].price, 1600);
  assert.equal(eur.drawings.items[0].points[0].price, 18);
  // Moved on the EUR chart to 18.9: saved as 1,680 INR, and the USD chart follows.
  eur.drawings.items[0].points[0] = { ...eur.drawings.items[0].points[0], price: 18.9 };
  app.saveDrawings("YAHOO:RELIANCE.NS", eur.drawings.items);
  assert.ok(Math.abs(app.state.drawings["YAHOO:RELIANCE.NS"][0].points[0].price - 1680) < 1e-9);
  assert.ok(Math.abs(usd.drawings.items[0].points[0].price - 21) < 1e-12);
  // A colour change on the INR chart saves the price exactly as it was.
  const before = app.state.drawings["YAHOO:RELIANCE.NS"][0].points[0].price;
  inr.drawings.items[0].color = "#ffffff";
  app.saveDrawings("YAHOO:RELIANCE.NS", inr.drawings.items);
  assert.equal(app.state.drawings["YAHOO:RELIANCE.NS"][0].points[0].price, before);
  assert.ok(!("_own" in app.state.drawings["YAHOO:RELIANCE.NS"][0].points[0]));
});

test("switching currency redraws the drawings in place, and a clone or paste lands right", () => {
  const { app, panes: [inr] } = setup();
  inr.setDrawingItems([hline(1600)]);
  const item = inr.drawings.items[0];
  inr.drawings.selected = item;
  inr.fx = toEur;
  inr.syncDrawingCurrency();
  assert.equal(inr.drawings.items[0], item); // same object: the selection stays
  assert.equal(item.points[0].price, 18);
  // Copy on the EUR chart, paste-ready in INR; the stored drawing is untouched.
  assert.equal(inr.ownCopy(item).points[0].price, 1600);
  assert.equal(item.points[0].price, 18);
  inr.fx = null;
  inr.syncDrawingCurrency();
  assert.equal(item.points[0].price, 1600);
  assert.equal(app.state.drawings["YAHOO:RELIANCE.NS"], undefined); // switching saves nothing
});

test("alerts made on a converted chart hold prices in the symbol's own currency", async () => {
  const { app, posts, panes: [, usd] } = setup();
  usd.setDrawingItems([
    { id: "h", type: "hline", points: [{ time: 150, price: 1600 }] },
    { id: "t", type: "trend", points: [{ time: 150, price: 1600 }, { time: 250, price: 1800 }] },
    { id: "r", type: "rect", points: [{ time: 150, price: 1600 }, { time: 250, price: 1710 }] },
  ]);
  const [h, t, r] = usd.drawings.items;
  assert.deepEqual(app.lineOperandFor(h, usd), { kind: "value", v: 1600 });
  assert.deepEqual(app.lineOperandFor(t, usd).line, { t1: 150, p1: 1600, t2: 250, p2: 1800, extend: "none" });
  await app.alertOnRectangle(usd, r);
  assert.deepEqual(posts.at(-1).right, { low: 1600, high: 1710 });
  // The right-click "alert at this price": 20 USD at the last bar's rate (90) is 1,800 INR.
  assert.equal(usd.ownPriceNow(20), 1800);
  assert.match(app.alertCurrencyNote(usd), /in INR, the currency RELIANCE.NS is priced in\. The chart shows USD/);
  assert.equal(app.alertCurrencyNote(app.panes[0]), "");
});

test("sizing: the account keeps the currency it was typed in, and the quantity stays the same", () => {
  const { app, panes: [inr, usd, eur] } = setup();
  // A long at 1,600 INR with a 1,520 stop, sized with 100,000 INR at 1%: 12 shares.
  const own = { id: "l", type: "long", points: [{ time: 150, price: 1600 }, { time: 250, price: 1520 }], account: 100000, risk: 1, riskUnit: "percent", accountCurrency: "INR" };
  const sized = (p) => drawingSizing(drawingsToShown([own], p.fx)[0], p.cfg.symbol, p.shownCurrency(), (c, t) => p.moneyRate(c, t));
  const a = sized(inr), b = sized(usd), c = sized(eur);
  assert.deepEqual([a.qty, b.qty, c.qty], [12, 12, 12]);
  assert.equal(a.code, "INR");
  assert.equal(b.code, "USD");
  assert.ok(Math.abs(b.atStop - 12) < 1e-9); // 960 INR at 80
  assert.ok(Math.abs(c.atStop - 10.8) < 1e-9);
  // Older sized drawings have no currency: the symbol's own.
  const { accountCurrency, ...old } = own;
  assert.equal(drawingSizing(drawingsToShown([old], toUsd)[0], usd.cfg.symbol, "USD", (c2, t) => usd.moneyRate(c2, t)).qty, 12);
  // An account typed in USD on a chart now shown in INR (and a fixed amount): converted at the entry's rate.
  const typedUsd = { ...own, account: 1250, risk: 12.5, riskUnit: "amount", accountCurrency: "USD" };
  assert.equal(drawingSizing(typedUsd, inr.cfg.symbol, "INR", (c2, t) => inr.moneyRate(c2, t)).qty, 12);
  // Rates not loaded yet: no sizing for now, never a wrong one.
  app.rateSeries = () => undefined;
  assert.equal(drawingSizing(typedUsd, inr.cfg.symbol, "INR", (c2, t) => inr.moneyRate(c2, t)), null);
  // Saved with the drawing; an odd value is dropped.
  app.saveDrawings("X", [own, { ...own, id: "m", accountCurrency: "usd!" }]);
  assert.equal(app.state.drawings.X[0].accountCurrency, "INR");
  assert.ok(!("accountCurrency" in app.state.drawings.X[1]));
  assert.equal(app.state.drawings.X[1].account, 100000);
});

test("drawings on an indicator pane are in its values, never converted to another currency", () => {
  const fx = { code: "USD", rates: [[0, 0.5]] };
  const d = { type: "hline", pane: "rsi", points: [{ time: 10, price: 70 }] };
  assert.equal(drawingsToShown([d], fx)[0].points[0].price, 70);
  assert.equal(ownPoint(d, 0, fx).price, 70);
});
