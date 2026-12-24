// Share card: a picture of the chart made to be posted. The chart as it is on screen (the
// library's own screenshot, with indicators, drawings and markers), under a header with the
// symbol, its name and market, the last price in the currency the chart shows, the change over
// the bars in view and over the last day, the interval and the dates in view. Optionally one line
// of facts about one bar's move (the last bar in view, or the bar a "Why did it move?" card is
// open on): its move, how many times its usual move that was, heavy volume, and what the market's
// benchmark did over the same bar. Facts only, never a reason. A small OpenWick mark in a corner,
// which the dialog turns off. Wide (1600 × 900) or square (1200 × 1200); copied to the clipboard
// where the browser allows it, or downloaded as a PNG. Colours follow the theme in use.
import { api, download, esc, exchange, fmtPrice, ticker } from "./api.js";
import { lang, loc } from "./i18n.js";
import { parseTf } from "../lib/series.js";
import { dayShift } from "../lib/markets.js";
import { convertBars } from "./fx.js";
import { benchmarkOf } from "./move-facts.js";
import { LOOKBACK } from "./big-moves.js";
import { SIZES, LINE, cardLayout, wrapParts, viewSpan, rangeChange, dayChange, dayChangeFromDaily, barFacts, pctText, atOrBefore } from "./share-card-data.js";

// The dialog's choices, kept in this browser: size, the facts line, the mark.
const KEY = "ow.shareCard";
const DEFAULTS = { size: "wide", facts: true, mark: true };
function loadOpts() {
  try {
    const o = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
    return SIZES[o.size] ? o : { ...o, size: "wide" };
  } catch {
    return { ...DEFAULTS };
  }
}
const saveOpts = (o) => localStorage.setItem(KEY, JSON.stringify({ size: o.size, facts: !!o.facts, mark: !!o.mark }));

const TF_NAMES = { s: ["{n} second", "{n} seconds"], m: ["{n} minute", "{n} minutes"], h: ["{n} hour", "{n} hours"], D: ["{n} day", "{n} days"], W: ["{n} week", "{n} weeks"], M: ["{n} month", "{n} months"] };
const tfName = (t) => {
  const m = /^(\d+)([smhDWM])$/.exec(t);
  return m ? loc(TF_NAMES[m[2]][m[1] === "1" ? 0 : 1], { n: m[1] }) : t;
};
// The chart types whose bars are built from the prices rather than being them: named on the card.
const BUILT = { heikin: "Heikin Ashi", renko: "Renko", linebreak: "Line break", range: "Range bars", kagi: "Kagi", pnf: "Point & figure" };

// A bar's date as the chart shows it: with the time on intraday charts, in the chart's time zone
// (the computer's, or UTC when Settings says so).
function dateText(time, intraday, utc) {
  return new Date(time * 1000).toLocaleString(lang, intraday
    ? { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", ...(utc ? { timeZone: "UTC" } : {}) }
    : { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

const withTimeout = (p, ms, fallback) => Promise.race([p, new Promise((r) => setTimeout(() => r(fallback), ms))]).catch(() => fallback);

// Everything the card says, from the pane as it is now. `time`: the bar for the facts line (null
// for the last bar in view).
export async function cardInfo(pane, time = null) {
  const sym = pane.cfg.symbol, tf = pane.cfg.tf, tfSec = parseTf(tf).seconds, intraday = tfSec < 86400;
  const utc = !!pane.app.settings.utc;
  // The real bars as far as the chart shows them, in the currency it shows (cut at the replay bar).
  const bars = pane.tradeBars().filter((b) => Number.isFinite(b.close));
  const shown = pane.shown;
  const span = viewSpan(shown.length, pane.chart.timeScale().getVisibleLogicalRange());
  const fromT = span ? shown[span.from].time : bars[0]?.time, toT = span ? shown[span.to].time : bars.at(-1)?.time;
  const last = bars.at(-1);
  const range = rangeChange(bars, fromT, toT);
  const special = /^(SPREAD|CSV):/.test(sym);
  // The last day's change: from the chart's own bars, or from daily bars on weekly and monthly charts.
  const dayOf = (t) => Math.floor((t + dayShift(sym, intraday)) / 86400);
  let day = null;
  if (tfSec <= 86400) day = dayChange(bars, tfSec === 86400, dayOf);
  else if (!pane.replay && last) {
    let daily = await withTimeout(api.candles(sym, "1D", 10, false).then((r) => r.candles || []), 8000, []);
    if (pane.fx && daily.length) daily = convertBars(daily, pane.fx.from, pane.fx.to);
    day = dayChangeFromDaily(last.close, daily);
  }
  const dayLabel = !day ? "" : day.day === dayOf(Date.now() / 1000) ? loc("Today")
    : new Date(day.day * 86400e3).toLocaleDateString(lang, { day: "numeric", month: "short", timeZone: "UTC" });
  // The company's or coin's name, from the same quotes the watchlist shows.
  const label = pane.app.panels?.labelOf?.(sym) || ticker(sym).replace(/\.(NS|BO)$/, "");
  const quote = special ? null : await withTimeout(api.quotes([sym]).then((q) => q?.[sym]), 4000, null);
  const name = quote?.title && quote.title !== label ? quote.title : "";
  const market = special ? "" : pane.app.panels?.marketOf?.(sym) || pane.provider || exchange(sym);
  const currency = special ? "" : pane.shownCurrency?.() || "";
  // The facts line's bar and its benchmark's move over the same bar.
  let facts = null;
  const i = time != null ? atOrBefore(bars, time) : atOrBefore(bars, toT);
  if (i > 0) {
    const bench = special ? null : benchmarkOf(sym);
    let benchBars = null;
    if (bench && !bench.self) {
      const limit = Math.min(3000, Math.max(120, bars.length - i + LOOKBACK + 10));
      benchBars = await withTimeout(api.candles(bench.symbol, tf, limit, false).then((r) => r.candles || []), 8000, null);
    }
    facts = barFacts(bars, i, benchBars, tfSec);
    if (facts) facts.bench = facts.market != null ? bench.name : null;
  }
  return {
    symbol: sym, label, name, market, currency, fx: pane.fx?.code || null, replay: !!pane.replay,
    interval: tfName(tf), intraday, utc, type: BUILT[pane.cfg.type] ? loc(BUILT[pane.cfg.type]) : "",
    from: range?.first ?? fromT, to: range?.last ?? toT,
    price: last?.close ?? null, range, day, dayLabel, facts,
  };
}

// The facts line, in parts: "23 Dec 2026 · Up 6.20% · 3.1× its usual move · volume 2.4× average ·
// S&P 500 +0.40% at the same time".
export function factsParts(info) {
  const f = info.facts;
  if (!f) return [];
  const p = pctText(Math.abs(f.pct)).replace(/^[+−]/, "");
  const move = Math.abs(f.pct) < 0.005 ? loc("Unchanged")
    : info.fx ? loc(f.pct > 0 ? "Up {pct} in {cur}" : "Down {pct} in {cur}", { pct: p, cur: info.fx })
      : loc(f.pct > 0 ? "Up {pct}" : "Down {pct}", { pct: p });
  return [
    dateText(f.time, info.intraday, info.utc), move,
    f.x != null ? loc("{x}× its usual move", { x: f.x.toFixed(1) }) : "",
    f.vol != null ? loc("volume {v}× average", { v: f.vol.toFixed(1) }) : "",
    f.bench ? loc("{index} {pct} at the same time", { index: f.bench, pct: pctText(f.market) }) : "",
  ].filter(Boolean);
}

// ---------- the chart picture ----------
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

// One capture at a time: each puts the chart back as it found it.
let queue = Promise.resolve();
export function captureChart(pane, w, h) {
  const run = queue.then(() => captureNow(pane, w, h));
  queue = run.catch(() => {});
  return run;
}
// The chart drawn at w × h CSS pixels with the same bars in view, then put back as it was. The
// chart's box is positioned on its own (absolute, in a pane that clips), so the page doesn't move.
async function captureNow(pane, w, h) {
  const chart = pane.chart, el = pane.chartEl, ts = chart.timeScale();
  const range = ts.getVisibleLogicalRange();
  const style = el.getAttribute("style");
  // A manual resize also writes a pixel size on the chart's own element (100% by default), which
  // autoSize never changes again: it's put back too, or a bigger window later would clip the chart.
  const inner = chart.chartElement(), iw = inner.style.width, ih = inner.style.height;
  try {
    chart.applyOptions({ autoSize: false });
    chart.resize(Math.round(w), Math.round(h), true);
    if (range) ts.setVisibleLogicalRange(range);
    await frame();
    await frame();
    return chart.takeScreenshot(true);
  } finally {
    if (style == null) el.removeAttribute("style");
    else el.setAttribute("style", style);
    // Back to the box's own size first: turning autoSize on again doesn't resize by itself when
    // the box kept its size, which left the chart at the card's height (empty below it).
    const w0 = el.clientWidth, h0 = el.clientHeight;
    if (w0 > 0 && h0 > 0) chart.resize(w0, h0, true);
    inner.style.width = iw;
    inner.style.height = ih;
    chart.applyOptions({ autoSize: true });
    await frame();
    if (range) ts.setVisibleLogicalRange(range);
  }
}

// ---------- drawing the card ----------
// The theme's colours as plain rgb() strings (some are color-mix() in the style sheet).
function themeColors() {
  const probe = document.createElement("span");
  probe.style.display = "none";
  document.body.appendChild(probe);
  const get = (v, fb) => {
    probe.style.color = fb;
    probe.style.color = `var(${v}, ${fb})`;
    return getComputedStyle(probe).color;
  };
  const c = {
    bg: get("--bg", "#ffffff"), text: get("--text", "#111111"), muted: get("--muted", "#777777"),
    chartBg: get("--chart-bg", "#f4f4f4"), border: get("--card-border", "#cccccc"),
    up: get("--up", "#0f9d6f"), down: get("--down", "#e5414f"),
  };
  probe.remove();
  return c;
}

let logo = null;
function loadLogo() {
  logo ||= new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "/img/logo.svg";
  });
  return logo;
}

// Cut text to fit `max` pixels, with an ellipsis.
function fit(ctx, text, max) {
  if (!text || ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// What goes where: the text measured, the second line wrapped onto a third and the facts onto a
// second line when they need to, and the layout (cardLayout) that leaves the chart's box.
function planCard(info, opts) {
  const { w, h } = SIZES[opts.size] || SIZES.wide;
  const font = getComputedStyle(document.body).fontFamily || "sans-serif";
  const F = (size, weight = 400) => `${weight} ${size}px ${font}`;
  const ctx = document.createElement("canvas").getContext("2d");
  const width = (f) => (t) => ((ctx.font = f), ctx.measureText(t).width);
  const pad = cardLayout(w, h).pad, inner = w - 2 * pad;
  const priceText = fmtPrice(info.price);
  const curW = info.currency ? width(F(24, 500))(info.currency) + 10 : 0;
  const priceW = width(F(46, 700))(priceText) + curW;
  const stats = [[info.dayLabel, info.day], [loc("This period"), info.range]].filter(([, ch]) => ch);
  const statsW = stats.reduce((sum, [label, ch]) => sum + width(F(22))(label) + 8 + width(F(24, 600))(pctText(ch.pct)) + 28, 0);
  const range = info.from != null && info.to != null
    ? `${dateText(info.from, info.intraday, info.utc)} – ${dateText(info.to, info.intraday, info.utc)}` : "";
  const head = wrapParts([info.market, info.interval, info.type, range, info.replay ? loc("Replay") : ""], [inner - statsW - 32, inner], width(F(22)));
  const markW = opts.mark ? width(F(22, 600))("OpenWick") + 10 + 30 + 32 : 0;
  const facts = opts.facts ? wrapParts(factsParts(info), [inner - markW, inner], width(F(22))) : [];
  const L = cardLayout(w, h, { headLines: Math.max(1, head.length), footLines: facts.length || (opts.mark ? 1 : 0) });
  return { w, h, F, inner, priceText, curW, priceW, stats, statsW, head, markW, facts, L };
}

// The card as a canvas: info from cardInfo, shot from captureChart (at the plan's chart box).
export async function drawCard(info, shot, opts, plan = planCard(info, opts)) {
  const { w, h, F, inner, priceText, curW, priceW, stats, statsW, head, markW, facts, L } = plan;
  const mark = opts.mark ? await loadLogo() : null;
  const c = themeColors();
  const color = (v) => (v == null ? c.muted : v >= 0 ? c.up : c.down);
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = "alphabetic";
  const { x: hx, y: hy, w: hw } = L.head;
  const right = hx + hw, base1 = hy + 46, base2 = hy + 46 + LINE + 6;

  // Right: the price in the currency the chart shows, then the last day's change and the change
  // over the bars in view.
  ctx.textAlign = "right";
  let rx = right;
  if (info.currency) {
    ctx.font = F(24, 500);
    ctx.fillStyle = c.muted;
    ctx.fillText(info.currency, rx, base1);
    rx -= curW;
  }
  ctx.font = F(46, 700);
  ctx.fillStyle = c.text;
  ctx.fillText(priceText, rx, base1);
  let sx = right;
  for (const [label, ch] of [...stats].reverse()) {
    ctx.font = F(24, 600);
    ctx.fillStyle = color(ch.pct);
    const v = pctText(ch.pct);
    ctx.fillText(v, sx, base2);
    sx -= ctx.measureText(v).width + 8;
    ctx.font = F(22);
    ctx.fillStyle = c.muted;
    ctx.fillText(label, sx, base2);
    sx -= ctx.measureText(label).width + 28;
  }

  // Left: symbol and name, then market, interval and the dates in view.
  ctx.textAlign = "left";
  const room1 = inner - priceW - 40;
  ctx.font = F(46, 700);
  ctx.fillStyle = c.text;
  const sym = fit(ctx, info.label, room1);
  ctx.fillText(sym, hx, base1);
  const symW = ctx.measureText(sym).width;
  if (info.name && room1 - symW > 80) {
    ctx.font = F(26);
    ctx.fillStyle = c.muted;
    ctx.fillText(fit(ctx, info.name, room1 - symW - 18), hx + symW + 18, base1);
  }
  ctx.font = F(22);
  ctx.fillStyle = c.muted;
  head.forEach((t, k) => ctx.fillText(fit(ctx, t, k ? inner : inner - statsW - 32), hx, base2 + k * LINE));

  // The chart in a framed box, like on screen.
  const b = L.chart;
  ctx.save();
  roundRect(ctx, b.x, b.y, b.w, b.h, 14);
  ctx.fillStyle = c.chartBg;
  ctx.fill();
  ctx.clip();
  if (shot) ctx.drawImage(shot, b.x, b.y, b.w, b.h);
  ctx.restore();
  roundRect(ctx, b.x + 1, b.y + 1, b.w - 2, b.h - 2, 13);
  ctx.lineWidth = 2;
  ctx.strokeStyle = c.border;
  ctx.stroke();

  // Footer: the facts on the left, the mark on the right of its first line.
  if (L.foot) {
    const fy = L.foot.y + 42;
    if (opts.mark) {
      ctx.textAlign = "right";
      ctx.font = F(22, 600);
      ctx.fillStyle = c.muted;
      ctx.fillText("OpenWick", right, fy);
      const lx = right - ctx.measureText("OpenWick").width - 10 - 30;
      if (mark) ctx.drawImage(mark, lx, fy - 23, 30, 30);
    }
    ctx.textAlign = "left";
    ctx.font = F(22);
    ctx.fillStyle = c.text;
    facts.forEach((t, k) => ctx.fillText(fit(ctx, t, k ? inner : inner - markW), L.foot.x, fy + k * LINE));
  }
  return cv;
}

// The chart's box in CSS pixels for the capture: drawn a little larger than one card pixel per CSS
// pixel on sharp screens, so the chart's text stays readable on the card.
function shotSize(box) {
  const s = (window.devicePixelRatio || 1) >= 1.25 ? 1.25 : 1;
  return [box.w / s, box.h / s];
}

// A whole card in one go (the dialog uses the parts so it can reuse the chart picture).
export async function makeShareCard(pane, opts = loadOpts(), time = null) {
  const info = await cardInfo(pane, time);
  const plan = planCard(info, opts);
  const shot = await captureChart(pane, ...shotSize(plan.L.chart));
  return drawCard(info, shot, opts, plan);
}

const toBlob = (cv) => new Promise((r) => cv.toBlob(r, "image/png"));
const canCopy = () => !!(navigator.clipboard?.write && typeof ClipboardItem !== "undefined");

// ---------- the dialog ----------
let current = null;
export function closeShareCard() {
  current?.close();
}

// The preview dialog for a chart. `time`: a bar for the facts line (from a "Why did it move?"
// card); otherwise the last bar in view.
export async function openShareCard(pane, { time = null } = {}) {
  if (!pane?.chartDataReady) return;
  closeShareCard();
  const opts = loadOpts();
  const before = document.activeElement;
  const wrap = document.createElement("div");
  wrap.className = "ow-dlg-wrap sc-wrap";
  wrap.innerHTML = `<div class="sc-dlg" role="dialog" aria-modal="true" aria-label="${esc(loc("Share card"))}">
    <div class="sc-head"><span>${esc(loc("Share card"))}</span><button type="button" class="sc-x" data-a="close" aria-label="${esc(loc("Close"))}" title="${esc(loc("Close"))}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="sc-prev"><img alt="" hidden><span class="sc-wait">${esc(loc("Making the card…"))}</span></div>
    <div class="sc-opts">
      <div class="sc-seg" role="group">
        <button type="button" data-size="wide">${esc(loc("Wide"))} <small>1600 × 900</small></button><button type="button" data-size="square">${esc(loc("Square"))} <small>1200 × 1200</small></button>
      </div>
      <label class="sc-check" hidden><input type="checkbox" data-o="facts"><span></span></label>
      <label class="sc-check"><input type="checkbox" data-o="mark"><span>${esc(loc("OpenWick mark in the corner"))}</span></label>
    </div>
    <div class="sc-btns">${canCopy() ? `<button type="button" class="sc-btn" data-a="copy">${esc(loc("Copy"))}</button>` : ""}<button type="button" class="sc-btn main" data-a="download">${esc(loc("Download"))}</button></div>
  </div>`;
  document.body.appendChild(wrap);
  const $ = (s) => wrap.querySelector(s);
  const img = $(".sc-prev img"), wait = $(".sc-wait");
  const state = { info: null, shots: {}, blob: null, url: null, closed: false, token: 0 };

  const sync = () => {
    for (const b of wrap.querySelectorAll("[data-size]")) b.classList.toggle("on", b.dataset.size === opts.size);
    $('[data-o="facts"]').checked = !!opts.facts;
    $('[data-o="mark"]').checked = !!opts.mark;
    $(".sc-prev").classList.toggle("square", opts.size === "square");
  };
  const render = async () => {
    const token = ++state.token;
    const live = () => !state.closed && token === state.token;
    try {
      state.info ||= await cardInfo(pane, time);
      if (!live()) return;
      const info = state.info, f = info.facts;
      const fl = $('[data-o="facts"]').closest("label");
      fl.hidden = !f;
      if (f) fl.querySelector("span").textContent = loc("Facts line for the bar of {date}", { date: dateText(f.time, info.intraday, info.utc) });
      const plan = planCard(info, opts), [sw, sh] = shotSize(plan.L.chart), key = `${sw}x${sh}`;
      state.shots[key] ||= await captureChart(pane, sw, sh);
      if (!live()) return;
      const blob = await toBlob(await drawCard(info, state.shots[key], opts, plan));
      if (!live() || !blob) return;
      if (state.url) URL.revokeObjectURL(state.url);
      state.url = URL.createObjectURL(blob);
      state.blob = blob;
      img.src = state.url;
      img.hidden = false;
      wait.hidden = true;
    } catch (e) {
      if (state.closed) return;
      wait.hidden = false;
      wait.textContent = loc("Couldn't make the card: {error}", { error: e.message });
    }
  };
  const fileName = () => `${ticker(pane.cfg.symbol).replace(/[^A-Za-z0-9._-]+/g, "-")}-${pane.cfg.tf}-${opts.size}.png`;
  const act = async (a) => {
    if (a === "close") return close();
    if (!state.blob) return;
    if (a === "download") {
      download(fileName(), state.blob);
      return close();
    }
    if (a === "copy") {
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": state.blob })]);
        pane.app.toast(esc(loc("Card copied. Paste it into a post or a message.")));
        close();
      } catch {
        pane.app.toast(esc(loc("The clipboard isn't available here.")), "err");
      }
    }
  };
  wrap.addEventListener("click", (e) => {
    const s = e.target.closest("[data-size]");
    if (s && s.dataset.size !== opts.size) {
      opts.size = s.dataset.size;
      saveOpts(opts);
      sync();
      return render();
    }
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a) act(a);
  });
  wrap.addEventListener("change", (e) => {
    const o = e.target.dataset?.o;
    if (!o) return;
    opts[o] = e.target.checked;
    saveOpts(opts);
    render();
  });
  wrap.addEventListener("mousedown", (e) => e.target === wrap && close());
  // Escape closes, Tab stays inside, and no key reaches the chart's shortcuts.
  const onKey = (e) => {
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") {
      const els = [...wrap.querySelectorAll("button, input")].filter((x) => !x.closest("[hidden]"));
      const k = els.indexOf(document.activeElement);
      e.preventDefault();
      els[(k + (e.shiftKey ? -1 : 1) + els.length) % els.length]?.focus();
    }
  };
  document.addEventListener("keydown", onKey, true);
  function close() {
    if (state.closed) return;
    state.closed = true;
    current = null;
    document.removeEventListener("keydown", onKey, true);
    if (state.url) setTimeout(() => URL.revokeObjectURL(state.url), 1000);
    wrap.remove();
    if (before?.focus && document.contains(before)) before.focus({ preventScroll: true });
  }
  current = { close };
  sync();
  requestAnimationFrame(() => $('[data-a="download"]')?.focus());
  await render();
}
