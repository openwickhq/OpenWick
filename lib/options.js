// Option chains for the Options view (GET /api/options):
//   - US stocks, ETFs and the S&P 500, Nasdaq-100 and Russell 2000 indices: Yahoo Finance, delayed
//     about 15 minutes. Yahoo gives prices, volume and open interest; the implied volatility and
//     Greeks are worked out here (Black-Scholes, 4% rate, no dividends), from the bid/ask middle when
//     there is one, else the last trade, else Yahoo's own volatility.
//   - NSE's indices (NIFTY 50, NIFTY Bank, Financial Services, Midcap Select, Next 50) and stocks with
//     options: NSE's own option chain, updated every few minutes. Its implied volatility is used;
//     the Greeks are worked out here (Black-Scholes, 6.5% rate, no dividends).
//   - Bitcoin and Ether: Deribit, live. Its options are on futures, priced in coins: prices are
//     turned into dollars at each expiry's futures price, and the Greeks use its mark volatility
//     (Black-76).
// One chain is one expiry: { symbol, source, delayed, currency, underlying, spot, expiry, expiries,
// asOf, rate (the interest rate the Greeks use), rows: [{ strike, call, put }] }, each side { contract, bid, ask, last, mark, volume, oi, iv,
// delta, gamma, theta, vega, itm }, plus oiChange (today's change in open interest) from NSE.
import { yahooFetch } from "./yahoo-session.js";
import { exchangeOf } from "../public/lib/markets.js";
import { greeks, impliedVol } from "../public/lib/options-math.js";

const RATE = 0.04;
const YEAR_S = 365 * 86400;
const CRYPTO_EXCHANGES = ["BINANCE", "COINBASE", "KRAKEN", "BYBIT", "BLOFIN"];
// Yahoo lists index options under these names.
const INDEX_OPTIONS = { "^GSPC": "^SPX", "^SPX": "^SPX", "^NDX": "^NDX", "^RUT": "^RUT", "^VIX": "^VIX" };
// NSE's names for its indices with options, by the app's (Yahoo's) symbol.
const NSE_INDICES = { "^NSEI": "NIFTY", "^NSEBANK": "BANKNIFTY", "NIFTY_FIN_SERVICE.NS": "FINNIFTY", "NIFTY_MID_SELECT.NS": "MIDCPNIFTY", "^NSMIDCP": "NIFTYNXT50" };
const NSE_RATE = 0.065;

class OptionsError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

// Where a symbol's options come from: { source: "Yahoo", ticker } or { source: "Deribit", coin }, or null.
export function optionSource(id) {
  const [ex, t = ""] = String(id || "").split(":");
  if (CRYPTO_EXCHANGES.includes(ex)) {
    const coin = /^(BTC|ETH)(USDT|USDC|USD|FDUSD|BUSD)?(\.P)?$/.exec(t.toUpperCase())?.[1];
    return coin ? { source: "Deribit", coin } : null;
  }
  if (INDEX_OPTIONS[t]) return { source: "Yahoo", ticker: INDEX_OPTIONS[t] };
  if (NSE_INDICES[t]) return { source: "NSE", nse: NSE_INDICES[t], type: "Indices" };
  if (ex === "YAHOO" && /^[A-Z0-9&-]{1,20}\.NS$/.test(t)) return { source: "NSE", nse: t.slice(0, -3), type: "Equity" };
  if (t.startsWith("^")) return null;
  if (exchangeOf(id) === "US") return { source: "Yahoo", ticker: t };
  return null;
}

const num = (v) => (Number.isFinite(v) ? v : null);
const pos = (v) => (Number.isFinite(v) && v > 0 ? v : null);

// ---------- Yahoo ----------
// One Yahoo option as a chain side. T: years to expiry; S: the stock's price.
function yahooSide(o, type, S, T) {
  if (!o) return null;
  const bid = pos(o.bid), ask = pos(o.ask), last = pos(o.lastPrice);
  const mid = bid && ask && ask >= bid ? (bid + ask) / 2 : null;
  // From the price shown as the mark (the middle, else the last trade), so the two agree; Yahoo's own
  // figure only when neither gives one (it's often wrong while the market is closed).
  let iv = mid ? impliedVol(mid, type, S, o.strike, T, RATE) : null;
  if (iv == null && !mid && last) iv = impliedVol(last, type, S, o.strike, T, RATE);
  if (iv == null && o.impliedVolatility > 0.01 && o.impliedVolatility < 5) iv = o.impliedVolatility;
  const g = iv ? greeks(type, S, o.strike, T, iv, RATE) : null;
  return {
    contract: String(o.contractSymbol || ""),
    bid,
    ask,
    last,
    mark: mid ?? last,
    volume: num(o.volume) ?? 0,
    oi: num(o.openInterest) ?? 0,
    iv,
    ...(g || { delta: null, gamma: null, theta: null, vega: null }),
    itm: type === "call" ? o.strike < S : o.strike > S,
  };
}

export function parseYahoo(j, symbol, now = Date.now()) {
  const r = j?.optionChain?.result?.[0];
  if (!r?.expirationDates?.length) throw new OptionsError("No options are listed for this symbol.", 404);
  const S = r.quote?.regularMarketPrice;
  const set = r.options?.[0] || {};
  const expiry = set.expirationDate || r.expirationDates[0];
  // US options stop trading at 16:00 New York on the expiry date; Yahoo gives that date's midnight UTC.
  const T = Math.max((expiry + 21 * 3600 - now / 1000) / YEAR_S, 1 / (365 * 24));
  const byStrike = new Map();
  for (const [list, type] of [[set.calls, "call"], [set.puts, "put"]])
    for (const o of list || []) {
      if (!Number.isFinite(o.strike)) continue;
      const row = byStrike.get(o.strike) || { strike: o.strike, call: null, put: null };
      row[type] = yahooSide(o, type, S, T);
      byStrike.set(o.strike, row);
    }
  return {
    symbol,
    source: "Yahoo",
    delayed: true,
    rate: RATE,
    currency: r.quote?.currency || "USD",
    underlying: num(S),
    spot: num(S),
    expiry,
    expiries: r.expirationDates,
    asOf: (r.quote?.regularMarketTime || now / 1000) * 1000,
    rows: [...byStrike.values()].sort((a, b) => a.strike - b.strike),
  };
}

async function yahooChain(ticker, symbol, expiry) {
  const res = await yahooFetch(`https://query2.finance.yahoo.com/v7/finance/options/${encodeURIComponent(ticker)}${expiry ? `?date=${expiry}` : ""}`);
  if (res.status === 404) throw new OptionsError("No options are listed for this symbol.", 404);
  if (res.status === 429) throw new OptionsError("Yahoo is limiting requests right now. Try again in a minute.", 503);
  if (!res.ok) throw new OptionsError(`Yahoo returned HTTP ${res.status}`, 502);
  return parseYahoo(await res.json(), symbol);
}

// ---------- Deribit ----------
const MONTHS = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };
// "BTC-29JAN27-36000-P" -> { expiry (seconds, 08:00 UTC), strike, type }
export function parseInstrument(name) {
  const m = /^[A-Z]+-(\d{1,2})([A-Z]{3})(\d{2})-(\d+(?:d\d+)?)-([CP])$/.exec(String(name));
  if (!m || MONTHS[m[2]] == null) return null;
  return { expiry: Date.UTC(2000 + Number(m[3]), MONTHS[m[2]], Number(m[1]), 8) / 1000, strike: Number(m[4].replace("d", ".")), type: m[5] === "C" ? "call" : "put" };
}

export function parseDeribit(list, symbol, coin, expiry, now = Date.now()) {
  const items = (Array.isArray(list) ? list : []).map((x) => ({ x, p: parseInstrument(x.instrument_name) })).filter(({ p }) => p && p.expiry * 1000 > now);
  if (!items.length) throw new OptionsError("Deribit lists no options right now.", 502);
  const expiries = [...new Set(items.map(({ p }) => p.expiry))].sort((a, b) => a - b);
  const exp = expiries.includes(Number(expiry)) ? Number(expiry) : expiries[0];
  const T = Math.max((exp - now / 1000) / YEAR_S, 1 / (365 * 24));
  const these = items.filter(({ p }) => p.expiry === exp);
  const F = these.map(({ x }) => x.underlying_price).find((v) => v > 0);
  const spot = these.map(({ x }) => x.estimated_delivery_price).find((v) => v > 0);
  const byStrike = new Map();
  for (const { x, p } of these) {
    const usd = (v) => (Number.isFinite(v) && v > 0 && F ? v * F : null);
    const iv = x.mark_iv > 0 ? x.mark_iv / 100 : null;
    const g = iv && F ? greeks(p.type, F, p.strike, T, iv) : null;
    const row = byStrike.get(p.strike) || { strike: p.strike, call: null, put: null };
    row[p.type] = {
      contract: x.instrument_name,
      bid: usd(x.bid_price),
      ask: usd(x.ask_price),
      last: usd(x.last),
      mark: usd(x.mark_price),
      volume: num(x.volume) ?? 0,
      oi: num(x.open_interest) ?? 0,
      iv,
      ...(g || { delta: null, gamma: null, theta: null, vega: null }),
      itm: F ? (p.type === "call" ? p.strike < F : p.strike > F) : false,
    };
    byStrike.set(p.strike, row);
  }
  return {
    symbol,
    source: "Deribit",
    delayed: false,
    rate: 0,
    currency: "USD",
    coin,
    underlying: num(F),
    spot: num(spot),
    expiry: exp,
    expiries,
    asOf: now,
    rows: [...byStrike.values()].sort((a, b) => a.strike - b.strike),
  };
}

const deribitCache = new Map(); // coin -> { at, list }
async function deribitList(coin) {
  const c = deribitCache.get(coin);
  if (c && Date.now() - c.at < 30e3) return c.list;
  const res = await globalThis.fetch(`https://www.deribit.com/api/v2/public/get_book_summary_by_currency?currency=${coin}&kind=option`, { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new OptionsError(`Deribit returned HTTP ${res.status}`, 502);
  const list = (await res.json())?.result;
  if (!Array.isArray(list)) throw new OptionsError("Deribit's answer wasn't in the expected form", 502);
  deribitCache.set(coin, { at: Date.now(), list });
  return list;
}

// ---------- NSE ----------
// NSE's site wants the cookies its own page sets; asked again after 5 minutes or when refused.
// www.nseindia.in is where NSE sends its data requests; www.nseindia.com is tried when it fails.
const NSE_UA = { "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36", "Accept-Language": "en-US,en;q=0.9" };
const NSE_HOSTS = ["https://www.nseindia.in", "https://www.nseindia.com"];
let nse = null; // { base, cookie, at }
async function nseSession(force = false) {
  if (!force && nse && Date.now() - nse.at < 5 * 60e3) return nse;
  let last = null;
  for (const base of NSE_HOSTS) {
    try {
      const home = await globalThis.fetch(`${base}/option-chain`, { headers: { ...NSE_UA, Accept: "text/html" }, signal: AbortSignal.timeout(12000) });
      const cookie = (home.headers.getSetCookie?.() || []).map((c) => c.split(";")[0]).filter(Boolean).join("; ");
      if (home.ok && cookie) return (nse = { base: new URL(home.url || base).origin, cookie, at: Date.now() });
      last = new Error(`NSE answered HTTP ${home.status}`);
    } catch (e) {
      last = e;
    }
  }
  console.warn("NSE:", last?.message || "no answer");
  throw new OptionsError("NSE can't be reached right now. Try again in a minute.", 502);
}
async function nseJson(path) {
  for (const retry of [false, true]) {
    const s = await nseSession(retry);
    try {
      const res = await globalThis.fetch(`${s.base}${path}`, { headers: { ...NSE_UA, Accept: "application/json", Referer: `${s.base}/option-chain`, Cookie: s.cookie }, signal: AbortSignal.timeout(15000) });
      const text = await res.text();
      if (res.ok && /^\s*[{[]/.test(text)) return JSON.parse(text);
      if (retry) throw new OptionsError("NSE can't be reached right now. Try again in a minute.", 502);
    } catch (e) {
      if (retry) throw e instanceof OptionsError ? e : new OptionsError("NSE can't be reached right now. Try again in a minute.", 502);
    }
  }
}

const MON = Object.keys(MONTHS);
// "29-Dec-2026" <-> seconds at 15:30 India time (10:00 UTC), when NSE options expire.
export const nseExpiry = (s) => {
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(String(s));
  return m && MONTHS[m[2].toUpperCase()] != null ? Date.UTC(Number(m[3]), MONTHS[m[2].toUpperCase()], Number(m[1]), 10) / 1000 : null;
};
const nseDate = (sec) => {
  const d = new Date(sec * 1000);
  return `${String(d.getUTCDate()).padStart(2, "0")}-${MON[d.getUTCMonth()][0]}${MON[d.getUTCMonth()].slice(1).toLowerCase()}-${d.getUTCFullYear()}`;
};
// "24-Dec-2026 15:45:00" (India time) -> ms
const nseTime = (s) => {
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4}) (\d{2}):(\d{2}):(\d{2})$/.exec(String(s));
  return m ? Date.UTC(Number(m[3]), MONTHS[m[2].toUpperCase()], Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6])) - 5.5 * 3600e3 : null;
};

function nseSide(o, type, S, T) {
  if (!o || !Number.isFinite(o.strikePrice)) return null;
  const bid = pos(o.buyPrice1), ask = pos(o.sellPrice1), last = pos(o.lastPrice);
  const mid = bid && ask && ask >= bid ? (bid + ask) / 2 : null;
  const mark = mid ?? last;
  let iv = o.impliedVolatility > 0 ? o.impliedVolatility / 100 : null;
  if (iv == null && mark) iv = impliedVol(mark, type, S, o.strikePrice, T, NSE_RATE);
  const g = iv ? greeks(type, S, o.strikePrice, T, iv, NSE_RATE) : null;
  return {
    contract: String(o.identifier || ""),
    bid,
    ask,
    last,
    mark,
    volume: num(o.totalTradedVolume) ?? 0,
    oi: num(o.openInterest) ?? 0,
    oiChange: num(o.changeinOpenInterest),
    iv,
    ...(g || { delta: null, gamma: null, theta: null, vega: null }),
    itm: type === "call" ? o.strikePrice < S : o.strikePrice > S,
  };
}

export function parseNse(j, symbol, expiries, expiry, now = Date.now()) {
  const rec = j?.records;
  const data = Array.isArray(rec?.data) ? rec.data : [];
  if (!data.length) throw new OptionsError("No options are listed for this symbol.", 404);
  const S = rec.underlyingValue ?? data.find((x) => x.CE?.underlyingValue || x.PE?.underlyingValue)?.CE?.underlyingValue;
  const T = Math.max((expiry - now / 1000) / YEAR_S, 1 / (365 * 24));
  const rows = data
    .filter((x) => Number.isFinite(x.strikePrice ?? x.CE?.strikePrice ?? x.PE?.strikePrice))
    .map((x) => {
      const strike = x.strikePrice ?? x.CE?.strikePrice ?? x.PE?.strikePrice;
      return { strike, call: nseSide(x.CE && { strikePrice: strike, ...x.CE }, "call", S, T), put: nseSide(x.PE && { strikePrice: strike, ...x.PE }, "put", S, T) };
    })
    .sort((a, b) => a.strike - b.strike);
  return { symbol, source: "NSE", delayed: true, rate: NSE_RATE, currency: "INR", underlying: num(S), spot: num(S), expiry, expiries, asOf: nseTime(rec.timestamp) || now, rows };
}

const nseInfo = new Map(); // NSE symbol -> { at, expiries }
async function nseChain(src, symbol, expiry) {
  let info = nseInfo.get(src.nse);
  if (!info || Date.now() - info.at > 10 * 60e3) {
    const j = await nseJson(`/api/option-chain-contract-info?symbol=${encodeURIComponent(src.nse)}`);
    const expiries = (j?.expiryDates || []).map(nseExpiry).filter((e) => e && e * 1000 > Date.now() - 6 * 3600e3);
    if (!expiries.length) throw new OptionsError("No options are listed for this symbol.", 404);
    nseInfo.set(src.nse, (info = { at: Date.now(), expiries }));
  }
  const exp = info.expiries.includes(Number(expiry)) ? Number(expiry) : info.expiries[0];
  const j = await nseJson(`/api/option-chain-v3?type=${src.type}&symbol=${encodeURIComponent(src.nse)}&expiry=${nseDate(exp)}`);
  return parseNse(j, symbol, info.expiries, exp);
}

// ---------- the chain ----------
const cache = new Map(); // "symbol|expiry" -> { at, chain }
export async function chain(symbol, expiry = null) {
  const src = optionSource(symbol);
  if (!src) throw new OptionsError("Options are available for US stocks and ETFs, NSE stocks with options, the S&P 500, Nasdaq-100, Russell 2000, NIFTY 50 and NIFTY Bank indices, Bitcoin and Ether.", 404);
  if (src.source === "Deribit") return parseDeribit(await deribitList(src.coin), symbol, src.coin, expiry);
  const key = `${symbol}|${expiry || ""}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 60e3) return hit.chain;
  const c = src.source === "NSE" ? await nseChain(src, symbol, expiry) : await yahooChain(src.ticker, symbol, expiry ? Number(expiry) : null);
  cache.set(key, { at: Date.now(), chain: c });
  while (cache.size > 100) cache.delete(cache.keys().next().value);
  return c;
}
