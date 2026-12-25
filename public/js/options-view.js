// The Options view of the chart's symbol: one expiry's chain at a time, with a summary (the price, days
// left, the at-the-money volatility and the move it prices in, the put/call ratio, max pain), open
// interest by strike, and the chain itself: calls on the left, puts on the right, strikes in the
// middle, the price marked where it falls. Data from lib/options.js (Yahoo for US symbols, delayed;
// Deribit for Bitcoin and Ether, live), refreshed while the view is open.
import { api, esc, ticker } from "./api.js";
import { loc, locx, lang } from "./i18n.js";
import { chainSummary } from "../lib/options-math.js";

// What the server (lib/options.js) can answer, listed here so it's translated where it's shown.
export const SERVER_TEXT = [
  locx("No options are listed for this symbol."),
  locx("Options are available for US stocks and ETFs, the S&P 500, Nasdaq-100 and Russell 2000 indices, Bitcoin and Ether."),
  locx("Yahoo is limiting requests right now. Try again in a minute."),
  locx("Deribit lists no options right now."),
];
const RANGES = [10, 15, 25, 0]; // strikes either side of the price; 0 = all
const state = { range: 15, greeks: false, expiry: {} }; // expiry: symbol -> the one picked

const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toLocaleString(lang, { minimumFractionDigits: d, maximumFractionDigits: d }) : "—");
const int = (v) => (Number.isFinite(v) ? v.toLocaleString(lang, { maximumFractionDigits: v < 100 && v % 1 ? 1 : 0 }) : "—");
const pct = (v, d = 1) => (Number.isFinite(v) ? `${(v * 100).toLocaleString(lang, { minimumFractionDigits: d, maximumFractionDigits: d })}%` : "—");
// A value that rounds to zero shown as 0 (not -0.00); missing stays missing.
const tidy = (v, d) => (Number.isFinite(v) && Math.abs(v) < 0.5 * 10 ** -d ? 0 : v);
const strikeText = (k) => k.toLocaleString(lang, { maximumFractionDigits: 2 });
const daysTo = (exp) => Math.max(0, (exp * 1000 - Date.now()) / 86400e3);
const expiryText = (exp) => {
  const d = daysTo(exp);
  const date = new Date(exp * 1000).toLocaleDateString(lang, { day: "numeric", month: "short", year: new Date(exp * 1000).getUTCFullYear() !== new Date().getUTCFullYear() ? "numeric" : undefined, timeZone: "UTC" });
  return `${date} · ${d < 1 ? loc("today") : loc("{n}d", { n: Math.round(d) })}`;
};

// opts.stale(): true once the view no longer shows this symbol.
export function drawOptions(el, sym, opts = {}) {
  let timer = null, chain = null, busy = false;
  el.innerHTML = `<div class="opt">
    <div class="opt-head"><h2>${loc("Options")} <span class="muted">· ${esc(ticker(sym))}</span></h2><span class="opt-src muted"></span></div>
    <div class="opt-body"><div class="hint-text pad">${loc("Loading the option chain…")}</div></div></div>`;
  const body = el.querySelector(".opt-body"), src = el.querySelector(".opt-src");
  const gone = () => !el.isConnected || opts.stale?.();

  async function load(expiry = state.expiry[sym]) {
    if (busy) return;
    busy = true;
    try {
      chain = await api.get(`/api/options?symbol=${encodeURIComponent(sym)}${expiry ? `&expiry=${expiry}` : ""}`);
      if (gone()) return stop();
      render();
    } catch (e) {
      if (gone()) return stop();
      if (!chain) body.innerHTML = `<div class="opt-none"><p>${esc(loc(e.message))}</p></div>`;
      else src.textContent = loc("Couldn't refresh: {error}", { error: e.message });
    } finally {
      busy = false;
    }
    schedule();
  }
  function schedule() {
    clearTimeout(timer);
    if (!gone() && chain) timer = setTimeout(() => load(chain.expiry), chain.delayed ? 60e3 : 20e3);
  }
  function stop() {
    clearTimeout(timer);
  }

  function render() {
    const c = chain;
    const S = c.underlying;
    const T = daysTo(c.expiry) / 365;
    const s = chainSummary(c.rows, S, T);
    src.textContent = `${c.source === "Deribit" ? loc("Deribit, live") : loc("Yahoo Finance, delayed about 15 minutes")} · ${new Date(c.asOf).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" })}`;
    // The strikes shown: the chosen number either side of the price.
    let rows = c.rows;
    if (state.range && Number.isFinite(S)) {
      const at = rows.findIndex((r) => r.strike >= S);
      const mid = at < 0 ? rows.length : at;
      rows = rows.slice(Math.max(0, mid - state.range), mid + state.range);
    }
    const card = (label, value, sub = "", title = "") => `<div class="opt-card" ${title ? `title="${esc(title)}"` : ""}><span>${label}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
    const priceLabel = c.source === "Deribit" ? loc("Futures price") : loc("Price");
    body.innerHTML = `
      <div class="opt-bar">
        <label>${loc("Expiry")}<select data-o="expiry">${c.expiries.map((e) => `<option value="${e}" ${e === c.expiry ? "selected" : ""}>${esc(expiryText(e))}</option>`).join("")}</select></label>
        <label>${loc("Strikes")}<select data-o="range">${RANGES.map((n) => `<option value="${n}" ${n === state.range ? "selected" : ""}>${n ? loc("{n} each side", { n }) : loc("All")}</option>`).join("")}</select></label>
        <label class="opt-check"><input type="checkbox" data-o="greeks" ${state.greeks ? "checked" : ""}>${loc("All Greeks")}</label>
      </div>
      <div class="opt-cards">
        ${card(priceLabel, fmt(S), c.source === "Deribit" && Number.isFinite(c.spot) ? loc("index {price}", { price: fmt(c.spot) }) : "")}
        ${card(loc("Days left"), T * 365 < 1 ? loc("today") : int(Math.round(T * 365)))}
        ${card(loc("ATM volatility"), pct(s.atmIv), s.atmStrike != null ? loc("at {strike}", { strike: strikeText(s.atmStrike) }) : "", loc("The implied volatility of the strike nearest the price, calls and puts averaged"))}
        ${card(loc("Expected move"), s.expectedMove != null ? `±${fmt(s.expectedMove)}` : "—", s.expectedMove != null && S ? `±${pct(s.expectedMove / S)}` : "", loc("One standard deviation by expiry, as the at-the-money volatility prices it: about two times in three the price ends inside it"))}
        ${card(loc("Put/call ratio"), fmt(s.pcrOi), loc("open interest"), loc("Open interest in puts divided by open interest in calls, for this expiry"))}
        ${card(loc("Max pain"), s.maxPain != null ? strikeText(s.maxPain) : "—", "", loc("The strike at which the open options would pay their holders the least at expiry"))}
        ${card(loc("Open interest"), int(s.callOi + s.putOi), loc("{c} calls · {p} puts", { c: int(s.callOi), p: int(s.putOi) }))}
      </div>
      ${oiChart(rows, S, s.maxPain)}
      ${table(rows, S, c)}
      <p class="hint-text opt-note">${c.source === "Deribit"
        ? loc("Prices in dollars at the expiry's futures price; open interest and volume in coins. Greeks from Deribit's mark volatility. Not advice.")
        : loc("Volatility and Greeks worked out from the bid/ask middle (Black-Scholes, 4% interest, no dividends). Theta per day, vega per volatility point. Not advice.")}</p>`;
  }

  body.addEventListener("change", (e) => {
    const k = e.target.dataset.o;
    if (k === "expiry") {
      state.expiry[sym] = Number(e.target.value);
      body.querySelector(".opt-chain")?.classList.add("loading");
      load(state.expiry[sym]);
    } else if (k === "range") {
      state.range = Number(e.target.value);
      render();
    } else if (k === "greeks") {
      state.greeks = e.target.checked;
      render();
    }
  });

  load();
  return { stop };
}

// Open interest by strike: calls up, puts down, one even slot per strike (strikes aren't evenly
// spaced), with the price and max pain marked between them.
function oiChart(rows, S, pain) {
  const list = rows.filter((r) => (r.call?.oi || 0) + (r.put?.oi || 0) > 0);
  if (list.length < 2) return "";
  const n = list.length, W = 1000, H = 200, mid = H / 2, top = 6;
  const max = Math.max(...list.map((r) => Math.max(r.call?.oi || 0, r.put?.oi || 0)), 1);
  const slot = W / n, bw = Math.max(1, Math.min(22, slot * 0.7));
  const h = (v) => ((v || 0) / max) * (mid - top);
  // Where a price falls, as a share of the width: between the slots of the strikes around it.
  const at = (k) => {
    if (!Number.isFinite(k) || k < list[0].strike || k > list.at(-1).strike) return null;
    const i = list.findIndex((r) => r.strike >= k);
    if (list[i].strike === k || i === 0) return (i + 0.5) / n;
    const a = list[i - 1].strike, b = list[i].strike;
    return (i - 0.5 + (k - a) / (b - a)) / n;
  };
  const bars = list.map((r, i) => {
    const x = (i + 0.5) * slot - bw / 2;
    return `<rect x="${x.toFixed(1)}" y="${(mid - h(r.call?.oi)).toFixed(1)}" width="${bw.toFixed(1)}" height="${h(r.call?.oi).toFixed(1)}" class="c"><title>${esc(loc("{strike} calls: {n}", { strike: strikeText(r.strike), n: int(r.call?.oi || 0) }))}</title></rect><rect x="${x.toFixed(1)}" y="${mid}" width="${bw.toFixed(1)}" height="${h(r.put?.oi).toFixed(1)}" class="p"><title>${esc(loc("{strike} puts: {n}", { strike: strikeText(r.strike), n: int(r.put?.oi || 0) }))}</title></rect>`;
  }).join("");
  const marks = [[at(S), "px", loc("Price")], [at(pain), "pain", loc("Max pain")]].filter(([f]) => f != null);
  const lines = marks.map(([f, cls]) => `<line x1="${(f * W).toFixed(1)}" x2="${(f * W).toFixed(1)}" y1="0" y2="${H}" class="${cls}"/>`).join("");
  const labels = marks.map(([f, cls, text]) => `<span class="${cls}" style="left:${(f * 100).toFixed(2)}%">${esc(text)}</span>`).join("");
  const ticks = [0, Math.floor((n - 1) / 2), n - 1].map((i) => `<span style="left:${(((i + 0.5) / n) * 100).toFixed(2)}%">${strikeText(list[i].strike)}</span>`).join("");
  return `<div class="opt-oi"><div class="fv-legend"><span><i class="c"></i>${loc("Call open interest")}</span><span><i class="p"></i>${loc("Put open interest")}</span></div>
    <div class="opt-oi-plot"><div class="opt-oi-labels">${labels}</div><svg viewBox="0 0 ${W} ${H}" class="opt-oi-svg" preserveAspectRatio="none" role="img" aria-label="${esc(loc("Open interest by strike"))}"><line x1="0" x2="${W}" y1="${mid}" y2="${mid}" class="zero"/>${bars}${lines}</svg><div class="opt-oi-axis">${ticks}</div></div></div>`;
}

function table(rows, S, c) {
  const g = state.greeks;
  const callCols = [["oi", loc("OI")], ["volume", loc("Volume")], ["iv", loc("IV")], ["delta", loc("Delta")], ...(g ? [["gamma", loc("Gamma")], ["theta", loc("Theta")], ["vega", loc("Vega")]] : []), ["bid", loc("Bid")], ["ask", loc("Ask")], ["mark", loc("Mark")]];
  const putCols = [...callCols].reverse();
  const cell = (side, k) => {
    const v = side?.[k];
    if (!side) return "<td>—</td>";
    if (k === "oi" || k === "volume") return `<td>${int(v)}</td>`;
    if (k === "iv") return `<td>${pct(v)}</td>`;
    if (k === "delta" || k === "theta" || k === "vega") return `<td>${fmt(tidy(v, 2), 2)}</td>`;
    if (k === "gamma") return `<td>${fmt(tidy(v, 4), 4)}</td>`;
    return `<td class="${k === "mark" ? "mk" : ""}">${fmt(v)}</td>`;
  };
  let priceDone = !Number.isFinite(S);
  const pxKey = c.source === "Deribit" ? locx("Futures price {price}") : locx("Price {price}");
  const priceRow = () => `<tr class="opt-px"><td colspan="${callCols.length * 2 + 1}"><span>${esc(loc(pxKey, { price: fmt(S) }))}</span></td></tr>`;
  const body = rows.map((r) => {
    let pre = "";
    if (!priceDone && r.strike >= S) {
      pre = priceRow();
      priceDone = true;
    }
    return `${pre}<tr>${callCols.map(([k]) => cell(r.call, k).replace("<td", `<td data-s="c"${r.call?.itm ? ' data-itm=""' : ""}`)).join("")}<td class="opt-k">${strikeText(r.strike)}</td>${putCols.map(([k]) => cell(r.put, k).replace("<td", `<td data-s="p"${r.put?.itm ? ' data-itm=""' : ""}`)).join("")}</tr>`;
  }).join("") + (priceDone ? "" : priceRow());
  return `<div class="opt-chain"><table class="opt-t">
    <thead><tr class="opt-sides"><th colspan="${callCols.length}">${loc("Calls")}</th><th></th><th colspan="${putCols.length}">${loc("Puts")}</th></tr>
    <tr>${callCols.map(([, l]) => `<th>${l}</th>`).join("")}<th class="opt-k">${loc("Strike")}</th>${putCols.map(([, l]) => `<th>${l}</th>`).join("")}</tr></thead>
    <tbody>${body}</tbody></table></div>`;
}
