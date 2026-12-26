// Weekly review (/review): one week, Monday to Sunday in this computer's time zone, worked out from
// prices and your own data: the portfolio's value change, the watchlist's moves (each with the
// why-it-moved card), the six markets' benchmarks and Bitcoin, the journal's trades, the notes written,
// and the next week's calendar for your markets. Each part is left out when it has nothing. It opens on
// the last finished week (week-review.js defaultWeek); the arrows go back a year. "Save image" draws
// the review on a canvas (PNG), "Copy image" puts that picture on the clipboard (as text where the
// browser can't copy pictures). A summary line on top puts the week in a sentence or two, from the same numbers; no advice.
import { api, esc, fmtPct, ticker, download } from "./api.js";
import { $, mountSite, badge, pageUrl, cls } from "./site.js";
import { loc, lang } from "./i18n.js";
import { country, countryCode, placeName } from "./country.js";
import { currencyOf } from "./currency.js";
import { currencySign, countryByCode } from "../lib/markets.js";
import { BENCHMARKS, DAY_ORDER, benchmarkOf } from "./move-facts.js";
import { openDailyMoveCard, openMoveCardFor } from "./move-card.js";
import * as W from "./week-review.js";

await mountSite("review");
try { localStorage.setItem("ow.reviewSeen", String(Date.now())); } catch { /* the home page line stays */ }

const BASE = country().cur;
const NOW = () => new Date();
const BACK = 52; // weeks the arrows go back
const WL_MAX = 60, WL_SHOWN = 12, HOLD_MAX = 150;
const latest = W.weekOf(NOW());
let week = W.weekFromKey(new URLSearchParams(location.search).get("week")) || W.defaultWeek(NOW());
if (week.start > latest.start) week = latest;

// ---------- formatting ----------
const NUM_LANG = (cur) => (cur === "INR" ? "en-IN" : lang);
const money = (v, cur = BASE, signed = false) => {
  if (v == null || !Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  const body = `${currencySign(cur)}${a.toLocaleString(NUM_LANG(cur), { maximumFractionDigits: a >= 100 ? 0 : 2 })}`;
  return signed ? `${v > 0.004 ? "+" : v < -0.004 ? "−" : ""}${body}` : body;
};
const fmtR = (r) => (r == null || !Number.isFinite(r) ? "—" : `${r >= 0 ? "+" : "−"}${Math.abs(r).toFixed(2)}R`);
const label = (s) => ticker(s).replace(/\.(NS|BO)$/, "");
const rangeText = (w) => new Intl.DateTimeFormat(lang, { day: "numeric", month: "short", year: "numeric" }).formatRange(w.start, new Date(w.end.getTime() - 12 * 3600e3));
const dayHead = (key) => {
  const t = new Date(`${key}T00:00:00Z`);
  return { wd: t.toLocaleDateString(lang, { weekday: "short", timeZone: "UTC" }), d: t.toLocaleDateString(lang, { day: "numeric", month: "short", timeZone: "UTC" }) };
};
const level = (x) => (x >= 3 ? 3 : x >= 2 ? 2 : x >= 1 ? 1 : 0);
const go = (href, text) => `<a class="go sm" href="${esc(href)}"><span>${esc(text)}</span><svg class="go-ar" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M12.5 6.5 18 12l-5.5 5.5" /></svg></a>`;

// ---------- data ----------
// Daily bars per symbol, loaded once (about two years), six at a time.
const barsCache = new Map();
let running = 0;
const waiting = [];
const slot = () => (running < 6 ? (running++, Promise.resolve()) : new Promise((r) => waiting.push(r)));
const free = () => (waiting.length ? waiting.shift()() : running--);
function barsOf(sym) {
  if (!barsCache.has(sym))
    barsCache.set(sym, slot().then(() => api.candles(sym, "1D", 500)).then((r) => r.candles || [], () => []).finally(free));
  return barsCache.get(sym);
}
const own = { state: null, portfolio: null, journal: null, notes: null, setup: null, events: null };
const ok = (p) => p.catch(() => null);
async function loadOwn() {
  const [state, portfolio, journal, notes, setup] = await Promise.all([
    ok(api.get("/api/state")), ok(api.get("/api/portfolio")), ok(api.get("/api/journal")), ok(api.get("/api/notes")), ok(api.get("/api/setup")),
  ]);
  Object.assign(own, { state: state || {}, portfolio: portfolio || { holdings: [] }, journal: journal || {}, notes: notes?.notes || [], setup: setup || {} });
}
// Your markets: the ones ticked in the setup, or the one picked in the top bar.
const myMarkets = () => {
  const c = (own.setup?.countries || []).filter((x) => countryByCode[x]?.ex);
  return c.length ? c : [countryCode()];
};
let eventsP = null;
async function loadEvents() {
  const lists = await Promise.all(myMarkets().map((c) =>
    api.get(c === "IN" ? "/api/calendar" : `/api/calendar?country=${c}`).then((rows) => (rows || []).map((r) => ({ ...r, market: c })), () => [])));
  own.events = lists.flat();
}
const watchSymbols = () => [...new Set(Object.values(own.state?.watchlists || {}).flat().filter((s) => typeof s === "string" && !s.startsWith("###")))].slice(0, WL_MAX);
// Portfolio rows as the portfolio page keeps them: Indian holdings as plain NSE symbols, others as the
// chart's (US:AAPL, YAHOO:SHEL.L). London prices are in pence.
const chartSym = (s) => (s.includes(":") ? s : `YAHOO:${s}.NS`);
const holdings = () => (own.portfolio?.holdings || []).slice(0, HOLD_MAX).map((h) => {
  const symbol = chartSym(h.symbol), c = currencyOf(symbol);
  return { symbol, qty: h.qty, unit: c === "GBX" ? 0.01 : 1, cur: c === "GBX" ? "GBP" : c || "INR" };
});

// ---------- the parts ----------
// Each part gives its HTML and, for the picture and the copied text, a title and lines of
// [left, right, signed number for the colour].
const parts = {};
const BENCH = DAY_ORDER.map((code) => ({ code, ...BENCHMARKS[code] }));

async function portfolioPart(w) {
  const hs = holdings();
  if (!hs.length) return null;
  const curs = [...new Set(hs.map((h) => h.cur))].filter((c) => c !== BASE);
  const [bars, fx] = await Promise.all([
    Promise.all(hs.map((h) => barsOf(h.symbol).then((b) => [h.symbol, b]))).then(Object.fromEntries),
    Promise.all(curs.map((c) => barsOf(`YAHOO:${c}${BASE}=X`).then((b) => [c, b]))).then(Object.fromEntries),
  ]);
  const r = W.portfolioWeek(hs, bars, fx, w, BASE);
  if (!r.rows.length) return null;
  // Against the home market's benchmark, and the holdings that moved the total most.
  const bench = BENCHMARKS[countryCode()];
  const bm = bench ? W.weekMove(await barsOf(bench.symbol), w) : null;
  const diff = bm && r.pct != null ? r.pct - bm.pct : null;
  const vs = diff != null ? `${esc(loc("{index} the same week: {pct}", { index: bench.name, pct: fmtPct(bm.pct) }))} · <span class="${cls(diff)}">${esc(loc(diff >= 0 ? "ahead by {n} points" : "behind by {n} points", { n: Math.abs(diff).toFixed(1) }))}</span>` : "";
  const movers = r.rows.length > 1 ? loc("Moved most by {list}", { list: r.rows.slice(0, 3).map((x) => `${label(x.symbol)} ${money(x.change, BASE, true)}`).join(", ") }) : "";
  const left = (own.portfolio.holdings.length - hs.length) + r.missing.length;
  const rows = r.rows.slice(0, 8).map((x) =>
    `<a class="hw-row wr-row" href="${esc(pageUrl(x.symbol))}">${badge(x.symbol, label(x.symbol))}<span class="hw-name"><b>${esc(label(x.symbol))}</b><small>${esc(money(x.end))}</small></span><span class="wr-amt ${cls(x.change)}">${esc(money(x.change, BASE, true))}</span><span class="hw-ch ${cls(x.pct)}">${fmtPct(x.pct)}</span></a>`).join("");
  return {
    title: loc("Your portfolio"),
    html: `<div class="panel wr-pf"><div class="wr-big"><b class="${cls(r.change)}">${esc(money(r.change, BASE, true))}</b><span class="hw-ch ${cls(r.pct)}">${fmtPct(r.pct)}</span></div>
      <div class="wr-sub">${esc(loc("Value at the end of the week: {value}", { value: money(r.end) }))}</div>
      ${vs ? `<div class="wr-sub">${vs}</div>` : ""}${movers ? `<div class="wr-sub">${esc(movers)}</div>` : ""}
      <div class="hw-rows">${rows}</div>
      <p class="wr-note">${esc(loc("Your holdings as they are now, at the closing prices and exchange rates of both weeks. Buys and sells during the week aren't counted."))}${left ? ` ${esc(loc(left === 1 ? "1 holding without a price is left out." : "{n} holdings without a price are left out.", { n: left }))}` : ""}</p></div>`,
    facts: { pct: r.pct, bench: bm ? { name: bench.name, pct: bm.pct } : null },
    lines: [[loc("Change in value"), `${money(r.change, BASE, true)} (${fmtPct(r.pct)})`, r.change], [loc("Value at the end of the week"), money(r.end)],
      ...(bm ? [[bench.name, fmtPct(bm.pct), bm.pct]] : []),
      ...r.rows.slice(0, 5).map((x) => [label(x.symbol), `${money(x.change, BASE, true)} (${fmtPct(x.pct)})`, x.change])],
  };
}

let wlOpen = false, wlRows = [];
async function watchlistPart(w) {
  const syms = watchSymbols();
  if (!syms.length) return null;
  const bars = Object.fromEntries(await Promise.all(syms.map((s) => barsOf(s).then((b) => [s, b]))));
  wlRows = W.watchlistMoves(syms, bars, w);
  if (!wlRows.length) return null;
  const shown = wlOpen ? wlRows : wlRows.slice(0, WL_SHOWN);
  const rows = shown.map(({ symbol, m }, k) =>
    `<div class="hw-row sn-row"><a class="sn-sym" href="${esc(pageUrl(symbol))}">${badge(symbol, label(symbol))}<span class="hw-name"><b>${esc(label(symbol))}</b><small>${esc(m.x != null ? loc("{x}× its usual weekly move", { x: m.x.toFixed(1) }) : "")}</small></span></a><span class="hw-ch ${cls(m.pct)}">${fmtPct(m.pct)}</span><button class="why-btn" data-wl="${k}" title="${esc(loc("Why did it move?"))}">${esc(loc("Why?"))}</button></div>`).join("");
  const up = wlRows.filter((r) => r.m.pct > 0).length, down = wlRows.filter((r) => r.m.pct < 0).length;
  // Each symbol against its own market's benchmark over the same week.
  const benchSyms = [...new Set(wlRows.map((x) => benchmarkOf(x.symbol)).filter((b) => b && !b.self).map((b) => b.symbol))];
  const benchMoves = new Map(await Promise.all(benchSyms.map(async (b) => [b, W.weekMove(await barsOf(b), w)])));
  const vs = W.beatMarket(wlRows, benchmarkOf, (b) => benchMoves.get(b) || null);
  return {
    title: loc("Your watchlist"),
    small: `${loc("{n} up", { n: up })} · ${loc("{n} down", { n: down })}${vs.of ? ` · ${loc("{n} of {m} beat their market", { n: vs.beat, m: vs.of })}` : ""}`,
    facts: vs,
    html: `<div class="panel hw-list"><div class="hw-rows">${rows}</div>${wlRows.length > WL_SHOWN ? `<div class="hw-more"><button class="hw-toggle" id="wrWlMore">${esc(wlOpen ? loc("Show less") : loc("Show all {n}", { n: wlRows.length }))}</button></div>` : ""}</div>`,
    lines: wlRows.slice(0, 8).map(({ symbol, m }) => [label(symbol), fmtPct(m.pct), m.pct]),
  };
}

let benchRows = [];
async function marketsPart(w) {
  const series = await Promise.all(BENCH.map((b) => barsOf(b.symbol)));
  benchRows = BENCH.map((b, k) => ({ b, week: W.weekMove(series[k], w), days: new Map(W.dayMoves(series[k], w).map((d) => [d.key, d])) }));
  if (!benchRows.some((r) => r.week)) return null;
  const keys = w.days.filter((d) => benchRows.some((r) => r.days.has(d)));
  const head = keys.map((d) => { const h = dayHead(d); return `<th><small>${esc(h.wd)}</small>${esc(h.d)}</th>`; }).join("");
  const body = benchRows.map((r, k) => {
    const cells = keys.map((d) => {
      const m = r.days.get(d);
      return m ? `<td><button class="wb-p ${m.pct >= 0 ? "up" : "down"} l${level(m.x ?? 0)}" data-day="${k}" data-t="${m.time}" title="${esc(m.x != null ? loc("{x}× its usual move", { x: m.x.toFixed(1) }) : "")}">${fmtPct(m.pct)}</button></td>` : `<td class="wb-none">—</td>`;
    }).join("");
    const wk = r.week ? `<button class="wb-p wr-wk ${r.week.pct >= 0 ? "up" : "down"} l${level(r.week.x ?? 0)}" data-wk="${k}" title="${esc(r.week.x != null ? loc("{x}× its usual weekly move", { x: r.week.x.toFixed(1) }) : "")}">${fmtPct(r.week.pct)}</button>` : "—";
    return `<tr><th class="l" scope="row"><b>${esc(r.b.name)}</b></th>${cells}<td class="wr-wkc">${wk}</td></tr>`;
  }).join("");
  return {
    title: loc("Markets"),
    small: loc("Each market's benchmark and Bitcoin"),
    html: `<div class="panel wb-wrap"><table class="wb"><thead><tr><th class="l">${esc(loc("Market"))}</th>${head}<th class="wr-wkc">${esc(loc("Week"))}</th></tr></thead><tbody>${body}</tbody></table></div>`,
    lines: benchRows.filter((r) => r.week).map((r) => [r.b.name, fmtPct(r.week.pct), r.week.pct]),
  };
}

async function journalPart(w) {
  const doc = own.journal;
  if (!doc?.fills?.length) return null;
  const j = W.journalWeek(doc, w);
  const s = j.stats;
  if (!s.trades && !j.opened) return null;
  // P&L in one currency, at today's rates (as the journal page shows it); per currency while a rate is missing.
  const base = W.journalBase(j.rows, j.settings);
  const before = W.journalBefore(doc, w), ins = W.journalInsights(doc, j, w);
  const curs = [...new Set([s.byCur, before.last?.byCur, before.four?.byCur, ...Object.values(ins.days).map((d) => d.net)].flatMap((o) => Object.keys(o || {})))].filter((c) => c !== base);
  const rates = { [base]: 1 };
  if (curs.length) {
    try {
      const q = await api.quotes(curs.map((c) => `YAHOO:${c}${base}=X`));
      for (const c of curs) if (q?.[`YAHOO:${c}${base}=X`]?.price > 0) rates[c] = q[`YAHOO:${c}${base}=X`].price;
    } catch { /* per currency */ }
  }
  const inBase = (byCur, pick = (v) => v.net) => (byCur && Object.keys(byCur).every((c) => c in rates) ? Object.entries(byCur).reduce((a, [c, v]) => a + pick(v) * rates[c], 0) : null);
  const net = inBase(s.byCur);
  // Green days: by R when the day's trades have one, else by P&L at today's rates.
  const dayVals = Object.values(ins.days).map((d) => (d.r ? d.r : inBase(d.net, (v) => v)));
  const green = dayVals.filter((v) => v > 0).length;
  // This week against last week and the average of the four before it.
  const cmp = (now, last, avg, fmt) => {
    if (now == null || (last == null && avg == null)) return "";
    const arrow = last == null ? "" : `<i class="${cls(now - last)}">${now > last ? "▲" : now < last ? "▼" : "="}</i> `;
    const bits = [last != null ? loc("Last week {v}", { v: fmt(last) }) : "", avg != null ? loc("4-week average {v}", { v: fmt(avg) }) : ""].filter(Boolean);
    return `<small class="wr-cmp">${arrow}${esc(bits.join(" · "))}</small>`;
  };
  const pctText = (v) => `${Math.round(v * 100)}%`;
  const L = before.last, F = before.four;
  const cmpWin = s.trades && s.winRate != null ? cmp(s.winRate, L?.winRate ?? null, F?.winRate ?? null, pctText) : "";
  const cmpR = s.trades ? cmp(s.totalR, L ? L.totalR : null, F ? F.totalR / 4 : null, fmtR) : "";
  const lastNet = L ? inBase(L.byCur) : null, fourNet = F ? inBase(F.byCur) : null;
  const cmpNet = s.trades && net != null ? cmp(net, lastNet, fourNet != null ? fourNet / 4 : null, (v) => money(v, base, true)) : "";
  const pnl = net != null ? money(net, base, true) : Object.entries(s.byCur).map(([c, v]) => money(v.net, c, true)).join(" · ") || "—";
  const winRate = s.winRate == null ? "—" : `${Math.round(s.winRate * 100)}%`;
  const kpi = (k, v, c = "", extra = "") => `<div class="wr-kpi"><span>${esc(k)}</span><b class="${c}">${esc(v)}</b>${extra}</div>`;
  const tradeText = (x) => `${label(x.trade.sym)} · ${x.trade.side > 0 ? loc("Long") : loc("Short")}`;
  const tradeRow = (head, x) => `<div class="wr-li"><span class="wr-k">${esc(head)}</span><span class="wr-v">${esc(tradeText(x))}</span><b class="${cls(x.r ?? x.trade.net)}">${esc(x.r != null ? fmtR(x.r) : money(x.trade.net, x.trade.cur, true))}</b></div>`;
  // Mistake tags are your own words (Settings in the journal), shown as written.
  const setupRow = (head, g) => `<div class="wr-li"><span class="wr-k">${esc(head)}</span><span class="wr-v">${esc(g.key)} <small>${esc(loc(g.trades === 1 ? "1 trade" : "{n} trades", { n: g.trades }))}</small></span><b class="${cls(g.totalR)}">${esc(fmtR(g.totalR))}</b></div>`;
  const MOOD = { good: loc("Good day"), ok: loc("OK"), bad: loc("Off day") };
  const dayNotes = ins.notes.map((d) => { const h = dayHead(d.key); return `<div class="wr-li wr-day"><span class="wr-k">${esc(`${h.wd} ${h.d}`)}</span><span class="wr-v">${d.mood ? `<b class="wr-mood">${esc(MOOD[d.mood] || d.mood)}</b> ` : ""}${esc(d.note || "")}</span></div>`; }).join("");
  const mistakes = j.mistakes.map((m) => `<div class="wr-li"><span class="wr-v">${esc(m.key)}</span><span class="wr-k">${esc(loc(m.trades === 1 ? "1 trade" : "{n} trades", { n: m.trades }))}</span><b class="${cls(m.totalR)}">${esc(fmtR(m.totalR))}</b></div>`).join("");
  return {
    title: loc("Your journal"),
    small: loc(j.opened === 1 ? "1 trade opened" : "{n} trades opened", { n: j.opened }),
    head: go("/journal", loc("Open the journal")),
    html: `<div class="panel wr-jn"><div class="wr-kpis">${kpi(loc("Trades closed"), String(s.trades))}${kpi(loc("Green days"), s.trades ? `${green} / ${dayVals.length}` : "—")}${kpi(loc("Win rate"), winRate, "", cmpWin)}${kpi(loc("P&L"), pnl, cls(net), cmpNet)}${kpi(loc("Average R"), fmtR(s.expectancy), cls(s.expectancy))}${kpi(loc("Total R"), s.trades ? fmtR(s.totalR) : "—", cls(s.totalR), cmpR)}</div>
      ${s.trades ? `<div class="wr-cols"><div>${j.best ? tradeRow(loc("Best trade"), j.best) : ""}${j.worst ? tradeRow(loc("Worst trade"), j.worst) : ""}${ins.bestSetup ? setupRow(loc("Best setup"), ins.bestSetup) : ""}${ins.worstSetup ? setupRow(loc("Worst setup"), ins.worstSetup) : ""}</div>${mistakes || ins.mistakeCost != null ? `<div><div class="wr-h3">${esc(loc("Mistake tags"))}</div>${mistakes}${ins.mistakeCost != null ? `<div class="wr-li wr-cost"><span class="wr-v">${esc(loc("Mistakes cost"))}</span><b class="${cls(ins.mistakeCost)}">${esc(fmtR(ins.mistakeCost))}</b></div>` : ""}</div>` : ""}</div>` : ""}
      ${dayNotes ? `<div class="wr-days"><div class="wr-h3">${esc(loc("Day notes"))}</div>${dayNotes}</div>` : ""}</div>`,
    facts: { trades: s.trades, green, days: dayVals.length, cost: ins.mistakeCost },
    lines: [[loc("Trades closed"), String(s.trades)], ...(s.trades ? [[loc("Green days"), `${green} / ${dayVals.length}`]] : []), [loc("Win rate"), winRate], [loc("P&L"), pnl, net], [loc("Average R"), fmtR(s.expectancy), s.expectancy],
      ...(ins.bestSetup ? [[`${loc("Best setup")}: ${ins.bestSetup.key}`, fmtR(ins.bestSetup.totalR), ins.bestSetup.totalR]] : []),
      ...(ins.mistakeCost != null ? [[loc("Mistakes cost"), fmtR(ins.mistakeCost), ins.mistakeCost]] : []),
      ...j.mistakes.slice(0, 4).map((m) => [m.key, `${m.trades} · ${fmtR(m.totalR)}`, m.totalR])],
  };
}

const NOTE_KIND = { trade: () => loc("Trade idea"), thesis: () => loc("Investment thesis"), journal: () => loc("Journal"), note: () => loc("Note") };
function notesPart(w) {
  const list = W.notesWeek(own.notes, w);
  if (!list.length) return null;
  const when = (n) => new Date(n.created).toLocaleDateString(lang, { weekday: "short", day: "numeric", month: "short" });
  const title = (n) => n.title || (n.body || "").split("\n")[0].slice(0, 80) || loc("Untitled");
  return {
    title: loc("Notes you wrote"),
    small: loc(list.length === 1 ? "1 note" : "{n} notes", { n: list.length }),
    head: go("/notes", loc("Open notes")),
    html: `<div class="panel wr-list">${list.map((n) => `<div class="wr-li"><span class="wr-k">${esc(when(n))}</span><span class="wr-v"><b>${esc(title(n))}</b>${n.symbol ? ` <small>${esc(label(n.symbol))}</small>` : ""}</span><span class="wr-k">${esc((NOTE_KIND[n.type] || NOTE_KIND.note)())}</span></div>`).join("")}</div>`,
    lines: list.slice(0, 6).map((n) => [title(n), n.symbol ? label(n.symbol) : ""]),
  };
}

async function aheadPart(w) {
  const next = W.shiftWeek(w, 1);
  if (!W.weekOpen(next, NOW())) return null;
  await (eventsP ||= loadEvents());
  const rows = W.calendarWeek(own.events, next);
  if (!rows.length) return null;
  const many = myMarkets().length > 1;
  const when = (e) => new Date(e.date).toLocaleString(lang, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const name = (e) => e.title.replace(/: NIFTY, BANKNIFTY.*/, " (NSE)");
  return {
    title: loc("The week ahead"),
    small: rangeText(next),
    html: `<div class="panel cal wr-cal">${rows.slice(0, 14).map((e) => `<div class="ev"><span class="when">${esc(when(e))}</span><span class="cc">${esc(many ? placeName(countryByCode[e.market]) : e.country || "")}</span><span>${esc(name(e))}</span></div>`).join("")}
      <p class="wr-note">${esc(loc("High-impact events in the calendars of your markets. Data releases appear once the weekly calendar feed lists them."))}</p></div>`,
    lines: rows.slice(0, 6).map((e) => [name(e), when(e)]),
  };
}

// ---------- the week in a sentence or two, from the parts' numbers ----------
function summary() {
  const out = [];
  const pf = parts.portfolio?.facts, jn = parts.journal?.facts, wl = parts.watchlist?.facts;
  if (pf?.pct != null) out.push(pf.bench ? loc("Your portfolio: {pct}, against {bench} for the {index}.", { pct: fmtPct(pf.pct), bench: fmtPct(pf.bench.pct), index: pf.bench.name }) : loc("Your portfolio: {pct}.", { pct: fmtPct(pf.pct) }));
  if (jn?.trades) out.push(loc(jn.trades === 1 ? "1 trade closed, {g} of {d} days green." : "{n} trades closed, {g} of {d} days green.", { n: jn.trades, g: jn.green, d: jn.days }));
  if (jn?.cost < 0) out.push(loc("Mistakes cost {r}.", { r: fmtR(jn.cost) }));
  if (wl?.of) out.push(loc("{n} of {m} watchlist symbols beat their market.", { n: wl.beat, m: wl.of }));
  return out.join(" ");
}

// ---------- drawing ----------
const ORDER = ["portfolio", "markets", "watchlist", "journal", "notes", "ahead"];
const RUN = { portfolio: portfolioPart, markets: marketsPart, watchlist: watchlistPart, journal: journalPart, notes: notesPart, ahead: aheadPart };
let loading = 0, drawn = null;
function drawNav() {
  const first = W.shiftWeek(latest, -BACK);
  const open = W.weekOpen(week, NOW());
  $("#wrNav").innerHTML = `<button class="wr-arrow" id="wrPrev" ${week.start <= first.start ? "disabled" : ""} aria-label="${esc(loc("Earlier week"))}" title="${esc(loc("Earlier week"))}"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6" /></svg></button>` +
    `<span class="wr-range">${esc(rangeText(week))}${open ? ` <small>${esc(loc("so far"))}</small>` : ""}</span>` +
    `<button class="wr-arrow" id="wrNext" ${week.start >= latest.start ? "disabled" : ""} aria-label="${esc(loc("Later week"))}" title="${esc(loc("Later week"))}"><svg viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" /></svg></button>`;
  $("#wrLede").textContent = loc("Worked out on this computer from prices and your own watchlists, portfolio, journal and notes. Past moves don't predict future ones.");
}
function drawBody() {
  const shown = ORDER.filter((k) => parts[k]);
  $("#wrTools").hidden = !shown.length;
  if (!shown.length) {
    $("#wrBody").innerHTML = loading ? '<div class="skeleton"></div>' : `<div class="panel wr-empty">${esc(loc("Nothing to show for this week: no prices, trades or notes in it."))}</div>`;
    return;
  }
  const sum = summary();
  $("#wrBody").innerHTML = (sum ? `<p class="wr-sum">${esc(sum)}</p>` : "") + shown.map((k) => {
    const p = parts[k];
    return `<section class="block wr-block" data-part="${k}"><div class="block-head"><h2>${esc(p.title)}${p.small ? ` <small>${esc(p.small)}</small>` : ""}</h2>${p.head || ""}</div>${p.html}</section>`;
  }).join("") + (loading ? '<div class="skeleton wr-more"></div>' : "");
}
async function show(w) {
  week = w;
  const id = (drawn = {});
  const u = new URL(location.href);
  u.searchParams.set("week", w.key);
  history.replaceState(null, "", u.pathname + u.search);
  drawNav();
  for (const k of ORDER) delete parts[k];
  loading = ORDER.length;
  drawBody();
  await Promise.all(ORDER.map(async (k) => {
    let p = null;
    try { p = await RUN[k](w); } catch (e) { console.warn("review", k, e); }
    if (drawn !== id) return;
    parts[k] = p;
    loading--;
    drawBody();
  }));
}

// ---------- events ----------
$("#wrNav").onclick = (e) => {
  if (e.target.closest("#wrPrev:not([disabled])")) show(W.shiftWeek(week, -1));
  else if (e.target.closest("#wrNext:not([disabled])")) show(W.shiftWeek(week, 1));
};
document.addEventListener("keydown", (e) => {
  if (e.target.closest?.("input, textarea, select, [contenteditable]") || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === "ArrowLeft") $("#wrPrev:not([disabled])")?.click();
  if (e.key === "ArrowRight") $("#wrNext:not([disabled])")?.click();
});
$("#wrBody").onclick = (e) => {
  const at = (el) => { const r = el.getBoundingClientRect(); return [Math.max(8, Math.min(r.left, innerWidth - 330)), r.bottom + 24]; };
  const wl = e.target.closest("[data-wl]"), day = e.target.closest("[data-day]"), wk = e.target.closest("[data-wk]");
  if (e.target.closest("#wrWlMore")) {
    wlOpen = !wlOpen;
    watchlistPart(week).then((p) => { parts.watchlist = p; drawBody(); });
  } else if (wl) {
    const { symbol, m } = (wlOpen ? wlRows : wlRows.slice(0, WL_SHOWN))[Number(wl.dataset.wl)] || {};
    if (symbol) openMoveCardFor({ symbol, tf: "1W", bars: m.weekly, label: label(symbol) }, m.time, ...at(wl));
  } else if (day) {
    const r = benchRows[Number(day.dataset.day)];
    openDailyMoveCard({ symbol: r.b.symbol, label: r.b.name }, Number(day.dataset.t), ...at(day));
  } else if (wk) {
    const r = benchRows[Number(wk.dataset.wk)];
    if (r?.week) openMoveCardFor({ symbol: r.b.symbol, tf: "1W", bars: r.week.weekly, label: r.b.name }, r.week.time, ...at(wk));
  }
};

// ---------- picture and text ----------
const shownParts = () => ORDER.filter((k) => parts[k]).map((k) => parts[k]);
const FOOT = () => loc("Worked out from your own data. Past moves don't predict future ones.");
function asText() {
  const out = [`OpenWick · ${loc("Weekly review")} · ${rangeText(week)}`, ""];
  if (summary()) out.push(summary(), "");
  for (const p of shownParts()) {
    out.push(p.title);
    for (const [l, r] of p.lines) out.push(r ? `  ${l}: ${r}` : `  ${l}`);
    out.push("");
  }
  out.push(FOOT());
  return out.join("\n");
}
// The review drawn on a canvas: a card with a heading, then each part's lines, in the page's colours.
function asCanvas() {
  const css = getComputedStyle(document.documentElement);
  const col = (v, d) => css.getPropertyValue(v).trim() || d;
  const C = { bg: col("--bg", "#111"), text: col("--text", "#eee"), muted: col("--muted", "#999"), border: col("--card-border", "#333"), up: col("--up", "#2a9"), down: col("--down", "#e55") };
  const font = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
  const WIDTH = 760, PAD = 40, ROW = 30, S = 2;
  const list = shownParts();
  // The summary, wrapped to the card's width (by words, or by characters where there are no spaces).
  const sumLines = [];
  {
    const m = document.createElement("canvas").getContext("2d");
    m.font = `500 15px ${font}`;
    let line = "";
    for (const word of summary().split(/(?<=\s)/u).flatMap((wd) => (m.measureText(wd).width > WIDTH - PAD * 2 ? [...wd] : [wd]))) {
      if (line && m.measureText(line + word).width > WIDTH - PAD * 2) { sumLines.push(line.trim()); line = ""; }
      line += word;
    }
    if (line.trim()) sumLines.push(line.trim());
  }
  const h = PAD + 70 + (sumLines.length ? 14 + sumLines.length * 22 : 0) + list.reduce((a, p) => a + 58 + p.lines.length * ROW, 0) + 34 + PAD;
  const cv = document.createElement("canvas");
  cv.width = WIDTH * S;
  cv.height = h * S;
  const g = cv.getContext("2d");
  g.scale(S, S);
  g.fillStyle = C.bg;
  g.fillRect(0, 0, WIDTH, h);
  g.strokeStyle = C.border;
  g.lineWidth = 1.5;
  g.beginPath();
  g.roundRect(0.75, 0.75, WIDTH - 1.5, h - 1.5, 12);
  g.stroke();
  const fit = (s, max) => {
    if (g.measureText(s).width <= max) return s;
    while (s.length > 1 && g.measureText(`${s}…`).width > max) s = s.slice(0, -1);
    return `${s}…`;
  };
  const text = (s, x, y, color, f) => { g.fillStyle = color; g.font = `${f} ${font}`; g.fillText(s, x, y); };
  let y = PAD + 26;
  text(loc("Weekly review"), PAD, y, C.text, "700 26px");
  y += 26;
  text(`${rangeText(week)}${W.weekOpen(week, NOW()) ? ` (${loc("so far")})` : ""}`, PAD, y, C.muted, "500 15px");
  y += 18;
  if (sumLines.length) {
    y += 14;
    for (const l of sumLines) { y += 22; text(l, PAD, y - 6, C.text, "500 15px"); }
  }
  for (const p of list) {
    y += 22;
    g.strokeStyle = C.border;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(PAD, y - 2);
    g.lineTo(WIDTH - PAD, y - 2);
    g.stroke();
    y += 26;
    text(p.title, PAD, y, C.text, "700 17px");
    for (const [l, r, v] of p.lines) {
      y += ROW;
      g.font = `600 14.5px ${font}`;
      const rw = r ? g.measureText(r).width : 0;
      if (r) {
        g.textAlign = "right";
        text(r, WIDTH - PAD, y, v == null || !Number.isFinite(v) || Math.abs(v) < 1e-9 ? C.text : v > 0 ? C.up : C.down, "600 14.5px");
        g.textAlign = "left";
      }
      g.font = `500 14.5px ${font}`;
      text(fit(l, WIDTH - PAD * 2 - rw - 24), PAD, y, C.muted, "500 14.5px");
    }
    y += 10;
  }
  y += 34;
  g.font = `500 12.5px ${font}`;
  text(fit(`OpenWick · ${FOOT()}`, WIDTH - PAD * 2), PAD, y, C.muted, "500 12.5px");
  return cv;
}
const toBlob = (cv) => new Promise((r) => cv.toBlob(r, "image/png"));
let msgTimer = 0;
const say = (t) => {
  $("#wrMsg").textContent = t;
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => ($("#wrMsg").textContent = ""), 4000);
};
$("#wrTools").innerHTML = `<span class="wr-msg" id="wrMsg" role="status"></span><button class="pill btnlike" id="wrSave">${esc(loc("Save image"))}</button><button class="pill btnlike" id="wrCopy">${esc(loc("Copy image"))}</button>`;
$("#wrSave").onclick = async () => {
  const blob = await toBlob(asCanvas());
  if (blob) download(`openwick-week-${week.key}.png`, blob);
};
$("#wrCopy").onclick = async () => {
  try {
    if (!window.ClipboardItem) throw new Error("no pictures");
    await navigator.clipboard.write([new ClipboardItem({ "image/png": toBlob(asCanvas()) })]);
    say(loc("Copied the picture."));
  } catch {
    try {
      await navigator.clipboard.writeText(asText());
      say(loc("This browser couldn't copy the picture, so the review was copied as text."));
    } catch {
      say(loc("Couldn't copy. Use Save image instead."));
    }
  }
};

await loadOwn();
show(week);
