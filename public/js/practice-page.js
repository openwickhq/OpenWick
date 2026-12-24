// The Practice page (/practice): a chart game in three modes, laid out as one board. The mode cards
// sit on top; under them the board (recent results as pips, Settings, the chart, and in Trading its
// playback bar) with the action panel beside it, which holds Up and Down or the order ticket and then
// the result in the same place; under the board today's list (and in Trading the trades on the
// chart) beside the totals.
// - Trading: the next 40, 80 or 120 bars of a hidden chart replay one at a time, to be traded long or
//   short with a stop and a target (public/lib/practice-trade.js); a review compares the return
//   with holding.
// - Guess: say Up, Down or Skip for the next 5, 10 or 20 bars, one chart after another.
// - Daily challenge: the same ten charts for everyone each day (public/lib/practice-daily.js), Up or
//   Down over 10 daily bars, with a result to copy or save as an image and a streak of days played.
// Each chart shows 120 daily or weekly bars of a random symbol from the six markets' main lists or
// the top coins, with the name, the dates and the real prices hidden (rebased so the last close is
// 100). Picking and scoring are public/lib/practice.js. Everything stays in localStorage.
import { api, esc, ticker } from "./api.js";
import { $, mountSite, onThemeChange } from "./site.js";
import { lang, loc } from "./i18n.js";
import { countryByCode, shortName } from "../lib/markets.js";
import SYMBOLS from "./symbol-index.js";
import * as P from "../lib/practice.js";
import * as T from "../lib/practice-trade.js";
import * as D from "../lib/practice-daily.js";
import * as G from "../lib/practice-progress.js";
import * as R from "../lib/practice-rating.js";
import { sma, rsiOf } from "../lib/indicators.js";

const LW = window.LightweightCharts;
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

// ---------- kept on this computer ----------
const SAVE = "ow.practice", STATS = "ow.practice.stats", HIST = "ow.practice.today";
const TSTATS = "ow.practice.trade.stats", THIST = "ow.practice.trade.today";
const DAILY = "ow.practice.daily", STREAK = "ow.practice.streak", DAYS = "ow.practice.days", RATING = "ow.practice.rating";
const readJson = (k) => {
  try {
    return JSON.parse(localStorage.getItem(k) || "null");
  } catch {
    return null;
  }
};
const writeJson = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    /* private mode or full */
  }
};
const MODES = ["guess", "trade", "daily"];
const modeName = (m) => ({ guess: loc("Quick practice"), trade: loc("Simulation"), daily: loc("Daily challenge") })[m];
const saved = readJson(SAVE) || {};
const IND = ["ma20", "ma50", "rsi"];
// Replay speeds, in bars a second at 1x times the factor.
const SPEEDS = [1, 2, 5];
const opts = {
  // Trading comes first.
  mode: MODES.includes(saved.mode) ? saved.mode : "guess",
  length: T.LENGTHS.includes(saved.length) ? saved.length : 80,
  stop: T.STOPS.includes(saved.stop) ? saved.stop : null,
  target: T.TARGETS.includes(saved.target) ? saved.target : null,
  speed: SPEEDS.includes(saved.speed) ? saved.speed : 2,
  // The daily challenge being played: 5, 10, 20 or 30 days ahead.
  dailyH: D.DAILY_HORIZONS.includes(saved.dailyH) ? saved.dailyH : D.DAILY_HORIZON,
  tf: saved.tf === "1W" ? "1W" : "1D",
  horizon: P.HORIZONS.includes(saved.horizon) ? saved.horizon : 10,
  markets: Array.isArray(saved.markets) ? saved.markets.filter((m) => P.MARKETS.includes(m)) : [...P.MARKETS],
  // Indicators on the Trading chart, off until picked in Settings.
  ind: Array.isArray(saved.ind) ? saved.ind.filter((k) => IND.includes(k)) : [],
};
if (!opts.markets.length) opts.markets = [...P.MARKETS];
const keepOpts = () => writeJson(SAVE, opts);
// The local date, as YYYY-MM-DD: today's lists and the daily challenge belong to it.
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
let stats = P.readStats(readJson(STATS));
let history = P.readHistory(readJson(HIST), today());
let tstats = T.readTradeStats(readJson(TSTATS));
let thistory = T.readTradeHistory(readJson(THIST), today());
let daily = D.readDaily(readJson(DAILY), today());
let streak = D.readStreak(readJson(STREAK));
// The skill rating of each game: Guess (the daily challenges count too) and Trading.
const ratingIn = readJson(RATING) || {};
const ratings = { guess: R.readRating(ratingIn.guess), trade: R.readRating(ratingIn.trade) };
const game = () => (isTrade() ? "trade" : "guess");
const rankText = (n) => ({ Novice: loc("Novice"), Apprentice: loc("Apprentice"), Analyst: loc("Analyst"), Strategist: loc("Strategist"), Expert: loc("Expert"), Master: loc("Master") })[n] || n;
const rankName = (r) => rankText(R.rankOf(r).name);
// Rates one chart; returns what the result panel says about it.
function rateChart(win) {
  const k = game(), was = ratings[k], before = R.placed(was) ? R.rankOf(was.r).index : -1;
  const next = R.rate(was, win);
  ratings[k] = { r: next.r, n: next.n, peak: next.peak };
  writeJson(RATING, ratings);
  const now = R.placed(ratings[k]) ? R.rankOf(next.r).index : -1;
  return { change: next.change, placedNow: before < 0 && now >= 0, rankUp: before >= 0 && now > before };
}
function rateLine(x) {
  if (!x) return "";
  const k = ratings[game()], sign = x.change > 0 ? "+" : x.change < 0 ? "−" : "±";
  const head = R.placed(k) ? `${esc(loc("Rating"))} <b>${nf(0).format(Math.round(k.r))}</b>` : esc(loc("Placement {n} of {total}", { n: nf(0).format(k.n), total: nf(0).format(R.PLACEMENT) }));
  return `<p class="pz-rate">${head} <span class="${tone(x.change)}">${sign}${nf(0).format(Math.abs(x.change))}</span></p>${x.rankUp || x.placedNow ? `<p class="pz-best">${esc(x.rankUp ? loc("New rank: {rank}", { rank: rankName(k.r) }) : loc("Your rank: {rank}", { rank: rankName(k.r) }))}</p>` : ""}`;
}
// The day-by-day record behind the 30-day chart.
let days = G.readDays(readJson(DAYS));
const recordDay = (mode, win) => {
  days = G.addDay(days, today(), mode, win);
  writeJson(DAYS, days);
};

const isTrade = () => opts.mode === "trade";
const isDaily = () => opts.mode === "daily";
// The daily challenge uses the same settings for everyone.
const tfNow = () => (isDaily() ? "1D" : opts.tf);
const horizonNow = () => (isDaily() ? opts.dailyH : opts.horizon);
// The answers of the daily challenge being played, and how many of today's challenges are done.
const dailySet = () => daily.sets[opts.dailyH];
const doneSets = () => D.DAILY_HORIZONS.filter((h) => D.dailyDone(daily, h)).length;

// ---------- numbers ----------
const nf = (d) => new Intl.NumberFormat(lang, { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v) => (Number.isFinite(v) ? `${v > 0 ? "+" : ""}${nf(2).format(v).replace(/^-/, "−")}%` : "—");
const share = (v) => (v == null ? "—" : `${nf(0).format(v)}%`);
const tone = (v) => (!Number.isFinite(v) || v === 0 ? "" : v > 0 ? "up" : "down");
const fmtR = (r) => (Number.isFinite(r) ? `${r > 0 ? "+" : ""}${nf(1).format(r).replace(/^-/, "−")}R` : "—");
const marketName = (m) => loc(shortName(countryByCode[m]));
const dateText = (t) => new Date(t * 1000).toLocaleDateString(lang, { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });
const shortDate = (t) => new Date(t * 1000).toLocaleDateString(lang, { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const todayText = () => dateText(D.dayStart(today()));
const chartHref = (symbol, tf, t) => `/chart?symbol=${encodeURIComponent(symbol)}&tf=${tf}&date=${t}`;
const ARROW_UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>';
const ARROW_DOWN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" /></svg>';
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" /></svg>';
const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" /></svg>';
const GO = '<svg class="go-ar" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M12.5 6.5 18 12l-5.5 5.5" /></svg>';
const cell = (label, value, cls = "") => `<div><span class="muted">${esc(label)}</span><b class="${cls}">${value}</b></div>`;

// ---------- charts to play ----------
const POOL = P.buildPool(SYMBOLS);
const rand = (() => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return P.seeded(a[0]);
})();
const recent = [];
// Daily bars: about ten years; weekly: about fifteen.
const LIMIT = { "1D": 2500, "1W": 800 };

// A symbol's bars and the bar to stop at (`pick` chooses it), or null when the history is too short.
async function loadRound(s, tf, pick) {
  const r = await api.candles(s.symbol, tf, LIMIT[tf]);
  // The newest bar may not have closed yet.
  const bars = P.cleanBars(r.candles).slice(0, -1);
  const i = pick(bars);
  return i < 0 ? null : { ...s, symbol: r.symbol || s.symbol, tf, bars, i };
}
// A random chart. Tries a few symbols before giving up. Trading needs room for its longest replay,
// so a change of length needs no new chart.
async function makeRound(tf, mode) {
  let lastErr = null;
  const after = mode === "trade" ? Math.max(...T.LENGTHS) : P.AFTER;
  for (let tries = 0; tries < 6; tries++) {
    const s = P.pickSymbol(rand, POOL, opts.markets, recent);
    if (!s) break;
    try {
      const r = await loadRound(s, tf, (bars) => P.pickDecision(rand, bars.length, { after }));
      if (!r) continue;
      recent.push(s.symbol);
      if (recent.length > 30) recent.shift();
      return r;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("no symbol");
}
// Chart k of today's challenge for horizon h: the first of its candidates that loads with enough
// history.
const plans = new Map();
async function makeDailyRound(k, h) {
  const key = `${today()} ${h}`;
  if (!plans.has(key)) plans.set(key, D.dailyPlan(today(), POOL, h));
  let lastErr = null;
  for (const c of plans.get(key)[k] || []) {
    try {
      const r = await loadRound(c, "1D", (bars) => D.dailyIndex(bars, c.target, { horizon: h }));
      if (r) return r;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("no chart");
}

// phase: loading, guess, playing, trade, done, error, or daily-done (today's challenge finished).
let round = null, next = null, phase = "loading", choice = null, timer = 0, auto = 0, starts = 0;
// Trading: the replay's state and its play timer.
let tr = null, play = 0;
// How long a result stays before the next chart comes up (Enter or the button skips the wait).
const NEXT_AFTER = 2600;
// The next chart loads while this one is played, so Enter shows it straight away. In the daily
// challenge that's the next chart of the plan.
const dailyAt = () => dailySet().length;
const roundKey = (ahead = 0) => (isDaily() ? `daily ${today()} ${opts.dailyH} ${dailyAt() + ahead}` : `${opts.mode} ${tfNow()} ${opts.markets.join()}`);
const makeFor = (ahead = 0) => (isDaily() ? makeDailyRound(dailyAt() + ahead, opts.dailyH) : makeRound(tfNow(), opts.mode));
function prefetch() {
  const ahead = isDaily() ? 1 : 0;
  if (isDaily() && dailyAt() + ahead >= D.DAILY_CHARTS) return (next = null);
  const p = makeFor(ahead);
  p.catch(() => {});
  next = { key: roundKey(ahead), p };
}
async function startRound() {
  const id = ++starts;
  clearInterval(timer);
  clearTimeout(auto);
  togglePlay(false);
  tr = null;
  pick = null;
  note = null;
  $("#pgFlash").hidden = true;
  $("#pgChart").classList.remove("pz-picking");
  choice = null;
  daily = D.readDaily(daily, today());
  if (isDaily() && D.dailyDone(daily, opts.dailyH)) {
    phase = "daily-done";
    showDone();
    return drawAll();
  }
  phase = "loading";
  $("#pgGrid").classList.remove("pz-rest");
  drawAll();
  showMsg(loc("Picking a chart…"));
  const key = roundKey();
  const ready = next?.key === key ? next.p : makeFor();
  next = null;
  try {
    round = await ready;
  } catch {
    if (id !== starts) return;
    phase = "error";
    showMsg(loc("No chart could be loaded just now. Check the connection and try again."), true);
    return drawPad();
  }
  // A newer start (a change of mode or settings) has taken over.
  if (id !== starts) return;
  phase = isTrade() ? "trade" : "guess";
  drawRound();
  drawAll();
  prefetch();
}

// ---------- the chart ----------
let chart = null, candles = null, vols = null, view = null;
// Indicators drawn from the bars shown so far, so they never see the hidden future. Trading only.
let inds = {};
const indOn = (k) => isTrade() && opts.ind.includes(k);
function syncIndicators() {
  const want = { ma20: indOn("ma20"), ma50: indOn("ma50"), rsi: indOn("rsi") };
  for (const k of IND) {
    if (!want[k] && inds[k]) {
      chart.removeSeries(inds[k]);
      delete inds[k];
    }
  }
  const lineOpts = { lineWidth: 1.5, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false };
  if (want.ma20 && !inds.ma20) inds.ma20 = chart.addSeries(LW.LineSeries, { ...lineOpts, color: "#d4a514", title: "MA 20" });
  if (want.ma50 && !inds.ma50) inds.ma50 = chart.addSeries(LW.LineSeries, { ...lineOpts, color: "#9598a1", title: "MA 50" });
  if (want.rsi && !inds.rsi) {
    inds.rsi = chart.addSeries(LW.LineSeries, { ...lineOpts, color: "#d4a514", lastValueVisible: true, title: "RSI 14", priceFormat: { type: "price", precision: 0, minMove: 1 }, autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }) }, 1);
    for (const price of [70, 30]) inds.rsi.createPriceLine({ price, color: css("--muted"), lineWidth: 1, lineStyle: LW.LineStyle.Dashed, axisLabelVisible: false, title: "" });
    chart.panes()[1]?.setHeight(90);
  }
  if (!want.rsi && chart.panes().length > 1) chart.removePane(1);
  $("#pgChart").classList.toggle("pz-rsi", !!want.rsi);
}
function setIndicators(shown) {
  syncIndicators();
  if (!Object.keys(inds).length) return;
  const close = shown.map((b) => b.close);
  const data = (vals) => vals.map((v, i) => (Number.isFinite(v) ? { time: shown[i].time, value: v } : { time: shown[i].time }));
  inds.ma20?.setData(data(sma(close, 20)));
  inds.ma50?.setData(data(sma(close, 50)));
  inds.rsi?.setData(data(rsiOf(close, 14)));
}
// Light drawing on the Simulation chart: a horizontal line where clicked, or a trend line between two
// clicked bars. Gone with the next chart.
let tool = null, drawn = [], trendFrom = null;
function clearDrawings() {
  for (const d of drawn) d.line ? candles?.removePriceLine(d.line) : chart?.removeSeries(d.series);
  drawn = [];
  trendFrom = null;
  tool = null;
  drawTools();
}
function drawTools() {
  const box = $("#pgDraw");
  if (!box) return;
  const b = (k, label) => `<button type="button" class="pz-tool${tool === k ? " active" : ""}" data-d="${k}" aria-pressed="${tool === k}">${esc(label)}</button>`;
  box.innerHTML = b("hline", loc("Horizontal line")) + b("trend", loc("Trend line")) + (drawn.length ? b("clear", loc("Clear drawings")) : "");
  $("#pgChart").classList.toggle("pz-drawing", !!tool);
  const hint = $("#pgDrawHint");
  hint.textContent = tool === "trend" ? (trendFrom ? loc("Click the second point.") : loc("Click the first point.")) : tool === "hline" ? loc("Click a price on the chart.") : "";
}
function onChartClick(param) {
  if (!param.point || !isTrade()) return;
  const price = candles.coordinateToPrice(param.point.y);
  if (!Number.isFinite(price)) return;
  // Placing the open trade's stop or target where the chart was clicked.
  if (pick) {
    const why = tr?.pos && phase === "trade" ? T.setLevel(tr, pick, price) : "flat";
    if (why && why !== "flat") return say(problemText(why), true);
    pick = null;
    $("#pgChart").classList.remove("pz-picking");
    drawTradeMarks();
    return drawTradeState();
  }
  if (!tool) return;
  if (tool === "hline") {
    drawn.push({ line: candles.createPriceLine({ price, color: css("--text"), lineWidth: 2, lineStyle: LW.LineStyle.Solid, axisLabelVisible: true, title: "" }) });
    tool = null;
  } else if (tool === "trend" && param.time != null) {
    if (!trendFrom) trendFrom = { time: param.time, value: price };
    else if (param.time !== trendFrom.time) {
      const series = chart.addSeries(LW.LineSeries, { color: css("--text"), lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, autoscaleInfoProvider: () => null });
      series.setData([trendFrom, { time: param.time, value: price }].sort((a, b) => a.time - b.time));
      drawn.push({ series });
      trendFrom = null;
      tool = null;
    }
  }
  drawTools();
}
function makeChart() {
  inds = {};
  drawn = [];
  trendFrom = null;
  const el = $("#pgChart");
  chart?.remove?.();
  el.querySelector(".pg-canvas")?.remove();
  const box = document.createElement("div");
  box.className = "pg-canvas";
  el.prepend(box);
  const line = { color: css("--chart-crosshair"), labelBackgroundColor: css("--chart-crosshair-label") };
  chart = LW.createChart(box, {
    autoSize: true,
    layout: { background: { type: "solid", color: css("--chart-bg") }, textColor: css("--chart-text"), fontSize: 11, attributionLogo: false },
    grid: { vertLines: { visible: false }, horzLines: { color: css("--chart-grid") } },
    rightPriceScale: { borderVisible: false, scaleMargins: { top: 0.08, bottom: 0.22 } },
    timeScale: { visible: false, borderVisible: false },
    crosshair: { mode: LW.CrosshairMode.Normal, vertLine: { ...line, labelVisible: false }, horzLine: line },
    localization: { priceFormatter: (v) => nf(2).format(v) },
    handleScroll: false,
    handleScale: false,
  });
  // The price scale always takes in the trade's entry, stop and target, so their lines stay on screen.
  const withLevels = (base) => {
    const r = base();
    if (!r?.priceRange || !levels.length) return r;
    return { ...r, priceRange: { minValue: Math.min(r.priceRange.minValue, ...levels), maxValue: Math.max(r.priceRange.maxValue, ...levels) } };
  };
  candles = chart.addSeries(LW.CandlestickSeries, { upColor: css("--candle-up"), downColor: css("--candle-down"), borderVisible: false, wickUpColor: css("--wick-up"), wickDownColor: css("--wick-down"), priceLineVisible: false, lastValueVisible: false, autoscaleInfoProvider: withLevels });
  vols = chart.addSeries(LW.HistogramSeries, { priceScaleId: "vol", priceLineVisible: false, lastValueVisible: false, priceFormat: { type: "volume" } });
  chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 }, visible: false });
  candles.createPriceLine({ price: 100, color: css("--muted"), lineWidth: 1, lineStyle: LW.LineStyle.Dashed, axisLabelVisible: true, title: "" });
  chart.timeScale().subscribeVisibleLogicalRangeChange(placeBox);
  chart.timeScale().subscribeSizeChange(placeBox);
  chart.subscribeClick(onChartClick);
}
// "#18a57b" or "rgb(24, 165, 123)" -> "rgba(24, 165, 123, a)": the chart draws on a canvas, which needs plain colours.
const tint = (c, a) => {
  const h = /^#([0-9a-f]{3,8})$/i.exec(c)?.[1];
  const hex = h?.length === 3 || h?.length === 4 ? [...h.slice(0, 3)].map((x) => x + x).join("") : h?.length >= 6 ? h.slice(0, 6) : null;
  const n = hex ? parseInt(hex, 16) : null;
  const rgb = n != null ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : /rgba?\(([^)]+)\)/.exec(c)?.[1].split(",").slice(0, 3).map(Number);
  return rgb?.length === 3 && rgb.every(Number.isFinite) ? `rgba(${rgb.join(", ")}, ${a})` : c;
};
const volBar = (b) => ({ time: b.time, value: b.volume ?? 0, color: tint(css(b.close >= b.open ? "--candle-up" : "--candle-down"), 0.35) });
// The bars shown so far: the round's past, plus the future ones played in.
function setBars(n = 0) {
  const shown = [...view.past, ...view.future.slice(0, n)];
  candles.setData(shown.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));
  vols.setData(view.past[0].volume == null ? [] : shown.map(volBar));
  setIndicators(shown);
  fitRange();
}
// Trade mode keeps the latest bars in view, with a little room on the right.
const fitRange = () => {
  const n = view.past.length + (tr ? tr.at - tr.from : 0);
  chart.timeScale().setVisibleLogicalRange(tr ? { from: n - P.SHOWN - 0.5, to: n + 6 } : { from: -1, to: view.past.length + horizonNow() + 1.5 });
  requestAnimationFrame(placeBox);
};
// Trade mode: the open trade's entry, stop and target as lines at their prices, which stay put while
// the bars move. Flat and paused, dashed lines show where the next order's stop and target would go
// from the latest close (for a buy, or a sell while the pointer is on Sell); while the replay runs
// flat there are none, so nothing slides along with the price. An arrow marks each entry and a dot
// each exit. `levels` are the prices the scale keeps in view.
let lines = [], levels = [], marks = null, preview = "long";
const signed = (v) => `${v >= 0 ? "+" : "−"}${nf(1).format(Math.abs(v))}%`;
function drawTradeMarks() {
  for (const l of lines) candles.removePriceLine(l);
  lines = [];
  levels = [];
  marks ??= LW.createSeriesMarkers(candles, []);
  if (!tr) return marks.setMarkers([]);
  const p = tr.pos;
  const add = (price, color, title, width = 1, style = LW.LineStyle.Solid) => {
    lines.push(candles.createPriceLine({ price, color, lineWidth: width, lineStyle: style, axisLabelVisible: true, title }));
    levels.push(price);
  };
  if (p) {
    add(p.entry, css("--muted"), sideText(p.side), 1, LW.LineStyle.Dashed);
    if (p.stop != null) add(p.stop, css("--down"), `${loc("Stop")} ${signed(T.levelPct(p, p.stop))}`, 3);
    if (p.target != null) add(p.target, css("--up"), `${loc("Target")} ${signed(T.levelPct(p, p.target))}`, 3);
  } else if (phase === "trade" && !play && (opts.stop || opts.target)) {
    const last = T.lastClose(tr), dir = preview === "short" ? -1 : 1;
    if (opts.stop) add(T.levelAt(last, dir, "stop", opts.stop), css("--down"), `${loc("Stop")} ${signed(-opts.stop)}`, 2, LW.LineStyle.LargeDashed);
    if (opts.target) add(T.levelAt(last, dir, "target", opts.target), css("--up"), `${loc("Target")} ${signed(opts.target)}`, 2, LW.LineStyle.LargeDashed);
  }
  // Bar k of the replay is drawn at time (k + 1) days, as roundView() numbers them.
  const at = (k) => (k + 1) * 86400;
  const entry = (side, k) => (side === "long"
    ? { time: at(k), position: "belowBar", shape: "arrowUp", color: css("--up") }
    : { time: at(k), position: "aboveBar", shape: "arrowDown", color: css("--down") });
  const m = [];
  for (const t of tr.trades) m.push(entry(t.side, t.entryAt), { time: at(t.exitAt), position: t.side === "long" ? "aboveBar" : "belowBar", shape: "circle", color: css("--muted"), size: 0.7 });
  if (p) m.push(entry(p.side, p.entryAt));
  marks.setMarkers(m.sort((a, b) => a.time - b.time));
}
// The space for the bars still to come: a dashed line after the last bar, with how many there are.
function placeBox() {
  const fut = $("#pgFuture");
  if (!fut || !view || !chart) return;
  if (tr) return (fut.hidden = true);
  const ts = chart.timeScale();
  // Halfway between two bars (the library places whole bars only).
  const mid = (i) => {
    const a = ts.logicalToCoordinate(i - 1), b = ts.logicalToCoordinate(i);
    return a == null || b == null ? null : (a + b) / 2;
  };
  const x0 = mid(view.past.length), x1 = mid(view.past.length + horizonNow());
  if (x0 == null || x1 == null) return (fut.hidden = true);
  fut.hidden = false;
  fut.style.left = `${x0}px`;
  fut.style.width = `${Math.max(0, x1 - x0)}px`;
  const label = fut.querySelector("span");
  label.textContent = loc("Next {n} bars", { n: horizonNow() });
  // On a narrow chart the space is too small for its label.
  label.hidden = false;
  label.hidden = label.offsetWidth + 12 > x1 - x0;
}

function showMsg(text, retry = false) {
  const m = $("#pgMsg");
  m.hidden = false;
  m.innerHTML = `<p>${esc(text)}</p>${retry ? `<button type="button" class="pg-btn" id="pgRetry">${esc(loc("Try again"))}</button>` : ""}`;
  if (retry) $("#pgRetry").onclick = () => startRound();
}


function drawRound() {
  $("#pgMsg").hidden = true;
  view = P.roundView(round.bars, round.i, { horizon: isTrade() ? opts.length : horizonNow() });
  tr = isTrade() ? T.tradeStart([...view.past, ...view.future], view.past.length - 1, opts.length) : null;
  if (!chart) makeChart();
  clearDrawings();
  setBars(0);
  drawTradeMarks();
}

// ---------- guessing (Guess and the daily challenge) ----------
function answer(c) {
  if (phase !== "guess" || (c === "skip" && isDaily())) return;
  choice = c;
  phase = "playing";
  drawPad();
  // The horizon picked now is the one scored.
  view = P.roundView(round.bars, round.i, { horizon: horizonNow() });
  let n = 0;
  const step = Math.max(40, Math.round(900 / horizonNow()));
  timer = setInterval(() => {
    n += 1;
    setBars(n);
    // The score so far, ticking as the bars come in.
    const live = $("#pgLive"), now = (view.future[n - 1].close / view.past.at(-1).close - 1) * 100, sc = choice === "down" ? -now : now;
    if (live) {
      live.textContent = pct(sc);
      live.className = tone(sc);
    }
    if (n >= view.future.length) {
      clearInterval(timer);
      finish();
    }
  }, step);
}

function finish() {
  const h = horizonNow();
  const move = P.moveOf(round.bars, round.i, h);
  const score = P.scoreOf(choice, move);
  const t = round.bars[round.i].time;
  const item = { symbol: round.symbol, name: round.name, market: round.market, tf: round.tf, t, horizon: h, choice, move, score };
  let best = false, last = false;
  const rated = choice === "skip" ? null : rateChart(score > 0);
  if (isDaily()) {
    daily = D.addDaily(daily, item, today(), h);
    writeJson(DAILY, daily);
    recordDay("daily", score > 0);
    last = D.dailyDone(daily, h);
    if (last) {
      streak = D.addStreak(streak, today());
      writeJson(STREAK, streak);
    }
  } else {
    const before = stats.best;
    stats = P.addResult(stats, choice, score);
    writeJson(STATS, stats);
    history = P.addHistory(history, item, today());
    writeJson(HIST, history);
    if (choice !== "skip") recordDay("guess", score > 0);
    best = stats.best > before && stats.best >= 3;
  }
  phase = "done";
  drawAll();
  const when = round.tf === "1W" ? loc("Week of {date}", { date: dateText(t) }) : dateText(t);
  const verdict = choice === "skip" ? ["", loc("Skipped")] : score > 0 ? ["up", loc("Right")] : ["down", loc("Wrong")];
  const pad = $("#pgPad");
  pad.innerHTML = `<div class="pz-res pz-in">
      <div class="pz-verdict ${verdict[0]}">${esc(verdict[1])}</div>
      ${choice === "skip" ? `<p class="pz-sub">${esc(loc("Not counted in your results."))}</p>` : `<div class="pz-score ${tone(score)}">${pct(score)}</div>
      <p class="pz-sub">${esc(choice === "up" ? loc("You picked Up.") : loc("You picked Down."))} ${esc(loc("Your score is the move in that direction."))}</p>`}
      <p class="pz-moved">${esc(loc("The price moved {move} over the next {n} bars.", { move: pct(move), n: h }))}</p>
      ${rateLine(rated)}
      ${best ? `<p class="pz-best">${esc(loc("New best streak: {n}", { n: nf(0).format(stats.best) }))}</p>` : ""}
      <div class="pz-reveal"><b>${esc(round.name)}</b> <span class="muted">${esc(ticker(round.symbol))}</span><div class="muted">${esc(marketName(round.market))} · ${esc(when)}</div></div>
      <button type="button" class="pg-btn pg-next" data-a="next" style="--wait:${NEXT_AFTER}ms">${esc(last ? loc("See today's result") : loc("Next chart"))}<kbd>Enter</kbd></button>
      <a class="go" href="${esc(chartHref(round.symbol, round.tf, t))}"><span>${esc(loc("Open this chart at that date"))}</span>${GO}</a></div>`;
  // Play goes on by itself.
  auto = setTimeout(() => phase === "done" && act("next"), NEXT_AFTER);
}
const act = (k) => (k === "next" ? phase === "done" && startRound() : answer(k));

// The panel beside the chart before an answer: the question, Up and Down (and Skip outside the daily
// challenge), and how the run is going.
function drawAsk() {
  const off = phase !== "guess" ? " disabled" : "";
  const on = (c) => (choice === c ? " on" : "");
  const r = D.dailyResult(dailySet());
  const foot = isDaily()
    ? [[loc("Chart"), `${nf(0).format(Math.min(D.DAILY_CHARTS, dailyAt() + 1))}/${nf(0).format(D.DAILY_CHARTS)}`], [loc("Right"), nf(0).format(r.right)], [loc("Daily streak"), nf(0).format(D.currentStreak(streak, today()))]]
    : [[loc("Streak"), nf(0).format(stats.streak)], [loc("Best streak"), nf(0).format(stats.best)], [loc("Hit rate"), share(P.summary(stats).hitRate)]];
  $("#pgPad").innerHTML = `<div class="pz-ask">
      <div class="pz-q"><b>${esc(loc("Where does the price go next?"))}</b><span class="muted">${esc(loc("Over the next {n} bars", { n: horizonNow() }))}</span></div>
      <div class="pz-sides"><button type="button" class="pg-btn pz-big pz-fill-up${on("up")}" data-a="up"${off}>${ARROW_UP}${esc(loc("Up"))}<kbd>↑</kbd></button>
      <button type="button" class="pg-btn pz-big pz-fill-down${on("down")}" data-a="down"${off}>${ARROW_DOWN}${esc(loc("Down"))}<kbd>↓</kbd></button></div>
      ${phase === "playing" ? `<div class="pz-live"><span class="muted">${esc(loc("Your score so far"))}</span><b id="pgLive">${pct(0)}</b></div>` : ""}
      ${isDaily() || phase === "playing" ? "" : `<button type="button" class="pg-rbtn pz-skip${on("skip")}" data-a="skip"${off}>${esc(loc("Skip"))}<kbd>S</kbd></button>`}
    </div>
    <div class="pz-foot">${foot.map(([k, v]) => `<div><span class="muted">${esc(k)}</span><b>${v}</b></div>`).join("")}</div>`;
}

// ---------- trading ----------
// The simulator's account starts at 10,000 (no currency: the prices are rebased), and each trade
// uses all of it.
const START = 10000;
// `resume`: the replay was paused by a stop or target, so the next order sets it going again.
let pick = null, note = null, noteTimer = 0, flashTimer = 0, resume = false;
function trade(action) {
  if (phase !== "trade" || !tr) return;
  const first = !tr.pos && !tr.trades.length;
  const events = T.placeOrder(tr, action, { stop: opts.stop, target: opts.target });
  if (!events.length) return;
  pick = null;
  $("#pgChart").classList.remove("pz-picking");
  const out = events.find((e) => e.type === "exit");
  if (out) flash(out.trade);
  drawTradeMarks();
  drawTradeState();
  // The first trade on a chart sets the replay going, and so does one right after a stop or target
  // paused it; Space pauses it.
  if ((first || resume) && tr.pos && !play) togglePlay(true);
}
function stepTrade() {
  if (phase !== "trade" || !tr) return;
  const events = T.stepBar(tr);
  setBars(tr.at - tr.from);
  if (tr.at >= tr.last) return finishTrade();
  // A stop or target that fills pauses the replay, so the next trade is a choice, not a blur.
  const out = events.find((e) => e.type === "exit");
  if (out) {
    pick = null;
    $("#pgChart").classList.remove("pz-picking");
    flash(out.trade);
    if (play) {
      togglePlay(false);
      resume = true;
      return;
    }
  }
  drawTradeMarks();
  drawTradeState();
}
function togglePlay(on = !play) {
  resume = false;
  clearInterval(play);
  play = 0;
  if (on && phase === "trade") play = setInterval(stepTrade, 1000 / (2 * opts.speed));
  if (tr) drawTradeMarks();
  drawTradeState();
}
function endEarly() {
  if (phase !== "trade" || !tr) return;
  T.finishEarly(tr);
  drawTradeMarks();
  finishTrade();
}
// A closed trade, for a moment over the chart: how it ended, its result and R, and the winning run.
function flash(t) {
  const box = $("#pgFlash");
  const head = t.reason === "target" ? loc("Target hit") : t.reason === "stop" ? loc("Stopped out") : loc("Trade closed");
  const run = T.winStreak(tr.trades).now;
  box.className = `pz-flash ${tone(t.pct)}`;
  box.innerHTML = `<b>${esc(head)}</b><span>${pct(t.pct)}${Number.isFinite(t.r) ? ` · ${fmtR(t.r)}` : ""}</span>${run > 1 ? `<small>${esc(loc("Winning streak"))} ${nf(0).format(run)}</small>` : ""}`;
  box.hidden = false;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => (box.hidden = true), 2600);
}
// A short line under the stop and target: a warning for a moment, otherwise the trade's risk.
function say(text, warn = false) {
  note = { text, warn };
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => ((note = null), drawTradeState()), 4000);
  drawTradeState();
}
function problemText(why) {
  return {
    "stop-long": loc("A stop for a long trade goes below the price now."),
    "stop-short": loc("A stop for a short trade goes above the price now."),
    "target-long": loc("A target for a long trade goes above the price now."),
    "target-short": loc("A target for a short trade goes below the price now."),
  }[why] || "";
}
const REASON = { stop: () => loc("Stop"), target: () => loc("Target"), close: () => loc("Closed"), reverse: () => loc("Reversed"), end: () => loc("End of chart") };
const sideText = (side) => (side === "long" ? loc("Long") : loc("Short"));
function finishTrade() {
  togglePlay(false);
  const sum = T.tradeSummary(tr);
  const t = round.bars[round.i].time;
  tstats = T.addTradeResult(tstats, tr);
  writeJson(TSTATS, tstats);
  thistory = T.addTradeHistory(thistory, { symbol: round.symbol, name: round.name, market: round.market, tf: round.tf, t, trades: sum.trades, total: sum.total, hold: sum.hold }, today());
  writeJson(THIST, thistory);
  if (sum.trades) recordDay("trade", Number.isFinite(sum.hold) && sum.total > sum.hold);
  const rated = sum.trades ? rateChart(Number.isFinite(sum.hold) && sum.total > sum.hold) : null;
  phase = "done";
  drawTradeMarks();
  drawAll();
  const when = round.tf === "1W" ? loc("Week of {date}", { date: dateText(t) }) : dateText(t);
  const beat = sum.trades && Number.isFinite(sum.hold) && sum.total > sum.hold;
  $("#pgPad").innerHTML = `<div class="pz-res pz-in">
      <div class="pz-verdict ${sum.trades ? (beat ? "up" : "down") : ""}">${esc(sum.trades ? (beat ? loc("Beat holding") : loc("Behind holding")) : loc("No trades"))}</div>
      ${sum.trades ? `<div class="pz-score ${tone(sum.total)}">${pct(sum.total)}</div>` : ""}
      <p class="pz-sub">${esc(sum.trades ? loc("Your return on this chart. Holding from the start: {move}.", { move: pct(sum.hold) }) : loc("Holding from the start: {move}.", { move: pct(sum.hold) }))}</p>
      ${rateLine(rated)}
      ${sum.trades ? `<div class="pz-grid">${cell(loc("Trades"), nf(0).format(sum.trades))}${cell(loc("Win rate"), share(sum.winRate))}${cell(loc("Average R"), fmtR(sum.averageR), tone(sum.averageR))}${cell(loc("Profit factor"), sum.profitFactor == null ? "—" : nf(2).format(sum.profitFactor))}${cell(loc("Max drawdown"), sum.maxDrawdown ? pct(-sum.maxDrawdown) : "—", sum.maxDrawdown ? "down" : "")}${cell(loc("Best trade"), pct(sum.best), tone(sum.best))}</div>` : ""}
      <div class="pz-reveal"><b>${esc(round.name)}</b> <span class="muted">${esc(ticker(round.symbol))}</span><div class="muted">${esc(marketName(round.market))} · ${esc(loc("Trading started {date}", { date: when }))}</div></div>
      <button type="button" class="pg-btn pg-next pg-next-still" data-a="next">${esc(loc("Next chart"))}<kbd>Enter</kbd></button>
      <a class="go" href="${esc(chartHref(round.symbol, round.tf, t))}"><span>${esc(loc("Open this chart at that date"))}</span>${GO}</a></div>`;
}

// The order ticket: Long and Short, the stop and target for the next trade (or the open one), Close
// trade, then the open position and the account.
const pctSeg = (list, cur) => [["", loc("Off")], ...list.map((n) => [n, `${nf(0).format(n)}%`])].map(([k, l]) => `<button type="button" data-k="${k}" class="${String(k) === String(cur ?? "") ? "active" : ""}">${esc(l)}</button>`).join("");
function drawTicket() {
  $("#pgPad").innerHTML = `<div class="pz-ticket">
    <div class="pz-tk-sides">
      <button type="button" class="pg-btn pz-fill-up pz-tk-side" data-t="long">${esc(loc("Buy"))}<kbd>↑</kbd></button>
      <button type="button" class="pg-btn pz-fill-down pz-tk-side" data-t="short">${esc(loc("Sell"))}<kbd>↓</kbd></button>
    </div>
    <div class="pz-live" id="pgPnl"></div>
    <div class="pz-field"><span class="muted">${esc(loc("Stop"))}</span><button type="button" class="pz-pick" data-pick="stop">${esc(loc("On chart"))}</button><div class="seg small" id="pgStop">${pctSeg(T.STOPS, opts.stop)}</div></div>
    <div class="pz-field"><span class="muted">${esc(loc("Target"))}</span><button type="button" class="pz-pick" data-pick="target">${esc(loc("On chart"))}</button><div class="seg small" id="pgTarget">${pctSeg(T.TARGETS, opts.target)}</div></div>
    <p class="pz-rr muted" id="pgRR"></p>
    <div class="pz-tk-acts"><button type="button" class="pg-rbtn" data-t="be">${esc(loc("Move stop to entry"))}</button>
    <button type="button" class="pg-btn pz-tk-close" data-t="close">${esc(loc("Close trade"))}<kbd>X</kbd></button></div>
    <div class="pz-sec"><h4>${esc(loc("Position"))}</h4><div class="pz-kv" id="pgPosKv"></div></div>
    <div class="pz-sec"><h4>${esc(loc("Account"))}</h4><div class="pz-kv" id="pgAcctKv"></div></div></div>`;
  drawTradeState();
}
// Under the chart: Play, Next bar, the speed, how far the replay has gone and Finish.
function drawPlayback() {
  const a = $("#pgPlay");
  a.hidden = !isTrade() || phase !== "trade";
  if (a.hidden) return (a.innerHTML = "");
  a.innerHTML = `<button type="button" class="pg-btn pz-playbtn" data-t="play"></button>
      <button type="button" class="pg-btn pz-step" data-t="step">${esc(loc("Next bar"))}<kbd>→</kbd></button>
      <div class="seg small" id="pgSpeed">${SPEEDS.map((n) => `<button type="button" data-k="${n}" class="${n === opts.speed ? "active" : ""}">${nf(0).format(n)}×</button>`).join("")}</div>
      <div class="pz-prog"><div class="pz-prog-bar"><i id="pgProg"></i></div><span class="muted" id="pgBarNo"></span></div>
      <button type="button" class="pg-rbtn" data-t="finish">${esc(loc("Finish"))}</button>`;
  drawTradeState();
}
const kv = (rows) => rows.map(([k, v, cls = ""]) => `<span class="muted">${esc(k)}</span><b class="${cls}">${v}</b>`).join("");
// What changes bar by bar: the buttons that apply, the position, the account, the playback and the log.
function drawTradeState() {
  const tk = $("#pgPad .pz-ticket");
  lockInterval();
  if (!isTrade()) return;
  drawLog();
  if (!tk) return;
  const p = tr?.pos, live = phase === "trade" && !!tr;
  const btn = (k) => tk.querySelector(`[data-t=${k}]`);
  btn("long").disabled = !live || p?.side === "long";
  btn("short").disabled = !live || p?.side === "short";
  btn("close").disabled = !live || !p;
  btn("long").classList.toggle("on", p?.side === "long");
  btn("short").classList.toggle("on", p?.side === "short");
  // The stop and target as percent distances: the open trade's from its entry, else the next order's.
  const stop = p ? (p.stop == null ? null : -T.levelPct(p, p.stop)) : opts.stop, target = p ? T.levelPct(p, p.target) : opts.target;
  for (const [id, cur] of [["pgStop", stop], ["pgTarget", target]])
    for (const b of tk.querySelectorAll(`#${id} [data-k]`)) b.classList.toggle("active", b.dataset.k === "" ? cur == null : cur != null && Math.abs(cur - Number(b.dataset.k)) < 1e-6);
  for (const b of tk.querySelectorAll("[data-pick]")) {
    b.disabled = !live || !p;
    b.classList.toggle("on", pick === b.dataset.pick);
  }
  btn("be").disabled = !live || !p || !!T.levelProblem(tr, "stop", p.entry) || p.stop === p.entry;
  const rr = pick === "stop" ? loc("Click the chart where the stop goes.") : pick === "target" ? loc("Click the chart where the target goes.")
    : stop != null && stop <= 0 ? loc("The stop is at your entry or better.")
    : stop && target ? loc("Reward to risk {r}", { r: nf(1).format(target / stop) }) : stop ? loc("Risk {n} per trade", { n: `${nf(stop % 1 ? 1 : 0).format(stop)}%` }) : loc("No stop: the trade runs until you close it.");
  $("#pgRR").textContent = note?.text || rr;
  $("#pgRR").classList.toggle("warn", !!note?.warn);
  const fmt = (v) => (Number.isFinite(v) ? nf(2).format(v) : "—");
  const open = tr ? T.openPct(tr) : null;
  $("#pgPnl").innerHTML = p
    ? `<span class="muted">${esc(loc("Open P&L"))} · ${esc(sideText(p.side))}</span><b class="${tone(open)}">${pct(open)}</b>`
    : `<span class="muted">${esc(loc("Open P&L"))}</span><b class="flat">${esc(loc("Flat"))}</b>`;
  $("#pgPosKv").innerHTML = kv(p
    ? [[loc("Side"), esc(sideText(p.side)), p.side === "long" ? "up" : "down"], [loc("Entry"), fmt(p.entry)], [loc("Last"), fmt(tr.bars[tr.at].close)], [loc("Stop"), fmt(p.stop)], [loc("Target"), fmt(p.target)],
      [loc("Open P&L"), `${pct(open)}${p.risk ? ` · ${fmtR(open / p.risk)}` : ""}`, tone(open)]]
    : [[loc("Side"), esc(loc("Flat"))]]);
  const closed = tr ? T.equityCurve(tr.trades).at(-1) : 0;
  const balance = START * (1 + closed / 100), equity = balance * (1 + (open ?? 0) / 100);
  const wins = tr ? tr.trades.filter((x) => x.pct > 0).length : 0, n = tr ? tr.trades.length : 0;
  $("#pgAcctKv").innerHTML = kv([[loc("Balance"), nf(2).format(balance)], [loc("Equity"), nf(2).format(equity), tone(equity - START)], [loc("Return"), pct((equity / START - 1) * 100), tone(equity - START)],
    [loc("Trades"), nf(0).format(n)], [loc("Win rate"), n ? share((wins / n) * 100) : "—"], [loc("Winning streak"), nf(0).format(tr ? T.winStreak(tr.trades).now : 0)]]);
  const pb = $("#pgPlay");
  if (!pb.hidden && pb.firstChild && tr) {
    pb.querySelector("[data-t=play]").innerHTML = `${play ? PAUSE : PLAY}${esc(play ? loc("Pause") : loc("Play"))}<kbd>${esc(loc("Space"))}</kbd>`;
    $("#pgProg").style.width = `${((tr.at - tr.from) / (tr.last - tr.from || 1)) * 100}%`;
    $("#pgBarNo").textContent = loc("Bar {n} of {total}", { n: nf(0).format(tr.at - tr.from), total: nf(0).format(tr.last - tr.from) });
  }
}
// The trades on this chart, newest first, as they happen.
function drawLog() {
  const box = $("#pgLog");
  const list = tr ? [...tr.trades].reverse() : [];
  const sum = list.length ? T.tradeSummary(tr) : null;
  $("#pgLogSum").innerHTML = sum
    ? `<span><span class="muted">${esc(loc("Trades"))}</span> <b>${nf(0).format(sum.trades)}</b></span>
       <span><span class="muted">${esc(loc("Win rate"))}</span> <b>${share(sum.winRate)}</b></span>
       <span><span class="muted">${esc(loc("Return"))}</span> <b class="${tone(sum.total)}">${pct(sum.total)}</b></span>`
    : "";
  if (!list.length) return (box.innerHTML = `<p class="pg-small pg-empty">${esc(loc("Your trades on this chart show here."))}</p>`);
  box.innerHTML = `<div class="pz-tline pz-thead muted"><span>#</span><span>${esc(loc("Side"))}</span><span>${esc(loc("Bars"))}</span><span>${esc(loc("Entry price"))}</span><span>${esc(loc("Exit price"))}</span><span>${esc(loc("Reason"))}</span><span>R</span><span>${esc(loc("Result"))}</span></div>` +
    list.map((x, i) => `<div class="pz-tline"><span class="muted">${nf(0).format(list.length - i)}</span><span class="pg-c-pick pg-${x.side === "long" ? "up" : "down"}">${x.side === "long" ? ARROW_UP : ARROW_DOWN}${esc(sideText(x.side))}</span><span>${nf(0).format(x.entryAt - tr.from)}–${nf(0).format(x.exitAt - tr.from)}</span><span>${nf(2).format(x.entry)}</span><span>${nf(2).format(x.exit)}</span><span class="muted">${esc(REASON[x.reason]())}</span><span class="${tone(x.r)}">${fmtR(x.r)}</span><span class="${tone(x.pct)}">${pct(x.pct)}</span></div>`).join("");
}
function onTradeClick(e) {
  const k = e.target.closest("[data-t]")?.dataset.t;
  if (k === "step") return togglePlay(false), stepTrade();
  if (k === "play") return togglePlay();
  if (k === "finish") return endEarly();
  if (k === "be") {
    const why = tr ? T.breakeven(tr) : "flat";
    if (why) return why !== "flat" && say(problemText(why), true);
    drawTradeMarks();
    return drawTradeState();
  }
  if (k) return trade(k);
  const pk = e.target.closest("[data-pick]")?.dataset.pick;
  if (pk) {
    pick = pick === pk || !tr?.pos ? null : pk;
    $("#pgChart").classList.toggle("pz-picking", !!pick);
    return drawTradeState();
  }
  const seg = e.target.closest(".seg"), v = e.target.closest("[data-k]")?.dataset.k;
  if (!seg || v == null) return;
  if (seg.id === "pgSpeed") {
    opts.speed = Number(v);
    keepOpts();
    if (play) togglePlay(true);
  } else if (seg.id === "pgStop" || seg.id === "pgTarget") {
    const kind = seg.id === "pgStop" ? "stop" : "target", n = v === "" ? null : Number(v);
    // An open trade's level moves to that distance from its entry, if that's still a valid place;
    // either way it becomes the setting for the next order.
    if (tr?.pos && phase === "trade") {
      const why = T.setLevel(tr, kind, n == null ? null : T.levelAt(tr.pos.entry, tr.pos.dir, kind, n));
      if (why) return say(problemText(why), true);
    }
    opts[kind] = n;
    keepOpts();
    drawTradeMarks();
    drawTradeState();
    return;
  } else return;
  for (const b of seg.querySelectorAll("[data-k]")) b.classList.toggle("active", b.dataset.k === v);
}

// ---------- the daily challenge's result ----------
function dailyText() {
  const r = D.dailyResult(dailySet());
  return `${loc("OpenWick daily practice, {date}", { date: todayText() })} · ${loc("{n} days ahead", { n: opts.dailyH })}\n${nf(0).format(r.right)}/${nf(0).format(D.DAILY_CHARTS)} · ${pct(r.total)}\n${r.squares}`;
}
function drawDailyFinal() {
  const r = D.dailyResult(dailySet());
  const s = D.readStreak(streak);
  $("#pgPad").innerHTML = `<div class="pz-res pz-in pz-final">
      <span class="muted pz-kicker">${esc(loc("{n} days ahead", { n: opts.dailyH }))} · ${esc(todayText())}</span>
      <div class="pz-total"><b>${nf(0).format(r.right)}</b><span>/${nf(0).format(D.DAILY_CHARTS)}</span></div>
      <div class="pz-squares" aria-label="${esc(r.squares)}">${dailySet().map((x) => `<i class="${x.score > 0 ? "up" : "down"}"></i>`).join("")}</div>
      <p class="pz-sub">${esc(loc("Total score {v}", { v: pct(r.total) }))}</p>
      <div class="pz-grid">${cell(loc("Daily streak"), nf(0).format(D.currentStreak(s, today())))}${cell(loc("Best streak"), nf(0).format(s.best))}${cell(loc("Days played"), nf(0).format(s.played))}</div>
      <div class="pz-share"><button type="button" class="pg-btn" data-s="copy">${esc(loc("Copy result"))}</button><button type="button" class="pg-btn" data-s="image">${esc(loc("Save image"))}</button></div>
      <p class="pg-small">${esc(loc("New charts tomorrow. Everyone gets the same ten."))}</p></div>`;
}
async function copyDaily(btn) {
  const text = dailyText();
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = Object.assign(document.createElement("textarea"), { value: text });
    document.body.append(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
  btn.textContent = loc("Copied");
  setTimeout(() => (btn.textContent = loc("Copy result")), 1600);
}
// A 1200 by 630 picture of the result, in the page's colours.
function saveDailyImage() {
  const r = D.dailyResult(dailySet());
  const W = 1200, H = 630, c = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const g = c.getContext("2d");
  const font = getComputedStyle(document.body).fontFamily;
  g.fillStyle = css("--bg") || "#fff";
  g.fillRect(0, 0, W, H);
  g.fillStyle = css("--muted") || "#666";
  g.font = `600 30px ${font}`;
  g.fillText(`OpenWick · ${loc("Daily challenge")} · ${loc("{n} days ahead", { n: opts.dailyH })}`, 80, 110);
  g.font = `500 28px ${font}`;
  g.fillText(todayText(), 80, 156);
  g.fillStyle = css("--text") || "#111";
  g.font = `700 170px ${font}`;
  const big = nf(0).format(r.right);
  g.fillText(big, 80, 345);
  const bw = g.measureText(big).width;
  g.fillStyle = css("--muted") || "#666";
  g.font = `600 64px ${font}`;
  g.fillText(`/${nf(0).format(D.DAILY_CHARTS)}`, 92 + bw, 345);
  g.fillStyle = r.total >= 0 ? css("--up") : css("--down");
  g.font = `600 44px ${font}`;
  g.fillText(pct(r.total), 80, 418);
  dailySet().forEach((x, i) => {
    g.fillStyle = x.score > 0 ? css("--up") : css("--down");
    g.beginPath();
    g.roundRect(80 + i * 76, 470, 60, 60, 10);
    g.fill();
  });
  const a = Object.assign(document.createElement("a"), { href: c.toDataURL("image/png"), download: `openwick-daily-${today()}-${opts.dailyH}d.png` });
  a.click();
}

// On the board once today's challenge is done: when new charts come, and the other two modes.
// The challenges still open today come first.
function showDone() {
  const now = new Date(), mins = Math.max(1, Math.ceil((new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now) / 60000));
  const open = D.DAILY_HORIZONS.filter((h) => !D.dailyDone(daily, h));
  const m = $("#pgMsg");
  m.hidden = false;
  m.innerHTML = open.length
    ? `<p class="pz-done-t">${esc(loc("This challenge is done."))}</p>
      <span class="pz-done-k">${esc(loc("Still open today"))}</span>
      <div class="pz-done-go">${open.map((h) => `<button type="button" class="pg-btn" data-h="${h}">${esc(loc("{n} days ahead", { n: h }))}</button>`).join("")}</div>`
    : `<p class="pz-done-t">${esc(loc("All of today's challenges are done."))}</p>
      <p>${esc(loc("New charts in {time}.", { time: loc("{h} h {m} min", { h: nf(0).format(Math.floor(mins / 60)), m: nf(0).format(mins % 60) }) }))}</p>`;
  m.innerHTML += `<span class="pz-done-k">${esc(loc("Keep practising"))}</span>
    <div class="pz-done-go"><button type="button" class="pg-btn" data-go="guess">${esc(modeName("guess"))}</button><button type="button" class="pg-btn" data-go="trade">${esc(modeName("trade"))}</button></div>`;
  $("#pgGrid").classList.add("pz-rest");
}
// ---------- start screen ----------
let inMenu = true;

function ratingText(k) {
  const x = ratings[k];
  return R.placed(x) ? `${rankName(x.r)} · ${nf(0).format(Math.round(x.r))}` : loc("Placement {n} of {total}", { n: nf(0).format(x.n), total: nf(0).format(R.PLACEMENT) });
}
function drawMenu() {
  const s = D.readStreak(streak);
  const about = {
    trade: loc("Replay a hidden chart bar by bar. Go long or short with a stop and a target, and try to beat holding."),
    guess: loc("One chart after another: say whether the price is higher or lower a few bars later."),
    daily: loc("Four challenges of ten charts a day, the same for everyone. Finish one to keep your streak."),
  };
  const status = {
    trade: ratingText("trade"),
    guess: ratingText("guess"),
    daily: loc("{n} of {total} challenges done", { n: nf(0).format(doneSets()), total: nf(0).format(D.DAILY_HORIZONS.length) }),
  };
  $("#pgGames").innerHTML = MODES.map((m, i) => `<button type="button" class="pz-game${m === opts.mode ? " last" : ""}" data-k="${m}">
      <span class="pz-game-top"><span class="pz-game-icon">${ICON[m]}</span><kbd>${i + 1}</kbd></span>
      <b>${esc(modeName(m))}</b><span class="pz-game-about">${esc(about[m])}</span>
      <span class="pz-game-foot"><span class="pz-game-stat">${esc(status[m])}</span><span class="pz-game-go">${esc(loc("Start"))}</span></span></button>`).join("");
  $("#pgContinue").innerHTML = `${esc(loc("Continue"))} · ${esc(modeName(opts.mode))}<kbd>Enter</kbd>`;
  $("#pgMenuStreak").innerHTML = `<div><span class="muted">${esc(loc("Daily streak"))}</span><b>${nf(0).format(D.currentStreak(s, today()))}</b></div><div><span class="muted">${esc(loc("Best"))}</span><b>${nf(0).format(s.best)}</b></div>`;
}
function showMenu(on) {
  if (on && phase === "playing") return;
  if (on && play) togglePlay(false);
  inMenu = on;
  document.body.classList.toggle("pz-full", !on);
  $("#pgMenu").hidden = !on;
  $("#pgGame").hidden = on;
  if (on) {
    drawMenu();
    $("#pgContinue").focus({ preventScroll: true });
  } else if (view && chart) {
    // The chart was out of sight; it measures itself again once shown.
    requestAnimationFrame(() => {
      fitRange();
      drawTradeMarks();
    });
  }
  scrollTo({ top: 0 });
}
function startGame(k) {
  if (!MODES.includes(k)) return;
  if (k !== opts.mode) setMode(k);
  showMenu(false);
}
// The picture on the start screen: one market's main index (or Bitcoin) over its last daily bars,
// a different one each day, drawn as plain candles.
const ART = [["^GSPC", "S&P 500"], ["^NSEI", "Nifty 50"], ["^FTSE", "FTSE 100"], ["^N225", "Nikkei 225"], ["^GDAXI", "DAX"], ["^HSI", "Hang Seng"], ["BTCUSDT", "Bitcoin"]];
async function drawArt() {
  const fig = $("#pgArt");
  const [symbol, name] = ART[Math.floor(D.dayStart(today()) / 86400) % ART.length];
  try {
    const r = await api.candles(symbol, "1D", 140);
    const bars = P.cleanBars(r.candles).slice(-110);
    if (bars.length < 30) throw new Error("short");
    const lo = Math.min(...bars.map((b) => b.low)), hi = Math.max(...bars.map((b) => b.high));
    const W = 660, H = 300, top0 = 40, pad = 12, step = W / bars.length, y = (v) => top0 + ((hi - v) / (hi - lo || 1)) * (H - top0 - pad);
    const grid = [0, 1, 2, 3].map((k) => { const gy = (top0 + (k * (H - top0 - pad)) / 3).toFixed(1); return `<line class="grid" x1="0" x2="${W}" y1="${gy}" y2="${gy}" />`; }).join("");
    const body = bars.map((b, i) => {
      const x = i * step + step / 2, up = b.close >= b.open, top = y(Math.max(b.open, b.close)), h = Math.max(1, y(Math.min(b.open, b.close)) - top);
      return `<g class="${up ? "up" : "down"}" style="--d:${(i * 9).toFixed(0)}ms"><line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${y(b.high).toFixed(1)}" y2="${y(b.low).toFixed(1)}" /><rect x="${(x - step * 0.32).toFixed(1)}" y="${top.toFixed(1)}" width="${(step * 0.64).toFixed(1)}" height="${h.toFixed(1)}" rx="0.6" /></g>`;
    }).join("");
    fig.querySelector("svg").outerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${grid}${body}</svg>`;
    fig.querySelector("figcaption").textContent = loc("{name} · daily chart", { name });
    fig.classList.add("on");
  } catch {
    fig.classList.remove("on");
  }
}
function setDaily(h) {
  if (!D.DAILY_HORIZONS.includes(h) || (h === opts.dailyH && isDaily()) || phase === "playing") return;
  opts.dailyH = h;
  opts.mode = "daily";
  keepOpts();
  startRound();
}
// The four challenges of the day, each with how far it has got.
function drawSets() {
  const box = $("#pgSets");
  box.hidden = !isDaily();
  if (box.hidden) return (box.innerHTML = "");
  box.innerHTML = D.DAILY_HORIZONS.map((h) => {
    const set = daily.sets[h], done = set.length >= D.DAILY_CHARTS, r = D.dailyResult(set);
    const status = done ? loc("Done · {n}/{total}", { n: nf(0).format(r.right), total: nf(0).format(D.DAILY_CHARTS) }) : set.length ? loc("{n} of {total} played", { n: nf(0).format(set.length), total: nf(0).format(D.DAILY_CHARTS) }) : loc("Not started");
    return `<button type="button" class="pz-tile${h === opts.dailyH ? " active" : ""}${done ? " done" : ""}" data-h="${h}" aria-pressed="${h === opts.dailyH}"><b>${esc(loc("{n} days ahead", { n: h }))}</b><span>${esc(status)}</span><i class="pz-tile-bar"><i style="width:${(set.length / D.DAILY_CHARTS) * 100}%"></i></i></button>`;
  }).join("");
}
function setMode(k) {
  if (!MODES.includes(k) || k === opts.mode || phase === "playing") return;
  opts.mode = k;
  keepOpts();
  drawOptions();
  startRound();
}

// ---------- the panels ----------
function drawPad() {
  drawPlayback();
  // A result or review stays until the next chart.
  if (phase === "done") return;
  if (phase === "daily-done") drawDailyFinal();
  else if (isTrade()) drawTicket();
  else drawAsk();
}
// Above the chart: recent results as pips (today's last ten, or the challenge's ten) and a count.
function drawHud() {
  let pips = [], label = "", count = "";
  if (isDaily()) {
    label = loc("Daily challenge");
    const set = dailySet();
    pips = Array.from({ length: D.DAILY_CHARTS }, (_, i) => (set[i] ? (set[i].score > 0 ? "up" : "down") : i === set.length && phase !== "daily-done" ? "now" : ""));
    count = loc("{n} of {total}", { n: nf(0).format(set.length), total: nf(0).format(D.DAILY_CHARTS) });
  } else if (isTrade()) {
    label = loc("Today");
    const items = thistory.items.slice(0, 10).reverse();
    pips = items.map((x) => (!x.trades ? "skip" : x.total > x.hold ? "up" : "down"));
    count = loc("Charts traded today: {n}", { n: nf(0).format(thistory.items.filter((x) => x.trades).length) });
  } else {
    label = loc("Today");
    const items = history.items.slice(0, 10).reverse();
    pips = items.map((x) => (x.choice === "skip" ? "skip" : x.score > 0 ? "up" : "down"));
    count = loc("Streak {n}", { n: nf(0).format(stats.streak) });
  }
  $("#pgHud").innerHTML = `<span class="pz-hud-label">${esc(label)}</span><span class="pz-pips">${pips.map((p) => `<i class="${p}"></i>`).join("") || `<span class="muted">${esc(loc("No charts yet"))}</span>`}</span><span class="muted pz-hud-count">${esc(count)}</span>`;
}
// The mode cards, each with how it's going.
function drawModes() {
  const g = P.summary(stats), t = T.tradeStatsSummary(tstats);
  const status = {
    trade: R.placed(ratings.trade) ? `${rankName(ratings.trade.r)} · ${nf(0).format(Math.round(ratings.trade.r))}` : t.charts ? loc("Average {v} per chart", { v: pct(t.average) }) : loc("Replay and trade a hidden chart"),
    guess: R.placed(ratings.guess) ? `${rankName(ratings.guess.r)} · ${nf(0).format(Math.round(ratings.guess.r))}` : g.rounds ? loc("Hit rate {v}", { v: share(g.hitRate) }) : loc("Up or down, one chart after another"),
    daily: doneSets() ? loc("{n} of {total} challenges done", { n: nf(0).format(doneSets()), total: nf(0).format(D.DAILY_HORIZONS.length) }) : loc("Four new challenges today"),
  };
  const name = { trade: modeName("trade"), guess: modeName("guess"), daily: modeName("daily") };
  $("#pgMode").innerHTML = MODES.map((m) => `<button type="button" class="pz-mode${m === opts.mode ? " active" : ""}" data-k="${m}" aria-pressed="${m === opts.mode}"><b>${esc(name[m])}</b><span>${esc(status[m])}</span></button>`).join("");
  const s = D.readStreak(streak), now = D.currentStreak(s, today());
  $("#pgStreakBox").innerHTML = `<div><span class="muted">${esc(loc("Daily streak"))}</span><b>${nf(0).format(now)}</b></div><div><span class="muted">${esc(loc("Best"))}</span><b>${nf(0).format(s.best)}</b></div>`;
}
function drawStats() {
  let cells;
  if (isTrade()) {
    const t = T.tradeStatsSummary(tstats);
    $("#pgStatsNote").textContent = loc("Charts without trades are left out. Kept on this computer.");
    cells = [cell(loc("Charts traded"), nf(0).format(t.charts)), cell(loc("Trades"), nf(0).format(t.trades)), cell(loc("Win rate"), share(t.winRate)), cell(loc("Beat holding"), share(t.beatRate)), cell(loc("Average per chart"), pct(t.average), tone(t.average)), cell(loc("Average R"), fmtR(t.averageR), tone(t.averageR))];
  } else if (isDaily()) {
    const s = D.readStreak(streak), r = D.dailyResult(dailySet());
    $("#pgStatsNote").textContent = loc("Finish a challenge each day to keep your streak. Kept on this computer.");
    const n = dailySet().length;
    cells = [cell(loc("Today"), n ? `${nf(0).format(r.right)}/${nf(0).format(n)}` : "—"), cell(loc("Total score"), n ? pct(r.total) : "—", tone(r.total)), cell(loc("Daily streak"), nf(0).format(D.currentStreak(s, today()))), cell(loc("Best streak"), nf(0).format(s.best)), cell(loc("Days played"), nf(0).format(s.played))];
  } else {
    const s = P.summary(stats);
    $("#pgStatsNote").textContent = loc("Hit rate and average leave out skipped charts. Kept on this computer.");
    cells = [cell(loc("Answered"), nf(0).format(s.rounds)), cell(loc("Hit rate"), share(s.hitRate)), cell(loc("Average"), pct(s.average), tone(s.average)), cell(loc("Streak"), nf(0).format(s.streak)), cell(loc("Best streak"), nf(0).format(s.best)), cell(loc("Skipped"), nf(0).format(s.skips))];
  }
  $("#pgStats").innerHTML = cells.join("");
  drawRank();
  drawTrend();
}
// The rank of the game in use, with the way to the next one; placement charts come first.
function drawRank() {
  const k = ratings[game()], label = loc("Rating");
  if (!R.placed(k)) {
    $("#pgRank").innerHTML = `<span class="muted">${esc(label)}</span><b class="pz-rank-name">${esc(loc("Placement"))}</b>
      <div class="pz-rank-bar"><i style="width:${(k.n / R.PLACEMENT) * 100}%"></i></div>
      <span class="muted pz-rank-foot">${esc(loc("Placement charts played: {n} of {total}", { n: nf(0).format(k.n), total: nf(0).format(R.PLACEMENT) }))}</span>`;
    return;
  }
  const rk = R.rankOf(k.r);
  $("#pgRank").innerHTML = `<span class="muted">${esc(label)}</span><div class="pz-rank-row"><b class="pz-rank-name">${esc(rankText(rk.name))}</b><b class="pz-rank-num">${nf(0).format(Math.round(k.r))}</b></div>
    <div class="pz-rank-bar"><i style="width:${rk.progress * 100}%"></i></div>
    <span class="muted pz-rank-foot">${esc(rk.next ? loc("{n} points to {rank}", { n: nf(0).format(rk.toNext), rank: rankText(rk.next) }) : loc("Top rank"))} · ${esc(loc("Best {v}", { v: nf(0).format(Math.round(k.peak)) }))}</span>`;
}
// The last 30 days of the mode in use: one bar per day, its height the day's success rate, above or
// below the 50% line in the up or down colour; pointing at a day names it under the chart.
const dayText = (day) => new Date(D.dayStart(day) * 1000).toLocaleDateString(lang, { timeZone: "UTC", day: "numeric", month: "short" });
let trend = [];
function drawTrend() {
  const { list, average, played } = G.lastDays(days, today(), opts.mode, 30);
  trend = list;
  const label = isTrade() ? loc("Charts that beat holding, by day") : isDaily() ? loc("Right answers by day") : loc("Hit rate by day");
  const W = 300, H = 60, bw = W / list.length;
  const bars = list.map((x, i) => {
    const h = x.count ? Math.max(3, (x.rate / 100) * H) : 2;
    const cls = !x.count ? "none" : x.rate >= 50 ? "up" : "down";
    return `<rect class="${cls}" x="${(i * bw + 1).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${(bw - 2).toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" /><rect class="hit" data-i="${i}" x="${(i * bw).toFixed(1)}" y="0" width="${bw.toFixed(1)}" height="${H}" />`;
  }).join("");
  $("#pgTrend").innerHTML = `<div class="pz-trend-head"><span class="muted">${esc(label)}</span><b>${played ? share(average) : "—"}</b></div>
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(`${label}: ${played ? share(average) : "—"}`)}"><line class="mid" x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" />${bars}</svg>
    <div class="pz-trend-axis muted" id="pgTrendNote"></div>`;
  noteTrend(null);
}
function noteTrend(i) {
  const x = trend[i];
  $("#pgTrendNote").innerHTML = x
    ? `<span>${esc(dayText(x.day))}</span><span>${x.count ? `${share(x.rate)} · ${esc(loc("{n} of {total}", { n: nf(0).format(x.wins), total: nf(0).format(x.count) }))}` : esc(loc("No charts"))}</span>`
    : `<span>${esc(loc("30 days ago"))}</span><span>${esc(loc("Today"))}</span>`;
}

// ---------- today's list ----------
const PICK = { up: () => loc("Up"), down: () => loc("Down"), skip: () => loc("Skip") };
const nameCell = (x) => `<span class="pg-c-name"><b>${esc(x.name)}</b> <span class="muted">${esc(ticker(x.symbol))}</span><small class="muted">${esc(x.market ? `${marketName(x.market)} · ` : "")}${esc(shortDate(x.t))}</small></span>`;
const sumItem = (label, value, cls = "") => `<span><span class="muted">${esc(label)}</span> <b class="${cls}">${value}</b></span>`;
// Guess answers or the challenge's, newest first.
function drawAnswers(items, empty) {
  const box = $("#pgHist");
  const s = P.historySummary(items);
  $("#pgHistSum").innerHTML = items.length ? sumItem(loc("Answered"), nf(0).format(s.answered)) + sumItem(loc("Hit rate"), share(s.hitRate)) + sumItem(loc("Average"), pct(s.average), tone(s.average)) : "";
  if (!items.length) return (box.innerHTML = `<p class="pg-small pg-empty">${esc(empty)}</p>`);
  const icon = { up: ARROW_UP, down: ARROW_DOWN, skip: "" };
  box.innerHTML = `<div class="pg-row pg-row-head muted"><span>#</span><span>${esc(loc("Chart"))}</span><span>${esc(loc("Pick"))}</span><span class="pg-c-move">${esc(loc("Move"))}</span><span>${esc(loc("Score"))}</span></div>` +
    items.map((x, i) => `<a class="pg-row" href="${esc(chartHref(x.symbol, x.tf, x.t))}" title="${esc(loc("Open this chart at that date"))}">
      <span class="muted">${nf(0).format(items.length - i)}</span>${nameCell(x)}
      <span class="pg-c-pick pg-${x.choice}">${icon[x.choice]}${esc(PICK[x.choice]())}</span>
      <span class="pg-c-move ${tone(x.move)}">${pct(x.move)}</span>
      <span class="pg-c-score ${tone(x.score)}">${x.choice === "skip" ? "—" : pct(x.score)}</span></a>`).join("");
}
function drawTradeHistory() {
  thistory = T.readTradeHistory(thistory, today());
  const items = thistory.items, box = $("#pgHist");
  const traded = items.filter((x) => x.trades);
  const beat = traded.filter((x) => Number.isFinite(x.hold) && x.total > x.hold).length;
  const avg = traded.length ? traded.reduce((n, x) => n + x.total, 0) / traded.length : null;
  $("#pgHistSum").innerHTML = traded.length ? sumItem(loc("Charts traded"), nf(0).format(traded.length)) + sumItem(loc("Beat holding"), `${nf(0).format(beat)}/${nf(0).format(traded.length)}`) + sumItem(loc("Average"), pct(avg), tone(avg)) : "";
  if (!items.length) return (box.innerHTML = `<p class="pg-small pg-empty">${esc(loc("Charts you trade today show here."))}</p>`);
  box.innerHTML = `<div class="pg-row pg-row-head muted"><span>#</span><span>${esc(loc("Chart"))}</span><span>${esc(loc("Trades"))}</span><span class="pg-c-move">${esc(loc("Holding"))}</span><span>${esc(loc("Return"))}</span></div>` +
    items.map((x, i) => `<a class="pg-row" href="${esc(chartHref(x.symbol, x.tf, x.t))}" title="${esc(loc("Open this chart at that date"))}">
      <span class="muted">${nf(0).format(items.length - i)}</span>${nameCell(x)}
      <span>${nf(0).format(x.trades)}</span>
      <span class="pg-c-move ${tone(x.hold)}">${pct(x.hold)}</span>
      <span class="pg-c-score ${tone(x.total)}">${x.trades ? pct(x.total) : "—"}</span></a>`).join("");
}
function drawHistory() {
  if (isTrade()) return drawTradeHistory();
  if (isDaily()) {
    $("#pgHistTitle").textContent = loc("Today's challenge");
    $("#pgHistNote").textContent = loc("The same ten charts for everyone today.");
    return drawAnswers([...(daily = D.readDaily(daily, today())).sets[opts.dailyH]].reverse(), loc("Your answers to today's challenge show here."));
  }
  history = P.readHistory(history, today());
  drawAnswers(history.items, loc("Charts you answer today show here."));
}

// Everything that follows the mode, the phase and the results.
function drawAll() {
  if (inMenu) drawMenu();
  const trade = isTrade();
  $("#pgGrid").classList.toggle("pz-trading", trade);
  $("#pgIntro").textContent = trade
    ? loc("Trade a hidden chart bar by bar. Go long or short, set a stop and a target, and compare your return with holding. The name and the dates show at the end.")
    : isDaily()
      ? loc("Four challenges of ten charts, the same for everyone today: up or down 5, 10, 20 or 30 days ahead, no skipping. New ones come tomorrow.")
      : loc("Read the chart, then say whether the price is higher or lower a few bars later. The name, the dates and the real prices stay hidden until you answer.");
  $("#pgKeys").textContent = trade
    ? loc("Keys: ↑ long, ↓ short, X close, → next bar, Space play or pause, Enter for the next chart.")
    : isDaily() ? loc("Keys: ↑ up, ↓ down, Enter for the next chart.") : loc("Keys: ↑ up, ↓ down, S skip, Enter for the next chart.");
  $("#pgHistTitle").textContent = loc("Today's charts");
  $("#pgHistNote").textContent = loc("The list starts again each day. Your overall results keep counting.");
  $("#pgLogPanel").hidden = !trade;
  $("#pgSetBtn").hidden = isDaily();
  $("#pgQuick").hidden = isDaily();
  if (isDaily()) showSettings(false);
  drawModes();
  drawSets();
  drawHud();
  drawStats();
  drawHistory();
  drawPad();
}

// ---------- settings ----------
// A Simulation chart is under way once a bar has played or a trade gone in: a new interval would
// throw it away, so the interval waits for the next chart.
const tradeStarted = () => isTrade() && phase === "trade" && !!tr && (tr.at > tr.from || !!tr.pos || tr.trades.length > 0);
function lockInterval() {
  const lock = tradeStarted();
  for (const b of document.querySelectorAll("#pgTf button")) b.disabled = lock && !b.classList.contains("active");
}
function drawOptions() {
  const seg = (id, items, cur) => ($(id).innerHTML = items.map(([k, l]) => `<button type="button" data-k="${k}" class="${String(k) === String(cur) ? "active" : ""}">${esc(l)}</button>`).join(""));
  seg("#pgTf", [["1D", loc("Daily bars")], ["1W", loc("Weekly bars")]], opts.tf);
  lockInterval();
  const trade = isTrade();
  seg("#pgHorizon", (trade ? T.LENGTHS : P.HORIZONS).map((n) => [n, loc("{n} bars", { n })]), trade ? opts.length : opts.horizon);
  $("#pgHorizonLabel").textContent = trade ? loc("Bars to trade") : loc("Bars ahead");
  $("#pgTools").hidden = !trade;
  $("#pgInd").innerHTML = [["ma20", "MA 20"], ["ma50", "MA 50"], ["rsi", "RSI 14"]].map(([k, l]) => `<button type="button" class="pz-tool${opts.ind.includes(k) ? " active" : ""}" data-i="${k}" aria-pressed="${opts.ind.includes(k)}">${l}</button>`).join("");
  drawTools();
  $("#pgMarkets").innerHTML = P.MARKETS.filter((m) => POOL[m].length).map((m) => `<button type="button" class="chip${opts.markets.includes(m) ? " active" : ""}" data-m="${m}" aria-pressed="${opts.markets.includes(m)}">${esc(marketName(m))}</button>`).join("");
}
function showSettings(open = $("#pgSettings").hidden) {
  $("#pgSettings").hidden = !open;
  $("#pgSetBtn").setAttribute("aria-expanded", String(open));
  $("#pgSetBtn").classList.toggle("on", open);
}
// Reset game: asks once, then clears the results and today's list of the mode in use.
function drawReset(asking) {
  $("#pgReset").innerHTML = asking
    ? `<span class="muted">${esc(loc("Clear your results and today's list?"))}</span><button type="button" class="pg-rbtn pg-rbtn-yes" data-r="yes">${esc(loc("Reset"))}</button><button type="button" class="pg-rbtn" data-r="no">${esc(loc("Cancel"))}</button>`
    : `<button type="button" class="pg-rbtn" data-r="ask">${esc(loc("Reset game"))}</button>`;
  if (asking) $("#pgReset [data-r=no]").focus();
}
function resetGame() {
  ratings[game()] = R.readRating(null);
  writeJson(RATING, ratings);
  days = G.clearMode(days, isTrade() ? "trade" : "guess");
  writeJson(DAYS, days);
  if (isTrade()) {
    tstats = T.emptyTradeStats();
    thistory = T.readTradeHistory(null, today());
    writeJson(TSTATS, tstats);
    writeJson(THIST, thistory);
  } else {
    stats = P.emptyStats();
    history = P.readHistory(null, today());
    writeJson(STATS, stats);
    writeJson(HIST, history);
  }
  drawAll();
  // A chart already on its way is new anyway.
  if (LW && phase !== "loading") startRound();
}

const BACK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>';
// The game icons on the start screen: plain lines in the text colour.
const ICON = {
  trade: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M12 8v6M12 32v8M24 4v8M24 30v6M36 14v6M36 34v8" /><rect x="7" y="14" width="10" height="18" rx="2" /><rect x="19" y="12" width="10" height="18" rx="2" /><rect x="31" y="20" width="10" height="14" rx="2" /></svg>',
  guess: '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M16 36V12M8 20l8-8 8 8M32 12v24M24 28l8 8 8-8" /></svg>',
  daily: '<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="6" y="10" width="36" height="30" rx="4" /><path d="M6 18h36M16 6v8M32 6v8" /><path d="M13 25h4M22 25h4M31 25h4M13 32h4M22 32h4" /></svg>',
};
const SLIDERS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg>';
function page() {
  $("#pgMain").innerHTML = `
    <section class="pz-menu" id="pgMenu" aria-labelledby="pgMenuTitle">
      <div class="pz-hero panel">
        <div class="pz-hero-text">
          <span class="muted pz-kicker">OpenWick</span>
          <h1 id="pgMenuTitle">${esc(loc("Practice"))}</h1>
          <p>${esc(loc("Real charts with the names and dates hidden. Trade them, call them and climb the ranks."))}</p>
          <div class="pz-hero-go"><button type="button" class="pg-btn pg-next pg-next-still" id="pgContinue"></button></div>
          <div class="pz-streak" id="pgMenuStreak"></div>
        </div>
        <figure class="pz-art" id="pgArt" aria-hidden="true"><svg></svg><figcaption class="muted"></figcaption></figure>
      </div>
      <h2 class="pz-menu-h">${esc(loc("Choose a game"))}</h2>
      <div class="pz-games" id="pgGames"></div>
    </section>
    <div class="pz-view" id="pgGame" hidden>
    <div class="pz-bar">
      <button type="button" class="pg-rbtn pz-back" id="pgBack">${BACK}${esc(loc("Menu"))}<kbd>Esc</kbd></button>
      <nav class="pz-modes" id="pgMode" aria-label="${esc(loc("Mode"))}"></nav>
      <span class="muted pz-bar-note">${esc(loc("This is practice for reading charts, not a way to predict prices."))}</span>
      <div class="pz-streak" id="pgStreakBox"></div>
    </div>
    <h1 class="sr-only">${esc(loc("Practice"))}</h1><p id="pgIntro" hidden></p>
    <div class="pz-stage" id="pgGrid">
      <section class="pz-board panel">
        <div class="pz-sets" id="pgSets" hidden></div>
        <div class="pz-board-top"><div class="pz-hud" id="pgHud"></div>
          <div class="pz-quick" id="pgQuick"><div class="seg small" id="pgTf" aria-label="${esc(loc("Interval"))}"></div><span class="muted" id="pgHorizonLabel"></span><div class="seg small" id="pgHorizon"></div></div>
          <button type="button" class="pg-rbtn pz-setbtn" id="pgSetBtn" aria-expanded="false" aria-controls="pgSettings">${SLIDERS}${esc(loc("Settings"))}</button></div>
        <div class="pz-settings" id="pgSettings" hidden>
          <div class="pz-set pz-set-wide"><span class="muted">${esc(loc("Markets"))}</span><div class="pg-markets" id="pgMarkets"></div></div>
          <p class="pg-small pz-set-wide">${esc(loc("Each market picked has the same chance. Stocks come from each country's main list, coins from the top 100."))}</p>
          <div class="pg-reset pz-set-wide" id="pgReset"></div>
        </div>
        <div class="pz-tools" id="pgTools" hidden><div class="pz-tool-group" id="pgInd" aria-label="${esc(loc("Indicators"))}"></div><span class="pz-tool-sep"></span><div class="pz-tool-group" id="pgDraw"></div><span class="muted pz-tool-hint" id="pgDrawHint"></span></div>
        <div class="pg-chart" id="pgChart"><div class="pz-flash" id="pgFlash" hidden></div><div class="pg-future" id="pgFuture" hidden><span></span></div><div class="pg-msg" id="pgMsg" hidden></div></div>
        <div class="pz-play" id="pgPlay" hidden></div>
      </section>
      <div class="pz-side"><aside class="pz-pad panel" id="pgPad" aria-live="polite"></aside>
      <aside class="panel pz-results" id="pgStatsPanel"><h3>${esc(loc("Your results"))}</h3><div class="pz-rank" id="pgRank"></div><div class="pg-stats" id="pgStats"></div><div class="pz-trend" id="pgTrend"></div>
        <p class="pg-small" id="pgStatsNote"></p><p class="pg-small pg-keys" id="pgKeys"></p></aside></div>
    </div>
      <div class="pz-lists"><section class="panel pg-log-panel" id="pgLogPanel"><div class="pg-hist-head"><h3>${esc(loc("Trades on this chart"))}</h3><div class="pg-hist-sum" id="pgLogSum"></div></div>
        <div class="pg-hist" id="pgLog"></div></section>
      <section class="panel pg-hist-panel" id="pgHistPanel"><div class="pg-hist-head"><h3 id="pgHistTitle"></h3><div class="pg-hist-sum" id="pgHistSum"></div></div>
        <div class="pg-hist" id="pgHist"></div>
        <p class="pg-small" id="pgHistNote"></p></section></div>
    </div>
    <p class="pg-note">${esc(loc("This is practice for reading charts, not a way to predict prices."))}</p>`;
  drawOptions();
  drawReset(false);
  drawAll();

  $("#pgPad").onclick = (e) => {
    const s = e.target.closest("[data-s]")?.dataset.s;
    if (s === "copy") return copyDaily(e.target.closest("[data-s]"));
    if (s === "image") return saveDailyImage();
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a) return act(a);
    if (isTrade()) onTradeClick(e);
  };
  $("#pgPlay").onclick = onTradeClick;
  $("#pgMode").onclick = (e) => setMode(e.target.closest("[data-k]")?.dataset.k);
  $("#pgMsg").onclick = (e) => {
    const b = e.target.closest("[data-go], [data-h]");
    if (b?.dataset.h) setDaily(Number(b.dataset.h));
    else if (b) setMode(b.dataset.go);
  };
  $("#pgGames").onclick = (e) => startGame(e.target.closest("[data-k]")?.dataset.k);
  $("#pgContinue").onclick = () => startGame(opts.mode);
  $("#pgBack").onclick = () => showMenu(true);
  $("#pgSets").onclick = (e) => setDaily(Number(e.target.closest("[data-h]")?.dataset.h));
  $("#pgSetBtn").onclick = () => showSettings();
  $("#pgTrend").onmouseover = (e) => e.target.dataset?.i != null && noteTrend(Number(e.target.dataset.i));
  $("#pgTrend").onmouseleave = () => noteTrend(null);
  $("#pgDraw").onclick = (e) => {
    const k = e.target.closest("[data-d]")?.dataset.d;
    if (!k) return;
    if (k === "clear") return clearDrawings();
    tool = tool === k ? null : k;
    trendFrom = null;
    drawTools();
  };
  // Pointing at Sell shows the stop and target the other way round.
  $("#pgPad").addEventListener("mouseover", (e) => {
    const k = e.target.closest?.("[data-t=short]") ? "short" : "long";
    if (k !== preview && isTrade() && !tr?.pos) (preview = k), drawTradeMarks();
  });
  $("#pgPad").addEventListener("mouseleave", () => {
    if (preview !== "long" && isTrade() && !tr?.pos) (preview = "long"), drawTradeMarks();
  });
  $("#pgInd").onclick = (e) => {
    const k = e.target.closest("[data-i]")?.dataset.i;
    if (!k) return;
    opts.ind = opts.ind.includes(k) ? opts.ind.filter((x) => x !== k) : IND.filter((x) => x === k || opts.ind.includes(x));
    keepOpts();
    drawOptions();
    if (view) {
      setBars(tr ? tr.at - tr.from : 0);
      drawTradeMarks();
    }
  };
  $("#pgTf").onclick = (e) => {
    const k = e.target.closest("[data-k]")?.dataset.k;
    if (!k || k === opts.tf || phase === "playing" || tradeStarted()) return;
    opts.tf = k;
    keepOpts();
    drawOptions();
    // A new interval is a new chart (an unanswered one isn't counted).
    startRound();
  };
  $("#pgHorizon").onclick = (e) => {
    const k = Number(e.target.closest("[data-k]")?.dataset.k);
    if (isTrade()) {
      if (!k || k === opts.length) return;
      opts.length = k;
      keepOpts();
      drawOptions();
      // Before the first trade or bar the chart takes the new length; after, the next chart does.
      if (phase === "trade" && tr && tr.at === tr.from && !tr.pos && !tr.trades.length) {
        drawRound();
        drawAll();
      }
      return;
    }
    if (!k || k === opts.horizon || phase === "playing") return;
    opts.horizon = k;
    keepOpts();
    drawOptions();
    if (view && phase === "guess") {
      fitRange();
      drawPad();
    }
  };
  $("#pgMarkets").onclick = (e) => {
    const m = e.target.closest("[data-m]")?.dataset.m;
    if (!m) return;
    const on = opts.markets.includes(m);
    // At least one market stays picked.
    if (on && opts.markets.length === 1) return;
    opts.markets = on ? opts.markets.filter((x) => x !== m) : P.MARKETS.filter((x) => x === m || opts.markets.includes(x));
    keepOpts();
    drawOptions();
    // The next chart follows the new choice.
    if (phase === "done" || phase === "guess" || phase === "trade") prefetch();
  };
  $("#pgReset").onclick = (e) => {
    const k = e.target.closest("[data-r]")?.dataset.r;
    if (k === "ask") return drawReset(true);
    if (k === "no") return drawReset(false);
    if (k !== "yes") return;
    resetGame();
    drawReset(false);
  };
}

document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.querySelector("dialog[open], .dd-menu")) return;
  // The start screen: Enter goes on with the last game, 1 to 3 pick one.
  if (inMenu) {
    const k = e.key === "Enter" ? opts.mode : MODES[Number(e.key) - 1];
    if (!k || (e.key === "Enter" && document.activeElement?.closest?.("a, button:not(#pgContinue)"))) return;
    e.preventDefault();
    return startGame(k);
  }
  if (e.key === "Escape") {
    if (pick) {
      pick = null;
      $("#pgChart").classList.remove("pz-picking");
      return drawTradeState();
    }
    if (!$("#pgSettings").hidden) return showSettings(false);
    return showMenu(true);
  }
  if (isTrade() && phase === "trade") {
    const t = { ArrowUp: "long", ArrowDown: "short", x: "close", X: "close", ArrowRight: "step", " ": "play" }[e.key];
    if (!t) return;
    // Space on a focused button presses it.
    if (t === "play" && document.activeElement?.closest?.("button, a")) return;
    e.preventDefault();
    if (t === "step") return togglePlay(false), stepTrade();
    if (t === "play") return togglePlay();
    return trade(t);
  }
  const k = e.key === "ArrowUp" ? "up" : e.key === "ArrowDown" ? "down" : e.key === "s" || e.key === "S" ? "skip" : e.key === "Enter" ? "next" : null;
  if (!k || (isTrade() && k !== "next")) return;
  // Enter on a focused button or link does its own thing.
  if (k === "next" && document.activeElement?.closest?.("a, button:not([data-a])")) return;
  e.preventDefault();
  act(k);
});

await mountSite("practice");
page();
showMenu(true);
drawArt();
if (!LW) {
  phase = "error";
  showMsg(loc("The chart library didn't load. An ad blocker is the usual cause."));
  drawPad();
} else {
  onThemeChange(() => {
    if (!view) return;
    makeChart();
    marks = null;
    lines = [];
    setBars(tr ? tr.at - tr.from : phase === "guess" || phase === "loading" ? 0 : view.future.length);
    drawTradeMarks();
  });
  startRound();
}
