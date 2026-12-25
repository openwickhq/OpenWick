// A company's dates (/api/company-dates?symbols=...): the next earnings report, with the analysts'
// average estimates, the last four reports, and the ex-dividend date, for stocks in all six markets.
// From Yahoo's quoteSummary "calendarEvents" and "earnings", which need Yahoo's cookie and the
// "crumb" that goes with it. Where Yahoo refuses those (some networks), each answer is
// { status: "error" } and the pages leave the dates out. Each answer is kept for 12 hours, in memory and in data/company-dates-cache.json.
// Coins, forex, futures and indices have no such dates: they are answered without asking anyone.
import { yahooTicker } from "./dividends.js";
import * as store from "./store.js";

const HOUR_MS = 3600e3;
const KEEP_MS = 12 * HOUR_MS;
const DROP_MS = 7 * 24 * HOUR_MS; // a stale copy is still shown when Yahoo doesn't answer, up to a week
const FILE = "company-dates-cache";
const UA = { "User-Agent": "Mozilla/5.0" };
const OFFLINE = process.env.OW_OFFLINE === "1";

// Yahoo's date as YYYY-MM-DD: its own "fmt" when it sends one (the date where the company is), else
// the UTC date of the timestamp.
const ymd = (d) => {
  if (!d) return null;
  if (typeof d.fmt === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.fmt)) return d.fmt;
  return Number.isFinite(d.raw) ? new Date(d.raw * 1000).toISOString().slice(0, 10) : null;
};
const raw = (x) => (Number.isFinite(x?.raw) ? x.raw : null);

// Yahoo's answer to { status, earnings: { from, to, estimate, eps, epsLow, epsHigh, revenue } | null,
// exDividend, dividendDate, reports }. `from` and `to` differ when Yahoo gives a window instead of a
// day; `estimate` is true until the company confirms the date. `reports` are the last four quarterly
// reports, oldest first: [{ date, quarter, eps, estimate }] (EPS as reported against the analysts'
// average estimate before it).
export function parseEvents(j) {
  const res = j?.quoteSummary?.result?.[0];
  const r = res?.calendarEvents;
  if (!r) return { status: "error", error: j?.quoteSummary?.error?.description || "no data" };
  const e = r.earnings || {};
  const dates = (e.earningsDate || []).map(ymd).filter(Boolean).sort();
  const reports = (res.earnings?.earningsChart?.quarterly || [])
    .map((q) => ({ date: ymd(q.reportedDate), quarter: typeof q.date === "string" ? q.date : null, eps: raw(q.actual), estimate: raw(q.estimate) }))
    .filter((q) => q.date)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  return {
    status: "ok",
    earnings: dates.length
      ? { from: dates[0], to: dates.at(-1), estimate: !!e.isEarningsDateEstimate, eps: raw(e.earningsAverage), epsLow: raw(e.earningsLow), epsHigh: raw(e.earningsHigh), revenue: raw(e.revenueAverage) }
      : null,
    exDividend: ymd(r.exDividendDate),
    dividendDate: ymd(r.dividendDate),
    reports,
  };
}

// ---------- Yahoo's cookie and crumb ----------
let session = null; // { cookie, crumb, at }
let sessionPending = null;
async function newSession() {
  const fetch = globalThis.fetch; // the proxy-aware one (lib/proxy.js swaps it)
  const home = await fetch("https://fc.yahoo.com/", { headers: UA, redirect: "manual", signal: AbortSignal.timeout(10000) });
  const cookie = (home.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).filter(Boolean).join("; ");
  if (!cookie) throw new Error("Yahoo sent no cookie");
  const res = await fetch("https://query2.finance.yahoo.com/v1/test/getcrumb", { headers: { ...UA, Cookie: cookie }, signal: AbortSignal.timeout(10000) });
  const crumb = (await res.text()).trim();
  if (!res.ok || !crumb || crumb.length > 40 || /[<\s{]/.test(crumb)) throw new Error(`Yahoo gave no crumb (HTTP ${res.status})`);
  return { cookie, crumb, at: Date.now() };
}
async function getSession(force = false) {
  if (!force && session && Date.now() - session.at < 6 * HOUR_MS) return session;
  sessionPending ||= newSession().then((s) => (session = s)).finally(() => (sessionPending = null));
  return sessionPending;
}

async function fetchOne(ticker, retried = false) {
  const s = await getSession(retried);
  const url = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(ticker)}?modules=calendarEvents%2Cearnings&crumb=${encodeURIComponent(s.crumb)}`;
  const res = await globalThis.fetch(url, { headers: { ...UA, Cookie: s.cookie, Accept: "application/json" }, signal: AbortSignal.timeout(12000) });
  if ((res.status === 401 || res.status === 403) && !retried) return fetchOne(ticker, true); // the crumb expired
  if (res.status === 404) return { status: "ok", earnings: null, exDividend: null, dividendDate: null, reports: [] };
  if (!res.ok) throw new Error(`Yahoo returned HTTP ${res.status}`);
  return parseEvents(await res.json());
}

// ---------- cache ----------
let mem = null; // ticker -> { at, data }
const load = () => (mem ||= new Map(Object.entries(store.read(FILE, {}) || {})));
function save() {
  const now = Date.now();
  for (const [k, v] of mem) if (!(now - v.at < DROP_MS)) mem.delete(k);
  try {
    store.write(FILE, Object.fromEntries(mem));
  } catch {
    /* the memory copy still serves this session */
  }
}

const pending = new Map();
function fetchShared(ticker, fetcher) {
  if (pending.has(ticker)) return pending.get(ticker);
  const p = fetcher(ticker).finally(() => pending.delete(ticker));
  pending.set(ticker, p);
  return p;
}

// { [symbol]: answer } for the app's symbols (US:AAPL, YAHOO:SHEL.L, NSE:RELIANCE, BINANCE:BTCUSDT).
// An answer that couldn't be fetched is { status: "error" }, or an older copy marked stale.
export async function forSymbols(symbols, { fetcher = fetchOne, now = Date.now(), offline = OFFLINE } = {}) {
  const cache = load();
  const out = {};
  const todo = [];
  for (const sym of [...new Set(symbols)]) {
    const { ticker, reason } = yahooTicker(sym);
    if (!ticker) out[sym] = { status: "none", reason };
    else if (cache.get(ticker) && now - cache.get(ticker).at < KEEP_MS && cache.get(ticker).data.reports) out[sym] = cache.get(ticker).data; // copies from before reports were kept are fetched again
    else if (offline) out[sym] = { status: "error", error: "offline" };
    else todo.push([sym, ticker]);
  }
  let changed = false;
  for (let i = 0; i < todo.length; i += 4) {
    await Promise.all(todo.slice(i, i + 4).map(async ([sym, ticker]) => {
      try {
        const data = await fetchShared(ticker, fetcher);
        if (data.status === "error") throw new Error(data.error);
        cache.set(ticker, { at: now, data });
        changed = true;
        out[sym] = data;
      } catch (e) {
        const old = cache.get(ticker);
        out[sym] = old && now - old.at < DROP_MS ? { ...old.data, stale: true } : { status: "error", error: String(e.message || e).slice(0, 200) };
      }
    }));
  }
  if (changed) save();
  return out;
}

// Forget the memory copies (tests).
export function _reset() {
  mem = null;
  session = null;
}
