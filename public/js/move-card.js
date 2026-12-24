// "Why did it move?": a card for one bar of the chart (right-click a bar, or click a big-move dot).
// It shows the bar's move and how unusual it was for the symbol (big-moves.js moveAt), next to what
// the symbol's home market did over the same bar: its main index in each of the six markets, Bitcoin
// for crypto, and the median of its largest same-industry peers. Then one plain sentence: a
// normal-sized move, with the market or sector, partly with either, mostly its own, or against the
// market. On a chart shown in another currency, the move in that currency split into the symbol's
// own move and the exchange rate's (the comparisons stay in its own currency). For a daily bar, the
// other markets' benchmarks on the same date, and whether it was a worldwide move. Below, headlines about it and its market from around then (lib/headlines.js keeps them).
// It says what happened at the same time, never what caused it.
import { api, esc, ticker } from "./api.js";
import { lang, loc } from "./i18n.js";
import { moveAt, LOOKBACK } from "./big-moves.js";
import { sectorName } from "./sector-names.js";
import { median } from "../lib/peers.js";
import { benchmarkOf, barCovering, verdictOf, currencySplit, otherMarkets, worldMove } from "./move-facts.js";
import { holidayOn } from "../lib/markets.js";
import { currencyOf } from "./currency.js";
import { fiatOf } from "./fx.js";
import { parseTf } from "../lib/series.js";
import { openShareCard } from "./share-card.js";

// ---------- the card ----------
const cache = new Map(); // "symbol|tf" -> { at, limit, bars: Promise }
// A symbol's bars, shared for five minutes with the other cards and the portfolio page's summary.
export function barsOf(symbol, tf, limit) {
  const key = `${symbol}|${tf}`, hit = cache.get(key);
  if (hit && Date.now() - hit.at < 5 * 60e3 && hit.limit >= limit) return hit.bars;
  const bars = api.candles(symbol, tf, limit, false).then((r) => r.candles || []);
  cache.set(key, { at: Date.now(), limit, bars });
  bars.catch(() => cache.delete(key));
  return bars;
}

const pct = (v) => (Math.abs(v) < 0.005 ? "0.00%" : `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}%`);
const cls = (v) => (v >= 0 ? "up" : "down");
const times = (m) => (m.x != null ? loc("{x}× its usual move", { x: m.x.toFixed(1) }) : "");

// The headlines part: up to four, about the symbol first, then its market; nothing while loading.
const shortDate = (ms) => new Date(ms).toLocaleString(lang, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
function newsHtml(news, old) {
  if (!news) return "";
  const head = `<div class="mc-news-h">${esc(loc("In the news then"))}</div>`;
  if (!news.length)
    return old ? `<div class="mc-news">${head}<p class="mc-none">${esc(loc("No headlines saved from that time. OpenWick keeps the headlines it fetches, so later bars will have them."))}</p></div>` : "";
  return `<div class="mc-news">${head}${news.map((n) =>
    `<${n.url ? `a href="${esc(n.url)}" target="_blank" rel="noopener"` : "div"} class="mc-hl">${esc(n.title)}<span>${esc([n.source, shortDate(n.time)].filter(Boolean).join(" · "))}</span></${n.url ? "a" : "div"}>`).join("")}</div>`;
}

// The other markets that day, two to a line: each benchmark's move, or, with no bar that day,
// closed on a Saturday or Sunday or a holiday in the exchange's calendar (markets.js holidayOn), and
// a dash on another weekday (a holiday OpenWick has no calendar for, a day not in yet, or a day
// missing from the data: the sources can't tell them apart).
function worldHtml(world) {
  if (!world?.length) return "";
  const head = `<div class="mc-news-h">${esc(loc("Other markets that day"))}</div>`;
  // A weekend bar (crypto trades every day): one line instead of a list of closed markets.
  if (world[0].weekend && world.every((w) => !w.m || w.b.name === "Bitcoin") && world.some((w) => !w.m))
    return `<div class="mc-world">${head}<p class="mc-none">${esc(loc("Stock markets were closed that day."))}${world.find((w) => w.m) ? ` ${esc(loc("Bitcoin moved {pct}.", { pct: pct(world.find((w) => w.m).m.pct) }))}` : ""}</p></div>`;
  return `<div class="mc-world">${head}<div class="mc-grid">${world.map(({ b, m, weekend, holiday }) =>
    `<span class="mc-w"><span>${esc(b.name)}</span>${m ? `<b class="${cls(m.pct)}">${pct(m.pct)}</b>` : weekend || holiday ? `<b class="mc-closed"${holiday ? ` title="${esc(holiday)}"` : ""}>${esc(loc("closed"))}</b>` : `<b class="mc-closed" title="${esc(loc("No bar for that day: a holiday, or not in the data"))}">—</b>`}</span>`).join("")}</div></div>`;
}

// The sector's move over a stock's bar starting at `time`: the median move of its largest
// same-industry peers (public/lib/peers.js) over the same bar, as { name, pct, x: null, n }, or null
// with fewer than three peers that have a bar then (the median says too little).
export async function sectorMoveAt(symbol, tf, time, limit) {
  const r = await api.get(`/api/peers?symbol=${encodeURIComponent(symbol)}`);
  if (!r?.peers?.length) return null;
  const tfSec = parseTf(tf).seconds;
  const moves = await Promise.all(r.peers.map((p) => barsOf(p.symbol, tf, limit).then((list) => {
    const j = barCovering(list, time, tfSec);
    return j > 0 ? moveAt(list, j) : null;
  }).catch(() => null)));
  const pcts = moves.filter(Boolean).map((m) => m.pct);
  return pcts.length >= 3 ? { name: r.sector, pct: median(pcts), x: null, n: pcts.length } : null;
}

let card = null;
export function closeMoveCard() {
  card?.remove();
  card = null;
  document.removeEventListener("mousedown", outside, true);
  document.removeEventListener("keydown", onKey, true);
}
function outside(e) {
  if (card && !card.contains(e.target)) closeMoveCard();
}
function onKey(e) {
  if (e.key === "Escape") {
    e.stopPropagation();
    closeMoveCard();
  }
}

// When the bar at `time` is shown, in the date or date and time the chart uses.
function barDate(tf, time, utc) {
  const intraday = parseTf(tf).seconds < 86400;
  return new Date(time * 1000).toLocaleString(lang, intraday
    ? { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", ...(utc ? { timeZone: "UTC" } : {}) }
    : { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

// Opens the card for the chart's bar starting at `time`, next to the screen point (x, y).
export function openMoveCard(pane, time, x, y) {
  const sym = pane.cfg.symbol;
  return openMoveCardFor({
    symbol: sym, tf: pane.cfg.tf, bars: pane.replay ? pane.bars.slice(0, pane.replay.index + 1) : pane.bars,
    label: pane.app.panels?.labelOf?.(sym), utc: pane.app.settings.utc, fx: pane.fx,
    // A share card of the chart with this bar's facts (share-card.js).
    share: () => openShareCard(pane, { time }),
    // The dots can be turned off from here, where people meet them (Settings → Events turns them back on).
    hideDots: pane.app.settings.bigMoves === false ? null : () => {
      const app = pane.app;
      app.settings.bigMoves = false;
      app.persist();
      app.panes.forEach((p) => p.applyTheme());
      app.toast?.(esc(loc("Big-move dots are off. Settings → Events turns them back on.")));
    },
  }, time, x, y);
}

// The card for a symbol's daily bar from anywhere (a watchlist row, a movers list, an alert, a journal
// day): the bar covering `time` (seconds; the latest bar when it's left out). Its daily bars load first.
export async function openDailyMoveCard({ symbol, label }, time, x, y) {
  closeMoveCard();
  const opened = (card = document.createElement("div")); // a placeholder, so a second open wins
  const bars = await barsOf(symbol, "1D", 400).catch(() => []);
  if (card !== opened) return;
  card = null;
  const j = time == null ? bars.length - 1 : barCovering(bars, time, 86400);
  if (j < 1) return;
  return openMoveCardFor({ symbol, tf: "1D", bars, label }, bars[j].time, x, y);
}

// src: { symbol, tf, bars (oldest first, in the symbol's own currency), label?, utc?, fx? (the
// chart's exchange rates when it's shown in another currency) }.
export async function openMoveCardFor(src, time, x, y) {
  closeMoveCard();
  const { bars, tf } = src;
  const i = bars.findIndex((b) => b.time === time);
  const stock = moveAt(bars, i);
  if (!stock) return;
  const sym = src.symbol;
  const name = src.label || ticker(sym).replace(/\.(NS|BO)$/, "");
  const bench = benchmarkOf(sym);
  const el = (card = document.createElement("div"));
  el.className = "move-card";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", loc("Why did it move?"));
  // A bar older than the news feeds reach (about two months) has only the headlines kept since.
  const old = time * 1000 < Date.now() - 60 * 86400e3;
  // The chart in another currency: the move as shown, and how much of it was the exchange rate.
  const fx = currencySplit(bars, i, src.fx);
  const native = fiatOf(currencyOf(sym)), shownCur = src.fx?.code;
  const fxRow = fx ? `<div class="mc-row"><span class="mc-name">${esc(loc("{symbol} in {cur}", { symbol: name, cur: shownCur }))}</span><b class="${cls(fx.total)}">${pct(fx.total)}</b><span class="mc-x">${esc(loc("{own} in {native}, and {native} {rate} against {cur}", { own: pct(fx.own), rate: pct(fx.rate), native, cur: shownCur }))}</span></div>` : "";
  const fxSay = fx && Math.abs(fx.rate) >= 0.25 && Math.abs(fx.rate) > Math.abs(fx.own)
    ? `<p class="mc-say">${esc(loc("Most of the move in {cur} came from the exchange rate: {native} moved {rate} against {cur}.", { cur: shownCur, native, rate: pct(fx.rate) }))}</p>` : "";
  const vol = stock.vol != null && stock.vol >= 1.5 ? loc("volume {v}× average", { v: stock.vol.toFixed(1) }) : "";
  const row = (label, m, extra = "") =>
    `<div class="mc-row"><span class="mc-name">${esc(label)}</span><b class="${cls(m.pct)}">${pct(m.pct)}</b><span class="mc-x">${esc([times(m), extra].filter(Boolean).join(" · "))}</span></div>`;
  // st: market and sector moves (sector: the median move of its largest peers over the same bar,
  // public/lib/peers.js), a loading state, the other markets that day and the headlines once they're in.
  const st = { market: null, sector: null, state: bench?.self ? "self" : bench ? "loading" : null, world: null, news: null };
  const draw = () => {
    const { market, sector, state } = st;
    const v = verdictOf(stock, market, sector);
    const vars = { symbol: name, index: bench?.name, pct: market ? pct(market.pct) : "", sector: sector ? sectorName(sector.name) : "", spct: sector ? pct(sector.pct) : "" };
    const sentence = state === "self" && v !== "normal" ? loc("{symbol} is the benchmark its market is compared with.", vars)
      : state === "loading" ? loc("Loading {index}…", vars)
      : v === "normal" ? (market ? loc("A normal-sized move for {symbol}. {index} moved {pct} at the same time.", vars) : loc("A normal-sized move for {symbol}.", vars))
      : state === "missing" ? loc("No {index} bar for this time, so the market can't be compared.", vars)
      : v === "market" ? loc("It moved with its market: {index} moved {pct} at the same time.", vars)
      : v === "sector" ? loc("It moved with its sector: {sector} stocks moved {spct} (median) while {index} moved {pct}.", vars)
      : v === "partly" ? loc("Partly with its market and sector: {index} moved {pct} and {sector} stocks {spct} (median).", vars)
      : v === "partly-market" ? (sector ? loc("Partly with its market: {index} moved {pct}, and {sector} stocks {spct} (median).", vars) : loc("Partly with its market: {index} moved {pct} at the same time.", vars))
      : v === "partly-sector" ? loc("Partly with its sector: {sector} stocks moved {spct} (median) while {index} moved {pct}.", vars)
      : v === "own" ? (sector ? loc("Mostly its own move: {index} moved only {pct} and {sector} stocks {spct} (median) at the same time.", vars) : loc("Mostly its own move: {index} moved only {pct} at the same time.", vars))
      : v === "against" ? loc("Against its market: {index} moved {pct} at the same time.", vars)
      : "";
    el.innerHTML = `<div class="mc-head"><span>${esc(loc("Why did it move?"))}</span><button class="mc-x-btn" aria-label="${esc(loc("Close"))}" title="${esc(loc("Close"))}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>` +
      `<div class="mc-when">${esc(name)} · ${esc(tf)} · ${esc(barDate(tf, time, src.utc))}</div>` +
      row(fx ? loc("{symbol} in {cur}", { symbol: name, cur: native }) : name, stock, vol) + fxRow + (market ? row(bench.name, market) : "") +
      (sector ? row(sectorName(sector.name), sector, loc("median of the {n} largest companies", { n: sector.n })) : "") +
      (sentence ? `<p class="mc-say">${esc(sentence)}</p>` : "") + worldSay() + fxSay +
      worldHtml(st.world) +
      newsHtml(st.news, old) +
      `<div class="mc-foot"><p class="mc-note">${esc(loc("What moved at the same time, not what caused it."))}</p>` +
      (src.share ? `<button class="mc-hide mc-share">${esc(loc("Share card"))}</button>` : "") +
      (src.hideDots ? `<button class="mc-hide">${esc(loc("Hide these dots"))}</button>` : "") + "</div>";
    el.querySelector(".mc-x-btn").onclick = closeMoveCard;
    const share = el.querySelector(".mc-share");
    if (share) share.onclick = () => {
      closeMoveCard();
      src.share();
    };
    const hide = el.querySelector(".mc-hide:not(.mc-share)");
    if (hide) hide.onclick = () => {
      closeMoveCard();
      src.hideDots();
    };
  };
  const worldSay = () => {
    if (!st.world || !worldMove(stock, st.world.map((w) => w.m))) return "";
    return `<p class="mc-say">${esc(stock.pct < 0 ? loc("Part of a worldwide fall: most other markets fell sharply that day.") : loc("Part of a worldwide rise: most other markets rose sharply that day."))}</p>`;
  };
  draw();
  document.body.appendChild(el);
  const place = () => {
    const w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = `${Math.max(6, x + 14 + w + 6 > innerWidth ? x - w - 14 : x + 14)}px`;
    el.style.top = `${Math.max(6, Math.min(y - 20, innerHeight - h - 6))}px`;
  };
  place();
  setTimeout(() => {
    document.addEventListener("mousedown", outside, true);
    document.addEventListener("keydown", onKey, true);
  });
  if (!bench) return;
  const tfSec = parseTf(tf).seconds;
  // Headlines from half a bar before it (at least 3 hours) to its end (at least 3 hours after it starts).
  const pad = Math.max(tfSec / 2, 3 * 3600);
  api.get(`/api/headlines?symbol=${encodeURIComponent(sym)}&from=${(time - pad) * 1000}&to=${(time + Math.max(tfSec, 3 * 3600)) * 1000}`)
    .catch(() => ({ own: [], market: [] }))
    .then((r) => {
      if (card !== el) return;
      st.news = [...(r.own || []), ...(r.market || [])].slice(0, 4);
      draw();
      place();
    });
  // Enough bars of each to reach back from now to this bar, with the LOOKBACK before it.
  const limit = Math.max(120, bars.length - i + LOOKBACK + 10);
  const moveOf = (list) => {
    const j = barCovering(list, time, tfSec);
    return j > 0 ? moveAt(list, j) : null;
  };
  // The other markets that day: daily bars only, since weekly bars start on different days at
  // different sources and most markets are closed during another's intraday bars. A market whose
  // bars couldn't be loaded is left out.
  const weekend = [0, 6].includes(new Date(time * 1000).getUTCDay());
  if (tfSec === 86400)
    Promise.all(otherMarkets(bench).map((b) => barsOf(b.symbol, tf, Math.max(300, limit)).then((list) => ({ b, m: moveOf(list), weekend, holiday: holidayOn(b.exchange, new Date(time * 1000).toISOString().slice(0, 10)) }), () => null)))
      .then((list) => {
        if (card !== el) return;
        st.world = list.filter(Boolean);
        draw();
        place();
      });
  if (bench.self) return;
  const marketP = barsOf(bench.symbol, tf, Math.max(300, limit)).then(moveOf).catch(() => null);
  const sectorP = sectorMoveAt(sym, tf, time, limit).catch(() => null);
  st.market = await marketP;
  if (card !== el) return; // closed, or another bar's card opened meanwhile
  st.state = st.market ? null : "missing";
  draw();
  place();
  if (!st.market) return;
  st.sector = await sectorP;
  if (card !== el || !st.sector) return;
  draw();
  place();
}
