// Past dividends and splits for the portfolio page (/api/dividends?symbols=...), from Yahoo's chart
// data, the same source the chart's dividend markers come from, for all six stock markets. Two years of
// monthly bars carry every payment and split with its date in a few kilobytes. Each answer is kept for a
// day, in memory and in data/dividends-cache.json, so a restart or a slow line doesn't fetch it again.
// Coins, forex, futures and indices pay nothing: they are answered without asking anyone.
import { yahooJson } from "./providers.js";
import * as store from "./store.js";

const DAY_MS = 86400e3;
const KEEP_MS = DAY_MS; // fresh for a day
const DROP_MS = 30 * DAY_MS; // a stale copy is still shown when Yahoo doesn't answer, up to a month
const FILE = "dividends-cache";

// The Yahoo ticker for one of the app's symbols, or null when it pays nothing (with the reason).
export function yahooTicker(symbol) {
  const s = String(symbol || "").trim().toUpperCase();
  const t = s.slice(s.indexOf(":") + 1);
  if (s.startsWith("US:") || s.startsWith("YAHOO:")) {
    if (t.startsWith("^")) return { ticker: null, reason: "index" };
    if (/-(USD|USDT|EUR|GBP|INR|JPY)$/.test(t)) return { ticker: null, reason: "crypto" };
    if (!t || /=[XF]$/.test(t)) return { ticker: null, reason: "other" };
    return { ticker: t };
  }
  if (s.startsWith("NSE:")) return { ticker: `${t}.NS` };
  if (s.startsWith("BSE:")) return { ticker: `${t}.BO` };
  if (/^(BINANCE|COINBASE|KRAKEN|BYBIT|BLOFIN):/.test(s)) return { ticker: null, reason: "crypto" };
  return { ticker: null, reason: "other" };
}

// Yahoo's chart answer to { status, currency, price, type, dividends: [{ time, amount }], splits:
// [{ time, ratio }] }, each dated at the start of its day where the stock trades.
export function parseChart(j) {
  const r = j?.chart?.result?.[0];
  if (!r) return { status: "error", error: j?.chart?.error?.description || "no data" };
  const m = r.meta || {};
  const off = m.gmtoffset || 0;
  const day = (t) => Math.floor((t + off) / 86400) * 86400;
  const type = m.instrumentType || null;
  if (["INDEX", "CRYPTOCURRENCY", "CURRENCY", "FUTURE"].includes(type)) return { status: "none", reason: type === "INDEX" ? "index" : type === "CRYPTOCURRENCY" ? "crypto" : "other" };
  return {
    status: "ok",
    currency: m.currency || null,
    price: m.regularMarketPrice ?? null,
    type,
    dividends: Object.values(r.events?.dividends || {}).filter((d) => Number.isFinite(d?.date) && d.amount > 0).map((d) => ({ time: day(d.date), amount: d.amount })).sort((a, b) => a.time - b.time),
    splits: Object.values(r.events?.splits || {}).filter((s) => Number.isFinite(s?.date)).map((s) => ({ time: day(s.date), ratio: s.splitRatio || `${s.numerator}:${s.denominator}` })).sort((a, b) => a.time - b.time),
  };
}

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
async function fetchOne(ticker) {
  if (pending.has(ticker)) return pending.get(ticker);
  const p = yahooJson(`/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1mo&range=2y&events=div%2Csplits`, { timeout: 15000 })
    .then(parseChart)
    .finally(() => pending.delete(ticker));
  pending.set(ticker, p);
  return p;
}

// { [symbol]: answer } for the app's symbols (US:AAPL, YAHOO:SHEL.L, YAHOO:RELIANCE.NS, BINANCE:BTCUSDT).
// An answer that couldn't be fetched is { status: "error" }, or yesterday's copy marked stale.
export async function forSymbols(symbols, { fetcher = fetchOne, now = Date.now() } = {}) {
  const cache = load();
  const out = {};
  const todo = [];
  for (const sym of [...new Set(symbols)]) {
    const { ticker, reason } = yahooTicker(sym);
    if (!ticker) out[sym] = { status: "none", reason };
    else if (cache.get(ticker) && now - cache.get(ticker).at < KEEP_MS) out[sym] = cache.get(ticker).data;
    else todo.push([sym, ticker]);
  }
  let changed = false;
  for (let i = 0; i < todo.length; i += 3) {
    await Promise.all(todo.slice(i, i + 3).map(async ([sym, ticker]) => {
      try {
        const data = await fetcher(ticker);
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

// Forget the memory copy (tests).
export function _reset() {
  mem = null;
}
