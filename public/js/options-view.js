// The Options view of the chart's symbol: one expiry's chain at a time, with a summary (the price, days
// left, the at-the-money volatility and the move it prices in, the put/call ratio, max pain), open
// interest by strike, and the chain itself: calls on the left, puts on the right, strikes in the
// middle, the price marked where it falls. The chart above switches between open interest, the
// volatility smile and a strategy's payoff, built by clicking asks (buy) and bids (sell) in the chain.
// Data from lib/options.js (Yahoo for US symbols, delayed; NSE for Indian indices and stocks; Deribit
// for Bitcoin and Ether, live), refreshed while the view is open.
import { api, esc, ticker } from "./api.js";
import { loc, locx, lang } from "./i18n.js";
import { chainSummary, payoffAt, valueAt, strategyStats } from "../lib/options-math.js";

// What the server (lib/options.js) can answer, listed here so it's translated where it's shown.
export const SERVER_TEXT = [
  locx("No options are listed for this symbol."),
  locx("Options are available for US stocks and ETFs, NSE stocks with options, the S&P 500, Nasdaq-100, Russell 2000, NIFTY 50 and NIFTY Bank indices, Bitcoin and Ether."),
  locx("Yahoo is limiting requests right now. Try again in a minute."),
  locx("Deribit lists no options right now."),
  locx("NSE can't be reached right now. Try again in a minute."),
];
const LEG_TEXT = { call: locx("{n} × {strike} call"), put: locx("{n} × {strike} put") };
const RANGES = [10, 15, 25, 0]; // strikes either side of the price; 0 = all
// expiry: symbol -> the one picked; legs: "symbol|expiry" -> the strategy being built there.
const state = { range: 15, greeks: false, chart: "oi", expiry: {}, legs: {} };

const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toLocaleString(lang, { minimumFractionDigits: d, maximumFractionDigits: d }) : "—");
const int = (v) => (Number.isFinite(v) ? v.toLocaleString(lang, { maximumFractionDigits: v < 100 && v % 1 ? 1 : 0 }) : "—");
const pct = (v, d = 1) => (Number.isFinite(v) ? `${(v * 100).toLocaleString(lang, { minimumFractionDigits: d, maximumFractionDigits: d })}%` : "—");
// A value that rounds to zero shown as 0 (not -0.00); missing stays missing.
const tidy = (v, d) => (Number.isFinite(v) && Math.abs(v) < 0.5 * 10 ** -d ? 0 : v);
const strikeText = (k) => k.toLocaleString(lang, { maximumFractionDigits: 2 });
const daysTo = (exp) => Math.max(0, (exp * 1000 - Date.now()) / 86400e3);
// Years until trading stops in this chain's expiry (expiresAt: e.g. 16:00 New York for US options).
const yearsLeft = (c) => daysTo(c.expiresAt ?? c.expiry) / 365;
// `close`: seconds from an expiry's date to when its trading stops (the same for every expiry of a
// chain), so the menu counts days the way the Days left card does.
const expiryText = (exp, close = 0) => {
  const d = daysTo(exp + close);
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
    const T = yearsLeft(c);
    const s = chainSummary(c.rows, S, T);
    const from = { Deribit: locx("Deribit, live"), NSE: locx("NSE, updated every few minutes"), Yahoo: locx("Yahoo Finance, delayed about 15 minutes") }[c.source];
    const when = new Date(c.asOf);
    src.textContent = `${loc(from)} · ${when.toLocaleString(lang, { hour: "2-digit", minute: "2-digit", ...(Date.now() - c.asOf > 20 * 3600e3 ? { day: "numeric", month: "short" } : {}) })}`;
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
        <label>${loc("Expiry")}<select data-o="expiry">${c.expiries.map((e) => `<option value="${e}" ${e === c.expiry ? "selected" : ""}>${esc(expiryText(e, (c.expiresAt ?? c.expiry) - c.expiry))}</option>`).join("")}</select></label>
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
      <div class="opt-charts">
        <div class="seg small" role="group">${[["oi", locx("Open interest")], ["smile", locx("Volatility smile")], ["payoff", locx("Payoff")]].map(([v, l]) => `<button type="button" data-chart="${v}" class="${state.chart === v ? "active" : ""}" aria-pressed="${state.chart === v}">${loc(l)}${v === "payoff" && legs().length ? ` (${legs().length})` : ""}</button>`).join("")}</div>
        ${state.chart === "smile" ? smileChart(rows, S) : state.chart === "payoff" ? payoffBox(c, S, s, legs()) : oiChart(rows, S, s.maxPain)}
      </div>
      ${table(rows, S, c)}
      <p class="hint-text opt-note">${loc({
        Deribit: locx("Prices in dollars at the expiry's futures price; open interest and volume in coins. Greeks from Deribit's mark volatility. Not advice."),
        NSE: locx("Open interest and volume in contracts. Volatility from the bid/ask middle of each strike's out-of-the-money option, with the forward price from put-call parity (Black-Scholes, 6.5% interest). Theta per day, vega per volatility point. Not advice."),
        Yahoo: locx("Volatility from the bid/ask middle of each strike's out-of-the-money option, with the forward price from put-call parity (Black-Scholes, 4% interest). US stock options can be exercised early, so their Greeks are close estimates. Theta per day, vega per volatility point. Not advice."),
      }[c.source])}</p>`;
  }

  // The strategy for this symbol and expiry. Each leg keeps the price it was added at; its volatility
  // follows the chain as it refreshes, for the line showing today's value.
  const legKey = () => `${sym}|${chain?.expiry}`;
  const legs = () => {
    const list = state.legs[legKey()] || [];
    for (const l of list) {
      const now = chain?.rows.find((r) => r.strike === l.strike)?.[l.type]?.iv;
      if (now > 0) l.iv = now;
    }
    return list;
  };
  const setLegs = (list) => {
    if (list.length) state.legs[legKey()] = list;
    else delete state.legs[legKey()];
  };

  body.addEventListener("click", (e) => {
    const chart = e.target.closest("[data-chart]")?.dataset.chart;
    if (chart) {
      state.chart = chart;
      return render();
    }
    const pick = e.target.closest("td[data-pick]");
    if (pick) {
      const type = pick.dataset.s === "c" ? "call" : "put", strike = Number(pick.closest("tr").dataset.k);
      const side = chain.rows.find((r) => r.strike === strike)?.[type];
      const buy = pick.dataset.pick === "ask";
      const price = buy ? side?.ask : side?.bid;
      if (!side || !Number.isFinite(price)) return;
      const list = [...legs()];
      const same = list.find((l) => l.type === type && l.strike === strike && Math.sign(l.qty) === (buy ? 1 : -1));
      if (same) {
        same.price = (same.price * Math.abs(same.qty) + price) / (Math.abs(same.qty) + 1);
        same.qty += buy ? 1 : -1;
      } else list.push({ type, strike, qty: buy ? 1 : -1, price, iv: side.iv });
      setLegs(list);
      state.chart = "payoff";
      return render();
    }
    const leg = e.target.closest("[data-leg]");
    if (leg) {
      const list = [...legs()], i = Number(leg.dataset.i), l = list[i];
      if (leg.dataset.leg === "remove") list.splice(i, 1);
      else if (l) {
        const q = Math.abs(l.qty) + (leg.dataset.leg === "more" ? 1 : -1);
        if (q < 1) list.splice(i, 1);
        else l.qty = Math.sign(l.qty) * q;
      }
      setLegs(list);
      return render();
    }
    if (e.target.closest("[data-clear]")) {
      setLegs([]);
      render();
    }
  });

  // The payoff chart's readout: profit or loss at expiry where the pointer is.
  body.addEventListener("pointermove", (e) => {
    const plot = e.target.closest(".opt-pay-plot");
    if (!plot) return;
    const svg = plot.querySelector("svg").getBoundingClientRect();
    const f = (e.clientX - svg.left) / svg.width;
    const out = plot.querySelector(".opt-read");
    if (f < 0 || f > 1) return out.hidden = true;
    const lo = Number(plot.dataset.lo), hi = Number(plot.dataset.hi), x = lo + f * (hi - lo);
    const v = payoffAt(legs(), x);
    out.hidden = false;
    out.style.left = `${(f * 100).toFixed(2)}%`;
    out.querySelector("span").textContent = loc("At {price}: {pl}", { price: fmt(x), pl: signed(v) });
    out.querySelector("span").className = v > 0 ? "up" : v < 0 ? "down" : "";
  });
  body.addEventListener("pointerleave", () => {
    const out = body.querySelector(".opt-read");
    if (out) out.hidden = true;
  }, true);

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

const signed = (v) => (Number.isFinite(v) ? `${v > 0.0005 ? "+" : ""}${fmt(tidy(v, 2))}` : "—");

// A line chart's frame: an SVG 1000 x 200 stretched to the width, with HTML labels above (marks), at
// the left (y values) and below (x values), so the text isn't stretched with it.
function frame({ cls = "", data = "", marks = [], ys = [], xs = [], svg, label, extra = "" }) {
  const lab = (f, text, c = "") => `<span class="${c}" style="left:${(f * 100).toFixed(2)}%">${esc(text)}</span>`;
  return `<div class="opt-oi-plot ${cls}" ${data}><div class="opt-oi-labels">${marks.map(([f, text, c]) => lab(f, text, c)).join("")}</div>
    <div class="opt-y">${ys.map(([f, text]) => `<span style="top:${(f * 100).toFixed(2)}%">${esc(text)}</span>`).join("")}</div>
    <svg viewBox="0 0 1000 200" class="opt-oi-svg" preserveAspectRatio="none" role="img" aria-label="${esc(label)}">${svg}</svg>
    <div class="opt-oi-axis">${xs.map(([f, text, c]) => lab(f, text, c)).join("")}</div>${extra}</div>`;
}
const vline = (f, cls) => `<line x1="${(f * 1000).toFixed(1)}" x2="${(f * 1000).toFixed(1)}" y1="0" y2="200" class="${cls}"/>`;
const path = (pts, cls) => `<polyline points="${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")}" class="${cls}"/>`;

// Implied volatility across the strikes shown: usually a smile or a smirk, higher away from the price.
// The main line uses the options out of the money (puts below the price, calls above), which trade
// more and price more cleanly; the full call and put lines are drawn faintly behind it.
function smileChart(rows, S) {
  const ok = (v) => Number.isFinite(v) && v > 0 && v < 5;
  const calls = rows.filter((r) => ok(r.call?.iv)).map((r) => [r.strike, r.call.iv]);
  const puts = rows.filter((r) => ok(r.put?.iv)).map((r) => [r.strike, r.put.iv]);
  const otm = Number.isFinite(S) ? rows.map((r) => [r.strike, r.strike < S ? r.put?.iv : r.call?.iv]).filter(([, v]) => ok(v)) : [];
  const all = [...calls, ...puts];
  if (all.length < 3) return `<p class="hint-text opt-empty">${loc("Not enough volatility figures for this expiry.")}</p>`;
  const k0 = Math.min(...all.map((p) => p[0])), k1 = Math.max(...all.map((p) => p[0]));
  const vMin = Math.min(...all.map((p) => p[1])), vMax = Math.max(...all.map((p) => p[1]));
  let v0 = vMin, v1 = vMax;
  const pad = (v1 - v0) * 0.1 || v0 * 0.1;
  v0 = Math.max(0, v0 - pad);
  v1 += pad;
  const fx = (k) => (k1 > k0 ? (k - k0) / (k1 - k0) : 0.5), fy = (v) => 1 - (v - v0) / (v1 - v0);
  const pts = (list) => list.map(([k, v]) => [fx(k) * 1000, fy(v) * 200]);
  const px = Number.isFinite(S) && S >= k0 && S <= k1 ? fx(S) : null;
  return `<div class="opt-oi"><div class="fv-legend">${otm.length > 1 ? `<span><i class="pl-exp"></i>${loc("Out of the money")}</span>` : ""}<span><i class="c faint"></i>${loc("Calls")}</span><span><i class="p faint"></i>${loc("Puts")}</span></div>
    ${frame({
      marks: px != null ? [[px, loc("Price")]] : [],
      ys: [[fy(vMax), pct(vMax)], [fy(vMin), pct(vMin)]],
      xs: [[0, strikeText(k0)], [0.5, strikeText((k0 + k1) / 2)], [1, strikeText(k1)]].map(([f, t]) => [f, t, f === 0 ? "first" : f === 1 ? "last" : ""]),
      svg: `${calls.length > 1 ? path(pts(calls), "c faint") : ""}${puts.length > 1 ? path(pts(puts), "p faint") : ""}${otm.length > 1 ? path(pts(otm), "pl-exp") : ""}${px != null ? vline(px, "px") : ""}`,
      label: loc("Volatility smile"),
    })}</div>`;
}

// The strategy built from the chain: its legs, what it costs and can make, and its profit or loss at
// expiry (solid) and today (dashed) across a range of prices.
function payoffBox(c, S, s, legs) {
  if (!legs.length) return `<p class="hint-text opt-empty">${loc("Click an ask in the chain to buy an option or a bid to sell one. Each click adds one, and the profit and loss of the whole strategy shows here.")}</p>`;
  const st = strategyStats(legs);
  const T = yearsLeft(c);
  const ks = legs.map((l) => l.strike);
  const em = s.expectedMove || S * 0.08;
  const hw = Math.max(em * 3, (Math.max(...ks, S) - Math.min(...ks, S)) * 0.75, S * 0.03);
  const lo = Math.max(0, Math.min(S - hw, Math.min(...ks) - hw * 0.2)), hi = Math.max(S + hw, Math.max(...ks) + hw * 0.2);
  const xsAt = [...new Set([...Array.from({ length: 241 }, (_, i) => lo + ((hi - lo) * i) / 240), ...ks, ...st.breakevens].filter((x) => x >= lo && x <= hi))].sort((a, b) => a - b);
  const exp = xsAt.map((x) => [x, payoffAt(legs, x)]);
  const now = T > 0 ? xsAt.map((x) => [x, valueAt(legs, x, T, c.rate || 0, c.carry || 0)]) : [];
  const ysAll = [...exp, ...now].map((p) => p[1]);
  let y0 = Math.min(0, ...ysAll), y1 = Math.max(0, ...ysAll);
  const pad = (y1 - y0) * 0.08 || 1;
  y0 -= pad;
  y1 += pad;
  const fx = (x) => (x - lo) / (hi - lo), fy = (v) => (y1 - v) / (y1 - y0);
  const P = (list) => list.map(([x, v]) => [fx(x) * 1000, fy(v) * 200]);
  const zy = fy(0) * 200;
  const area = (fn, cls) => `<polygon points="0,${zy.toFixed(1)} ${P(exp.map(([x, v]) => [x, fn(v, 0)])).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ")} 1000,${zy.toFixed(1)}" class="${cls}"/>`;
  const svg = `${area(Math.max, "gain")}${area(Math.min, "loss")}<line x1="0" x2="1000" y1="${zy.toFixed(1)}" y2="${zy.toFixed(1)}" class="zero"/>${now.length ? path(P(now), "pl-now") : ""}${path(P(exp), "pl-exp")}${vline(fx(S), "px")}${st.breakevens.filter((b) => b >= lo && b <= hi).map((b) => vline(fx(b), "be")).join("")}`;
  const money = (v) => (v == null ? loc("Unlimited") : signed(v));
  const legRow = (l, i) => `<div class="opt-leg"><b class="${l.qty > 0 ? "up" : "down"}">${l.qty > 0 ? loc("Buy") : loc("Sell")}</b>
    <span>${loc(LEG_TEXT[l.type], { n: Math.abs(l.qty), strike: strikeText(l.strike) })}</span>
    <span class="muted">${loc("at {price}", { price: fmt(l.price) })}</span>
    <span class="opt-leg-btns"><button type="button" data-leg="less" data-i="${i}" aria-label="${esc(loc("One fewer"))}">−</button><button type="button" data-leg="more" data-i="${i}" aria-label="${esc(loc("One more"))}">+</button><button type="button" data-leg="remove" data-i="${i}" aria-label="${esc(loc("Remove"))}">×</button></span></div>`;
  const stat = (label, value, cls = "") => `<div><span>${label}</span><b class="${cls}">${value}</b></div>`;
  return `<div class="opt-pay">
    <div class="opt-oi">
      <div class="fv-legend"><span><i class="pl-exp"></i>${loc("At expiry")}</span>${now.length ? `<span><i class="pl-now"></i>${loc("Today")}</span>` : ""}</div>
      ${frame({
        cls: "opt-pay-plot",
        data: `data-lo="${lo}" data-hi="${hi}"`,
        marks: [[fx(S), loc("Price")]],
        ys: [...new Set([Math.max(...ysAll), Math.min(...ysAll)])].map((v) => [fy(v), signed(v)]),
        xs: [[0, fmt(lo), "first"], ...st.breakevens.filter((b) => b > lo && b < hi).map((b) => [fx(b), fmt(b), "be"]), [1, fmt(hi), "last"]],
        svg,
        label: loc("Payoff"),
        extra: `<div class="opt-read" hidden><span></span></div>`,
      })}
    </div>
    <div class="opt-strat">
      <div class="opt-legs">${legs.map(legRow).join("")}</div>
      <div class="opt-stats">
        ${stat(st.cost >= 0 ? loc("Cost") : loc("Received"), fmt(Math.abs(st.cost)))}
        ${stat(loc("Max profit"), money(st.maxProfit), st.maxProfit == null || st.maxProfit > 0 ? "up" : "")}
        ${stat(loc("Max loss"), money(st.maxLoss), st.maxLoss == null || st.maxLoss < 0 ? "down" : "")}
        ${stat(loc("Breakeven"), st.breakevens.length ? st.breakevens.map((b) => fmt(b)).join(" · ") : "—")}
      </div>
      <button type="button" class="btn small" data-clear>${loc("Clear")}</button>
      <p class="hint-text">${loc("Per share, coin or index point for each option. A contract usually covers more: 100 shares in the US, a set lot on NSE.")}</p>
    </div></div>`;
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
  const chg = c.rows.some((r) => Number.isFinite(r.call?.oiChange) || Number.isFinite(r.put?.oiChange));
  const callCols = [["oi", loc("OI")], ...(chg ? [["oiChange", loc("Chg OI")]] : []), ["volume", loc("Volume")], ["iv", loc("IV")], ["delta", loc("Delta")], ...(g ? [["gamma", loc("Gamma")], ["theta", loc("Theta")], ["vega", loc("Vega")]] : []), ["bid", loc("Bid")], ["ask", loc("Ask")], ["mark", loc("Mark")]];
  const putCols = [...callCols].reverse();
  const cell = (side, k) => {
    const v = side?.[k];
    if (!side) return "<td>—</td>";
    if (k === "oi" || k === "volume") return `<td>${int(v)}</td>`;
    if (k === "oiChange") return `<td class="${v > 0 ? "up" : v < 0 ? "down" : ""}">${Number.isFinite(v) ? `${v > 0 ? "+" : ""}${int(Math.round(v))}` : "—"}</td>`;
    if (k === "iv") return `<td>${pct(v)}</td>`;
    if (k === "delta" || k === "theta" || k === "vega") return `<td>${fmt(tidy(v, 2), 2)}</td>`;
    if (k === "gamma") return `<td>${fmt(tidy(v, 4), 4)}</td>`;
    if (k === "bid" || k === "ask") return Number.isFinite(v) ? `<td data-pick="${k}" title="${esc(k === "ask" ? buyTip : sellTip)}">${fmt(v)}</td>` : "<td>—</td>";
    if (k === "mark" && side.stale) return `<td class="mk stale" title="${esc(staleTip)}">${fmt(v)}</td>`;
    return `<td class="${k === "mark" ? "mk" : ""}">${fmt(v)}</td>`;
  };
  const buyTip = loc("Buy at the ask: add to the payoff"), sellTip = loc("Sell at the bid: add to the payoff");
  const staleTip = loc("Last trade: there's no bid and ask now, and it may be old");
  let priceDone = !Number.isFinite(S);
  const pxKey = c.source === "Deribit" ? locx("Futures price {price}") : locx("Price {price}");
  const priceRow = () => `<tr class="opt-px"><td colspan="${callCols.length * 2 + 1}"><span>${esc(loc(pxKey, { price: fmt(S) }))}</span></td></tr>`;
  const body = rows.map((r) => {
    let pre = "";
    if (!priceDone && r.strike >= S) {
      pre = priceRow();
      priceDone = true;
    }
    return `${pre}<tr data-k="${r.strike}">${callCols.map(([k]) => cell(r.call, k).replace("<td", `<td data-s="c"${r.call?.itm ? ' data-itm=""' : ""}`)).join("")}<td class="opt-k">${strikeText(r.strike)}</td>${putCols.map(([k]) => cell(r.put, k).replace("<td", `<td data-s="p"${r.put?.itm ? ' data-itm=""' : ""}`)).join("")}</tr>`;
  }).join("") + (priceDone ? "" : priceRow());
  return `<div class="opt-chain"><table class="opt-t">
    <thead><tr class="opt-sides"><th colspan="${callCols.length}">${loc("Calls")}</th><th></th><th colspan="${putCols.length}">${loc("Puts")}</th></tr>
    <tr>${callCols.map(([, l]) => `<th>${l}</th>`).join("")}<th class="opt-k">${loc("Strike")}</th>${putCols.map(([, l]) => `<th>${l}</th>`).join("")}</tr></thead>
    <tbody>${body}</tbody></table></div>`;
}
