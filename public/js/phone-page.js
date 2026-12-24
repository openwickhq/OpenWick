// The phone view (lib/phone-wifi.js serves it on this computer's private network address, Settings →
// Phone on Wi-Fi): your watchlists with prices and today's move, a symbol's price, small chart and
// why-it-moved facts, the alerts that went off, and a portfolio summary. It only reads: nothing
// here can change anything on the computer. Before the phone is paired it shows the pairing form;
// the code can come in the address (#12345678, from the QR code), which is never sent to a server.
import { loc, lang } from "./i18n.js";

const app = document.getElementById("app");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const st = { tab: "lists", lists: null, list: null, quotes: {}, alerts: null, pf: null, sym: null, at: null, err: "", pairing: false };

class NeedsPairing extends Error {}
const unreachable = () => loc("Couldn't reach OpenWick on your computer. Is it still running?");
async function get(url) {
  let r;
  try {
    r = await fetch(url, { cache: "no-store", credentials: "same-origin" });
  } catch {
    throw new Error(unreachable());
  }
  if (r.status === 401) throw new NeedsPairing();
  if (r.status === 503) throw new Error(loc("Phone access is off on your computer."));
  if (!r.ok) throw new Error(unreachable());
  return r.json();
}

// ---------- numbers ----------
const SIGNS = { USD: "$", USDT: "$", USDC: "$", FDUSD: "$", INR: "₹", GBP: "£", JPY: "¥", EUR: "€", HKD: "HK$" };
function num(v) {
  if (v == null || !Number.isFinite(v)) return "—";
  const a = Math.abs(v), d = a >= 100 ? 2 : a >= 1 ? 4 : a >= 0.01 ? 6 : 8;
  return v.toLocaleString(lang, { minimumFractionDigits: Math.min(d, 2), maximumFractionDigits: d });
}
function price(v, cur) {
  const t = num(v);
  if (t === "—" || !cur) return t;
  if (cur === "GBX") return `${t}p`;
  return SIGNS[cur] ? `${SIGNS[cur]}${t}` : `${t} ${cur}`;
}
function money(v, cur) {
  if (v == null || !Number.isFinite(v)) return "—";
  try {
    return v.toLocaleString(lang, { style: "currency", currency: cur, maximumFractionDigits: 0 });
  } catch {
    return `${Math.round(v).toLocaleString(lang)} ${cur}`;
  }
}
const signedMoney = (v, cur) => (v == null || !Number.isFinite(v) ? "—" : `${v >= 0 ? "+" : "−"}${money(Math.abs(v), cur)}`);
const pct = (v) => (v == null || !Number.isFinite(v) ? "—" : Math.abs(v) < 0.005 ? "0.00%" : `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}%`);
const cls = (v) => (v == null || !Number.isFinite(v) ? "" : v >= 0 ? "up" : "down");
const when = (t) => (t ? new Date(t).toLocaleString(lang, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

// ---------- the page ----------
const foot = () => `<footer class="pw-foot">${esc(loc("A read-only view of OpenWick on your computer. Prices can be delayed."))}${st.at && !st.pairing ? ` ${esc(loc("Updated {time}", { time: new Date(st.at).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }) }))}` : ""}</footer>`;
function frame(body) {
  const tab = (id, label) => `<button class="pw-tab${st.tab === id && !st.sym ? " on" : ""}" data-tab="${id}">${esc(label)}</button>`;
  app.innerHTML =
    `<header class="pw-top"><img src="/img/logo.svg" alt=""><b>OpenWick</b><span class="pw-ro">${esc(loc("Read-only"))}</span></header>` +
    `<nav class="pw-tabs">${tab("lists", loc("Watchlists"))}${tab("alerts", loc("Alerts"))}${tab("portfolio", loc("Portfolio"))}</nav>` +
    `<section class="pw-view">${body}</section>` + foot();
}
const loading = () => `<p class="pw-muted">${esc(loc("Loading…"))}</p>`;
const problem = (m) => `<p class="pw-err">${esc(m)}</p>`;

function listsView() {
  if (!st.lists) return st.err ? problem(st.err) : loading();
  if (!st.lists.lists.length) return `<p class="pw-muted">${esc(loc("You have no watchlists yet."))}</p>`;
  const L = st.lists.lists.find((l) => l.name === st.list) || st.lists.lists[0];
  const chips = st.lists.lists.length > 1 ? `<div class="pw-chips">${st.lists.lists.map((l) => `<button class="pw-chip${l === L ? " on" : ""}" data-list="${esc(l.name)}">${esc(l.name)}</button>`).join("")}</div>` : "";
  const rows = L.rows.map((r) => {
    if (r.section) return `<div class="pw-sec">${esc(r.section)}</div>`;
    const q = st.quotes[r.symbol] || {};
    return `<button class="pw-row" data-sym="${esc(r.symbol)}"><span class="pw-l">${esc(r.label)}</span><span class="pw-p">${esc(price(q.price, q.cur))}</span><span class="pw-c ${cls(q.changePct)}">${esc(pct(q.changePct))}</span></button>`;
  }).join("");
  return chips + (L.rows.length ? `<div class="pw-card pw-list">${rows}</div>` : `<p class="pw-muted">${esc(loc("This watchlist is empty."))}</p>`) + (st.err ? problem(st.err) : "");
}

// The why-it-moved sentence, as on the chart's card (move-card.js), from the market's move alone.
function sentence(s) {
  const m = s.move, b = m?.bench;
  if (!m || !b) return "";
  const vars = { symbol: s.label, index: b.name, pct: pct(b.pct) };
  if (b.self) return m.verdict === "normal" ? loc("A normal-sized move for {symbol}.", vars) : loc("{symbol} is the benchmark its market is compared with.", vars);
  if (m.verdict === "normal") return b.pct != null ? loc("A normal-sized move for {symbol}. {index} moved {pct} at the same time.", vars) : loc("A normal-sized move for {symbol}.", vars);
  if (b.pct == null) return loc("No {index} bar for this time, so the market can't be compared.", vars);
  return {
    market: loc("It moved with its market: {index} moved {pct} at the same time.", vars),
    "partly-market": loc("Partly with its market: {index} moved {pct} at the same time.", vars),
    own: loc("Mostly its own move: {index} moved only {pct} at the same time.", vars),
    against: loc("Against its market: {index} moved {pct} at the same time.", vars),
  }[m.verdict] || "";
}

function chart(closes) {
  if (!(closes?.length >= 2)) return "";
  const v = closes.map((c) => c[1]), lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  const pts = v.map((y, i) => `${((i / (v.length - 1)) * 300).toFixed(1)},${(112 - ((y - lo) / span) * 104).toFixed(1)}`).join(" ");
  return `<svg class="pw-chart ${cls(v.at(-1) - v[0])}" viewBox="0 0 300 116" preserveAspectRatio="none" aria-hidden="true"><polyline points="${pts}" vector-effect="non-scaling-stroke"/></svg>` +
    `<p class="pw-muted pw-small">${esc(loc("Last three months, daily closes"))}</p>`;
}

function symbolView() {
  const s = st.sym;
  const back = `<button class="pw-back" data-back>${esc(loc("Back"))}</button>`;
  if (s.loading) return back + loading();
  if (s.error) return back + problem(s.error);
  const m = s.move;
  const row = (label, p, extra) => `<div class="pw-mrow"><span>${esc(label)}</span><b class="${cls(p)}">${esc(pct(p))}</b><small>${esc(extra || "")}</small></div>`;
  const say = sentence(s);
  const facts = m
    ? `<div class="pw-card pw-why"><h2>${esc(loc("Why did it move?"))}</h2><p class="pw-muted pw-small">${esc(new Date(m.time * 1000).toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }))}</p>` +
      row(s.label, m.pct, [m.x != null ? loc("{x}× its usual move", { x: m.x.toFixed(1) }) : "", m.vol != null && m.vol >= 1.5 ? loc("volume {v}× average", { v: m.vol.toFixed(1) }) : ""].filter(Boolean).join(" · ")) +
      (m.bench && !m.bench.self && m.bench.pct != null ? row(m.bench.name, m.bench.pct, m.bench.x != null ? loc("{x}× its usual move", { x: m.bench.x.toFixed(1) }) : "") : "") +
      (say ? `<p class="pw-say">${esc(say)}</p>` : "") +
      (s.headlines.length ? `<h3>${esc(loc("In the news then"))}</h3>${s.headlines.map((n) => `${n.url ? `<a class="pw-hl" href="${esc(n.url)}" target="_blank" rel="noopener noreferrer">` : `<div class="pw-hl">`}${esc(n.title)}<small>${esc([n.source, when(n.time)].filter(Boolean).join(" · "))}</small>${n.url ? "</a>" : "</div>"}`).join("")}` : "") +
      `<p class="pw-muted pw-small">${esc(loc("What moved at the same time, not what caused it."))}</p></div>`
    : "";
  return back +
    `<h1 class="pw-h">${esc(s.label)}</h1>${s.name && s.name !== s.label ? `<p class="pw-muted">${esc(s.name)}</p>` : ""}` +
    `<div class="pw-big">${esc(price(s.price, s.cur))} <span class="${cls(s.changePct)}">${esc(pct(s.changePct))}</span></div>` +
    chart(s.closes) + facts;
}

function alertsView() {
  if (!st.alerts) return st.err ? problem(st.err) : loading();
  if (!st.alerts.events.length) return `<p class="pw-muted">${esc(loc("No alerts have gone off yet."))}</p>`;
  return `<div class="pw-card pw-list">${st.alerts.events.map((e) =>
    `<div class="pw-alert"><span>${esc(e.text)}</span><small>${esc([e.label, when(e.at)].filter(Boolean).join(" · "))}</small></div>`).join("")}</div>`;
}

function portfolioView() {
  const p = st.pf;
  if (!p) return st.err ? problem(st.err) : loading();
  if (!p.count) return `<p class="pw-muted">${esc(loc("No holdings yet. Add them on the Portfolio page on your computer."))}</p>`;
  const card = (label, value, sub = "", c = "") => `<div class="pw-card pw-kpi"><span>${label}</span><b class="${c}">${esc(value)}</b><small>${esc(sub)}</small></div>`;
  return `<div class="pw-kpis">` +
    card(esc(loc("Current value")), money(p.value, p.base), [loc("{n} holdings", { n: p.count }), p.unpriced ? loc("{n} without a price yet", { n: p.unpriced }) : ""].filter(Boolean).join(" · ")) +
    card(esc(loc("Today")), signedMoney(p.day, p.base), pct(p.dayPct), cls(p.day)) +
    card(loc("Total P&amp;L"), signedMoney(p.pnl, p.base), pct(p.pnlPct), cls(p.pnl)) +
    card(esc(loc("Invested")), money(p.invested, p.base), loc("quantity × average price")) +
    `</div><div class="pw-card pw-list">${p.holdings.map((h) =>
      `<button class="pw-row" data-sym="${esc(h.symbol)}"><span class="pw-l">${esc(h.label)}<small>${esc(money(h.value, p.base))}</small></span><span class="pw-p">${esc(price(h.price, h.cur))}</span><span class="pw-c ${cls(h.dayPct)}">${esc(pct(h.dayPct))}</span></button>`).join("")}</div>`;
}

function draw() {
  if (st.pairing) return;
  frame(st.sym ? symbolView() : st.tab === "alerts" ? alertsView() : st.tab === "portfolio" ? portfolioView() : listsView());
}

// ---------- loading ----------
async function guard(fn) {
  try {
    await fn();
    st.err = "";
  } catch (e) {
    if (e instanceof NeedsPairing) return showPair();
    st.err = e.message;
  }
  draw();
}
async function loadQuotes() {
  const L = st.lists?.lists.find((l) => l.name === st.list) || st.lists?.lists[0];
  if (!L) return;
  st.quotes = { ...st.quotes, ...(await get(`/api/quotes?list=${encodeURIComponent(L.name)}`)) };
  st.at = Date.now();
}
async function loadLists() {
  st.lists = await get("/api/lists");
  st.list ||= st.lists.active;
  draw();
  await loadQuotes();
}
async function openSymbol(symbol) {
  st.sym = { loading: true };
  draw();
  scrollTo(0, 0);
  try {
    const s = await get(`/api/symbol?symbol=${encodeURIComponent(symbol)}`);
    if (st.sym?.loading) st.sym = s;
  } catch (e) {
    if (e instanceof NeedsPairing) return showPair();
    st.sym = { error: e.message };
  }
  draw();
}
const loaders = {
  lists: loadLists,
  alerts: async () => { st.alerts = await get("/api/alerts"); st.at = Date.now(); },
  portfolio: async () => { st.pf = await get("/api/portfolio"); st.at = Date.now(); },
};

app.addEventListener("click", (e) => {
  const t = e.target.closest("[data-tab], [data-list], [data-sym], [data-back]");
  if (!t) return;
  if (t.dataset.tab) {
    st.tab = t.dataset.tab;
    st.sym = null;
    st.err = "";
    draw();
    guard(loaders[st.tab]);
  } else if (t.dataset.list) {
    st.list = t.dataset.list;
    draw();
    guard(loadQuotes);
  } else if (t.dataset.sym) openSymbol(t.dataset.sym);
  else if (t.dataset.back != null) {
    st.sym = null;
    draw();
  }
});

// Fresh prices every 20 seconds while the page is on screen.
setInterval(() => {
  if (document.visibilityState !== "visible" || st.pairing || st.sym) return;
  if (st.tab === "lists" && st.lists) guard(loadQuotes);
}, 20000);

// ---------- pairing ----------
function showPair(msg = "") {
  st.pairing = true;
  const fromLink = location.hash.slice(1).replace(/\D/g, "");
  app.innerHTML =
    `<header class="pw-top"><img src="/img/logo.svg" alt=""><b>OpenWick</b></header>` +
    `<section class="pw-view"><div class="pw-card pw-pair"><h1 class="pw-h">${esc(loc("Pair this phone"))}</h1>` +
    `<p class="pw-muted">${esc(loc("Type the 8-digit code shown on your computer in OpenWick, Settings → Phone on Wi-Fi."))}</p>` +
    `<form id="pairForm"><input id="pairCode" inputmode="numeric" autocomplete="one-time-code" maxlength="9" aria-label="${esc(loc("Pairing code"))}" value="${esc(fromLink.slice(0, 8))}"><button class="pw-btn" type="submit">${esc(loc("Pair"))}</button></form>` +
    (msg ? problem(msg) : "") + `</div></section>` + foot();
  document.getElementById("pairForm").onsubmit = (e) => {
    e.preventDefault();
    pair(document.getElementById("pairCode").value);
  };
}
async function pair(code) {
  let r;
  try {
    r = await fetch("/pair", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: String(code).replace(/\s+/g, "") }), credentials: "same-origin" });
  } catch {
    return showPair(unreachable());
  }
  history.replaceState(null, "", "/"); // the code is spent either way
  if (r.ok) {
    st.pairing = false;
    return guard(loadLists);
  }
  const err = (await r.json().catch(() => ({}))).error;
  showPair(err === "wait" ? loc("Too many wrong codes from this phone. Wait 10 minutes, then try again.")
    : err === "full" ? loc("This computer already has {n} paired phones. Forget one in Settings → Phone on Wi-Fi first.", { n: 10 })
    : err === "off" ? loc("Phone access is off on your computer.")
    : loc("That code didn't work. Codes last 10 minutes and work once: make a new one in Settings → Phone on Wi-Fi on your computer."));
}

// A code link opened while the pairing form is already on screen.
addEventListener("hashchange", () => {
  const c = location.hash.slice(1).replace(/\D/g, "");
  if (st.pairing && /^\d{8}$/.test(c)) pair(c);
});

// ---------- start ----------
// A phone that is paired already ignores a code in the address; one that isn't uses it at once.
(async () => {
  const linkCode = location.hash.slice(1).replace(/\D/g, "");
  try {
    await loadLists();
    if (location.hash) history.replaceState(null, "", "/");
  } catch (e) {
    if (e instanceof NeedsPairing) return /^\d{8}$/.test(linkCode) ? pair(linkCode) : showPair();
    st.err = e.message;
  }
  draw();
})();
