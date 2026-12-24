// "How your holdings move together" on the portfolio page: for your holdings or any watchlist,
// daily returns over 3 months, 1 year or 3 years, in the home currency or each symbol's own, a
// correlation matrix ordered by group, the average correlation, the most and least alike pairs and
// how many groups they form. The maths is in ../lib/correlation.js; this file fetches and draws.
// It starts when the section scrolls into view, so opening the page costs nothing extra.
import { api, esc, ticker } from "./api.js";
import { loc, locx, lang } from "./i18n.js";
import { currencyOf } from "./currency.js";
import { fiatOf, canConvert } from "./fx.js";
import { exchangeOf, EXCHANGES } from "../lib/markets.js";
import { closesByDate, crossRates, convertCloses, analyse, mapLimit } from "../lib/correlation.js";

const MAX = 40; // symbols at most
const PARALLEL = 4; // price requests at once
const THRESHOLD = 0.4; // groups join while their average correlation is at least this
const RANGES = {
  "3M": { days: 92, limit: 130, label: locx("3 months") },
  "1Y": { days: 366, limit: 420, label: locx("1 year") },
  "3Y": { days: 1096, limit: 1200, label: locx("3 years") },
};
const KEY = "ow.corr";

// The money a symbol's prices are in, as a real currency (London pence -> GBP, USDT -> USD), or
// null when it can't be converted (a volatility index, a pair priced in BTC).
export function nativeCurrency(id) {
  if (/VIX/.test(id)) return null;
  let c = currencyOf(id);
  if (!c) { const ex = exchangeOf(id); c = ex ? EXCHANGES[ex].cur : null; }
  if (c === "GBX") c = "GBP";
  return c && canConvert(c) ? fiatOf(c) : null;
}

const num = (v, d = 2) => (v == null || !Number.isFinite(v) ? "—" : v.toLocaleString(lang, { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/^-/, "−"));
const dateText = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function mountCorrelation(sec, { home }) {
  let pick = { src: "holdings", range: "1Y", cur: "home" };
  try { pick = { ...pick, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { /* defaults */ }
  if (!RANGES[pick.range]) pick.range = "1Y";
  let mine = [], sample = false, lists = {}, started = false, run = 0, lastKey = "", ready = null;
  const bars = new Map(); // `${id}|${limit}` -> Promise of candles
  const usd = new Map(); // `${code}|${limit}` -> Promise of Map(date -> units per USD)

  const candles = (id, limit) => {
    const k = `${id}|${limit}`;
    if (!bars.has(k)) {
      const p = api.candles(id, "1D", limit).then((r) => r.candles || []);
      bars.set(k, p);
      p.catch(() => bars.delete(k));
    }
    return bars.get(k);
  };
  const rates = (code, limit) => {
    if (code === "USD") return Promise.resolve(null);
    const k = `${code}|${limit}`;
    if (!usd.has(k)) {
      const p = api.candles(`FX:USD${code}`, "1D", limit + 40).then((r) => {
        const m = closesByDate(r.candles);
        if (!m.size) throw new Error(`no ${code} rates`);
        return m;
      });
      usd.set(k, p);
      p.catch(() => usd.delete(k));
    }
    return usd.get(k);
  };

  // The symbols to compare now: [{ id, label, weight }], the first MAX of them, and whether more
  // were left off.
  function current() {
    if (pick.src === "holdings" && mine.length) {
      const all = [...mine].sort((a, b) => (b.weight || 0) - (a.weight || 0));
      return { items: all.slice(0, MAX), more: all.length > MAX, holdings: true };
    }
    const name = pick.src.startsWith("wl:") ? pick.src.slice(3) : "";
    const ids = [...new Set((lists[name] || []).filter((s) => s && !s.startsWith("###")))];
    return { items: ids.slice(0, MAX).map((id) => ({ id, label: ticker(id), weight: 0 })), more: ids.length > MAX, holdings: false, name };
  }

  function controls() {
    const names = Object.keys(lists).filter((n) => (lists[n] || []).filter((s) => !s.startsWith("###")).length >= 2);
    const opts = [
      ...(mine.length ? [["holdings", sample ? loc("Sample holdings") : loc("Your holdings")]] : []),
      ...names.map((n) => [`wl:${n}`, loc("Watchlist: {name}", { name: n })]),
    ];
    if (!opts.length) return null;
    if (!opts.some(([v]) => v === pick.src)) pick.src = opts[0][0];
    const seg = (key, items) => `<div class="seg" role="group">${items.map(([v, l]) => `<button type="button" data-${key}="${v}" class="${pick[key] === v ? "active" : ""}" aria-pressed="${pick[key] === v}">${l}</button>`).join("")}</div>`;
    return `<div class="cor-bar">
      <label class="pill"><select id="corSrc" aria-label="${loc("Compare")}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${v === pick.src ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
      ${seg("range", Object.entries(RANGES).map(([k, r]) => [k, loc(r.label)]))}
      ${seg("cur", [["home", loc("In {currency}", { currency: home })], ["local", loc("Each in its own currency")]])}
    </div>`;
  }

  function frame() {
    const c = controls();
    sec.hidden = !c;
    if (!c) return false;
    sec.innerHTML = `<div class="block-head"><h2>${loc("How your holdings move together")}</h2></div>
      <div class="panel cor">${c}<div id="corBody" aria-live="polite"></div></div>`;
    sec.querySelector("#corSrc").onchange = (e) => { pick.src = e.target.value; go(); };
    sec.querySelectorAll("[data-range]").forEach((b) => (b.onclick = () => { pick.range = b.dataset.range; go(); }));
    sec.querySelectorAll("[data-cur]").forEach((b) => (b.onclick = () => { pick.cur = b.dataset.cur; go(); }));
    return true;
  }

  function go() {
    try { localStorage.setItem(KEY, JSON.stringify(pick)); } catch { /* not kept */ }
    if (!frame()) return;
    compute();
  }

  async function compute() {
    const me = ++run;
    const body = sec.querySelector("#corBody");
    const { items, more, holdings, name } = current();
    const R = RANGES[pick.range];
    const progress = (done, n) => {
      if (me !== run) return;
      body.innerHTML = `<div class="cor-progress"><span>${loc("Loading daily prices: {done} of {n}", { done, n })}</span><div class="cor-track" role="progressbar" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${done}"><i style="width:${n ? (done / n) * 100 : 0}%"></i></div></div>`;
    };
    progress(0, items.length);
    const got = await mapLimit(items, PARALLEL, (it) => candles(it.id, R.limit), progress);
    if (me !== run) return;
    // Home currency: each symbol's closes times its currency's rate into the home one, that day.
    const unconverted = [];
    const conv = new Map();
    if (pick.cur === "home") {
      const curs = [...new Set(items.map((it) => nativeCurrency(it.id)).filter(Boolean))];
      const homeUsd = await rates(home, R.limit).catch(() => undefined);
      for (const c of curs) {
        if (c === home) continue;
        const from = await rates(c, R.limit).catch(() => undefined);
        if (from !== undefined && homeUsd !== undefined) conv.set(c, crossRates(from, homeUsd));
      }
      if (me !== run) return;
    }
    const series = items.map((it, k) => {
      let closes = closesByDate(Array.isArray(got[k]) ? got[k] : []);
      if (pick.cur === "home") {
        const c = nativeCurrency(it.id);
        if (!c) { if (closes.size) unconverted.push(it.label); }
        else if (c !== home) {
          if (conv.has(c)) closes = convertCloses(closes, conv.get(c));
          else if (closes.size) unconverted.push(it.label);
        }
      }
      return { id: it.id, closes, weight: it.weight };
    });
    const start = new Date(Date.now() - R.days * 86400e3).toISOString().slice(0, 10);
    const a = analyse(series, { from: start, threshold: THRESHOLD });
    draw(body, a, { items, more, holdings, name, unconverted });
  }

  function draw(body, a, ctx) {
    const lab = new Map(ctx.items.map((it) => [it.id, it.label]));
    const L = (id) => esc(lab.get(id) || ticker(id));
    const why = { none: loc("no prices"), short: loc("too little history"), flat: loc("price didn't change") };
    const leftOut = a.left.length ? `<p class="cor-note">${loc("Left out: {list}.", { list: a.left.map((x) => `${L(x.id)} (${why[x.why]})`).join(", ") })}</p>` : "";
    const notes = [
      ctx.more ? (ctx.holdings ? loc("The {n} biggest holdings are used.", { n: MAX }) : loc("The first {n} symbols on the list are used.", { n: MAX })) : "",
      ctx.unconverted.length ? loc("Kept in their own currency (no exchange rate): {list}.", { list: ctx.unconverted.map(esc).join(", ") }) : "",
    ].filter(Boolean).map((t) => `<p class="cor-note">${t}</p>`).join("");
    if (!a.ok) {
      body.innerHTML = `<p class="cor-empty">${a.why === "few" ? loc("Correlation needs at least two symbols with prices that moved.") : loc("Too few days on which every symbol traded. Try a longer period.")}</p>${leftOut}${notes}`;
      return;
    }
    const n = a.ids.length, k = a.groups.length;
    const headline = ctx.holdings
      ? k === 1 ? loc("Your {n} holdings move much like one group.", { n })
        : k === n ? loc("Your {n} holdings each move in their own way: no two are alike enough to group.", { n })
        : loc("Your {n} holdings move like about {k} groups.", { n, k })
      : k === 1 ? loc("The {n} symbols in {list} move much like one group.", { n, list: esc(ctx.name) })
        : k === n ? loc("The {n} symbols in {list} each move in their own way: no two are alike enough to group.", { n, list: esc(ctx.name) })
        : loc("The {n} symbols in {list} move like about {k} groups.", { n, k, list: esc(ctx.name) });
    const tot = a.weights.reduce((s, w) => s + w, 0) || 1;
    const share = (g) => (g.reduce((s, i) => s + a.weights[i], 0) / tot) * 100;
    const pair = (p) => (p ? `<b>${L(a.ids[p.i])}</b> ${loc("and")} <b>${L(a.ids[p.j])}</b> <span class="cor-num">${num(p.r)}</span>` : "—");
    // Groups of two or more, then the symbols that move on their own in one line.
    const pct = (g) => (a.weighted ? ` <small>${loc("{pct}% of the value", { pct: num(share(g), 0) })}</small>` : "");
    const multi = a.groups.filter((g) => g.length > 1), alone = a.groups.filter((g) => g.length === 1).flat();
    const groupsHtml = multi.map((g, gi) => `<li><span class="cor-gname">${loc("Group {k}", { k: gi + 1 })}${pct(g)}</span><span>${g.map((i) => L(a.ids[i])).join(", ")}</span></li>`).join("")
      + (alone.length ? `<li><span class="cor-gname">${loc("Each on its own")}${pct(alone)}</span><span>${alone.map((i) => L(a.ids[i])).join(", ")}</span></li>` : "");
    const curText = pick.cur === "home" ? loc("in {currency}", { currency: home }) : loc("in each symbol's own currency");
    body.innerHTML = `<p class="cor-headline">${headline}</p>
      <p class="cor-note">${loc("A group is a set of symbols whose daily returns have an average correlation of {r} or more with each other (average linkage).", { r: num(THRESHOLD, 1) })}</p>
      <div class="cor-grid">
        <div class="cor-left">
          <div class="cor-scroll"><div class="cor-mx" id="corMx"></div></div>
          <div class="cor-legend" aria-hidden="true"><span>−1 ${loc("opposite")}</span><i></i><span>0 ${loc("unrelated")}</span><i class="pos"></i><span>+1 ${loc("in step")}</span></div>
        </div>
        <div class="cor-facts">
          <div class="cor-fact"><div class="lbl">${loc("Average correlation")}</div><div class="val">${num(a.average)}</div><div class="sub">${a.weighted ? loc("pairs weighted by holding value") : loc("every symbol counts the same")}</div></div>
          <div class="cor-fact"><div class="lbl">${loc("Most alike")}</div><div>${pair(a.most)}</div></div>
          <div class="cor-fact"><div class="lbl">${loc("Least alike")}</div><div>${pair(a.least)}</div></div>
          <div class="cor-fact"><div class="lbl">${loc("Groups")}</div><ol class="cor-groups">${groupsHtml}</ol></div>
        </div>
      </div>
      <p class="cor-note">${loc("Daily returns of closing prices {currency}, over {n} trading days from {from} to {to}. Only dates on which every symbol has a close are used, so a return can span another market's holiday or a weekend.", { currency: curText, n: a.days, from: dateText(a.dates[0]), to: dateText(a.dates.at(-1)) })}
      ${loc("Markets close at different hours: Asia's trading day ends before Europe's and the US's begins, so a move on the same date can show up a day later elsewhere, and correlations between far-apart markets read lower.")}
      ${loc("This is how closely the returns moved together in the past, not a forecast.")}</p>
      ${leftOut}${notes}<div class="cor-tip" id="corTip" hidden></div>`;
    matrix(body.querySelector("#corMx"), a, L);
  }

  // The matrix: rows and columns in group order, each group outlined, a cell's value on hover or
  // focus. One tab stop; the arrow keys move between cells.
  function matrix(el, a, L) {
    const n = a.order.length;
    const wrap = el.parentElement;
    const c = Math.max(12, Math.min(40, Math.floor((wrap.clientWidth - 76) / n)));
    el.style.setProperty("--c", `${c}px`);
    el.style.setProperty("--f", `${Math.min(12, Math.max(9, c * 0.72))}px`);
    const ord = a.order;
    // Strength by the square root of |r|, so the low values most pairs of shares have still differ
    // (0.1 shows at 32%, 0.25 at 50%, 0.5 at 71%); the legend uses the same stops.
    const color = (r) => (r == null ? "var(--cor-mid)" : `color-mix(in srgb, var(${r >= 0 ? "--cor-pos" : "--cor-neg"}) ${Math.round(Math.sqrt(Math.abs(r)) * 100)}%, var(--cor-mid))`);
    let cells = "";
    ord.forEach((i, y) => {
      cells += `<div role="row">`;
      ord.forEach((j, x) => {
        const r = a.matrix[i][j];
        const same = i === j;
        const text = same ? L(a.ids[i]) : `${L(a.ids[i])} ${loc("and")} ${L(a.ids[j])}: ${num(r)}`;
        cells += `<div role="gridcell" class="cor-c${same ? " same" : ""}" tabindex="${x + y === 0 ? 0 : -1}" data-x="${x}" data-y="${y}" aria-label="${text}" style="${same ? "" : `background:${color(r)}`}"></div>`;
      });
      cells += `</div>`;
    });
    let start = 0, boxes = "";
    for (const g of a.groups) {
      if (g.length > 1) boxes += `<div class="cor-box" style="left:${start * c}px;top:${start * c}px;width:${g.length * c}px;height:${g.length * c}px"></div>`;
      start += g.length;
    }
    el.innerHTML = `<div class="cor-corner"></div>
      <div class="cor-cols" aria-hidden="true">${ord.map((i) => `<span>${L(a.ids[i])}</span>`).join("")}</div>
      <div class="cor-rows" aria-hidden="true">${ord.map((i) => `<span>${L(a.ids[i])}</span>`).join("")}</div>
      <div class="cor-cells" role="grid" aria-label="${loc("Correlation matrix")}" aria-rowcount="${n}" aria-colcount="${n}">${cells}${boxes}</div>`;
    const tip = sec.querySelector("#corTip");
    const show = (cell) => {
      if (!cell) { tip.hidden = true; return; }
      const i = ord[+cell.dataset.y], j = ord[+cell.dataset.x];
      tip.innerHTML = i === j ? `<b>${L(a.ids[i])}</b>` : `<b>${L(a.ids[i])}</b> ${loc("and")} <b>${L(a.ids[j])}</b><span class="cor-num">${num(a.matrix[i][j])}</span>`;
      tip.hidden = false;
      const b = cell.getBoundingClientRect(), t = tip.getBoundingClientRect();
      let x = b.right + 8, y = b.top - 4;
      if (x + t.width > window.innerWidth - 8) x = Math.max(8, b.left - t.width - 8);
      if (y + t.height > window.innerHeight - 8) y = window.innerHeight - t.height - 8;
      tip.style.left = `${x}px`;
      tip.style.top = `${Math.max(8, y)}px`;
    };
    const grid = el.querySelector(".cor-cells");
    grid.addEventListener("mouseover", (e) => show(e.target.closest(".cor-c")));
    grid.addEventListener("mouseleave", () => { if (!grid.contains(document.activeElement)) show(null); });
    grid.addEventListener("focusin", (e) => show(e.target.closest(".cor-c")));
    grid.addEventListener("focusout", (e) => { if (!grid.contains(e.relatedTarget)) show(null); });
    grid.addEventListener("keydown", (e) => {
      const cell = e.target.closest(".cor-c");
      if (!cell) return;
      let x = +cell.dataset.x, y = +cell.dataset.y;
      const moves = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], Home: [-x, 0], End: [n - 1 - x, 0] };
      const m = moves[e.key];
      if (!m) { if (e.key === "Escape") show(null); return; }
      e.preventDefault();
      x = Math.max(0, Math.min(n - 1, x + m[0]));
      y = Math.max(0, Math.min(n - 1, y + m[1]));
      const next = grid.querySelector(`[data-x="${x}"][data-y="${y}"]`);
      cell.tabIndex = -1;
      next.tabIndex = 0;
      next.focus();
    });
  }

  const io = typeof IntersectionObserver !== "undefined"
    ? new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting) && !started) { started = true; io.disconnect(); compute(); } }, { rootMargin: "200px" })
    : null;

  async function loadLists() {
    try {
      const st = await api.get("/api/state");
      lists = st.watchlists || {};
    } catch { lists = {}; }
  }

  return {
    // The portfolio's holdings: [{ id, label, weight, priced }] (weight: the value in the home
    // currency, or the cost until its price loads). Redraws only when the symbols, or which of them
    // have a price, change, so the minute's price refresh leaves it alone.
    async holdings(list, { sample: isSample = false } = {}) {
      const key = `${isSample}|${list.map((h) => `${h.id}${h.priced ? "+" : ""}`).sort().join(",")}`;
      mine = list;
      sample = isSample;
      if (key === lastKey) return;
      lastKey = key;
      ready ||= loadLists();
      await ready;
      if (!frame()) return;
      if (started) compute();
      else if (io) io.observe(sec);
      else { started = true; compute(); }
    },
  };
}
