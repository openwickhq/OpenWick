// The Practice page (/practice): a chart-reading game, played one chart after another. Each chart shows 120 daily (or weekly) bars of
// a random symbol from one of the six markets' main lists or the top coins, with the name, the dates
// and the real prices hidden (rebased so the last close is 100). The player says Up, Down or Skip
// for the next 5, 10 or 20 bars; the bars then play in, the score is the percent move in the
// direction picked, and the symbol, market and date are shown with a link to that chart at that
// date; a moment later the next chart comes up. Today's answers are listed under the chart, newest
// first, and the list starts again each day. Picking and scoring are public/lib/practice.js. Choices,
// totals and today's list stay in localStorage. Trade mode replays the next 40, 80 or 120 bars one at a
// time instead, to be traded long or short with a stop and a target (public/lib/practice-trade.js),
// and ends with a review of the trades against holding.
import { api, esc, ticker } from "./api.js";
import { $, mountSite, onThemeChange } from "./site.js";
import { lang, loc } from "./i18n.js";
import { countryByCode, shortName } from "../lib/markets.js";
import SYMBOLS from "./symbol-index.js";
import * as P from "../lib/practice.js";
import * as T from "../lib/practice-trade.js";

const LW = window.LightweightCharts;
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

// ---------- kept on this computer ----------
const SAVE = "ow.practice", STATS = "ow.practice.stats", HIST = "ow.practice.today";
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
const saved = readJson(SAVE) || {};
// Replay speeds, in bars a second at 1x times the factor.
const SPEEDS = [1, 2, 5];
const opts = {
  // Trading comes first.
  mode: saved.mode === "guess" ? "guess" : "trade",
  length: T.LENGTHS.includes(saved.length) ? saved.length : 80,
  stop: T.STOPS.includes(saved.stop) ? saved.stop : null,
  target: T.TARGETS.includes(saved.target) ? saved.target : null,
  speed: SPEEDS.includes(saved.speed) ? saved.speed : 2,
  tf: saved.tf === "1W" ? "1W" : "1D",
  horizon: P.HORIZONS.includes(saved.horizon) ? saved.horizon : 10,
  markets: Array.isArray(saved.markets) ? saved.markets.filter((m) => P.MARKETS.includes(m)) : [...P.MARKETS],
};
if (!opts.markets.length) opts.markets = [...P.MARKETS];
const keepOpts = () => writeJson(SAVE, opts);
let stats = P.readStats(readJson(STATS));
// The local date, as YYYY-MM-DD: today's list belongs to it.
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
let history = P.readHistory(readJson(HIST), today());
// Trading keeps its own totals and its own list of today's charts.
const TSTATS = "ow.practice.trade.stats", THIST = "ow.practice.trade.today";
let tstats = T.readTradeStats(readJson(TSTATS));
let thistory = T.readTradeHistory(readJson(THIST), today());

// ---------- numbers ----------
const nf = (d) => new Intl.NumberFormat(lang, { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v) => (Number.isFinite(v) ? `${v > 0 ? "+" : ""}${nf(2).format(v).replace(/^-/, "−")}%` : "—");
const tone = (v) => (!Number.isFinite(v) || v === 0 ? "" : v > 0 ? "up" : "down");
const marketName = (m) => loc(shortName(countryByCode[m]));
const dateText = (t) => new Date(t * 1000).toLocaleDateString(lang, { timeZone: "UTC", day: "numeric", month: "long", year: "numeric" });

// ---------- rounds ----------
const POOL = P.buildPool(SYMBOLS);
const rand = (() => {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return P.seeded(a[0]);
})();
const recent = [];
// Daily bars: about ten years; weekly: about fifteen.
const LIMIT = { "1D": 2500, "1W": 800 };

// Finds a symbol with enough history and a bar to stop at. Tries a few symbols before giving up.
async function makeRound(tf, mode) {
  let lastErr = null;
  for (let tries = 0; tries < 6; tries++) {
    const s = P.pickSymbol(rand, POOL, opts.markets, recent);
    if (!s) break;
    try {
      const r = await api.candles(s.symbol, tf, LIMIT[tf]);
      // The newest bar may not have closed yet.
      const bars = P.cleanBars(r.candles).slice(0, -1);
      // Trade mode needs room for its longest replay, so a change of length needs no new chart.
      const i = P.pickDecision(rand, bars.length, { after: mode === "trade" ? Math.max(...T.LENGTHS) : P.AFTER });
      if (i < 0) continue;
      recent.push(s.symbol);
      if (recent.length > 30) recent.shift();
      return { ...s, symbol: r.symbol || s.symbol, tf, bars, i };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("no symbol");
}

let round = null, next = null, phase = "loading", choice = null, timer = 0, auto = 0;
// Trade mode: the replay's state and its play timer.
let tr = null, play = 0;
// How long a result stays before the next chart comes up (Enter or the button skips the wait).
const NEXT_AFTER = 2600;
// The next round loads while this one is played, so Enter shows it straight away.
const roundKey = () => `${opts.mode} ${opts.markets.join()}`;
const prefetch = () => {
  const tf = opts.tf, key = roundKey();
  const p = makeRound(tf, opts.mode);
  p.catch(() => {});
  next = { tf, key, p };
};
async function startRound() {
  clearInterval(timer);
  clearTimeout(auto);
  togglePlay(false);
  tr = null;
  phase = "loading";
  choice = null;
  drawActions();
  showMsg(loc("Picking a chart…"));
  const ready = next && next.tf === opts.tf && next.key === roundKey() ? next.p : makeRound(opts.tf, opts.mode);
  next = null;
  try {
    round = await ready;
  } catch {
    phase = "error";
    showMsg(loc("No chart could be loaded just now. Check the connection and try again."), true);
    drawActions();
    return;
  }
  phase = opts.mode === "trade" ? "trade" : "guess";
  drawRound();
  drawActions();
  prefetch();
}

// ---------- the chart ----------
let chart = null, candles = null, vols = null, view = null;
function makeChart() {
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
  candles = chart.addSeries(LW.CandlestickSeries, { upColor: css("--candle-up"), downColor: css("--candle-down"), borderVisible: false, wickUpColor: css("--wick-up"), wickDownColor: css("--wick-down"), priceLineVisible: false, lastValueVisible: false });
  vols = chart.addSeries(LW.HistogramSeries, { priceScaleId: "vol", priceLineVisible: false, lastValueVisible: false, priceFormat: { type: "volume" } });
  chart.priceScale("vol").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 }, visible: false });
  candles.createPriceLine({ price: 100, color: css("--muted"), lineWidth: 1, lineStyle: LW.LineStyle.Dashed, axisLabelVisible: true, title: "" });
  chart.timeScale().subscribeVisibleLogicalRangeChange(placeBox);
  chart.timeScale().subscribeSizeChange(placeBox);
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
  fitRange();
}
// Trade mode keeps the latest bars in view, with a little room on the right.
const fitRange = () => {
  const n = view.past.length + (tr ? tr.at - tr.from : 0);
  chart.timeScale().setVisibleLogicalRange(tr ? { from: n - P.SHOWN - 0.5, to: n + 6 } : { from: -1, to: view.past.length + opts.horizon + 1.5 });
  requestAnimationFrame(placeBox);
};
// Trade mode: the open trade's entry, stop and target as lines, and an arrow at each entry and a dot
// at each exit.
let lines = [], marks = null;
function drawTradeMarks() {
  for (const l of lines) candles.removePriceLine(l);
  lines = [];
  marks ??= LW.createSeriesMarkers(candles, []);
  if (!tr) return marks.setMarkers([]);
  const p = tr.pos;
  const add = (price, color, title, dashed) => lines.push(candles.createPriceLine({ price, color, lineWidth: 1, lineStyle: dashed ? LW.LineStyle.Dashed : LW.LineStyle.Solid, axisLabelVisible: true, title }));
  if (p) {
    add(p.entry, css("--text"), p.side === "long" ? loc("Long") : loc("Short"), false);
    if (p.stop) add(p.stop, css("--down"), loc("Stop"), true);
    if (p.target) add(p.target, css("--up"), loc("Target"), true);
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
  const x0 = mid(view.past.length), x1 = mid(view.past.length + opts.horizon);
  if (x0 == null || x1 == null) return (fut.hidden = true);
  fut.hidden = false;
  fut.style.left = `${x0}px`;
  fut.style.width = `${Math.max(0, x1 - x0)}px`;
  const label = fut.querySelector("span");
  label.textContent = loc("Next {n} bars", { n: opts.horizon });
  // On a narrow chart the space is too small for its label.
  label.hidden = false;
  label.hidden = label.offsetWidth + 12 > x1 - x0;
}

function showMsg(text, retry = false) {
  const m = $("#pgMsg");
  m.hidden = false;
  m.innerHTML = `<p>${esc(text)}</p>${retry ? `<button type="button" class="pg-btn" id="pgRetry">${esc(loc("Try again"))}</button>` : ""}`;
  if (retry) $("#pgRetry").onclick = () => startRound();
  $("#pgResult").hidden = true;
}

function drawRound() {
  $("#pgMsg").hidden = true;
  $("#pgResult").hidden = true;
  $("#pgResult").innerHTML = "";
  const trade = opts.mode === "trade";
  view = P.roundView(round.bars, round.i, { horizon: trade ? opts.length : opts.horizon });
  tr = trade ? T.tradeStart([...view.past, ...view.future], view.past.length - 1, opts.length) : null;
  if (!chart) makeChart();
  setBars(0);
  drawTradeMarks();
}

// ---------- playing a round ----------
function answer(c) {
  if (phase !== "guess") return;
  choice = c;
  phase = "playing";
  drawActions();
  // The horizon picked now is the one scored.
  view = P.roundView(round.bars, round.i, { horizon: opts.horizon });
  let n = 0;
  const step = Math.max(40, Math.round(900 / opts.horizon));
  timer = setInterval(() => {
    n += 1;
    setBars(n);
    if (n >= view.future.length) {
      clearInterval(timer);
      finish();
    }
  }, step);
}

function finish() {
  const move = P.moveOf(round.bars, round.i, opts.horizon);
  const score = P.scoreOf(choice, move);
  stats = P.addResult(stats, choice, score);
  writeJson(STATS, stats);
  const t = round.bars[round.i].time;
  history = P.addHistory(history, { symbol: round.symbol, name: round.name, market: round.market, tf: round.tf, t, horizon: opts.horizon, choice, move, score }, today());
  writeJson(HIST, history);
  phase = "done";
  drawStats();
  drawHistory();
  drawActions();
  const when = round.tf === "1W" ? loc("Week of {date}", { date: dateText(t) }) : dateText(t);
  const href = chartHref(round.symbol, round.tf, t);
  const head = choice === "skip"
    ? `<div class="pg-score"><b>${esc(loc("Skipped"))}</b><span>${esc(loc("Not counted in your results."))}</span></div>`
    : `<div class="pg-score"><b class="${tone(score)}">${pct(score)}</b><span>${esc(choice === "up" ? loc("You picked Up.") : loc("You picked Down."))} ${esc(loc("Your score is the move in that direction."))}</span></div>`;
  const r = $("#pgResult");
  r.hidden = false;
  r.innerHTML = `<div class="pg-res">${head}
      <p class="pg-moved">${esc(loc("The price moved {move} over the next {n} bars.", { move: pct(move), n: opts.horizon }))}</p>
      <div class="pg-reveal"><b>${esc(round.name)}</b> <span class="muted">${esc(ticker(round.symbol))}</span><div class="muted">${esc(marketName(round.market))} · ${esc(when)}</div></div></div>
    <div class="pg-go"><button type="button" class="pg-btn pg-next" data-a="next" style="--wait:${NEXT_AFTER}ms">${esc(loc("Next chart"))}<kbd>Enter</kbd></button>
      <a class="go" href="${esc(href)}"><span>${esc(loc("Open this chart at that date"))}</span><svg class="go-ar" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M12.5 6.5 18 12l-5.5 5.5" /></svg></a></div>`;
  r.querySelector(".pg-next").onclick = () => act("next");
  // Play goes on by itself.
  auto = setTimeout(() => phase === "done" && startRound(), NEXT_AFTER);
}
const chartHref = (symbol, tf, t) => `/chart?symbol=${encodeURIComponent(symbol)}&tf=${tf}&date=${t}`;

// ---------- trade mode ----------
// The simulator's account starts at 10,000 (no currency: the prices are rebased), and each trade
// uses all of it.
const START = 10000;
function trade(action) {
  if (phase !== "trade" || !tr) return;
  if (!T.placeOrder(tr, action, { stop: opts.stop, target: opts.target }).length) return;
  drawTradeMarks();
  drawTradeState();
}
function stepTrade() {
  if (phase !== "trade" || !tr) return;
  T.stepBar(tr);
  setBars(tr.at - tr.from);
  drawTradeMarks();
  if (tr.at >= tr.last) return finishTrade();
  drawTradeState();
}
function togglePlay(on = !play) {
  clearInterval(play);
  play = 0;
  if (on && phase === "trade") play = setInterval(stepTrade, 1000 / (2 * opts.speed));
  drawTradeState();
}
function endEarly() {
  if (phase !== "trade" || !tr) return;
  T.finishEarly(tr);
  drawTradeMarks();
  finishTrade();
}
const REASON = { stop: () => loc("Stop"), target: () => loc("Target"), close: () => loc("Closed"), reverse: () => loc("Reversed"), end: () => loc("End of chart") };
const fmtR = (r) => (Number.isFinite(r) ? `${r > 0 ? "+" : ""}${nf(1).format(r).replace(/^-/, "−")}R` : "—");
const sideText = (side) => (side === "long" ? loc("Long") : loc("Short"));
const cell = (label, value, cls = "") => `<div><span class="muted">${esc(label)}</span><b class="${cls}">${value}</b></div>`;
function finishTrade() {
  togglePlay(false);
  phase = "done";
  drawActions();
  const sum = T.tradeSummary(tr);
  const t = round.bars[round.i].time;
  tstats = T.addTradeResult(tstats, tr);
  writeJson(TSTATS, tstats);
  thistory = T.addTradeHistory(thistory, { symbol: round.symbol, name: round.name, market: round.market, tf: round.tf, t, trades: sum.trades, total: sum.total, hold: sum.hold }, today());
  writeJson(THIST, thistory);
  drawStats();
  drawHistory();
  const when = round.tf === "1W" ? loc("Week of {date}", { date: dateText(t) }) : dateText(t);
  const head = sum.trades
    ? `<div class="pg-score"><b class="${tone(sum.total)}">${pct(sum.total)}</b><span>${esc(loc("Your return on this chart. Holding from the start: {move}.", { move: pct(sum.hold) }))}</span></div>`
    : `<div class="pg-score"><b>${esc(loc("No trades"))}</b><span>${esc(loc("Holding from the start: {move}.", { move: pct(sum.hold) }))}</span></div>`;
  const r = $("#pgResult");
  r.hidden = false;
  r.innerHTML = `<div class="pg-res">${head}
      ${sum.trades ? `<div class="pg-tstats">${cell(loc("Trades"), nf(0).format(sum.trades))}${cell(loc("Win rate"), `${nf(0).format(sum.winRate)}%`)}${cell(loc("Average R"), fmtR(sum.averageR), tone(sum.averageR))}${cell(loc("Profit factor"), sum.profitFactor == null ? "—" : nf(2).format(sum.profitFactor))}${cell(loc("Max drawdown"), sum.maxDrawdown ? pct(-sum.maxDrawdown) : "—", sum.maxDrawdown ? "down" : "")}${cell(loc("Best trade"), pct(sum.best), tone(sum.best))}</div>` : ""}
      <div class="pg-reveal"><b>${esc(round.name)}</b> <span class="muted">${esc(ticker(round.symbol))}</span><div class="muted">${esc(marketName(round.market))} · ${esc(loc("Trading started {date}", { date: when }))}</div></div></div>
    <div class="pg-go"><button type="button" class="pg-btn pg-next pg-next-still" data-a="next">${esc(loc("Next chart"))}<kbd>Enter</kbd></button>
      <a class="go" href="${esc(chartHref(round.symbol, round.tf, t))}"><span>${esc(loc("Open this chart at that date"))}</span><svg class="go-ar" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M12.5 6.5 18 12l-5.5 5.5" /></svg></a></div>`;
  r.querySelector(".pg-next").onclick = () => act("next");
}

// The order ticket beside the chart: Long and Short, the stop and target for the next trade (or the
// open one), Close trade, then the open position and the account.
const pctSeg = (list, cur) => [["", loc("Off")], ...list.map((n) => [n, `${nf(0).format(n)}%`])].map(([k, l]) => `<button type="button" data-k="${k}" class="${String(k) === String(cur ?? "") ? "active" : ""}">${esc(l)}</button>`).join("");
function drawTicket() {
  $("#pgTicket").innerHTML = `<h3>${esc(loc("Order"))}</h3>
    <div class="pg-tk-sides">
      <button type="button" class="pg-btn pg-up pg-tk-side" data-t="long">${ARROW_UP}${esc(loc("Long"))}<kbd>↑</kbd></button>
      <button type="button" class="pg-btn pg-down pg-tk-side" data-t="short">${ARROW_DOWN}${esc(loc("Short"))}<kbd>↓</kbd></button>
    </div>
    <div class="pg-tk-field"><span class="muted">${esc(loc("Stop"))}</span><div class="seg small" id="pgStop">${pctSeg(T.STOPS, opts.stop)}</div></div>
    <div class="pg-tk-field"><span class="muted">${esc(loc("Target"))}</span><div class="seg small" id="pgTarget">${pctSeg(T.TARGETS, opts.target)}</div></div>
    <p class="pg-rr muted" id="pgRR"></p>
    <button type="button" class="pg-btn pg-tk-close" data-t="close">${esc(loc("Close trade"))}<kbd>X</kbd></button>
    <div class="pg-tk-sec"><h4>${esc(loc("Position"))}</h4><div class="pg-kv" id="pgPosKv"></div></div>
    <div class="pg-tk-sec"><h4>${esc(loc("Account"))}</h4><div class="pg-kv" id="pgAcctKv"></div></div>`;
  drawTradeState();
}
// Under the chart: Play, Next bar, the speed, how far the replay has gone and Finish.
function drawPlayback(a) {
  a.innerHTML = `<div class="pg-pb">
      <button type="button" class="pg-btn pg-playbtn" data-t="play"></button>
      <button type="button" class="pg-btn pg-step" data-t="step">${esc(loc("Next bar"))}<kbd>→</kbd></button>
      <div class="seg small" id="pgSpeed">${SPEEDS.map((n) => `<button type="button" data-k="${n}" class="${n === opts.speed ? "active" : ""}">${nf(0).format(n)}×</button>`).join("")}</div>
      <div class="pg-prog"><div class="pg-prog-bar"><i id="pgProg"></i></div><span class="muted" id="pgBarNo"></span></div>
      <button type="button" class="pg-rbtn" data-t="finish">${esc(loc("Finish"))}</button>
    </div>`;
  drawTradeState();
}
const kv = (rows) => rows.map(([k, v, cls = ""]) => `<span class="muted">${esc(k)}</span><b class="${cls}">${v}</b>`).join("");
// What changes bar by bar: the buttons that apply, the position, the account, the playback and the log.
function drawTradeState() {
  const tk = $("#pgTicket");
  if (opts.mode !== "trade" || !tk?.firstChild) return;
  const p = tr?.pos, live = phase === "trade" && !!tr;
  const btn = (k) => tk.querySelector(`[data-t=${k}]`);
  btn("long").disabled = !live || p?.side === "long";
  btn("short").disabled = !live || p?.side === "short";
  btn("close").disabled = !live || !p;
  btn("long").classList.toggle("on", p?.side === "long");
  btn("short").classList.toggle("on", p?.side === "short");
  const stop = p ? p.stopPct : opts.stop, target = p ? p.targetPct : opts.target;
  $("#pgRR").textContent = stop && target ? loc("Reward to risk {r}", { r: nf(1).format(target / stop) }) : stop ? loc("Risk {n} per trade", { n: `${nf(0).format(stop)}%` }) : loc("No stop: the trade runs until you close it.");
  const fmt = (v) => (Number.isFinite(v) ? nf(2).format(v) : "—");
  const open = tr ? T.openPct(tr) : null;
  $("#pgPosKv").innerHTML = kv(p
    ? [[loc("Side"), esc(sideText(p.side)), p.side === "long" ? "up" : "down"], [loc("Entry"), fmt(p.entry)], [loc("Last"), fmt(tr.bars[tr.at].close)], [loc("Stop"), fmt(p.stop)], [loc("Target"), fmt(p.target)],
      [loc("Open P&L"), `${pct(open)}${p.stopPct ? ` · ${fmtR(open / p.stopPct)}` : ""}`, tone(open)]]
    : [[loc("Side"), esc(loc("Flat"))]]);
  const closed = tr ? T.equityCurve(tr.trades).at(-1) : 0;
  const balance = START * (1 + closed / 100), equity = balance * (1 + (open ?? 0) / 100);
  const wins = tr ? tr.trades.filter((x) => x.pct > 0).length : 0, n = tr ? tr.trades.length : 0;
  $("#pgAcctKv").innerHTML = kv([[loc("Balance"), nf(2).format(balance)], [loc("Equity"), nf(2).format(equity), tone(equity - START)], [loc("Return"), pct((equity / START - 1) * 100), tone(equity - START)],
    [loc("Trades"), nf(0).format(n)], [loc("Win rate"), n ? `${nf(0).format((wins / n) * 100)}%` : "—"]]);
  const pb = $("#pgActions .pg-pb");
  if (pb && tr) {
    pb.querySelector("[data-t=play]").innerHTML = `${play ? PAUSE : PLAY}${esc(play ? loc("Pause") : loc("Play"))}<kbd>${esc(loc("Space"))}</kbd>`;
    $("#pgProg").style.width = `${((tr.at - tr.from) / (tr.last - tr.from || 1)) * 100}%`;
    $("#pgBarNo").textContent = loc("Bar {n} of {total}", { n: nf(0).format(tr.at - tr.from), total: nf(0).format(tr.last - tr.from) });
  }
  drawLog();
}
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" /></svg>';
const PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14" /></svg>';
// The trades on this chart, newest first, as they happen.
function drawLog() {
  const box = $("#pgLog");
  if (!box) return;
  const list = tr ? [...tr.trades].reverse() : [];
  const sum = tr && list.length ? T.tradeSummary(tr) : null;
  $("#pgLogSum").innerHTML = sum
    ? `<span><span class="muted">${esc(loc("Trades"))}</span> <b>${nf(0).format(sum.trades)}</b></span>
       <span><span class="muted">${esc(loc("Win rate"))}</span> <b>${nf(0).format(sum.winRate)}%</b></span>
       <span><span class="muted">${esc(loc("Return"))}</span> <b class="${tone(sum.total)}">${pct(sum.total)}</b></span>`
    : "";
  if (!list.length) return (box.innerHTML = `<p class="pg-small pg-empty">${esc(loc("Your trades on this chart show here."))}</p>`);
  box.innerHTML = `<div class="pg-tline pg-trow-head muted"><span>#</span><span>${esc(loc("Side"))}</span><span>${esc(loc("Bars"))}</span><span>${esc(loc("Entry price"))}</span><span>${esc(loc("Exit price"))}</span><span>${esc(loc("Reason"))}</span><span>R</span><span>${esc(loc("Result"))}</span></div>` +
    list.map((x, i) => `<div class="pg-tline"><span class="muted">${nf(0).format(list.length - i)}</span><span class="pg-c-pick pg-${x.side === "long" ? "up" : "down"}">${x.side === "long" ? ARROW_UP : ARROW_DOWN}${esc(sideText(x.side))}</span><span>${nf(0).format(x.entryAt - tr.from)}–${nf(0).format(x.exitAt - tr.from)}</span><span>${nf(2).format(x.entry)}</span><span>${nf(2).format(x.exit)}</span><span class="muted">${esc(REASON[x.reason]())}</span><span class="${tone(x.r)}">${fmtR(x.r)}</span><span class="${tone(x.pct)}">${pct(x.pct)}</span></div>`).join("");
}

// ---------- today's list ----------
const shortDate = (t) => new Date(t * 1000).toLocaleDateString(lang, { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const PICK = { up: () => loc("Up"), down: () => loc("Down"), skip: () => loc("Skip") };
function drawTradeHistory() {
  thistory = T.readTradeHistory(thistory, today());
  const items = thistory.items, box = $("#pgHist");
  const traded = items.filter((x) => x.trades);
  const beat = traded.filter((x) => Number.isFinite(x.hold) && x.total > x.hold).length;
  const avg = traded.length ? traded.reduce((n, x) => n + x.total, 0) / traded.length : null;
  $("#pgHistSum").innerHTML = traded.length
    ? `<span><span class="muted">${esc(loc("Charts traded"))}</span> <b>${nf(0).format(traded.length)}</b></span>
       <span><span class="muted">${esc(loc("Beat holding"))}</span> <b>${nf(0).format(beat)}/${nf(0).format(traded.length)}</b></span>
       <span><span class="muted">${esc(loc("Average"))}</span> <b class="${tone(avg)}">${pct(avg)}</b></span>`
    : "";
  if (!items.length) return (box.innerHTML = `<p class="pg-small pg-empty">${esc(loc("Charts you trade today show here."))}</p>`);
  box.innerHTML = `<div class="pg-row pg-row-head muted"><span>#</span><span>${esc(loc("Chart"))}</span><span>${esc(loc("Trades"))}</span><span class="pg-c-move">${esc(loc("Holding"))}</span><span>${esc(loc("Return"))}</span></div>` +
    items.map((x, i) => `<a class="pg-row" href="${esc(chartHref(x.symbol, x.tf, x.t))}" title="${esc(loc("Open this chart at that date"))}">
      <span class="muted">${nf(0).format(items.length - i)}</span>
      <span class="pg-c-name"><b>${esc(x.name)}</b> <span class="muted">${esc(ticker(x.symbol))}</span><small class="muted">${esc(x.market ? `${marketName(x.market)} · ` : "")}${esc(shortDate(x.t))}</small></span>
      <span>${nf(0).format(x.trades)}</span>
      <span class="pg-c-move ${tone(x.hold)}">${pct(x.hold)}</span>
      <span class="pg-c-score ${tone(x.total)}">${x.trades ? pct(x.total) : "—"}</span></a>`).join("");
}
function drawHistory() {
  if (opts.mode === "trade") return drawTradeHistory();
  history = P.readHistory(history, today());
  const items = history.items, box = $("#pgHist");
  const s = P.historySummary(items);
  $("#pgHistSum").innerHTML = items.length
    ? `<span><span class="muted">${esc(loc("Answered"))}</span> <b>${nf(0).format(s.answered)}</b></span>
       <span><span class="muted">${esc(loc("Hit rate"))}</span> <b>${s.hitRate == null ? "—" : `${nf(0).format(s.hitRate)}%`}</b></span>
       <span><span class="muted">${esc(loc("Average"))}</span> <b class="${tone(s.average)}">${pct(s.average)}</b></span>`
    : "";
  if (!items.length) return (box.innerHTML = `<p class="pg-small pg-empty">${esc(loc("Charts you answer today show here."))}</p>`);
  const icon = { up: ARROW_UP, down: ARROW_DOWN, skip: "" };
  box.innerHTML = `<div class="pg-row pg-row-head muted"><span>#</span><span>${esc(loc("Chart"))}</span><span>${esc(loc("Pick"))}</span><span class="pg-c-move">${esc(loc("Move"))}</span><span>${esc(loc("Score"))}</span></div>` +
    items.map((x, i) => `<a class="pg-row" href="${esc(chartHref(x.symbol, x.tf, x.t))}" title="${esc(loc("Open this chart at that date"))}">
      <span class="muted">${nf(0).format(items.length - i)}</span>
      <span class="pg-c-name"><b>${esc(x.name)}</b> <span class="muted">${esc(ticker(x.symbol))}</span><small class="muted">${esc(x.market ? `${marketName(x.market)} · ` : "")}${esc(shortDate(x.t))}</small></span>
      <span class="pg-c-pick pg-${x.choice}">${icon[x.choice]}${esc(PICK[x.choice]())}</span>
      <span class="pg-c-move ${tone(x.move)}">${pct(x.move)}</span>
      <span class="pg-c-score ${tone(x.score)}">${x.choice === "skip" ? "—" : pct(x.score)}</span></a>`).join("");
}

// ---------- the page ----------
const ARROW_UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg>';
const ARROW_DOWN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" /></svg>';
function drawActions() {
  const a = $("#pgActions");
  // After an answer, its result holds the Next chart button.
  a.hidden = phase === "done" || phase === "error";
  if (opts.mode === "trade") {
    // The ticket stays, its buttons off while loading and after the chart.
    if ($("#pgTicket").firstChild) drawTradeState();
    else drawTicket();
    return a.hidden ? (a.innerHTML = "") : drawPlayback(a);
  }
  if (a.hidden) return (a.innerHTML = "");
  const off = phase !== "guess" ? " disabled" : "";
  a.innerHTML = `<button type="button" class="pg-btn pg-up${choice === "up" ? " on" : ""}" data-a="up"${off}>${ARROW_UP}${esc(loc("Up"))}<kbd>↑</kbd></button>
    <button type="button" class="pg-btn pg-down${choice === "down" ? " on" : ""}" data-a="down"${off}>${ARROW_DOWN}${esc(loc("Down"))}<kbd>↓</kbd></button>
    <button type="button" class="pg-btn pg-skip${choice === "skip" ? " on" : ""}" data-a="skip"${off}>${esc(loc("Skip"))}<kbd>S</kbd></button>`;
}
const act = (k) => (k === "next" ? phase === "done" && startRound() : answer(k));

function onTradeClick(e) {
  const k = e.target.closest("[data-t]")?.dataset.t;
  if (k === "step") return togglePlay(false), stepTrade();
  if (k === "play") return togglePlay();
  if (k === "finish") return endEarly();
  if (k) return trade(k);
  const seg = e.target.closest(".seg"), v = e.target.closest("[data-k]")?.dataset.k;
  if (!seg || v == null) return;
  if (seg.id === "pgSpeed") {
    opts.speed = Number(v);
    keepOpts();
    if (play) togglePlay(true);
  } else {
    opts[seg.id === "pgStop" ? "stop" : "target"] = v === "" ? null : Number(v);
    keepOpts();
    // The open trade takes the new exits, measured from its entry.
    if (tr?.pos && phase === "trade") {
      T.setExits(tr, { stop: opts.stop, target: opts.target });
      drawTradeMarks();
    }
    drawTradeState();
  }
  for (const b of seg.querySelectorAll("[data-k]")) b.classList.toggle("active", b.dataset.k === v);
}

function drawStats() {
  const share = (v) => (v == null ? "—" : `${nf(0).format(v)}%`);
  if (opts.mode === "trade") {
    const t = T.tradeStatsSummary(tstats);
    $("#pgStatsNote").textContent = loc("Charts without trades are left out. Kept on this computer.");
    return ($("#pgStats").innerHTML = cell(loc("Charts traded"), nf(0).format(t.charts)) +
      cell(loc("Trades"), nf(0).format(t.trades)) +
      cell(loc("Win rate"), share(t.winRate)) +
      cell(loc("Beat holding"), share(t.beatRate)) +
      cell(loc("Average per chart"), pct(t.average), tone(t.average)) +
      cell(loc("Average R"), fmtR(t.averageR), tone(t.averageR)));
  }
  const s = P.summary(stats);
  $("#pgStatsNote").textContent = loc("Hit rate and average leave out skipped charts. Kept on this computer.");
  $("#pgStats").innerHTML = cell(loc("Answered"), nf(0).format(s.rounds)) +
    cell(loc("Hit rate"), s.hitRate == null ? "—" : `${nf(0).format(s.hitRate)}%`) +
    cell(loc("Average"), pct(s.average), tone(s.average)) +
    cell(loc("Streak"), nf(0).format(s.streak)) +
    cell(loc("Best streak"), nf(0).format(s.best)) +
    cell(loc("Skipped"), nf(0).format(s.skips));
}

function drawOptions() {
  const seg = (id, items, cur) => ($(id).innerHTML = items.map(([k, l]) => `<button type="button" data-k="${k}" class="${String(k) === String(cur) ? "active" : ""}">${esc(l)}</button>`).join(""));
  seg("#pgTf", [["1D", loc("Daily bars")], ["1W", loc("Weekly bars")]], opts.tf);
  seg("#pgMode", [["trade", loc("Trading")], ["guess", loc("Guess")]], opts.mode);
  const trade = opts.mode === "trade";
  seg("#pgHorizon", (trade ? T.LENGTHS : P.HORIZONS).map((n) => [n, loc("{n} bars", { n })]), trade ? opts.length : opts.horizon);
  $("#pgMarkets").innerHTML = P.MARKETS.filter((m) => POOL[m].length).map((m) => `<button type="button" class="chip${opts.markets.includes(m) ? " active" : ""}" data-m="${m}" aria-pressed="${opts.markets.includes(m)}">${esc(marketName(m))}</button>`).join("");
}

function page() {
  $("#pgMain").innerHTML = `
    <div class="pg-hero"><h1>${esc(loc("Practice"))}</h1>
      <p id="pgIntro"></p></div>
    <div class="pg" id="pgGrid">
      <div class="pg-col"><section class="pg-play panel">
        <div class="pg-bar"><div class="seg small" id="pgMode"></div><div class="seg small" id="pgTf"></div><div class="seg small" id="pgHorizon"></div><span class="spacer"></span><div class="pg-reset" id="pgReset"></div></div>
        <div class="pg-chart" id="pgChart"><div class="pg-future" id="pgFuture" hidden><span></span></div><div class="pg-msg" id="pgMsg" hidden></div></div>
        <div class="pg-actions" id="pgActions"></div>
        <div class="pg-result" id="pgResult" hidden></div>
      </section>
      <section class="panel pg-log-panel" id="pgLogPanel"><div class="pg-hist-head"><h3>${esc(loc("Trades on this chart"))}</h3><div class="pg-hist-sum" id="pgLogSum"></div></div>
        <div class="pg-hist" id="pgLog"></div></section>
      <section class="panel pg-hist-panel" id="pgHistPanel"><div class="pg-hist-head"><h3>${esc(loc("Today's charts"))}</h3><div class="pg-hist-sum" id="pgHistSum"></div></div>
        <div class="pg-hist" id="pgHist"></div>
        <p class="pg-small">${esc(loc("The list starts again each day. Your overall results keep counting."))}</p></section></div>
      <aside class="pg-side">
        <div class="panel pg-ticket" id="pgTicket"></div>
        <div class="panel" id="pgStatsPanel"><h3>${esc(loc("Your results"))}</h3><div class="pg-stats" id="pgStats"></div>
          <p class="pg-small" id="pgStatsNote"></p></div>
        <div class="panel"><h3>${esc(loc("Markets"))}</h3><div class="pg-markets" id="pgMarkets"></div>
          <p class="pg-small">${esc(loc("Each market picked has the same chance. Stocks come from each country's main list, coins from the top 100."))}</p></div>
        <p class="pg-small pg-keys" id="pgKeys"></p>
      </aside>
    </div>
    <p class="pg-note">${esc(loc("This is practice for reading charts, not a way to predict prices."))}</p>`;
  drawOptions();
  drawMode();
  drawActions();

  $("#pgTicket").onclick = onTradeClick;
  $("#pgActions").onclick = (e) => {
    if (opts.mode === "trade") return onTradeClick(e);
    const k = e.target.closest("[data-a]")?.dataset.a;
    if (k) act(k);
  };
  $("#pgMode").onclick = (e) => {
    const k = e.target.closest("[data-k]")?.dataset.k;
    if (!k || k === opts.mode || phase === "playing") return;
    opts.mode = k;
    keepOpts();
    drawOptions();
    drawMode();
    startRound();
  };
  $("#pgTf").onclick = (e) => {
    const k = e.target.closest("[data-k]")?.dataset.k;
    if (!k || k === opts.tf || phase === "playing") return;
    opts.tf = k;
    keepOpts();
    drawOptions();
    // A new interval is a new chart (an unanswered one isn't counted).
    startRound();
  };
  $("#pgHorizon").onclick = (e) => {
    const k = Number(e.target.closest("[data-k]")?.dataset.k);
    if (opts.mode === "trade") {
      if (!k || k === opts.length) return;
      opts.length = k;
      keepOpts();
      drawOptions();
      // Before the first trade or bar the chart takes the new length; after, the next chart does.
      if (phase === "trade" && tr && tr.at === tr.from && !tr.pos && !tr.trades.length) {
        drawRound();
        drawActions();
      }
      return;
    }
    if (!k || k === opts.horizon || phase === "playing") return;
    opts.horizon = k;
    keepOpts();
    drawOptions();
    if (view && phase === "guess") fitRange();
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
    if (phase === "done" || phase === "guess") prefetch();
  };
  drawReset(false);
  $("#pgReset").onclick = (e) => {
    const k = e.target.closest("[data-r]")?.dataset.r;
    if (k === "ask") return drawReset(true);
    if (k === "no") return drawReset(false);
    if (k !== "yes") return;
    resetGame();
    drawReset(false);
  };
}

// The words, panels and results that differ between trading and guessing.
function drawMode() {
  const trade = opts.mode === "trade";
  $("#pgIntro").textContent = trade
    ? loc("Trade a hidden chart bar by bar. Go long or short, set a stop and a target, and compare your return with holding. The name and the dates show at the end.")
    : loc("Read the chart, then say whether the price is higher or lower a few bars later. The name, the dates and the real prices stay hidden until you answer.");
  $("#pgKeys").textContent = trade
    ? loc("Keys: ↑ long, ↓ short, X close, → next bar, Space play or pause, Enter for the next chart.")
    : loc("Keys: ↑ up, ↓ down, S skip, Enter for the next chart.");
  $("#pgGrid").classList.toggle("pg-trading", trade);
  drawStats();
  drawHistory();
  $("#pgLogPanel").hidden = !trade;
  $("#pgTicket").hidden = !trade;
  if (!trade) $("#pgTicket").innerHTML = "";
}

// Reset game: asks once, then clears the results and today's list and starts a new chart.
function drawReset(asking) {
  $("#pgReset").innerHTML = asking
    ? `<span class="muted">${esc(loc("Clear your results and today's list?"))}</span><button type="button" class="pg-rbtn pg-rbtn-yes" data-r="yes">${esc(loc("Reset"))}</button><button type="button" class="pg-rbtn" data-r="no">${esc(loc("Cancel"))}</button>`
    : `<button type="button" class="pg-rbtn" data-r="ask">${esc(loc("Reset game"))}</button>`;
  if (asking) $("#pgReset [data-r=no]").focus();
}
// Each mode resets its own results.
function resetGame() {
  if (opts.mode === "trade") {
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
  drawStats();
  drawHistory();
  // A chart already on its way is new anyway.
  if (LW && phase !== "loading") startRound();
}

document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || document.querySelector("dialog[open], .dd-menu")) return;
  if (opts.mode === "trade" && phase === "trade") {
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
  if (!k || (opts.mode === "trade" && k !== "next")) return;
  // Enter on a focused button or link does its own thing.
  if (k === "next" && document.activeElement?.closest?.("a, button:not([data-a])")) return;
  e.preventDefault();
  act(k);
});

await mountSite("practice");
page();
if (!LW) {
  phase = "error";
  showMsg(loc("The chart library didn't load. An ad blocker is the usual cause."));
  drawActions();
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
