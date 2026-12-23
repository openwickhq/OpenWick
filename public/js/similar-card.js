// "Find similar past moments": a card for one bar of the chart (right-click a bar). It takes the last
// 20 bars up to that bar (10 to 60), finds the 10 stretches of the symbol's own loaded history whose
// closes took the most similar path (public/lib/similar.js), draws them faintly behind the
// reference, and says what followed each over the next 10 bars (1 to 60): best, median, worst and how
// many went up. Clicking a match scrolls the chart to it (app.showDate) and marks it with a band.
// Past patterns, not predictions: the card says so.
import { esc, ticker } from "./api.js";
import { lang, loc } from "./i18n.js";
import { parseTf } from "../lib/series.js";
import { findSimilar, LENGTH, AHEAD, MIN_BARS } from "../lib/similar.js";

const KEY = "ow.similar";
function saved() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "{}");
    return { length: v.length ?? LENGTH.def, ahead: v.ahead ?? AHEAD.def };
  } catch {
    return { length: LENGTH.def, ahead: AHEAD.def };
  }
}

const pct = (v) => (Math.abs(v) < 0.005 ? "0.00%" : `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}%`);
const cls = (v) => (v >= 0.005 ? "up" : v <= -0.005 ? "down" : ""); // as pct() rounds it

let card = null, band = null;
export function closeSimilarCard() {
  card?.remove();
  card = null;
  band?.remove();
  band = null;
  document.removeEventListener("mousedown", outside, true);
  document.removeEventListener("keydown", onKey, true);
}
function outside(e) {
  if (card && !card.contains(e.target)) closeSimilarCard();
}
function onKey(e) {
  if (e.key === "Escape") {
    e.stopPropagation();
    closeSimilarCard();
  }
}

// A bar's date as the chart's time axis shows it (the chart's own time shift), with the time on
// intraday charts.
function barDate(pane, time) {
  const intraday = parseTf(pane.cfg.tf).seconds < 86400;
  return new Date(pane.toChart(time) * 1000).toLocaleString(lang, intraday
    ? { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }
    : { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

// The small chart: the reference path (accent), each match's path and what followed it (faint), on
// one percent scale from each window's first close. The chosen match is drawn in full.
function plotSvg(r, pick) {
  const W = 300, H = 116, P = 4, L = r.length, A = r.ahead, N = L + A - 1;
  const all = [...r.ref.path, ...r.matches.flatMap((m) => [...m.path, ...m.after]), 0];
  let lo = Math.min(...all), hi = Math.max(...all);
  if (hi - lo < 1e-9) { hi += 1; lo -= 1; }
  const x = (k) => P + (k / N) * (W - 2 * P);
  const y = (v) => P + ((hi - v) / (hi - lo)) * (H - 2 * P);
  const line = (vals, k0) => vals.map((v, k) => `${k ? "L" : "M"}${x(k0 + k).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const matchSvg = (m, i) =>
    `<path class="sim-m${i === pick ? " on" : ""}" d="${line(m.path, 0)}"/>` +
    `<path class="sim-a ${cls(m.change)}${i === pick ? " on" : ""}" d="${line([m.path.at(-1), ...m.after], L - 1)}"/>`;
  const order = r.matches.map((m, i) => i).filter((i) => i !== pick);
  if (pick != null) order.push(pick);
  return `<svg class="sim-plot" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">` +
    `<path class="sim-zero" d="M${P} ${y(0).toFixed(1)}H${W - P}"/>` +
    `<path class="sim-now" d="M${x(L - 1).toFixed(1)} ${P}V${H - P}"/>` +
    order.map((i) => matchSvg(r.matches[i], i)).join("") +
    `<path class="sim-ref" d="${line(r.ref.path, 0)}"/></svg>`;
}

// The band on the chart over the chosen match's window, kept in place as the chart scrolls.
function markBand(pane, from, to) {
  band?.remove();
  const el = (band = document.createElement("div"));
  el.className = "sim-band";
  pane.el.appendChild(el);
  const ts = pane.chart.timeScale();
  const place = () => {
    if (band !== el) return ts.unsubscribeVisibleLogicalRangeChange(place);
    const a = ts.logicalToCoordinate(pane.logicalOf(from)), b = ts.logicalToCoordinate(pane.logicalOf(to));
    if (a == null || b == null) return void (el.style.display = "none");
    const half = (ts.options().barSpacing || 6) / 2;
    el.style.display = "";
    el.style.left = `${a - half}px`;
    el.style.width = `${Math.max(2, b - a + 2 * half)}px`;
    el.style.height = `${pane.chart.panes()[0].getHeight()}px`;
  };
  ts.subscribeVisibleLogicalRangeChange(place);
  place();
}

// Opens the card for the chart's bar starting at `time`, next to the screen point (x, y).
export async function openSimilarCard(pane, time, x, y) {
  closeSimilarCard();
  const el = (card = document.createElement("div"));
  el.className = "sim-card";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", loc("Similar past moments"));
  const sym = pane.cfg.symbol, tf = pane.cfg.tf;
  const name = pane.app.panels?.labelOf?.(sym) || ticker(sym).replace(/\.(NS|BO)$/, "");
  const opts = saved();
  let r = null, bars = [], pick = null, loading = !!pane.moreLoading;

  const head = () => `<div class="mc-head"><span>${esc(loc("Similar past moments"))}</span><button class="mc-x-btn" aria-label="${esc(loc("Close"))}" title="${esc(loc("Close"))}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
  const field = (k, label, lim) =>
    `<label class="sim-f"><span>${esc(label)}</span><input type="number" data-k="${k}" min="${lim.min}" max="${lim.max}" step="1" value="${opts[k]}"></label>`;
  const body = () => {
    if (loading) return `<p class="mc-none">${esc(loc("Loading the rest of the history…"))}</p>`;
    if (r.error === "short") return `<p class="mc-say">${esc(loc("This needs at least {need} bars of history, and this chart has {have}. A shorter interval has more bars.", { need: MIN_BARS, have: r.have }))}</p>`;
    if (r.error === "start") return `<p class="mc-say">${esc(loc("There aren't {n} bars up to this one. Pick a later bar or fewer bars to match.", { n: opts.length }))}</p>`;
    if (r.error === "flat") return `<p class="mc-say">${esc(loc("The closes in this stretch don't move, so there's no path to match."))}</p>`;
    if (!r.matches.length) return `<p class="mc-say">${esc(loc("No other stretch of this history could be compared. Try fewer bars to match or after."))}</p>`;
    const s = r.stats;
    const rows = r.matches.map((m, i) =>
      `<button class="sim-row${i === pick ? " on" : ""}" data-i="${i}" title="${esc(loc("Show it on the chart"))}"><span>${esc(barDate(pane, bars[m.end].time))}</span><span class="sim-c">${m.corr.toFixed(2)}</span><b class="${cls(m.change)}">${pct(m.change)}</b></button>`).join("");
    return plotSvg(r, pick) +
      `<p class="mc-say">${esc(loc("{up} of {n} went up over the next {ahead} bars.", { up: s.up, n: s.n, ahead: r.ahead }))}</p>` +
      `<div class="sim-stats"><span>${esc(loc("Best"))}<b class="${cls(s.best)}">${pct(s.best)}</b></span><span>${esc(loc("Median"))}<b class="${cls(s.median)}">${pct(s.median)}</b></span><span>${esc(loc("Worst"))}<b class="${cls(s.worst)}">${pct(s.worst)}</b></span></div>` +
      `<div class="sim-list"><div class="sim-lh"><span>${esc(loc("Ended"))}</span><span class="sim-c">${esc(loc("Match"))}</span><span>${esc(loc("Next {n} bars", { n: r.ahead }))}</span></div>${rows}</div>`;
  };
  const draw = () => {
    el.innerHTML = head() +
      `<div class="mc-when">${esc(name)} · ${esc(tf)} · ${esc(barDate(pane, time))}</div>` +
      // The lengths can't help a chart with too little history.
      (r?.error === "short" ? "" : `<div class="sim-fields">${field("length", loc("Bars to match"), LENGTH)}${field("ahead", loc("Bars after"), AHEAD)}</div>`) +
      body() +
      `<p class="mc-note">${esc(loc("Past patterns, not predictions: what followed then may not follow now."))}</p>`;
    el.querySelector(".mc-x-btn").onclick = closeSimilarCard;
    el.querySelectorAll(".sim-f input").forEach((inp) => (inp.onchange = () => {
      const lim = inp.dataset.k === "length" ? LENGTH : AHEAD;
      const v = Math.round(+inp.value);
      opts[inp.dataset.k] = Number.isFinite(v) ? Math.min(lim.max, Math.max(lim.min, v)) : lim.def;
      try { localStorage.setItem(KEY, JSON.stringify(opts)); } catch { /* private mode */ }
      pick = null;
      band?.remove();
      band = null;
      search();
      draw();
      place();
    }));
    el.querySelectorAll(".sim-row").forEach((b) => (b.onclick = () => {
      pick = +b.dataset.i;
      const m = r.matches[pick];
      pane.app.showDate(pane, bars[m.end].time);
      markBand(pane, bars[m.start].time, bars[m.end].time);
      draw();
    }));
  };
  // The real bars as the chart shows them (in its currency, up to the replay bar during a replay).
  const search = () => {
    bars = pane.tradeBars();
    r = findSimilar(bars, bars.findIndex((b) => b.time === time), opts);
  };
  const place = () => {
    const w = el.offsetWidth, h = el.offsetHeight;
    el.style.left = `${Math.max(6, x + 14 + w + 6 > innerWidth ? x - w - 14 : x + 14)}px`;
    el.style.top = `${Math.max(6, Math.min(y - 20, innerHeight - h - 6))}px`;
  };
  if (!loading) search();
  draw();
  document.body.appendChild(el);
  place();
  setTimeout(() => {
    document.addEventListener("mousedown", outside, true);
    document.addEventListener("keydown", onKey, true);
  });
  if (!loading) return;
  // Some charts show a year first and fetch the rest of the history in the background.
  await pane.moreLoading?.catch(() => {});
  if (card !== el) return;
  loading = false;
  search();
  draw();
  place();
}
