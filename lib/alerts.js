// Alerts run on the server, so they keep firing while the browser tab is closed (as long as the
// app is running). An alert is a condition in the same format the strategy tester uses:
//
// { symbol: 'BINANCE:BTCUSDT', tf: '1h', left: 'close', op: 'crossesAbove', right: 100000,
//   indicators: {}, trigger: 'once' | 'oncePerBar' | 'oncePerBarClose', webhook: 'https://...',
//   phone: true, message: 'BTC broke 100k' }
//
// `phone` sends it to the phone service set up once in lib/phone.js (ntfy, Telegram or Discord);
// `webhook` is a raw address of the alert's own, and both can be on.
//
// Give `watchlist: 'Main'` instead of a symbol and the alert checks every symbol on that list
// (read fresh each time, so edits to the list count). "Only once" then means once per symbol.
//
// `kind: 'earnings'` with `daysBefore: 3` is a reminder instead: it fires once for each coming
// earnings report of the symbol (or of every stock on the watchlist) when the report is that many
// days away or fewer (lib/company-dates.js), checked every 30 minutes, every quarter.

import crypto from "node:crypto";
import { getCandles } from "./providers.js";
import { conditionFn } from "../public/lib/backtest.js";
import { exchangeOf, sessionNow } from "../public/lib/markets.js";
import { quoteFreshness, quoteTime } from "../public/lib/quote-freshness.js";
import * as store from "./store.js";
import { allowAnyHost } from "./hosts.js";
import * as phone from "./phone.js";
import { moveAt } from "../public/js/big-moves.js";
import { currencyOf } from "../public/js/currency.js";
import * as companyDates from "./company-dates.js";
import { nextEarnings, todayYmd } from "../public/js/company-dates.js";

let alerts = store.read("alerts", []);
let log = store.read("alert-log", []);
let listeners = new Set();
let timer = null;

export const list = () => alerts;
// Reads the files again (after a backup is restored).
export function reload() {
  alerts = store.read("alerts", []);
  log = store.read("alert-log", []);
}
export const history = () => log;
export function onFire(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const save = () => store.write("alerts", alerts);
const bad = (message, status = 400) => Object.assign(new Error(message), { status });
const OPS = [">", "<", ">=", "<=", "crossesAbove", "crossesBelow", "crosses"];
// A short synthetic series is enough to check that every operand and indicator in a rule exists.
const PROBE = Array.from({ length: 300 }, (_, t) => {
  const c = 100 + 10 * Math.sin(t / 7);
  return { time: t * 60, open: c - 1, high: c + 2, low: c - 2, close: c, volume: 1000 + t };
});

// Up to five conditions (TradingView's multi-condition alerts); `match` says whether all or any
// must hold. Older alerts with a single left/op/right still work.
export const conditionsOf = (a) =>
  Array.isArray(a.conditions) && a.conditions.length ? a.conditions : [{ left: a.left, op: a.op, right: a.right }];

function validate(a) {
  if (a.watchlist !== undefined && (typeof a.watchlist !== "string" || !a.watchlist))
    throw bad("watchlist must be the name of one of your watchlists");
  if (!a.watchlist && (!a.symbol || typeof a.symbol !== "string")) throw bad("An alert needs a symbol or a watchlist");
  if (a.skipStale !== undefined && typeof a.skipStale !== "boolean") throw bad("skipStale must be true or false");
  if (a.phone !== undefined && typeof a.phone !== "boolean") throw bad("phone must be true or false");
  if (a.webhook && !/^https?:\/\/\S+$/i.test(a.webhook)) throw bad("Webhook must be an http(s) URL");
  if (a.kind === "earnings") {
    if (!Number.isInteger(a.daysBefore) || a.daysBefore < 0 || a.daysBefore > 30) throw bad("daysBefore must be a whole number of days from 0 to 30");
    return;
  }
  if (a.kind !== undefined) throw bad('kind must be "earnings" or left out');
  const conds = conditionsOf(a);
  if (conds.length > 5) throw bad("An alert can have up to 5 conditions");
  if (!["all", "any"].includes(a.match || "all")) throw bad('match must be "all" or "any"');
  // A rectangle is one fixed price zone, not two independent line crossings.
  if (a.op === "entersZone") {
    if (a.watchlist || a.conditions?.length || a.left !== "close" || a.trigger !== "oncePerBarClose")
      throw bad("A zone alert needs one symbol, close and oncePerBarClose, without extra conditions");
    const { low, high } = a.right || {};
    if (!Number.isFinite(low) || !Number.isFinite(high) || low >= high)
      throw bad("A zone alert needs two finite prices with low < high");
    return;
  }
  for (const c of conds) {
    if (c.right === undefined || c.right === null || c.right === "")
      throw bad("An alert needs something to compare against");
    if (!OPS.includes(c.op)) throw bad(`Unknown operator "${c.op}". Use one of ${OPS.join(", ")}`);
    try {
      conditionFn(PROBE, a.indicators || {})(c)(299);
    } catch (e) {
      throw bad(e.message);
    }
  }
}

export function add(input) {
  if (!input || typeof input !== "object") throw bad("Send the alert as a JSON object");
  if (input.kind !== undefined && input.kind !== "earnings") throw bad('kind must be "earnings" or left out');
  if (input.kind === "earnings") {
    const a = {
      id: crypto.randomUUID(),
      kind: "earnings",
      symbol: input.watchlist ? "" : input.symbol,
      watchlist: input.watchlist || undefined,
      daysBefore: input.daysBefore ?? 3,
      webhook: input.webhook || "",
      phone: input.phone === true,
      message: input.message || "",
      active: true,
      createdAt: new Date().toISOString(),
      firedFor: {},
      fired: 0,
    };
    validate(a);
    alerts.push(a);
    save();
    lastEarningsCheck = 0; // look at once
    return a;
  }
  const a = {
    id: crypto.randomUUID(),
    symbol: input.watchlist ? "" : input.symbol,
    watchlist: input.watchlist || undefined,
    tf: input.tf || "1m",
    // US stocks' pre-market and after-hours bars count too (intraday; set from the chart it was made
    // on). Alerts made before this was added check the regular session, as they always did.
    ext: input.ext === true,
    skipStale: input.skipStale,
    left: input.left ?? input.conditions?.[0]?.left ?? "close",
    op: input.op || input.conditions?.[0]?.op || "crossesAbove",
    right: input.right ?? input.conditions?.[0]?.right,
    conditions: Array.isArray(input.conditions) ? input.conditions : undefined,
    match: input.match || "all",
    indicators: input.indicators || {},
    trigger: input.trigger || "once",
    webhook: input.webhook || "",
    phone: input.phone === true,
    message: input.message || "",
    active: true,
    createdAt: new Date().toISOString(),
    lastBar: null,
    fired: 0,
  };
  validate(a);
  alerts.push(a);
  save();
  return a;
}

export function update(id, patch) {
  const a = alerts.find((x) => x.id === id);
  if (!a) throw bad("No such alert", 404);
  const next = { ...a, ...patch, id };
  validate(next);
  if (next.op === "entersZone" && (!a.active || a.right !== next.right || a.symbol !== next.symbol ||
      a.tf !== next.tf || a.ext !== next.ext))
    next.lastBar = null; // re-arm at the next check, not at an old crossing
  Object.assign(a, next);
  save();
  return a;
}

export function remove(id) {
  alerts = alerts.filter((a) => a.id !== id);
  save();
}

// What the alert waits for, without the symbol: the user's message, or the conditions.
export function whatOf(a) {
  const ops = {
    ">": "is above",
    "<": "is below",
    ">=": "is at or above",
    "<=": "is at or below",
    crossesAbove: "crosses above",
    crossesBelow: "crosses below",
    crosses: "crosses",
  };
  if (a.message) return a.message;
  if (a.op === "entersZone") return `close enters fixed zone ${a.right.low}–${a.right.high}`;
  const name = (o) => (o && typeof o === "object" && o.line ? "your drawn line" : o);
  const parts = conditionsOf(a).map((c) => `${name(c.left)} ${ops[c.op] || c.op} ${name(c.right)}`);
  return parts.join(a.match === "any" ? " or " : " and ");
}

export function describe(a, symbol = a.symbol) {
  if (a.kind === "earnings") return `${symbol}: earnings report within ${a.daysBefore} days${a.message ? ` (${a.message})` : ""}`;
  if (a.message) return a.watchlist ? `${symbol}: ${a.message}` : a.message;
  return `${symbol} ${a.tf}: ${whatOf(a)}`;
}

// The day's move for a phone message: the last daily bar's change and how many times its usual
// move that is (big-moves.js). Daily alerts have the bars already; others ask for them (cached).
async function dayOf(symbol, tf, bars, load, nowMs) {
  try {
    const daily = tf === "1d" ? bars : (await load(symbol, "1d", 90)).candles;
    const m = moveAt(daily, daily.length - 1);
    if (!m) return null;
    const ex = exchangeOf(symbol);
    // With the market open (crypto always is) the last daily bar is today's.
    const today = !ex || sessionNow(ex, nowMs).open;
    return { pct: m.pct, x: m.x, today };
  } catch {
    return null;
  }
}

async function sendWebhook(url, text, payload) {
  let body;
  const host = new URL(url).host;
  if (host.includes("discord")) body = { content: text };
  else if (host.includes("slack.com")) body = { text };
  else if (host.includes("telegram.org")) body = { text };
  else body = { text, content: text, ...payload };
  // The address is the one the user typed in, so it may be any host (lib/hosts.js).
  const res = await allowAnyHost(() => fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  }));
  if (!res.ok) throw new Error(`Webhook returned HTTP ${res.status}`);
}

// The provider quote time is separate from both the checked candle and the time the alert fired.
function alertMarketData(data, nowMs) {
  const now = nowMs / 1000;
  const quote = { ...data.quote, stale: data.stale || data.quote?.stale };
  const ex = exchangeOf(data.symbol);
  const trading = quote.mode === "live" || (!!ex && sessionNow(ex, nowMs, data.ext === true).open);
  const status = quoteFreshness(quote, { now, trading });
  const time = quoteTime(quote.time);
  return {
    provider: data.provider,
    status,
    ...(time !== null && time <= now + 30 ? { quoteTime: time, ageSeconds: Math.max(0, Math.floor(now - time)) } : {}),
  };
}

async function fire(a, bar, price, symbol, marketData, ctx = {}) {
  const text = `Alert: ${describe(a, symbol)} (price ${price})`;
  const event = {
    id: crypto.randomUUID(),
    alertId: a.id,
    symbol,
    tf: a.tf,
    text,
    price,
    barTime: bar.time,
    marketData,
    at: new Date().toISOString(),
  };
  a.fired += 1;
  a.lastFiredAt = event.at;
  if (a.trigger === "once" && !a.watchlist) a.active = false;
  if (a.webhook) {
    try {
      await sendWebhook(a.webhook, text, { alert: a, event });
      event.webhook = "sent";
    } catch (e) {
      event.webhook = `failed: ${e.message}`;
    }
  }
  if (a.phone) {
    const day = ctx.load ? await dayOf(symbol, a.tf, ctx.bars, ctx.load, ctx.now ?? Date.now()) : null;
    const note = await phone.alertNote({ symbol, tf: a.tf, what: whatOf(a), price, currency: currencyOf(symbol), day });
    event.phone = await phone.deliver(note);
  }
  log.unshift(event);
  log = log.slice(0, 500);
  store.write("alert-log", log);
  for (const fn of listeners) fn(event);
}

// For other alert kinds (screener alerts): log the event, tell open pages, send the webhook and,
// with `toPhone`, the phone message.
export async function notify(event, webhook, toPhone = false) {
  event = { id: crypto.randomUUID(), at: new Date().toISOString(), ...event };
  if (webhook) {
    try {
      await sendWebhook(webhook, event.text, { event });
      event.webhook = "sent";
    } catch (e) {
      event.webhook = `failed: ${e.message}`;
    }
  }
  if (toPhone) event.phone = await phone.deliver(phone.plainNote(event.text));
  log.unshift(event);
  log = log.slice(0, 500);
  store.write("alert-log", log);
  for (const fn of listeners) fn(event);
  return event;
}

function testFor(a, bars) {
  if (a.op === "entersZone") {
    const { low, high } = a.right;
    return (i) => {
      const prev = bars[i - 1].close, close = bars[i].close;
      return Number.isFinite(prev) && Number.isFinite(close) &&
        (prev < low || prev > high) && close >= low && close <= high;
    };
  }
  const make = conditionFn(bars, a.indicators);
  const tests = conditionsOf(a).map((c) => make(c));
  return (k) => (a.match === "any" ? tests.some((t) => t(k)) : tests.every((t) => t(k)));
}

// One evaluation at a time: the timer and a manual "check now" must not both fire a "once" alert.
let running = null;
export function evaluate({ load = getCandles, now = Date.now, dates } = {}) {
  running ||= evaluateOnce(load, now, dates).finally(() => {
    running = null;
  });
  return running;
}

// ---------- earnings reminders ----------
let lastEarningsCheck = 0;
const EARNINGS_EVERY = 30 * 60e3;
const tickerOf = (s) => String(s).split(":").pop().replace(/\.(NS|BO)$/, "");
export function earningsText(a, symbol, n) {
  const when = n.days === 0 ? "today" : n.days === 1 ? "tomorrow" : `in ${n.days} days`;
  return `Alert: ${tickerOf(symbol)} reports earnings ${when}, on ${n.from}${n.estimate ? " (expected)" : ""}${a.message ? `. ${a.message}` : ""}`;
}
async function evaluateEarnings(nowMs, lists, dates = companyDates.forSymbols) {
  if (nowMs - lastEarningsCheck < EARNINGS_EVERY) return;
  const due = alerts.filter((a) => a.active && a.kind === "earnings");
  if (!due.length) return;
  lastEarningsCheck = nowMs;
  const symsOf = (a) => (a.watchlist ? [...new Set((lists[a.watchlist] || []).filter((s) => !String(s).startsWith("###")))] : [a.symbol]);
  const all = [...new Set(due.flatMap(symsOf))].slice(0, 600);
  let got = {};
  try {
    for (let i = 0; i < all.length; i += 300) Object.assign(got, await dates(all.slice(i, i + 300)));
  } catch {
    return;
  }
  const today = todayYmd(new Date(nowMs));
  for (const a of due) {
    a.firedFor ||= {};
    for (const symbol of symsOf(a)) {
      const n = nextEarnings(got[symbol], today);
      if (!n || n.days > a.daysBefore || a.firedFor[symbol] === n.from) continue;
      a.firedFor[symbol] = n.from;
      a.fired = (a.fired || 0) + 1;
      a.lastFiredAt = new Date(nowMs).toISOString();
      await notify({ alertId: a.id, kind: "earnings", symbol, text: earningsText(a, symbol, n) }, a.webhook, a.phone);
    }
  }
}

async function evaluateOnce(load, now, dates) {
  const lists0 = store.read("state", {}).watchlists || {};
  await evaluateEarnings(now(), lists0, dates).catch(() => {});
  const active = alerts.filter((a) => a.active && a.kind !== "earnings");
  const lists = store.read("state", {}).watchlists || {};
  const groups = new Map();
  for (const a of active) {
    for (const symbol of a.watchlist ? [...new Set((lists[a.watchlist] || []).filter((s) => !String(s).startsWith("###")))] : [a.symbol]) {
      const k = `${symbol}|${a.tf}|${a.ext ? 1 : 0}`;
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(a);
    }
  }
  for (const [k, group] of groups) {
    const [symbol, tf, ext] = k.split("|");
    let data;
    try {
      data = await load(symbol, tf, 400, { ext: ext === "1" });
    } catch {
      continue;
    }
    const bars = data.candles;
    if (bars.length < 3) continue;
    const marketData = alertMarketData(data, now());
    for (const a of group) {
      // Skipping a stale poll must not consume an alert or mark a bar as seen.
      if (a.skipStale && marketData.status === "stale") continue;
      try {
        const test = testFor(a, bars);
        const i =
          a.trigger === "oncePerBarClose" ? bars.length - 2 : bars.length - 1;
        const bar = bars[i];
        if (a.watchlist) {
          a.lastBars ||= {};
          if (a.trigger === "once" ? symbol in a.lastBars : a.lastBars[symbol] === bar.time) continue;
          if (!test(i)) continue;
          a.lastBars[symbol] = bar.time;
          await fire(a, bar, bar.close, symbol, marketData, { bars, load, now: now() });
          continue;
        }
        if (!a.active) continue;
        if (a.trigger !== "once" && a.lastBar === bar.time) continue;
        if (a.op === "entersZone") {
          // Baseline on the first confirmed close. Ignore stale data and revisions to seen bars.
          const last = a.lastBar;
          if (last != null && bar.time < last) continue;
          a.lastBar = bar.time;
          if (last == null) continue;
        }
        if (test(i)) {
          a.lastBar = bar.time;
          await fire(a, bar, bar.close, symbol, marketData, { bars, load, now: now() });
        }
      } catch (e) {
        a.error = e.message;
      }
    }
  }
  save();
}

export function start(intervalMs = 15000) {
  if (timer) return;
  const tick = () =>
    evaluate()
      .catch(() => {})
      .finally(() => {
        timer = setTimeout(tick, intervalMs);
      });
  timer = setTimeout(tick, 2000);
}

export function stop() {
  clearTimeout(timer);
  timer = null;
}
