// Portfolio from transactions (the ledger): buys, sells, dividends, splits, fees, deposits and
// withdrawals -> holdings by the average-cost method, realised and unrealised gain, dividends, the
// money put in and taken out, value over time, XIRR and time-weighted return. No DOM use, so the
// portfolio page, the server (lib/ledger.js) and the Node tests share it.
//
// A transaction: { id, date "YYYY-MM-DD", account, symbol, side, qty, price, fees, amount, ratio,
// currency, note }.
//   buy, sell   qty units at price (in `currency`), plus fees in the same currency
//   dividend    amount received (gross) in `currency`, fees = tax held back
//   split       ratio "2:1" (new shares for old); the price data's splits are applied too
//   fee         amount paid, with or without a symbol
//   deposit, withdrawal   cash put into or taken out of an account
//
// Symbols are the portfolio's: plain NSE codes (RELIANCE), US:AAPL, YAHOO:SHEL.L, BINANCE:BTCUSDT.
// A holding's own currency is its exchange's (GBX for London: prices in pence, as the portfolio
// keeps them). Home-currency figures use `rate(currency, unixDay)`: how many home-currency units
// one unit of that currency was worth that day (null when unknown).
//
// Average cost: each account keeps one pool per symbol. A buy adds its cost (fees included) to the
// pool; a sale takes out the pool's average cost per unit, and the difference from what it brought
// in (after fees) is realised gain. Splits change the units, not the cost.
//
// Money in and out: an account with deposit or withdrawal rows keeps a cash balance, and only its
// deposits and withdrawals are money put in or taken out. In an account without them every buy is
// money put in, and every sale and dividend money taken out.

import { currencyOf } from "../js/currency.js";
import { fiatOf } from "../js/fx.js";
import { xirr } from "./calc.js";
import { dayKey, detectBroker, isDerivative, parseWhen, readFills, slashOrder, summarise, symbolId, tzOf } from "./journal.js";
import { EXCHANGES, exchangeOf } from "./markets.js";

export const SIDES = ["buy", "sell", "dividend", "split", "fee", "deposit", "withdrawal"];
export const TRADE_SIDES = new Set(["buy", "sell"]);
export const AMOUNT_SIDES = new Set(["dividend", "fee", "deposit", "withdrawal"]);
export const NEEDS_SYMBOL = new Set(["buy", "sell", "dividend", "split"]);
export const METHOD = "average cost";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const dayOf = (date) => Date.parse(`${date}T00:00:00Z`) / 1000;
export const dateOf = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const fin = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

// The app's symbol for a portfolio symbol (plain codes are NSE shares).
export const appSymbol = (s) => (String(s).includes(":") ? s : `YAHOO:${s}.NS`);
// The portfolio's symbol for one of the app's (YAHOO:TCS.NS is kept as plain TCS).
export const holdingSymbol = (s) => String(s || "").toUpperCase().replace(/^YAHOO:([A-Z0-9&\-_]+)\.NS$/, "$1");
// The currency a holding is priced in: GBX for London (pence), USDT for BINANCE:BTCUSDT; null when
// the symbol isn't a price the app knows.
export const ownCurrency = (symbol) => currencyOf(appSymbol(symbol)) || null;

// Currencies that are the same money: pence and pounds, a dollar stablecoin and the dollar.
const family = (c) => {
  const u = String(c || "").toUpperCase();
  return u === "GBX" ? "GBP" : fiatOf(u);
};
const scale = (c) => (String(c || "").toUpperCase() === "GBX" ? 0.01 : 1);
// Units of `to` one unit of `from` is: 100 from GBP to GBX, 1 for USD to USDT, null for two different
// currencies (that needs an exchange rate).
export function unitFactor(from, to) {
  if (!from || !to) return from === to || !from || !to ? 1 : null;
  return family(from) === family(to) ? scale(from) / scale(to) : null;
}
// The cash a currency's amounts go into (pounds for pence, dollars for a dollar stablecoin).
export const cashCurrency = (c) => family(c);

// "4:1" -> 4 (four shares for each one), "1:10" -> 0.1, "3/2" -> 1.5, 2 -> 2; null otherwise.
export function splitFactor(ratio) {
  const m = /^\s*(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)\s*$/.exec(String(ratio ?? ""));
  if (m) {
    const a = Number(m[1]), b = Number(m[2]);
    return a > 0 && b > 0 ? a / b : null;
  }
  const n = typeof ratio === "number" ? ratio : NaN;
  return n > 0 ? n : null;
}

// The chart events of one symbol ([{ time, kind: "split", ratio }]) -> [{ date, ratio }].
export const splitsFromEvents = (events) =>
  (events || []).filter((e) => e?.kind === "split" && Number.isFinite(e.time) && splitFactor(e.ratio)).map((e) => ({ date: dateOf(e.time), ratio: String(e.ratio) }));

// Every split to apply, by symbol: split rows, plus the price data's (`auto`: { symbol: [{ date,
// ratio }] }) unless a split row is within 7 days of it (the same split, written down by hand).
export function splitList(txns, auto = {}) {
  const out = {};
  const add = (sym, date, ratio, from) => {
    const factor = splitFactor(ratio);
    if (!factor || factor === 1 || !DATE.test(date)) return;
    (out[sym] ||= []).push({ date, factor, from });
  };
  for (const t of txns || []) if (t.side === "split" && t.symbol) add(t.symbol, t.date, t.ratio, "row");
  for (const [sym, list] of Object.entries(auto || {}))
    for (const s of list || []) {
      const near = (out[sym] || []).some((x) => x.from === "row" && Math.abs(dayOf(x.date) - dayOf(s.date)) <= 7 * 86400);
      if (!near) add(sym, s.date, s.ratio, "data");
    }
  for (const l of Object.values(out)) l.sort((a, b) => a.date.localeCompare(b.date));
  return out;
}

// Rows that can be used, in the order they happened: by date, then as written (a file's order).
export function usable(t) {
  if (!t || !SIDES.includes(t.side) || !DATE.test(String(t.date))) return false;
  if (NEEDS_SYMBOL.has(t.side) && !t.symbol) return false;
  if (TRADE_SIDES.has(t.side)) return fin(t.qty) > 0 && fin(t.price) > 0;
  if (t.side === "split") return !!splitFactor(t.ratio);
  return fin(t.amount) > 0;
}

// The working state, moved forward one date at a time with `advance(date)`.
//   opts.splits: splitList(); opts.rate(currency, unixDay) for home-currency figures (none: they are NaN)
export function createBook(txns, { splits = {}, rate = null } = {}) {
  const rows = (txns || []).map((t, i) => ({ t, i })).filter(({ t }) => usable(t) && t.side !== "split");
  const events = [
    ...rows.map(({ t, i }) => ({ date: t.date, k: 1, i, t })),
    ...Object.entries(splits).flatMap(([symbol, l]) => l.map((s, j) => ({ date: s.date, k: 0, i: j, split: { symbol, factor: s.factor } }))),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.k - b.k || a.i - b.i);
  const cashAccounts = new Set((txns || []).filter((t) => usable(t) && (t.side === "deposit" || t.side === "withdrawal")).map((t) => t.account || ""));
  const book = {
    positions: new Map(), // "account|symbol" -> position
    cash: new Map(), // account -> { currency: amount }
    flows: [], // money put in (+) or taken out (-), in the home currency: { date, amount }
    realised: 0, dividends: 0, fees: 0, // home currency
    oversold: 0, // sales of more than the account held (the extra is left out)
    unconverted: 0, // rows priced in another currency than the holding's, with no rate for that day
    missingRates: new Set(), // currencies without a rate on a day they were needed
    cashAccounts,
    next: 0,
  };
  const home = (amount, cur, date) => {
    if (!rate) return NaN;
    if (!amount) return 0;
    const r = rate(String(cur || "").toUpperCase(), dayOf(date));
    if (!(r > 0)) {
      book.missingRates.add(String(cur || "").toUpperCase());
      return NaN;
    }
    return amount * r;
  };
  const safe = (v) => (Number.isFinite(v) ? v : 0);
  const pos = (account, symbol, cur) => {
    const key = `${account}|${symbol}`;
    let p = book.positions.get(key);
    if (!p) book.positions.set(key, (p = { account, symbol, own: ownCurrency(symbol) || String(cur || "").toUpperCase(), qty: 0, costOwn: 0, costHome: 0, realisedOwn: 0, realisedHome: 0, divOwn: 0, divHome: 0, feesOwn: 0, feesHome: 0, buys: 0, sells: 0 }));
    return p;
  };
  // One unit of `cur` in the holding's own currency on `date`.
  const toOwn = (cur, own, date) => {
    const k = unitFactor(cur, own);
    if (k != null) return k;
    if (rate) {
      const a = rate(String(cur).toUpperCase(), dayOf(date)), b = rate(String(own).toUpperCase(), dayOf(date));
      if (a > 0 && b > 0) return a / b;
    }
    book.unconverted++;
    return 1;
  };
  const cashMove = (account, cur, amount) => {
    const c = book.cash.get(account) || {};
    const fam = cashCurrency(cur);
    c[fam] = (c[fam] || 0) + amount * scale(cur);
    book.cash.set(account, c);
  };
  const flow = (date, amount) => {
    if (amount) book.flows.push({ date, amount });
  };
  function apply(e) {
    if (e.split) {
      for (const p of book.positions.values()) if (p.symbol === e.split.symbol && p.qty > 0) p.qty *= e.split.factor;
      return;
    }
    const t = e.t, acct = t.account || "", cur = String(t.currency || ownCurrency(t.symbol) || "").toUpperCase();
    const inCash = cashAccounts.has(acct);
    const qty = fin(t.qty), price = fin(t.price), fees = Math.abs(fin(t.fees)), amount = Math.abs(fin(t.amount));
    if (t.side === "buy") {
      const p = pos(acct, t.symbol, cur), k = toOwn(cur, p.own, t.date);
      const paid = qty * price + fees, paidHome = home(paid, cur, t.date);
      p.qty += qty;
      p.costOwn += paid * k;
      p.costHome += safe(paidHome);
      p.buys++;
      if (inCash) cashMove(acct, cur, -paid);
      else flow(t.date, safe(paidHome));
    } else if (t.side === "sell") {
      const p = pos(acct, t.symbol, cur), k = toOwn(cur, p.own, t.date);
      const sold = Math.min(qty, p.qty);
      if (sold < qty - 1e-9) book.oversold++;
      if (!(sold > 0)) return;
      const share = sold / p.qty, part = sold / qty;
      const got = sold * price - fees * part, gotHome = home(got, cur, t.date);
      const costOwn = p.costOwn * share, costHome = p.costHome * share;
      p.realisedOwn += got * k - costOwn;
      p.realisedHome += safe(gotHome) - costHome;
      book.realised += safe(gotHome) - costHome;
      p.qty -= sold;
      p.costOwn -= costOwn;
      p.costHome -= costHome;
      if (p.qty < 1e-9) Object.assign(p, { qty: 0, costOwn: 0, costHome: 0 });
      p.sells++;
      if (inCash) cashMove(acct, cur, got);
      else flow(t.date, -safe(gotHome));
    } else if (t.side === "dividend") {
      const p = pos(acct, t.symbol, cur), net = amount - fees, netHome = safe(home(net, cur, t.date));
      p.divOwn += net * toOwn(cur, p.own, t.date);
      p.divHome += netHome;
      book.dividends += netHome;
      if (inCash) cashMove(acct, cur, net);
      else flow(t.date, -netHome);
    } else if (t.side === "fee") {
      const paidHome = safe(home(amount, cur, t.date));
      if (t.symbol) {
        const p = pos(acct, t.symbol, cur);
        p.feesOwn += amount * toOwn(cur, p.own, t.date);
        p.feesHome += paidHome;
      }
      book.fees += paidHome;
      if (inCash) cashMove(acct, cur, -amount);
      else flow(t.date, paidHome);
    } else if (t.side === "deposit" || t.side === "withdrawal") {
      const sign = t.side === "deposit" ? 1 : -1;
      cashMove(acct, cur, sign * amount);
      flow(t.date, sign * safe(home(amount, cur, t.date)));
    }
  }
  book.advance = (date) => {
    while (book.next < events.length && events[book.next].date <= date) apply(events[book.next++]);
    return book;
  };
  return book;
}

// Positions merged across accounts, one per symbol (a symbol held in two accounts is one holding).
export function bySymbol(book) {
  const out = new Map();
  for (const p of book.positions.values()) {
    const h = out.get(p.symbol);
    if (!h) out.set(p.symbol, { ...p, accounts: [p.account] });
    else {
      for (const k of ["qty", "costOwn", "costHome", "realisedOwn", "realisedHome", "divOwn", "divHome", "feesOwn", "feesHome", "buys", "sells"]) h[k] += p[k];
      if (!h.accounts.includes(p.account)) h.accounts.push(p.account);
    }
  }
  return [...out.values()];
}

const round = (v, d = 8) => Math.round(v * 10 ** d) / 10 ** d;
// Today's holdings in the portfolio's own shape: [{ symbol, qty, avg }], avg in the share's own
// currency (pence for London), fees included in the cost.
export function holdingsOf(txns, { splits = {} } = {}) {
  const book = createBook(txns, { splits }).advance("9999-12-31");
  return bySymbol(book).filter((h) => h.qty > 1e-9).map((h) => ({ symbol: h.symbol, qty: round(h.qty), avg: h.costOwn / h.qty }));
}

// The last value on or before day t in { times, closes } (null before the series starts).
export function closeOn(series, t) {
  const T = series?.times;
  if (!T?.length || t < T[0]) return null;
  let lo = 0, hi = T.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (T[m] <= t) lo = m;
    else hi = m - 1;
  }
  return series.closes[lo];
}

// How many of today's shares one share held on `date` has become (the product of later splits). Price
// histories are adjusted for splits, so a past day's value is its shares × this × that day's close.
const laterSplits = (list, date) => (list || []).reduce((k, s) => (s.date > date ? k * s.factor : k), 1);

// The value of everything held at the end of `date`, in the home currency: shares at that day's
// close plus the cash of accounts that keep it. `price(symbol, unixDay)` gives a close (adjusted for
// splits when `adjusted`), or null: that holding then counts at its cost. { value, unpriced }
export function valueOn(book, date, { price, rate, splits = {}, adjusted = true }) {
  const d = dayOf(date);
  let value = 0, unpriced = 0;
  for (const p of book.positions.values()) {
    if (!(p.qty > 0)) continue;
    const c = price(p.symbol, d), r = rate ? rate(p.own, d) : NaN;
    if (c == null || !(r > 0)) {
      unpriced++;
      value += p.costHome;
      continue;
    }
    value += p.qty * (adjusted ? laterSplits(splits[p.symbol], date) : 1) * c * r;
  }
  for (const c of book.cash.values())
    for (const [cur, amt] of Object.entries(c)) {
      const r = rate ? rate(cur, d) : NaN;
      if (r > 0) value += amt * r;
    }
  return { value, unpriced };
}

// Value over time: one point per day in `days` (sorted dates), each { date, value, invested (money put
// in so far, net), in, out (money put in and taken out since the previous point) }. `closes`: { symbol:
// { times, closes } } daily, split-adjusted.
export function timeline(txns, { splits = {}, rate, closes = {}, days, adjusted = true }) {
  const book = createBook(txns, { splits, rate });
  const price = (sym, d) => closeOn(closes[sym], d);
  const out = [];
  let invested = 0, seen = 0;
  for (const date of days) {
    book.advance(date);
    let fin = 0, fout = 0;
    for (; seen < book.flows.length; seen++) {
      const a = book.flows[seen].amount;
      if (a > 0) fin += a;
      else fout -= a;
    }
    invested += fin - fout;
    const v = valueOn(book, date, { price, rate, splits, adjusted });
    out.push({ date, value: v.value, invested, in: fin, out: fout, unpriced: v.unpriced });
  }
  return out;
}

// The days to draw: every day any held symbol traded, from the first transaction to `today`, plus
// the transaction dates themselves.
export function timelineDays(txns, closes = {}, today = dateOf(Date.now() / 1000)) {
  const dates = (txns || []).filter(usable).map((t) => t.date).sort();
  if (!dates.length) return [];
  const first = dates[0], set = new Set(dates.filter((d) => d <= today));
  for (const s of Object.values(closes)) for (const t of s?.times || []) {
    const d = dateOf(t);
    if (d >= first && d <= today) set.add(d);
  }
  set.add(today);
  return [...set].sort();
}

// Time-weighted return over timeline points: each day's growth with money put in counted at the start
// of the day and money taken out at its end, chained. It leaves out the effect of when and how much
// money went in, so it measures the holdings, not the timing. { pct, yearlyPct (over a year or more),
// from, to, days } or null.
export function twr(points) {
  let g = 1, prev = 0, from = null, to = null;
  for (const p of points || []) {
    const base = prev + p.in;
    if (base > 1e-9 && Number.isFinite(p.value)) {
      g *= (p.value + p.out) / base;
      from ??= p.date;
      to = p.date;
    }
    prev = p.value;
  }
  if (from == null || !Number.isFinite(g)) return null;
  const days = (dayOf(to) - dayOf(from)) / 86400;
  return { pct: (g - 1) * 100, yearlyPct: days >= 365 ? (g ** (365 / days) - 1) * 100 : null, from, to, days };
}

// XIRR (the one yearly rate that matches the money put in and taken out and today's value), with
// calc.js's solver: book.flows plus `value` on `today`.
export function xirrOf(flows, value, today) {
  const f = (flows || []).map((x) => ({ date: x.date, amount: -x.amount }));
  if (value > 0) f.push({ date: today, amount: value });
  return xirr(f);
}

// Everything the page shows. `prices`: { symbol: today's price in its own currency }; `rate` as above;
// `today` "YYYY-MM-DD". { holdings: per symbol (own and home currency), totals, notes }.
export function summary(txns, { splits = {}, rate, prices = {}, today = dateOf(Date.now() / 1000) } = {}) {
  const book = createBook(txns, { splits, rate }).advance("9999-12-31");
  const d = dayOf(today);
  const holdings = bySymbol(book).map((h) => {
    const px = prices[h.symbol];
    const r = rate ? rate(h.own, d) : NaN;
    const valueOwn = h.qty > 0 && px > 0 ? h.qty * px : h.qty > 0 ? null : 0;
    const valueHome = valueOwn != null && r > 0 ? valueOwn * r : h.qty > 0 ? null : 0;
    return {
      ...h, avgOwn: h.qty > 0 ? h.costOwn / h.qty : null, price: px ?? null, valueOwn, valueHome,
      unrealisedOwn: valueOwn != null && h.qty > 0 ? valueOwn - h.costOwn : h.qty > 0 ? null : 0,
      unrealisedHome: valueHome != null && h.qty > 0 ? valueHome - h.costHome : h.qty > 0 ? null : 0,
    };
  });
  let cash = 0;
  for (const c of book.cash.values()) for (const [cur, amt] of Object.entries(c)) {
    const r = rate ? rate(cur, d) : NaN;
    if (r > 0) cash += amt * r;
    else if (amt) book.missingRates.add(cur);
  }
  const open = holdings.filter((h) => h.qty > 0);
  const priced = open.filter((h) => h.valueHome != null);
  const value = priced.reduce((a, h) => a + h.valueHome, 0) + open.filter((h) => h.valueHome == null).reduce((a, h) => a + h.costHome, 0) + cash;
  const invested = book.flows.reduce((a, f) => a + f.amount, 0);
  const put = book.flows.filter((f) => f.amount > 0).reduce((a, f) => a + f.amount, 0);
  const totals = {
    value, cash, invested, putIn: put, takenOut: put - invested,
    cost: open.reduce((a, h) => a + h.costHome, 0),
    unrealised: priced.reduce((a, h) => a + h.unrealisedHome, 0),
    realised: book.realised, dividends: book.dividends, fees: book.fees,
    unpriced: open.length - priced.length,
    xirr: xirrOf(book.flows, value, today),
  };
  totals.gain = totals.unrealised + totals.realised + totals.dividends - totals.fees;
  return { holdings, totals, flows: book.flows, notes: { oversold: book.oversold, unconverted: book.unconverted, missingRates: [...book.missingRates], cashAccounts: [...book.cashAccounts] } };
}

// ---------- import ----------
// Fills from a broker file (public/lib/journal.js readFills, the journal's parsers) -> buy and sell
// rows for one account. Futures and options are left out: they aren't holdings. The date is the
// exchange's own day of the fill. { txns, skipped }
export function fillsToTxns(fills, account, imp = "") {
  const txns = [];
  let skipped = 0;
  const sorted = [...(fills || [])].sort((a, b) => a.t - b.t);
  for (const f of sorted) {
    if (f.kind || isDerivative(f.sym)) { skipped++; continue; }
    txns.push({
      date: dayKey(f.t, f.sym), account, symbol: holdingSymbol(f.sym), side: f.side > 0 ? "buy" : "sell",
      qty: f.qty, price: f.price, ...(f.fee ? { fees: f.fee } : {}), currency: String(f.cur || "").toUpperCase(),
      ...(f.id ? { ref: String(f.id) } : {}), ...(imp ? { imp } : {}),
    });
  }
  return { txns, skipped };
}

const norm = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
const num = (v) => {
  const n = parseFloat(String(v ?? "").trim().replace(/[₹$£€¥,\s]|HK\$/g, "").replace(/^\((.*)\)$/, "-$1"));
  return Number.isFinite(n) ? n : NaN;
};
const COLS = {
  date: ["date", "tradedate", "datetime", "time", "timestamp", "settlementdate", "valuedate"],
  side: ["type", "side", "action", "transactiontype", "activity", "buysell", "kind"],
  symbol: ["symbol", "ticker", "instrument", "tradingsymbol", "stock", "security"],
  qty: ["quantity", "qty", "shares", "units"],
  price: ["price", "tradeprice", "priceshare", "unitprice", "avgprice"],
  amount: ["amount", "value", "total", "netamount", "cash"],
  fees: ["fees", "fee", "commission", "commissions", "charges", "tax", "withholdingtax"],
  currency: ["currency", "ccy"],
  account: ["account", "accountname", "broker", "portfolio"],
  note: ["note", "notes", "description", "memo", "comment"],
  ratio: ["ratio", "splitratio"],
  exchange: ["exchange", "market"],
};
// "Buy", "Sell", "Dividend", "Stock split", "Fee", "Deposit", "Withdrawal" and their usual spellings.
export function sideOf(v, qty = NaN) {
  const s = norm(v);
  if (/^(b|buy|bought|bot|purchase|long)$/.test(s) || /^(market|limit)?buy/.test(s)) return "buy";
  if (/^(s|sell|sold|sld)$/.test(s) || /^(market|limit)?sell/.test(s)) return "sell";
  if (/div/.test(s)) return "dividend";
  if (/split|bonus/.test(s)) return "split";
  if (/withdraw|payout/.test(s)) return "withdrawal";
  if (/deposit|topup|transferin|contribution/.test(s)) return "deposit";
  if (/fee|charge|commission|tax/.test(s)) return "fee";
  if (!s && Number.isFinite(qty) && qty) return qty > 0 ? "buy" : "sell";
  return null;
}

// Is this the ledger's own kind of file (a CSV with a Type column that may hold dividends, splits,
// fees and cash), rather than one broker's trade export?
export function isLedgerFile(rows) {
  const i = headerRow(rows);
  if (i < 0) return false;
  const h = rows[i].map(norm), has = (k) => COLS[k].some((c) => h.includes(c));
  if (!has("date") || !has("side")) return false;
  if (h.includes("amount") || h.includes("ratio")) return true;
  const c = h.findIndex((x) => COLS.side.includes(x));
  return rows.slice(i + 1, i + 400).some((r) => /div|split|bonus|deposit|withdraw|fee/i.test(String(r[c] ?? "")));
}
function headerRow(rows) {
  for (let i = 0; i < Math.min((rows || []).length, 40); i++) {
    const h = rows[i].map(norm);
    if (COLS.side.some((c) => h.includes(c)) && COLS.date.some((c) => h.includes(c))) return i;
  }
  return -1;
}

// The ledger's own CSV (and any like it): Date, Type, Symbol, Quantity, Price, Amount, Fees, Currency,
// Account, Ratio, Note. `opts.symbol(raw, exchange)` turns a symbol as written into the portfolio's
// (the page uses the portfolio's rules for symbols without an exchange); `opts.account(name)` gives
// an account id for an Account column's name. { txns, skipped: [reason, …] }
export function readLedgerRows(rows, { symbol = defaultSymbol, account = () => "", fallbackAccount = "", imp = "" } = {}) {
  const i = headerRow(rows);
  if (i < 0) throw Object.assign(new Error("Couldn't find a header row with Date and Type columns."), { status: 400 });
  const h = rows[i].map(norm);
  const col = (k) => { for (const c of COLS[k]) { const j = h.indexOf(c); if (j >= 0) return j; } return -1; };
  const c = Object.fromEntries(Object.keys(COLS).map((k) => [k, col(k)]));
  const body = rows.slice(i + 1).filter((r) => r.some((x) => String(x ?? "").trim()));
  const order = slashOrder(body.map((r) => r[c.date]));
  const at = (r, k) => (c[k] >= 0 ? r[c[k]] : undefined);
  const txns = [], skipped = [];
  for (const r of body) {
    const q = num(at(r, "qty"));
    const side = sideOf(at(r, "side"), q);
    if (!side) { skipped.push("rows of other kinds"); continue; }
    const rawSym = String(at(r, "symbol") ?? "").trim();
    const sym = rawSym ? symbol(rawSym, String(at(r, "exchange") ?? "").trim()) : "";
    if (rawSym && !sym) { skipped.push("symbols on markets OpenWick doesn't chart"); continue; }
    const when = parseWhen(at(r, "date"), sym ? tzOf(appSymbol(sym)) : "UTC", order);
    if (!when) { skipped.push("unreadable rows"); continue; }
    const date = sym ? dayKey(when.t, appSymbol(sym)) : dateOf(when.t);
    const ex = sym ? EXCHANGES[exchangeOf(appSymbol(sym))] : null;
    const currency = (String(at(r, "currency") ?? "").trim().toUpperCase() || (sym && ownCurrency(sym)) || ex?.cur || "").replace(/[^A-Z]/g, "");
    const price = Math.abs(num(at(r, "price"))), amount = Math.abs(num(at(r, "amount"))), fees = Math.abs(num(at(r, "fees")));
    const t = { date, account: account(String(at(r, "account") ?? "").trim()) || fallbackAccount, symbol: sym, side, currency };
    if (side === "buy" || side === "sell") {
      Object.assign(t, { qty: Math.abs(q), price: price > 0 ? price : Math.abs(q) > 0 && amount > 0 ? amount / Math.abs(q) : NaN });
    } else if (side === "split") {
      t.ratio = String(at(r, "ratio") ?? "").trim() || (Math.abs(q) > 0 ? `${Math.abs(q)}:1` : "");
    } else t.amount = amount > 0 ? amount : Math.abs(q) > 0 && price > 0 ? Math.abs(q) * price : NaN;
    if (fees > 0) t.fees = fees;
    const note = String(at(r, "note") ?? "").trim();
    if (note) t.note = note.slice(0, 500);
    if (imp) t.imp = imp;
    if (!usable(t)) { skipped.push("unreadable rows"); continue; }
    txns.push(t);
  }
  return { txns, skipped };
}
const defaultSymbol = (raw, exchange) => {
  const s = symbolId(raw, { exchange });
  return s ? holdingSymbol(s) : "";
};

// Any file: a broker's trade export through the journal's parsers (buys and sells), else the ledger's
// own kind of CSV (with dividends, splits, fees and cash). `opts` as readLedgerRows, plus `tz` for
// the broker parsers. { broker ("ledger" for the ledger's own kind), txns, skipped: [reason, …] }
export function readTransactions(rows, opts = {}) {
  const broker = detectBroker(rows);
  if ((!broker || broker === "generic") && headerRow(rows) >= 0) {
    const r = readLedgerRows(rows, opts);
    if (r.txns.length) return { broker: "ledger", ...r };
    if (!broker) throw Object.assign(new Error(`No transactions found in this file. ${summarise(r.skipped)}`.trim()), { status: 400 });
  }
  const f = readFills(rows, opts.tz ? { tz: opts.tz } : {});
  const { txns, skipped } = fillsToTxns(f.fills, opts.fallbackAccount || "", opts.imp || "");
  return { broker: f.broker, txns, skipped: [...f.skipped, ...Array(skipped).fill("futures and options rows")] };
}

// New rows not already saved: the same account and broker trade id, or the same account, date,
// symbol, type, quantity, price and amount. Equal rows count as many times as they appear, so a file
// with two equal trades keeps both and importing it again adds nothing. { txns, added, dupes }
const txnKey = (t) => [t.account || "", t.ref ? `#${t.ref}` : [t.date, t.symbol, t.side, t.qty ?? "", t.price ?? "", t.amount ?? "", t.ratio ?? ""].join("|")].join("|");
export function mergeTxns(saved, incoming) {
  const have = new Map();
  for (const t of saved || []) have.set(txnKey(t), (have.get(txnKey(t)) || 0) + 1);
  const added = [];
  for (const t of incoming || []) {
    const k = txnKey(t), n = have.get(k) || 0;
    if (n > 0) have.set(k, n - 1);
    else added.push(t);
  }
  return { txns: [...(saved || []), ...added], added: added.length, dupes: (incoming || []).length - added.length };
}

// The ledger as a CSV that reads back in (readLedgerRows): symbols with their exchange (NSE:TCS).
export function toCsv(doc) {
  const names = Object.fromEntries((doc.accounts || []).map((a) => [a.id, a.name]));
  const q = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const sym = (s) => (s && !s.includes(":") ? `NSE:${s}` : s || "");
  const lines = [["Date", "Account", "Symbol", "Type", "Quantity", "Price", "Amount", "Fees", "Currency", "Ratio", "Note"].join(",")];
  for (const t of doc.txns || [])
    lines.push([t.date, names[t.account] || t.account || "", sym(t.symbol), t.side, t.qty ?? "", t.price ?? "", t.amount ?? "", t.fees ?? "", t.currency || "", t.ratio || "", t.note || ""].map(q).join(","));
  return lines.join("\n") + "\n";
}
