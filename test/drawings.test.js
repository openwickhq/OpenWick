import { test } from "node:test";
import assert from "node:assert/strict";
import { DrawingLayer, constrain45, snapToOHLC } from "../public/js/drawings.js";
import { colorOf, DASHES, TOOL_BY_ID as toolbarTools, LEVEL_TOOLS, POSITION_TOOLS, drawingSizing, cleanLevelColors, positionLabelYs } from "../public/js/drawings.js";
import { cleanSizing, readSizing, moneyOf, fmtQty, fmtMoney } from "../public/js/position-size.js";
import { chartSnapshot } from "../public/js/history.js";
import { readFileSync } from "node:fs";

// Browser-only api.js imports server-generated assets. Exercise the actual toolbar with just
// its text/formatting dependencies supplied, without starting the app in these offline tests.
const toolbarSource = readFileSync(new URL("../public/js/draw-toolbar.js", import.meta.url), "utf8");
const DrawToolbar = Function("colorOf", "DASHES", "TOOL_BY_ID", "LEVEL_TOOLS", "loc", "locx", "esc",
  "POSITION_TOOLS", "drawingSizing", "cleanSizing", "readSizing", "moneyOf", "fmtQty", "fmtMoney",
  toolbarSource.replace(/^import .*;$/gm, "").replace("export class DrawToolbar", "class DrawToolbar") + "; return DrawToolbar;")(
  colorOf, DASHES, toolbarTools, LEVEL_TOOLS, (s) => s, (s) => s, (s) => s,
  POSITION_TOOLS, drawingSizing, cleanSizing, readSizing, moneyOf, fmtQty, fmtMoney,
);
// app.js's saveDrawings and getDrawings, loaded from the source with the names they import.
const appSource = readFileSync(new URL("../public/js/app.js", import.meta.url), "utf8");
const drawingMethods = appSource.slice(appSource.indexOf("  getDrawings(symbol) {"), appSource.indexOf("  // ---------- custom indicators"));
const DrawingApp = Function("POSITION_TOOLS", "cleanSizing", "cleanLevelColors", `return class { ${drawingMethods} }`)(POSITION_TOOLS, cleanSizing, cleanLevelColors);

function rectangleFixture() {
  const view = { width: 500, offset: 0, scale: 1 };
  const pane = { timeToX: (t) => t * view.scale + view.offset, chart: { timeScale: () => ({ width: () => view.width }) } };
  const layer = new DrawingLayer(pane);
  layer.attached({ series: { priceToCoordinate: (p) => p }, requestUpdate() {} });
  const calls = { fills: [], lines: [], handles: [] };
  let start;
  const ctx = { setLineDash() {}, beginPath() {}, stroke() {}, fill() {},
    moveTo: (...p) => { start = p; }, lineTo: (...p) => calls.lines.push([...start, ...p]),
    fillRect: (...p) => calls.fills.push(p), arc: (...p) => calls.handles.push(p.slice(0, 2)) };
  const draw = (d, active = false) => {
    calls.fills = []; calls.lines = []; calls.handles = [];
    layer.drawOne(ctx, { width: view.width, height: 400 }, d, active);
    return calls;
  };
  return { view, layer, draw };
}

for (const extendLeft of [false, true]) for (const extendRight of [false, true]) {
  for (const reversed of [false, true]) test(`Rectangle mode ${extendLeft}/${extendRight}, reversed=${reversed}: fill, borders, picking and original handles`, () => {
    const { layer, draw } = rectangleFixture();
    const points = [{ time: 100, price: 80 }, { time: 200, price: 180 }];
    if (reversed) points.reverse();
    const d = { type: "rect", points, extendLeft, extendRight };
    const before = structuredClone(d);
    layer.setItems([d]);
    const left = extendLeft ? 0 : 100, right = extendRight ? 500 : 200;
    const calls = draw(d, true);
    assert.deepEqual(calls.fills, [[left, 80, right - left, 100]]);
    const borders = [[left, 80, right, 80], [left, 180, right, 180]];
    if (!extendLeft) borders.push([100, 80, 100, 180]);
    if (!extendRight) borders.push([200, 80, 200, 180]);
    assert.deepEqual(calls.lines, borders);
    assert.deepEqual(calls.handles, points.map((p) => [p.time, p.price]));
    points.forEach((p, i) => assert.equal(layer.handleAt(d, p.time, p.price), i));
    for (const y of [80, 130, 180]) {
      assert.equal(layer.hitTest(20, y), extendLeft ? d : null);
      assert.equal(layer.hitTest(150, y), d);
      assert.equal(layer.hitTest(450, y), extendRight ? d : null);
    }
    assert.equal(layer.hitTest(150, 200), null);
    assert.equal(layer.hitTest(-10, 130), null);
    assert.deepEqual(layer.boxOf(d), { left, right, top: 80, bottom: 180 });
    assert.deepEqual(d, before);
  });

  test(`Rectangle mode ${extendLeft}/${extendRight}: off-screen, pan, zoom, incoming bars and resize`, () => {
    const { view, layer, draw } = rectangleFixture();
    const d = { type: "rect", extendLeft, extendRight, points: [{ time: 100, price: 80 }, { time: 200, price: 180 }] };
    const before = structuredClone(d);
    layer.setItems([d]);
    // Pan both anchors left, then right; only extensions towards the viewport remain visible.
    view.offset = -300;
    assert.deepEqual(draw(d).fills, extendRight ? [[0, 80, 500, 100]] : []);
    assert.equal(layer.hitTest(250, 130), extendRight ? d : null);
    view.offset = 600;
    assert.deepEqual(draw(d).fills, extendLeft ? [[0, 80, 500, 100]] : []);
    assert.equal(layer.hitTest(250, 130), extendLeft ? d : null);
    // Zoom until the anchors straddle the plot: no artificial vertical clipping borders.
    view.scale = 8; view.offset = -900;
    assert.deepEqual(draw(d).fills, [[0, 80, 500, 100]]);
    assert.equal(draw(d).lines.length, 2);
    // An incoming bar shifts the live viewport; resize changes its right edge.
    view.scale = 1; view.offset = -20; view.width = 640;
    const left = extendLeft ? 0 : 80, right = extendRight ? 640 : 180;
    assert.deepEqual(draw(d).fills, [[left, 80, right - left, 100]]);
    assert.deepEqual(d, before, "repainting never rewrites prices or times");
  });
}

test("Rectangle toggles are independent, per drawing, accessible and save through the toolbar", async () => {
  const d = { type: "rect", points: [] }, other = { type: "rect", points: [] };
  let saves = 0;
  const toolbar = Object.create(DrawToolbar.prototype);
  Object.assign(toolbar, { item: d, bar: {}, closePop() {}, pane: {
    cfg: { symbol: "TEST" }, drawings: { items: [d, other], update() {} },
    app: { saveDrawings: () => saves++ },
  } });
  const click = (act) => toolbar.onClick({ target: { closest: (q) => q === "[data-act],[data-set]" ? { dataset: { act } } : null } });
  toolbar.render(d);
  assert.match(toolbar.bar.innerHTML, /aria-label="Extend left" aria-pressed="false"/);
  await click("extendLeft");
  assert.equal(d.extendLeft, true); assert.equal(d.extendRight, undefined);
  await click("extendRight");
  toolbar.render(d);
  assert.match(toolbar.bar.innerHTML, /aria-label="Extend right" aria-pressed="true"/);
  await click("extendLeft");
  assert.equal(d.extendLeft, false); assert.equal(d.extendRight, true);
  assert.deepEqual(other, { type: "rect", points: [] });
  assert.equal(saves, 3);
  toolbar.item = { type: "ellipse", points: [] };
  toolbar.render(toolbar.item);
  assert.doesNotMatch(toolbar.bar.innerHTML, /data-act="extend/);
  await click("extendLeft");
  assert.equal(saves, 3);
});

test("Rectangle flags survive the actual App save/get whitelist and JSON reload; old drawings default off", () => {
  // Load the real methods without booting the browser app and its network/UI side effects.
  const app = new DrawingApp();
  app.state = { drawings: {} }; app.panes = [];
  let saved;
  app.persist = () => { saved = JSON.stringify(app.state); };
  const drawings = [false, true].flatMap((extendLeft) => [false, true].map((extendRight) => ({
    type: "rect", extendLeft, extendRight, points: [{ time: 100, price: 80 }, { time: 200, price: 180 }],
  })));
  drawings.push({ type: "rect", points: drawings[0].points });
  drawings.push({ type: "ellipse", extendLeft: true, extendRight: true, points: drawings[0].points });
  let synced;
  app.panes = [{ cfg: { symbol: "TEST" }, drawings: { items: [], setItems: (items) => { synced = items; } }, setDrawingItems: (items) => { synced = items; } }];
  app.saveDrawings("TEST", drawings);
  app.state = JSON.parse(saved);
  const loaded = app.getDrawings("TEST");
  assert.deepEqual(loaded, JSON.parse(JSON.stringify(synced)));
  loaded.slice(0, 4).forEach((d, i) => {
    assert.equal(d.extendLeft, drawings[i].extendLeft);
    assert.equal(d.extendRight, drawings[i].extendRight);
    assert.deepEqual(d.points, drawings[i].points);
    const { layer, draw } = rectangleFixture(); layer.setItems([d]);
    assert.deepEqual(draw(d).fills, draw(drawings[i]).fills);
  });
  assert.equal(loaded[4].extendLeft, false); assert.equal(loaded[4].extendRight, false);
  assert.equal(loaded[5].extendLeft, undefined); assert.equal(loaded[5].extendRight, undefined);
  const { draw } = rectangleFixture();
  assert.deepEqual(draw(drawings[4]).fills, [[100, 80, 100, 100]]);
});

const close = (a, b) => Math.abs(a - b) < 1e-9;

test("Shift locks a line to the nearest 45° step and keeps its length", () => {
  const a = { x: 100, y: 100 };
  const flat = constrain45(a, { x: 200, y: 108 });
  assert.equal(flat.axis, "h");
  assert.ok(close(flat.y, 100));
  const up = constrain45(a, { x: 104, y: 20 });
  assert.equal(up.axis, "v");
  assert.ok(close(up.x, 100));
  const diag = constrain45(a, { x: 160, y: 50 });
  assert.equal(diag.axis, null);
  assert.ok(close(diag.x - 100, 100 - diag.y));
  assert.ok(close(Math.hypot(diag.x - 100, diag.y - 100), Math.hypot(60, 50)));
  assert.equal(constrain45(a, { x: 20, y: 103 }).axis, "h");
  assert.deepEqual(constrain45(a, a), { x: 100, y: 100, axis: null });
});

test("Ctrl snaps to the bar's nearest open, high, low or close", () => {
  const bar = { open: 10, high: 15, low: 8, close: 12 };
  assert.equal(snapToOHLC(bar, 14.2), 15);
  assert.equal(snapToOHLC(bar, 8.9), 8);
  assert.equal(snapToOHLC(bar, 11.3), 12);
  assert.equal(snapToOHLC(bar, 9.9), 10);
});

test("A drawing's points can be grabbed by their handles", () => {
  const layer = new DrawingLayer({ timeToX: (t) => t });
  layer.attached({ series: { priceToCoordinate: (p) => p }, requestUpdate() {} });
  const d = { type: "trend", points: [{ time: 10, price: 10 }, { time: 50, price: 90 }] };
  layer.setItems([d]);
  assert.equal(layer.handleAt(d, 12, 13), 0);
  assert.equal(layer.handleAt(d, 48, 88), 1);
  assert.equal(layer.handleAt(d, 30, 50), -1);
  assert.equal(layer.hitTest(30, 50), d);
});

import { positionLevels, rrForTarget, fmtRR, TARGET_HANDLE, WIDTH_HANDLE, positionOutcome } from "../public/js/drawings.js";

test("position tools: the target follows rr, and its handle sets rr", () => {
  // y = price on this fake chart, so prices are screen pixels.
  const layer = new DrawingLayer({ timeToX: (t) => t });
  layer.attached({ series: { priceToCoordinate: (p) => p }, requestUpdate() {} });
  const long = { type: "long", points: [{ time: 100, price: 200 }, { time: 200, price: 180 }] };
  const short = { type: "short", points: [{ time: 100, price: 200 }, { time: 200, price: 210 }], rr: 3 };
  layer.setItems([long, short]);
  assert.deepEqual(positionLevels(long), { dir: 1, entry: 200, risk: 20, rr: 2, stop: 180, target: 240 });
  assert.equal(positionLevels(short).target, 170);
  assert.equal(positionLevels(short).stop, 210);
  // The target handle sits above the entry for a long, below it for a short.
  assert.equal(layer.handleAt(long, 100, 240), TARGET_HANDLE);
  assert.equal(layer.handleAt(long, 101, 201), 0);
  assert.equal(layer.handleAt(short, 100, 170), TARGET_HANDLE);
  assert.equal(layer.handleAt({ type: "trend", points: long.points }, 100, 240), -1);
  // Dragging it: rr in steps of 0.01, never below 0.1 even past the entry.
  assert.equal(rrForTarget(long, 251.3), 2.57);
  assert.equal(rrForTarget(long, 150), 0.1);
  assert.equal(rrForTarget(short, 150), 5);
  assert.equal(fmtRR(2), "2.0");
  assert.equal(fmtRR(2.57), "2.57");
});

test("position tools: a click anywhere on the target zone selects the drawing", () => {
  const layer = new DrawingLayer({ timeToX: (t) => t });
  layer.attached({ series: { priceToCoordinate: (p) => p }, requestUpdate() {} });
  const long = { type: "long", points: [{ time: 100, price: 200 }, { time: 200, price: 180 }], rr: 4 };
  layer.setItems([long]);
  assert.equal(layer.hitTest(150, 270), long); // inside the target box, 70 px above the entry
  assert.equal(layer.hitTest(150, 190), long); // inside the stop box
  assert.equal(layer.hitTest(150, 330), null); // past the target (280) and its label
  assert.equal(layer.hitTest(260, 250), null); // right of the box
});

// A fake 2D context that records the text drawn and the colour of each label's background.
function textFixture(pane = {}) {
  const layer = new DrawingLayer({ timeToX: (t) => t, formatPrice: (v) => v.toFixed(2), ...pane });
  layer.attached({ series: { priceToCoordinate: (p) => p }, requestUpdate() {} });
  const texts = [];
  const ctx = { setLineDash() {}, beginPath() {}, stroke() {}, fill() {}, moveTo() {}, lineTo() {}, fillRect() {}, arc() {},
    measureText: (t) => ({ width: t.length * 6 }), fillText: (t) => texts.push(t) };
  // draw(d) as if selected (positions show their tags only then); draw(d, false) unselected.
  return { layer, texts, draw: (d, active = true) => { texts.length = 0; layer.drawOne(ctx, { width: 800, height: 600 }, d, active); return [...texts]; } };
}

test("position tools without sizing: tags only when selected, none on the entry line, prices in the price scale", () => {
  const { draw, layer } = textFixture();
  const long = { type: "long", points: [{ time: 100, price: 200 }, { time: 200, price: 180 }] };
  assert.deepEqual(draw(long), ["+20.00%  R:R 2.0", "\u221210.00%"]);
  assert.deepEqual(draw(long, false), []);
  // Half-filled or bad sizing (from an old or hand-edited file) is ignored.
  assert.deepEqual(draw({ ...long, account: 0, risk: 1 }), draw(long));
  assert.deepEqual(draw({ ...long, account: 1000, risk: "x" }), draw(long));
  // The price scale tags the target and the stop, and the entry too while selected; hidden ones not.
  const axis = () => layer.priceAxisViews().map((v) => [v.text(), v.coordinate()]);
  layer.setItems([long, { ...long, hidden: true }]);
  assert.deepEqual(axis(), [["TP: 240.00", 240], ["SL: 180.00", 180]]);
  layer.selected = long;
  assert.deepEqual(axis(), [["TP: 240.00", 240], ["SL: 180.00", 180], ["200.00", 200]]);
});

test("position tools with sizing show the quantity and the money at the stop and the target", () => {
  const { draw } = textFixture({ cfg: { symbol: "US:AAPL" }, shownCurrency: () => "USD" });
  const long = { type: "long", points: [{ time: 100, price: 200 }, { time: 200, price: 190 }], account: 10000, risk: 1, riskUnit: "percent" };
  const [target, stop, more] = draw(long);
  assert.match(target, /^\+10\.00% {2}\+200\.00 USD {2}R:R 2\.0$/);
  assert.match(stop, /^\u22125\.00% {2}-100\.00 USD {2}Qty 10$/);
  assert.equal(more, undefined);
  // A short with a fixed amount; London pence turn into pounds.
  const { draw: drawLse } = textFixture({ cfg: { symbol: "YAHOO:SHEL.L" }, shownCurrency: () => "GBX" });
  const short = { type: "short", points: [{ time: 100, price: 2500 }, { time: 200, price: 2550 }], account: 20000, risk: 100, riskUnit: "amount" };
  assert.deepEqual(drawLse(short).map((t) => t.replace(/\s+/g, " ")),
    ["+4.00% +200.00 GBP R:R 2.0", "\u22122.00% -100.00 GBP Qty 200"]);
  // Crypto in fractions; a stop this close makes the position cost more than the account.
  const { draw: drawBtc } = textFixture({ cfg: { symbol: "BINANCE:BTCUSDT" }, shownCurrency: () => "USDT" });
  const btc = { type: "long", points: [{ time: 100, price: 90000 }, { time: 200, price: 89950 }], account: 1000, risk: 1, riskUnit: "percent" };
  assert.match(drawBtc(btc)[1], /  Qty 0\.2 \(exceeds account\)$/);
  assert.equal(drawingSizing(btc, "BINANCE:BTCUSDT", "USDT").exceeds, true);
  assert.equal(drawingSizing({ type: "rect", points: btc.points, account: 1000, risk: 1 }, "US:AAPL", "USD"), null);
  assert.equal(drawingSizing({ type: "long", points: [btc.points[0]], account: 1000, risk: 1 }, "US:AAPL", "USD"), null);
});

test("position tags: the entry on its line, the target and stop just outside the box, never overlapping", () => {
  assert.deepEqual(positionLabelYs(400, 200, 500), { entry: 400, target: 189, stop: 511 }); // long
  assert.deepEqual(positionLabelYs(400, 600, 300), { entry: 400, target: 611, stop: 289 }); // short
  // Tiny zones: the level tags keep a tag's height from the entry tag.
  assert.deepEqual(positionLabelYs(300, 306, 297), { entry: 300, target: 320, stop: 280 });
  for (let up = 0; up <= 120; up += 1) for (let down = 0; down <= 120; down += 1) for (const long of [true, false]) {
    const [yt, ys] = long ? [300 - up, 300 + down] : [300 + down, 300 - up];
    const ys3 = Object.values(positionLabelYs(300, yt, ys)).sort((a, b) => a - b);
    assert.ok(ys3[1] - ys3[0] >= 18 && ys3[2] - ys3[1] >= 18, `${long ? "long" : "short"} up=${up} down=${down}: ${ys3}`);
  }
});

test("position outcome: the first bar after the entry to reach the stop or the target ends it", () => {
  const long = { type: "long", points: [{ time: 10, price: 100 }, { time: 60, price: 95 }] }; // target 110
  const bar = (time, low, high, close = (low + high) / 2) => ({ time, low, high, close });
  // The entry bar itself doesn't count; then the target is reached at 30.
  assert.deepEqual(positionOutcome(long, [bar(10, 90, 120), bar(20, 99, 104), bar(30, 101, 111), bar(40, 80, 90)]), { state: "target", time: 30, price: 110 });
  // A bar reaching both counts as the stop.
  assert.deepEqual(positionOutcome(long, [bar(20, 94, 112)]), { state: "stop", time: 20, price: 95 });
  // Neither: open at the last close inside the box; bars past its right edge are left out.
  assert.deepEqual(positionOutcome(long, [bar(20, 99, 104, 103), bar(50, 100, 106, 105), bar(70, 80, 90)]), { state: "open", time: 50, price: 105 });
  // Nothing after the entry yet.
  assert.equal(positionOutcome(long, [bar(5, 99, 101), bar(10, 99, 101)]), null);
  const short = { type: "short", points: [{ time: 10, price: 100 }, { time: 60, price: 105 }] }; // target 90
  assert.equal(positionOutcome(short, [bar(20, 89, 101)]).state, "target");
  assert.equal(positionOutcome(short, [bar(20, 99, 105)]).state, "stop");
});

test("position handles: entry, stop and target on the left edge, the width on the right", () => {
  const layer = new DrawingLayer({ timeToX: (t) => t });
  layer.attached({ series: { priceToCoordinate: (p) => p }, requestUpdate() {} });
  const long = { type: "long", points: [{ time: 100, price: 200 }, { time: 200, price: 180 }] }; // target 240
  layer.setItems([long]);
  assert.equal(layer.handleAt(long, 100, 200), 0);
  assert.equal(layer.handleAt(long, 100, 180), 1);
  assert.equal(layer.handleAt(long, 100, 240), TARGET_HANDLE);
  assert.equal(layer.handleAt(long, 200, 200), WIDTH_HANDLE);
  assert.equal(layer.handleAt(long, 200, 180), -1);
});

test("a click on a tag outside the box still selects the drawing", () => {
  const layer = new DrawingLayer({ timeToX: (t) => t });
  layer.attached({ series: { priceToCoordinate: (p) => p }, requestUpdate() {} });
  // A short with a 3-unit stop and a 6-unit target (y = price here): the tags sit past the old margin.
  const short = { type: "short", points: [{ time: 100, price: 300 }, { time: 200, price: 297 }] };
  layer.setItems([short]);
  const { stop, target } = positionLevels(short);
  const at = Object.values(positionLabelYs(300, target, stop)).sort((p, q) => p - q);
  for (const y of at) for (const dy of [-8, 0, 8]) assert.equal(layer.hitTest(150, y + dy), short, `y ${y + dy}`);
  assert.equal(layer.hitTest(150, at[2] + 25), null);
  assert.equal(layer.hitTest(150, at[0] - 25), null);
});

test("sizing is saved on long and short drawings only, checked, and old drawings stay as they were", () => {
  const app = new DrawingApp();
  let saved;
  app.state = { drawings: {} };
  app.panes = [];
  app.persist = () => { saved = JSON.stringify(app.state); };
  const points = [{ time: 100, price: 200 }, { time: 200, price: 190 }];
  app.saveDrawings("TEST", [
    { id: "a", type: "long", points, account: 10000, risk: 1, riskUnit: "percent" },
    { id: "b", type: "short", points, account: "5000", risk: "50", riskUnit: "amount" },
    { id: "c", type: "long", points, account: -1, risk: 1, riskUnit: "percent" },
    { id: "d", type: "long", points },
    { id: "e", type: "rect", points, account: 10000, risk: 1, riskUnit: "percent" },
  ]);
  app.state = JSON.parse(saved);
  const [a, b, c, d, e] = app.getDrawings("TEST");
  assert.deepEqual([a.account, a.risk, a.riskUnit], [10000, 1, "percent"]);
  assert.deepEqual([b.account, b.risk, b.riskUnit], [5000, 50, "amount"]);
  for (const x of [c, d, e]) assert.ok(!("account" in x) && !("risk" in x) && !("riskUnit" in x), x.id);
});

test("the last sizing is remembered per currency, outside undo", () => {
  const methods = appSource.slice(appSource.indexOf("  rememberedSizing(currency) {"), appSource.indexOf("  getDrawings(symbol) {"));
  const app = new (Function("POSITION_TOOLS", "cleanSizing", "moneyOf", `return class { ${methods} }`)(POSITION_TOOLS, cleanSizing, moneyOf))();
  app.state = { drawings: {} };
  assert.deepEqual(app.newDrawingSizing("long", "USD"), {});
  app.rememberSizing({ account: 10000, risk: 1, riskUnit: "percent" }, "USD");
  app.rememberSizing({ account: 500000, risk: 2000, riskUnit: "amount" }, "INR");
  app.rememberSizing({ account: 8000, risk: 1, riskUnit: "percent" }, "GBX"); // London: pounds
  // A new drawing also records the currency its account is in.
  assert.deepEqual(app.newDrawingSizing("long", "USD"), { account: 10000, risk: 1, riskUnit: "percent", accountCurrency: "USD" });
  assert.deepEqual(app.newDrawingSizing("short", "INR"), { account: 500000, risk: 2000, riskUnit: "amount", accountCurrency: "INR" });
  assert.deepEqual(app.newDrawingSizing("long", "GBX"), { account: 8000, risk: 1, riskUnit: "percent", accountCurrency: "GBP" });
  assert.deepEqual(app.newDrawingSizing("long", "JPY"), {});
  assert.deepEqual(app.newDrawingSizing("rect", "USD"), {});
  app.rememberSizing(null, "USD");
  assert.deepEqual(app.newDrawingSizing("long", "USD"), {});
  assert.equal(app.state.sizing.USD, null); // kept as null so the server's merge clears it
  // Not part of the chart snapshot undo steps through.
  assert.doesNotMatch(chartSnapshot(app.state), /sizing|500000/);
  // A hand-edited or odd value is ignored.
  app.state.sizing = [1, 2];
  assert.equal(app.rememberedSizing("USD"), null);
  app.rememberSizing({ account: 100, risk: 1 }, null);
  assert.deepEqual(app.state.sizing, { none: { account: 100, risk: 1, riskUnit: "percent" } });
});

test("the position size menu saves only good numbers, remembers them, and turns off when cleared", () => {
  const d = { id: "p", type: "long", points: [{ time: 100, price: 200 }, { time: 200, price: 190 }] };
  let saves = 0;
  const app = { state: {}, rememberSizing(s, cur) { this.state.sizing = { [cur]: cleanSizing(s) }; }, rememberedSizing: () => null };
  const pane = { app, cfg: { symbol: "US:AAPL" }, shownCurrency: () => "USD" };
  const inputs = { account: { value: "", classList: { add() {}, remove() {} }, focus() {} }, risk: { value: "1", classList: { add() {}, remove() {} }, focus() {} } };
  const err = { textContent: "" }, out = { innerHTML: "" };
  const toolbar = Object.assign(Object.create(DrawToolbar.prototype), { item: d, pane, bar: {}, save: () => saves++ });
  const open = () => {
    toolbar.pop = { querySelector: (q) => (q === ".dtb-err" ? err : q === ".dtb-sz-out" ? out : inputs[/data-sz="(\w+)"/.exec(q)?.[1]]) };
    toolbar.closePop = () => { toolbar.pop = null; };
  };
  toolbar.render(d);
  assert.match(toolbar.bar.innerHTML, /data-act="size" class=""/);
  open();
  assert.match(toolbar.sizeMenu(d), /data-unit="percent" class="on"[^>]*>%<.*data-unit="amount"[^>]*>USD</);
  assert.doesNotMatch(toolbar.sizeMenu(d), /data-szact="off"/); // nothing to turn off yet
  // Bad numbers: an error, nothing saved.
  for (const [account, risk] of [["-5", "1"], ["abc", "1"], ["10000", "0"], ["10000", "150"]]) {
    inputs.account.value = account; inputs.risk.value = risk;
    toolbar.applySize();
    assert.ok(err.textContent, `${account} / ${risk}`);
    assert.equal(saves, 0);
    assert.equal(d.account, undefined);
  }
  // Good numbers: the result shows as you type, then Apply saves and remembers them.
  inputs.account.value = "10,000"; inputs.risk.value = "1";
  toolbar.showSize();
  assert.match(out.innerHTML, /Quantity<\/span><b>10<\/b>.*Loss at stop<\/span><b>100\.00 USD/);
  toolbar.applySize();
  assert.equal(saves, 1);
  assert.deepEqual([d.account, d.risk, d.riskUnit], [10000, 1, "percent"]);
  assert.deepEqual(app.state.sizing, { USD: { account: 10000, risk: 1, riskUnit: "percent" } });
  toolbar.render(d);
  assert.match(toolbar.bar.innerHTML, /data-act="size" class="on"/);
  // A fixed amount larger than the account is refused.
  open();
  toolbar.sizeUnit = "amount";
  inputs.risk.value = "20000";
  toolbar.applySize();
  assert.equal(saves, 1);
  assert.match(err.textContent, /no larger than the account/);
  // Clearing the account size turns sizing off, here and for new drawings.
  inputs.account.value = "";
  toolbar.applySize();
  assert.equal(saves, 2);
  assert.ok(!("account" in d) && !("risk" in d) && !("riskUnit" in d));
  assert.deepEqual(app.state.sizing, { USD: null });
});

import { fibExtPrice, pitchforkLines, inTriangle, fmtSpan, TOOLS, TOOL_GROUPS, TOOL_BY_ID } from "../public/js/drawings.js";

test("fib extension repeats the a→b move from c", () => {
  assert.equal(fibExtPrice(100, 150, 120, 0), 120);
  assert.equal(fibExtPrice(100, 150, 120, 1), 170);
  assert.ok(close(fibExtPrice(100, 150, 120, 1.618), 200.9));
  assert.equal(fibExtPrice(200, 150, 180, 1), 130);
});

test("pitchfork lines run parallel to the median from a through the middle of b–c", () => {
  const f = pitchforkLines({ x: 0, y: 0 }, { x: 10, y: -10 }, { x: 10, y: 10 }, 100);
  assert.deepEqual(f.mid, { x: 10, y: 0 });
  assert.ok(close(f.median[1].x, 100) && close(f.median[1].y, 0));
  assert.ok(close(f.upper[1].y, -10) && close(f.lower[1].y, 10));
});

test("inTriangle and fmtSpan", () => {
  const a = { x: 0, y: 0 }, b = { x: 10, y: 0 }, c = { x: 0, y: 10 };
  assert.equal(inTriangle(2, 2, a, b, c), true);
  assert.equal(inTriangle(9, 9, a, b, c), false);
  assert.equal(fmtSpan(45 * 60), "45m");
  assert.equal(fmtSpan(6.5 * 3600), "6h 30m");
  assert.equal(fmtSpan(3 * 86400 + 4 * 3600), "3d 4h");
  assert.equal(fmtSpan(-12 * 86400), "12d");
});

test("every tool is in exactly one toolbar group", () => {
  const grouped = TOOL_GROUPS.flatMap((g) => g.tools);
  assert.equal(new Set(grouped).size, grouped.length);
  assert.deepEqual([...grouped].sort(), TOOLS.map((t) => t.id).sort());
  for (const id of grouped) assert.ok(TOOL_BY_ID[id].icon);
});

import { parseIntervalInput, shortcutSections } from "../public/js/keys.js";

test("typing an interval: numbers are minutes, whole hours become hours, letters pick the unit", () => {
  const cases = { 15: "15m", 1: "1m", 60: "1h", 240: "4h", 90: "90m", "4h": "4h", "4H": "4h", "1D": "1D", "1d": "1D", D: "1D", W: "1W", "2w": "2W", M: "1M", "3M": "3M", "5m": "5m", "30s": "30s", " 1 D ": "1D" };
  for (const [k, v] of Object.entries(cases)) assert.equal(parseIntervalInput(k), v, k);
  for (const bad of ["", "abc", "0", "1x", "h4", "-5", "1.5h"]) assert.equal(parseIntervalInput(bad), null, bad);
});

test("shortcuts list includes every drawing shortcut", () => {
  const secs = shortcutSections({ KeyT: "trend", KeyH: "hline" }, (id) => ({ trend: "Trend line", hline: "Horizontal line" })[id]);
  const draw = secs.find((s) => s.title === "Drawing").rows;
  assert.deepEqual(draw.slice(0, 2), [["Alt + T", "Trend line"], ["Alt + H", "Horizontal line"]]);
});

import { currencyOf } from "../public/js/currency.js";

test("currency at the top of the price scale", () => {
  const cases = {
    "YAHOO:RELIANCE.NS": "INR", "YAHOO:500325.BO": "INR", "YAHOO:^NSEI": "INR", "YAHOO:^INDIAVIX": null,
    "BINANCE:BTCUSDT": "USDT", "BINANCE:ETHBTC": "BTC", "BYBIT:BTCUSDT.P": "USDT", "BINANCE:BTCFDUSD": "FDUSD",
    "COINBASE:BTC-USD": "USD", "FX:USDINR": "INR", "FX:EURUSD": "USD", "CSV:MYDATA": null,
  };
  for (const [s, c] of Object.entries(cases)) assert.equal(currencyOf(s), c, s);
});

import { rateAt, convertBars, fiatOf, canConvert } from "../public/js/fx.js";

test("currency conversion uses each bar's daily rate through USD", () => {
  const usdInr = { times: [100, 200], closes: [80, 90] };
  const usdEur = { times: [100, 200], closes: [0.9, 1] };
  assert.equal(rateAt(usdInr, 50), 80);
  assert.equal(rateAt(usdInr, 150), 80);
  assert.equal(rateAt(usdInr, 250), 90);
  assert.equal(rateAt(null, 150), 1);
  const bars = [{ time: 150, open: 800, high: 1600, low: 400, close: 800, volume: 5 }, { time: 210, open: 900, high: 900, low: 900, close: 900, volume: 7 }];
  const usd = convertBars(bars, usdInr, null);
  assert.deepEqual(usd.map((b) => b.close), [10, 10]);
  assert.equal(usd[0].high, 20);
  assert.equal(usd[1].volume, 7);
  const eur = convertBars(bars, usdInr, usdEur);
  assert.ok(close(eur[0].close, 9) && close(eur[1].close, 10));
  assert.equal(fiatOf("USDT"), "USD");
  assert.equal(canConvert("USDT"), true);
  assert.equal(canConvert("BTC"), false);
});

import { sweepPoints } from "../public/js/drawings.js";

test("the middle button removes the drawing under it, or every drawing a sweep crosses, but never a locked one", () => {
  const layer = new DrawingLayer({ timeToX: (t) => t });
  layer.attached({ series: { priceToCoordinate: (p) => p }, requestUpdate() {} });
  const h1 = { type: "hline", points: [{ time: 0, price: 100 }] };
  const h2 = { type: "hline", points: [{ time: 0, price: 102 }] };
  const locked = { type: "hline", points: [{ time: 0, price: 200 }], locked: true };
  const v = { type: "vline", points: [{ time: 300, price: 0 }] };
  layer.setItems([h1, h2, locked, v]);
  // A click takes the nearest drawing only.
  let marked = new Set();
  assert.equal(layer.collect(50, 101.4, marked), false);
  assert.deepEqual([...marked], [h2]);
  // A sweep takes every drawing it passes, two close lines included, and reports the locked one.
  marked = new Set();
  let locks = false;
  for (const p of sweepPoints({ x: 50, y: 90 }, { x: 320, y: 210 })) locks = layer.collect(p.x, p.y, marked, true) || locks;
  assert.deepEqual(new Set(marked), new Set([h1, h2, v]));
  assert.equal(locks, true);
  assert.ok(!marked.has(locked));
});

test("a sweep is checked every few pixels, so a fast move doesn't jump a line", () => {
  const pts = sweepPoints({ x: 0, y: 0 }, { x: 40, y: 0 }, 4);
  assert.equal(pts.length, 10);
  assert.deepEqual(pts.at(-1), { x: 40, y: 0 });
  assert.deepEqual(pts[0], { x: 4, y: 0 });
  assert.equal(sweepPoints({ x: 5, y: 5 }, { x: 5, y: 5 }).length, 1);
});

import { magnetPrice, MAGNET_MODES } from "../public/js/drawings.js";

test("the magnet: off leaves the point, weak snaps only when close on screen, strong always snaps", () => {
  const bar = { open: 100, high: 110, low: 95, close: 105 };
  const toY = (p) => 1000 - p * 4; // 4 pixels per unit of price
  assert.deepEqual(MAGNET_MODES, ["off", "weak", "strong"]);
  assert.equal(magnetPrice(bar, 108, "off", toY), null);
  assert.equal(magnetPrice(bar, 108, undefined, toY), null);
  assert.equal(magnetPrice(null, 108, "strong", toY), null);
  // Strong: 108 is nearest the high, 8 pixels away or 80.
  assert.equal(magnetPrice(bar, 108, "strong", toY), 110);
  assert.equal(magnetPrice(bar, 130, "strong", toY), 110);
  assert.equal(magnetPrice(bar, 96, "strong", toY), 95);
  // Weak: within 12 pixels (3 units) only.
  assert.equal(magnetPrice(bar, 108, "weak", toY), 110);
  assert.equal(magnetPrice(bar, 114, "weak", toY), null);
  assert.equal(magnetPrice(bar, 103.5, "weak", toY), 105);
  // Zoomed out, the same gap is fewer pixels, so weak catches it.
  assert.equal(magnetPrice(bar, 114, "weak", (p) => 1000 - p), 110);
  // A price off the screen can't be measured, so weak leaves it.
  assert.equal(magnetPrice(bar, 108, "weak", () => null), null);
});

test("Rectangle bell saves a fixed price snapshot on its own pane, not on cancel or replay", async () => {
  const source = readFileSync(new URL("../public/js/app.js", import.meta.url), "utf8");
  const methods = source.slice(source.indexOf("  alertCurrencyNote("), source.indexOf("  // ---------- replay across charts"));
  const posts = [], dialogs = [];
  let confirm = true;
  const App = Function("ask", "api", "loc", `return class { ${methods} }`)(
    (note, options) => { dialogs.push({ note, ...options }); return confirm; },
    { post(url, body) { posts.push({ url, body }); } },
    (s, vars) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k]),
  );
  const d = { type: "rect", points: [{ price: 110, time: 50 }, { price: 100, time: 10 }], extendLeft: true };
  const app = Object.assign(new App(), { toast() {}, panels: { showSide() {} } });
  const pane = { app, drawings: { selected: d }, cfg: { symbol: "TEST", tf: "15m" }, extOn: () => true };
  const toolbar = Object.assign(Object.create(DrawToolbar.prototype), { item: d, pane, bar: {}, closePop() {} });
  toolbar.render(d);
  assert.match(toolbar.bar.innerHTML, /data-act="alert".*Add price zone alert/);
  const click = () => toolbar.onClick({ target: { closest: (q) => q === "[data-act],[data-set]" ? { dataset: { act: "alert" } } : null } });
  pane.replay = { index: 5 };
  await click();
  pane.replay = null;
  d.points[0].price = 100;
  await click();
  assert.equal(dialogs.length, 0);
  d.points[0].price = 110;
  confirm = false;
  await click();
  assert.equal(posts.length, 0);
  confirm = true;
  await click();
  assert.match(dialogs.at(-1).title, /TEST · 15m · Close enters fixed zone 100–110/);
  assert.match(dialogs.at(-1).note, /Moving or deleting the rectangle won’t change the alert/);
  d.points[1].price = 90;
  assert.deepEqual(posts, [{ url: "/api/alerts", body: { symbol: "TEST", tf: "15m", ext: true,
    left: "close", op: "entersZone", right: { low: 100, high: 110 }, trigger: "oncePerBarClose" } }]);
});

test("indicator panes share one list of drawings, each pane showing its own", () => {
  const pane = { timeToX: (t) => t };
  const main = new DrawingLayer(pane);
  main.attached({ series: { priceToCoordinate: (p) => p, coordinateToPrice: (y) => y }, requestUpdate() {} });
  const rsi = new DrawingLayer(pane, { owner: main, paneKey: "rsi", paneIndex: 1 });
  let rsiRedrawn = 0;
  rsi.attached({ series: { priceToCoordinate: (p) => 100 - p, coordinateToPrice: (y) => 100 - y, priceFormatter: () => ({ format: (v) => v.toFixed(1) }) }, requestUpdate: () => rsiRedrawn++ });
  main.subs.push(rsi);
  const onPrice = { type: "hline", points: [{ time: 10, price: 30 }] };
  const onRsi = { type: "hline", pane: "rsi", points: [{ time: 10, price: 70 }] };
  main.setItems([onPrice, onRsi]);
  // Same list and selection from either layer.
  assert.equal(rsi.items, main.items);
  rsi.selected = onRsi;
  assert.equal(main.selected, onRsi);
  // Each layer finds only its own drawings, in its own scale: 70 on the RSI is y 30 there.
  assert.equal(main.hitTest(50, 30), onPrice);
  assert.equal(rsi.hitTest(50, 30), onRsi);
  assert.equal(main.hitTest(50, 70), null);
  assert.ok(main.owns(onPrice) && !main.owns(onRsi) && rsi.owns(onRsi));
  assert.equal(rsi.toPrice(25), 75);
  assert.equal(rsi.fmt(63.546), "63.5");
  // An update from either repaints both panes.
  rsiRedrawn = 0;
  rsi.update();
  assert.equal(rsiRedrawn, 1);
  // A layer whose series was replaced (live charts rebuild panes) hands over to the current one.
  const replaced = new DrawingLayer(pane, { owner: main, paneKey: "rsi", paneIndex: 1 });
  assert.equal(replaced.toPrice(25), 75);
});

test("a drawing on an indicator pane keeps its pane when saved", () => {
  const app = new DrawingApp();
  let saved;
  app.state = { drawings: {} };
  app.panes = [];
  app.persist = () => { saved = JSON.parse(JSON.stringify(app.state)); };
  app.saveDrawings("TEST", [
    { id: "a", type: "trend", pane: "rsi", points: [{ time: 1, price: 70 }, { time: 2, price: 30 }] },
    { id: "b", type: "trend", pane: "custom:My oscillator", points: [{ time: 1, price: 1 }, { time: 2, price: 2 }] },
    { id: "c", type: "trend", pane: "<script>", points: [{ time: 1, price: 1 }, { time: 2, price: 2 }] },
    { id: "d", type: "hline", points: [{ time: 1, price: 100 }] },
  ]);
  assert.deepEqual(saved.drawings.TEST.map((d) => d.pane), ["rsi", "custom:My oscillator", undefined, undefined]);
});
