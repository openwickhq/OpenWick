// The morning brief and the evening recap: one summary of the day for your home market, shown on
// the Today page (/api/brief) and, when switched on, sent to your phone before the market opens and
// after it closes (start() below). Built from what the app already has: quotes, your watchlists and
// holdings, earnings dates, the economic calendar, your alerts and their log.
//
// build() is pure apart from the `deps` it's given, so the tests run it on made-up data:
//   deps.quotes(symbols)  -> { id: { price, changePct, kind, label, title } }
//   deps.dates(symbols)   -> { id: { earnings: { from, estimate } } }   (lib/company-dates.js)
//   deps.calendar(code)   -> [{ date, title, impact, kind }]           (the /api/calendar rows)
//   deps.state(), deps.portfolio(), deps.alerts(), deps.log()
import * as store from "./store.js";
import { EXCHANGES, countryByCode, localTime, sessionsOn, holidayOn } from "../public/lib/markets.js";
import { currencyOf } from "../public/js/currency.js";

// Each market's benchmark, in the order the world line lists them; Bitcoin after them.
export const BENCH = [
  ["IN", "NIFTY 50", "YAHOO:^NSEI"], ["US", "S&P 500", "YAHOO:^GSPC"], ["GB", "FTSE 100", "YAHOO:^FTSE"],
  ["JP", "Nikkei 225", "YAHOO:^N225"], ["DE", "DAX", "YAHOO:^GDAXI"], ["HK", "Hang Seng", "YAHOO:^HSI"],
];
const BTC = ["CRYPTO", "Bitcoin", "BINANCE:BTCUSDT"];
export const NEAR = 2; // an alert's level within this % of the price is "close to firing"
const MOVERS = 6, MIN_MOVE = 1; // the biggest moves on your lists, from 1% up
const dayMs = 86400e3;

const exOf = (home) => countryByCode[home]?.ex || "NSE";

// The home exchange's day at `now`: its local date, today's sessions, the next trading date and
// whether the morning brief or the evening recap fits the hour (morning until the session opens).
export function dayOf(home, now = Date.now()) {
  const key = exOf(home), tz = EXCHANGES[key].tz;
  const t = localTime(tz, now);
  const sessions = sessionsOn(key, t);
  let next = null;
  for (let d = Date.parse(t.date) + dayMs, i = 0; i < 14; d += dayMs, i++) {
    const day = new Date(d), date = day.toISOString().slice(0, 10);
    if (sessionsOn(key, { date, day: day.getUTCDay() }).length) { next = date; break; }
  }
  const opens = sessions[0]?.[0] ?? null, closes = sessions.at(-1)?.[1] ?? null;
  return {
    key, tz, date: t.date, mins: t.mins, trading: sessions.length > 0, opens, closes, next,
    holiday: holidayOn(key, t.date),
    kind: sessions.length && t.mins < opens ? "morning" : sessions.length ? "evening" : "morning",
  };
}

const symbolsOf = (state, portfolio) => {
  const lists = Object.values(state?.watchlists || {}).flat();
  const held = (portfolio?.holdings || []).map((h) => h.symbol);
  return [...new Set([...held, ...lists].filter((s) => typeof s === "string" && s && !s.startsWith("###")))].slice(0, 400);
};

// A one-condition price alert on one symbol ("close crosses 1250"): its level, else null.
function levelOf(a) {
  if (a.kind === "earnings" || a.watchlist || !a.active || !a.symbol) return null;
  const conds = Array.isArray(a.conditions) && a.conditions.length ? a.conditions : [{ left: a.left, op: a.op, right: a.right }];
  if (conds.length !== 1) return null;
  const [c] = conds;
  if (!["close", "price"].includes(c.left)) return null;
  const v = typeof c.right === "number" ? c.right : Number(c.right);
  return Number.isFinite(v) && v > 0 ? v : null;
}

// What the day's move made or lost on each holding, summed by currency.
function holdingsDay(holdings, quotes) {
  const by = {}, rows = [];
  for (const h of holdings || []) {
    const q = quotes[h.symbol];
    if (!q || !Number.isFinite(q.price) || !Number.isFinite(q.changePct) || !h.qty) continue;
    const cur = currencyOf(h.symbol) || "";
    const value = h.qty * q.price, change = value - value / (1 + q.changePct / 100);
    const g = (by[cur] ||= { currency: cur, value: 0, change: 0 });
    g.value += value; g.change += change;
    rows.push({ symbol: h.symbol, label: q.label || h.symbol, changePct: q.changePct, change, currency: cur });
  }
  const totals = Object.values(by).map((g) => ({ ...g, changePct: g.value - g.change ? (g.change / (g.value - g.change)) * 100 : 0 }))
    .sort((a, b) => b.value - a.value);
  rows.sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  return totals.length ? { totals, top: rows.slice(0, 3) } : null;
}

export async function build({ kind, home = "IN", now = Date.now(), deps }) {
  const day = dayOf(home, now);
  kind = kind === "morning" || kind === "evening" ? kind : day.kind;
  const state = deps.state() || {}, portfolio = deps.portfolio() || {};
  const mine = symbolsOf(state, portfolio);
  const bench = [...BENCH.filter(([c]) => c === home), ...BENCH.filter(([c]) => c !== home), BTC];
  const quotes = (await deps.quotes([...new Set([...bench.map((b) => b[2]), ...mine])]).catch(() => ({}))) || {};

  const world = bench.map(([code, name, symbol]) => ({ code, name, symbol, changePct: quotes[symbol]?.changePct ?? null, price: quotes[symbol]?.price ?? null }))
    .filter((w) => w.changePct != null);
  const movers = mine.map((s) => ({ symbol: s, q: quotes[s] })).filter((x) => x.q && Number.isFinite(x.q.changePct) && Math.abs(x.q.changePct) >= MIN_MOVE)
    .sort((a, b) => Math.abs(b.q.changePct) - Math.abs(a.q.changePct)).slice(0, MOVERS)
    .map(({ symbol, q }) => ({ symbol, label: q.label || symbol, title: q.title || "", price: q.price, changePct: q.changePct, kind: q.kind || "" }));

  // Morning: what's due today. Evening: what's due on the next trading day.
  const target = kind === "morning" && day.trading ? day.date : day.next || day.date;
  const stocks = mine.filter((s) => quotes[s]?.kind === "stock");
  const dates = stocks.length ? (await deps.dates(stocks).catch(() => ({}))) || {} : {};
  const earnings = stocks.filter((s) => dates[s]?.earnings?.from === target)
    .map((s) => ({ symbol: s, label: quotes[s]?.label || s, title: quotes[s]?.title || "", estimate: !!dates[s].earnings.estimate }));
  const cal = (await deps.calendar(home).catch(() => [])) || [];
  const events = cal.filter((e) => localTime(day.tz, Date.parse(e.date)).date === target && (e.impact === "High" || e.impact === "Medium" || e.kind === "expiry" || e.kind === "market"))
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date)).slice(0, 8)
    .map((e) => ({ date: e.date, title: e.title, impact: e.impact || "", kind: e.kind || "" }));

  const alertList = deps.alerts() || [];
  const near = [];
  for (const a of alertList) {
    const level = levelOf(a), q = quotes[a.symbol] || null;
    if (level == null) continue;
    const price = q?.price;
    if (!Number.isFinite(price)) continue;
    const away = ((level - price) / price) * 100;
    if (Math.abs(away) <= NEAR) near.push({ id: a.id, symbol: a.symbol, label: q.label || a.symbol, level, price, awayPct: away });
  }
  near.sort((a, b) => Math.abs(a.awayPct) - Math.abs(b.awayPct));
  const fired = kind === "evening"
    ? (deps.log() || []).filter((e) => e.at && localTime(day.tz, Date.parse(e.at)).date === day.date).slice(0, 10)
      .map((e) => ({ symbol: e.symbol, text: e.text, at: e.at }))
    : [];
  const holdings = holdingsDay(portfolio.holdings, quotes);

  return {
    kind, home, date: day.date, target, exchange: day.key, trading: day.trading, holiday: day.holiday,
    opens: day.opens, closes: day.closes, next: day.next, mins: day.mins,
    world, movers, earnings, events, near: near.slice(0, 6), fired, holdings,
    at: new Date(now).toISOString(),
  };
}

// ---------- sending it to your phone ----------
// Settings (data/brief.json): { morning, evening } switched on or off, and how many minutes before
// the open and after the close. Sent once a day each, on the home market's trading days.
const DEFAULTS = { morning: false, evening: false, before: 30, after: 30 };
export const settings = () => ({ ...DEFAULTS, ...store.read("brief", {}) });
export function saveSettings(b = {}) {
  const next = settings();
  for (const k of ["morning", "evening"]) if (typeof b[k] === "boolean") next[k] = b[k];
  for (const k of ["before", "after"]) if (Number.isInteger(b[k]) && b[k] >= 0 && b[k] <= 180) next[k] = b[k];
  store.write("brief", next);
  return next;
}

// Which one is due at `now`, if any: the morning brief from `before` minutes ahead of the open until
// the open, the recap from `after` minutes past the close for two hours. Never twice on one date.
export function due(home, cfg, now = Date.now()) {
  const d = dayOf(home, now);
  if (!d.trading) return null;
  const sent = cfg.sent || {};
  if (cfg.morning && sent.morning !== d.date && d.mins >= d.opens - cfg.before && d.mins < d.opens) return { kind: "morning", date: d.date };
  if (cfg.evening && sent.evening !== d.date && d.mins >= d.closes + cfg.after && d.mins < d.closes + cfg.after + 120) return { kind: "evening", date: d.date };
  return null;
}

let timer = null;
// Checks once a minute. `send(brief)` delivers it (lib/phone.js) and returns "sent" or "failed: …".
export function start({ deps, home, send, log = () => {}, everyMs = 60e3 }) {
  stop();
  const tick = async () => {
    const cfg = settings();
    if (!cfg.morning && !cfg.evening) return;
    const h = home();
    const d = due(h, cfg);
    if (!d) return;
    store.write("brief", { ...cfg, sent: { ...(cfg.sent || {}), [d.kind]: d.date } });
    try {
      const out = await send(await build({ kind: d.kind, home: h, deps }));
      if (out !== "sent") log(`${d.kind === "morning" ? "Morning brief" : "Evening recap"}: ${out}`);
    } catch (e) {
      log(`${d.kind === "morning" ? "Morning brief" : "Evening recap"}: ${e.message}`);
    }
  };
  timer = setInterval(() => tick().catch(() => {}), everyMs);
  timer.unref?.();
  return tick;
}
export function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}
