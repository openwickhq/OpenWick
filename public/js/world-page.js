// The World board (/world, a Markets view): each market's benchmark and Bitcoin, one row each in the
// order their trading day starts, and their daily moves over the last weekdays, shaded by how big
// each was for that market (move-facts.js worldBoard). A day opens the why-it-moved card.
import { api, esc, fmtPrice, fmtPct } from "./api.js";
import { $, mountSite } from "./site.js";
import { loc, lang } from "./i18n.js";
import { BENCHMARKS, DAY_ORDER, worldBoard } from "./move-facts.js";
import { holidayOn } from "../lib/markets.js";
import { exchangeStatus } from "./market-status.js";
import { openDailyMoveCard } from "./move-card.js";

await mountSite("markets");
const DAYS = 15;
const level = (x) => (x >= 3 ? 3 : x >= 2 ? 2 : x >= 1 ? 1 : 0);
const markets = DAY_ORDER.map((code) => ({ code, ...BENCHMARKS[code] }));

async function load() {
  const series = await Promise.all(markets.map((b) => api.candles(b.symbol, "1D", 120).then((r) => ({ code: b.code, bars: r.candles }), () => ({ code: b.code, bars: [] }))));
  const board = worldBoard(series, DAYS);
  if (!board.dates.length) {
    $("#board").innerHTML = `<tbody><tr><td class="l muted">${esc(loc("No index prices yet."))}</td></tr></tbody>`;
    return;
  }
  const head = board.dates.map((d) => {
    const t = new Date(`${d}T00:00:00Z`);
    return `<th><small>${esc(t.toLocaleDateString(lang, { weekday: "short", timeZone: "UTC" }))}</small>${esc(t.toLocaleDateString(lang, { day: "numeric", month: "short", timeZone: "UTC" }))}</th>`;
  }).join("");
  const rows = markets.map((b, k) => {
    const { cells } = board.rows[k];
    const bars = series[k].bars, last = bars.at(-1);
    const status = b.code === "CRYPTO" ? loc("Open 24/7") : exchangeStatus(b.exchange).text;
    const latest = bars.length > 1 ? (last.close / bars.at(-2).close - 1) * 100 : null;
    const days = board.dates.map((d) => {
      const m = cells.get(d);
      if (m) {
        const tip = `${fmtPct(m.pct)} · ${m.x != null ? loc("{x}× its usual move", { x: m.x.toFixed(1) }) : ""}`;
        return `<td><button class="wb-p ${m.pct >= 0 ? "up" : "down"} l${level(m.x ?? 0)}" data-k="${k}" data-t="${m.time}" title="${esc(tip)}">${fmtPct(m.pct)}</button></td>`;
      }
      const holiday = holidayOn(b.exchange, d);
      return holiday ? `<td class="wb-none" title="${esc(holiday)}">${esc(loc("closed"))}</td>` : `<td class="wb-none" title="${esc(loc("No bar for that day: a holiday, or not in the data"))}">—</td>`;
    }).join("");
    return `<tr><th class="l" scope="row"><b>${esc(b.name)}</b><small>${last ? fmtPrice(last.close) : ""}${latest != null ? ` <span class="${latest >= 0 ? "up" : "down"}">${fmtPct(latest)}</span>` : ""}</small><small class="wb-st">${esc(status)}</small></th>${days}</tr>`;
  }).join("");
  const world = board.dates.map((d) => {
    const w = board.world[d];
    return `<td>${w ? `<span class="wb-w ${w === "rise" ? "up" : "down"}">${esc(w === "rise" ? loc("Rise") : loc("Fall"))}</span>` : ""}</td>`;
  }).join("");
  $("#board").innerHTML = `<thead><tr><th class="l">${esc(loc("Market"))}</th>${head}</tr></thead><tbody>${rows}<tr class="wb-world"><th class="l" scope="row"><b>${esc(loc("Worldwide"))}</b>${Object.keys(board.world).length ? "" : `<small>${esc(loc("No day in these weeks"))}</small>`}</th>${world}</tr></tbody>`;
}

$("#board").onclick = (e) => {
  const p = e.target.closest("[data-t]");
  if (!p) return;
  const b = markets[p.dataset.k], r = p.getBoundingClientRect();
  openDailyMoveCard({ symbol: b.symbol, label: b.name }, Number(p.dataset.t), Math.min(r.left, innerWidth - 330), r.bottom + 24);
};

await load();
// Fresh bars every five minutes while the page is in view.
setInterval(() => !document.hidden && load(), 300e3);
