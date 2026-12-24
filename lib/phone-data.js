// What the phone view (lib/phone-wifi.js) shows: your watchlists with prices and today's move, one
// symbol's price, small chart and "why did it move" facts for its latest day, the alerts that went
// off, and a portfolio summary. Read-only: these only read your files and ask for prices.
// A phone can only ask about symbols that are on your watchlists, in your portfolio or in your
// alerts list, so the LAN side can't be used to make OpenWick fetch anything else.
import { moveAt } from "../public/js/big-moves.js";
import { benchmarkOf, barCovering, verdictOf } from "../public/js/move-facts.js";
import { currencyOf } from "../public/js/currency.js";
import { COUNTRIES } from "../public/lib/markets.js";

const isSection = (s) => String(s).startsWith("###");
// Portfolio rows saved as plain NSE symbols (RELIANCE) chart as YAHOO:RELIANCE.NS, as on the
// Portfolio page.
export const holdingSymbol = (s) => (String(s).includes(":") ? String(s) : `YAHOO:${s}.NS`);
const curOf = (s) => { const c = currencyOf(s); return c === "GBX" ? "GBP" : c; };
const unitOf = (s) => (currencyOf(s) === "GBX" ? 0.01 : 1);

// The watchlists in their saved order, sections kept as headings.
export function listsOf(state, label = (s) => s) {
  const lists = state?.watchlists && typeof state.watchlists === "object" ? state.watchlists : {};
  return {
    active: lists[state?.activeWatchlist] ? state.activeWatchlist : Object.keys(lists)[0] || null,
    lists: Object.entries(lists).map(([name, items]) => ({
      name,
      rows: (Array.isArray(items) ? items : []).map((s) => (isSection(s) ? { section: String(s).slice(3) } : { symbol: String(s), label: label(String(s)) })),
    })),
  };
}

// Every symbol a phone may ask about.
export function knownSymbols(state, portfolio, log) {
  const out = new Set();
  for (const items of Object.values(state?.watchlists || {})) for (const s of Array.isArray(items) ? items : []) if (!isSection(s)) out.add(String(s));
  for (const h of portfolio?.holdings || []) if (h?.symbol) out.add(holdingSymbol(h.symbol));
  for (const e of log || []) if (e?.symbol) out.add(String(e.symbol));
  return out;
}

const finite = (v) => (Number.isFinite(v) ? v : null);
const safeUrl = (u) => (/^https?:\/\//i.test(String(u || "")) ? String(u) : null);

export function viewsFor(deps) {
  const known = () => knownSymbols(deps.state(), deps.portfolio(), deps.alertLog());

  async function quotes(listName) {
    const list = deps.state()?.watchlists?.[listName];
    if (!Array.isArray(list)) return null;
    const syms = [...new Set(list.filter((s) => !isSection(s)).map(String))].slice(0, 200);
    const q = syms.length ? await deps.quotes(syms) : {};
    return Object.fromEntries(syms.map((s) => [s, { price: finite(q[s]?.price), changePct: finite(q[s]?.changePct), cur: currencyOf(s) }]));
  }

  // One symbol: its latest price, about three months of daily closes, and its latest day's move
  // next to its market's benchmark over the same day, with headlines from around then.
  async function symbol(sym) {
    if (!sym || !known().has(sym)) return null;
    const [bars, q] = await Promise.all([
      deps.candles(sym, "1D", 130).catch(() => []),
      deps.quotes([sym]).catch(() => ({})),
    ]);
    const i = bars.length - 1;
    const stock = moveAt(bars, i);
    const bench = benchmarkOf(sym);
    let move = null, headlines = [];
    if (stock) {
      const t = bars[i].time;
      let market = null;
      if (bench && !bench.self) {
        const mb = await deps.candles(bench.symbol, "1D", 130).catch(() => []);
        const j = barCovering(mb, t, 86400);
        market = j > 0 ? moveAt(mb, j) : null;
      }
      move = {
        time: t, pct: stock.pct, x: finite(stock.x), vol: finite(stock.vol),
        bench: bench ? { name: bench.name, self: !!bench.self, pct: market ? market.pct : null, x: market ? finite(market.x) : null } : null,
        verdict: verdictOf(stock, market),
      };
      // As on the chart's card: from half a day before the bar to a day after it starts.
      // A slow news feed doesn't hold the page up: after 4 seconds it shows without headlines (the
      // fetch goes on, and its headlines are kept for next time).
      const none = { own: [], market: [] };
      const h = await Promise.race([deps.headlines(sym, (t - 12 * 3600) * 1000, (t + 24 * 3600) * 1000).catch(() => none), new Promise((r) => setTimeout(() => r(none), 4000).unref?.())]);
      headlines = [...(h.own || []), ...(h.market || [])].slice(0, 4).map((n) => ({ title: String(n.title || ""), source: n.source ? String(n.source) : "", time: finite(n.time), url: safeUrl(n.url) }));
    }
    return {
      symbol: sym,
      label: deps.label(sym),
      name: deps.name?.(sym) || null,
      cur: currencyOf(sym),
      price: finite(q[sym]?.price) ?? (bars.at(-1)?.close ?? null),
      changePct: finite(q[sym]?.changePct) ?? (stock ? stock.pct : null),
      closes: bars.slice(-66).map((b) => [b.time, b.close]),
      move,
      headlines,
    };
  }

  // The alerts that went off, newest first (the app keeps the last 500; the phone gets 50).
  function alerts() {
    return {
      events: (deps.alertLog() || []).slice(0, 50).map((e) => ({
        at: e.at, text: String(e.text || ""), symbol: e.symbol || null, label: e.symbol ? deps.label(e.symbol) : null, price: finite(e.price),
      })),
    };
  }

  // The portfolio in your home market's currency (Settings → General → Markets), like the
  // Portfolio page: value, invested, profit and loss, and today's change, plus each holding.
  async function portfolio() {
    const pf = deps.portfolio() || {};
    const holdings = (pf.holdings || []).filter((h) => h?.symbol && Number(h.qty));
    const home = COUNTRIES.find((c) => c.code === deps.setup()?.home && c.cur);
    const base = home?.cur || curOf(holdingSymbol(holdings[0]?.symbol || "")) || "USD";
    if (!holdings.length) return { base, holdings: [], count: 0 };
    const syms = holdings.map((h) => holdingSymbol(h.symbol));
    const curs = [...new Set(syms.map((s) => curOf(s) || base))].filter((c) => c !== base);
    const q = await deps.quotes([...new Set([...syms, ...curs.map((c) => `YAHOO:${c}${base}=X`)])]).catch(() => ({}));
    const fx = { [base]: 1, ...Object.fromEntries(curs.map((c) => [c, finite(q[`YAHOO:${c}${base}=X`]?.price)])) };
    const rows = holdings.map((h, k) => {
      const s = syms[k], qt = q[s] || {};
      const rate = unitOf(s) * (fx[curOf(s) || base] ?? NaN);
      const price = finite(qt.price), chg = finite(qt.changePct);
      const value = price != null && Number.isFinite(rate) ? price * h.qty * rate : null;
      const cost = Number.isFinite(rate) ? (Number(h.avg) || 0) * h.qty * rate : null;
      const prev = price != null && chg != null ? price / (1 + chg / 100) : null;
      return {
        symbol: s, label: deps.label(s), qty: h.qty, price, cur: currencyOf(s), dayPct: chg, value, cost,
        day: prev != null && Number.isFinite(rate) ? (price - prev) * h.qty * rate : null,
        pnlPct: price != null && h.avg ? ((price - h.avg) / h.avg) * 100 : null,
      };
    });
    const priced = rows.filter((r) => r.value != null);
    const sum = (list, k) => list.reduce((a, r) => a + (r[k] || 0), 0);
    // Profit and loss counts the priced holdings that have an average price.
    const withCost = priced.filter((r) => r.cost > 0);
    const pnl = withCost.length ? sum(withCost, "value") - sum(withCost, "cost") : null;
    const value = sum(priced, "value"), day = sum(priced, "day"), prevTotal = value - day;
    rows.sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
    return {
      base, count: rows.length, unpriced: rows.length - priced.length,
      value, invested: sum(rows, "cost"),
      pnl, pnlPct: pnl != null ? (pnl / sum(withCost, "cost")) * 100 : null,
      day, dayPct: prevTotal ? (day / prevTotal) * 100 : null,
      holdings: rows.slice(0, 100),
    };
  }

  return { lists: () => listsOf(deps.state(), deps.label), quotes, symbol, alerts, portfolio };
}
