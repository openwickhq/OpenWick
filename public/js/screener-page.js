// Screener page: market tabs, ready-made screens, filters on any metric, column views
// (overview, performance, valuation, profitability, growth, dividends, balance sheet, technicals),
// sorting on any column, CSV export and an optional custom technical rule.
import { api, esc, fmtPrice, fmtNum, download } from "./api.js";
import { $, chartUrl, pageUrl, mountSite, badge, fmtCap, starButton } from "./site.js";
import { ruleHtml, bindRules, readRules, compileRules } from "./rules.js";
import { ask, notice } from "./dialog.js";
import { country, home } from "./country.js";
import { bigMoney, bigUnit, countryByCode, STOCK_COUNTRIES } from "../lib/markets.js";
import { loc, locx, lang } from "./i18n.js";
import { nextEarnings } from "./company-dates.js";
import { sectorName, capName } from "./sector-names.js";
import { HOME } from "./country.js";
import { phoneChoice } from "./phone-setup.js";
import { compileQuery, QueryError } from "../lib/screen-query.js";

// The column views' names (VIEWS_BY_KIND keys), translated where shown.
locx("Overview"); locx("Performance"); locx("Valuation"); locx("Profitability"); locx("Growth"); locx("Dividends"); locx("Balance sheet"); locx("Technicals"); locx("Volume"); locx("Earnings");

// The picked country's stock list and indices (nse / indices for India, us / us-indices…), and crypto.
const C = country(), H = home();
const STOCKS = H.universe, INDEXES = H.indices;
// What a universe is: a stock list, an index list, or one of the crypto lists.
const kind = (u) => (u === "crypto500" || u === "crypto" ? u : /indices$/.test(u) ? "indices" : "nse");
const countryOfU = (u) => (u === "nse" || u === "indices" ? "IN" : countryByCode[String(u).split("-")[0].toUpperCase()]?.code || null);
const curOf = (u) => (countryOfU(u) ? countryByCode[countryOfU(u)].cur : "USD");
const MONEY = ["marketCap", "revenue", "netIncome", "valueTraded"];
// Filter boxes take big amounts in crore for India, millions elsewhere, and plain dollars for crypto.
const unitOf = (k, u) => (MONEY.includes(k) ? (countryOfU(u) ? bigUnit(curOf(u)).label : "$") : M[k]?.unit || "");
const scaleFor = (k, u) => (MONEY.includes(k) ? (countryOfU(u) ? bigUnit(curOf(u)).scale : 1) : M[k]?.scale || 1);

// ---------- metrics ----------
// fmt: chg = signed % in colour, pct = plain %, x = ratio, cap = market cap, cr = rupees in crore,
// price, num, int, text. unit: what the filter boxes take.
const M = {
  price: { label: locx("Price"), fmt: "price" },
  changePct: { label: locx("Change %"), fmt: "chg", unit: "%" },
  change: { label: locx("Change"), fmt: "chgAbs" },
  marketCap: { label: locx("Market cap"), fmt: "cap", unit: "₹ Cr", scale: 1e7 },
  capClass: { label: locx("Size"), fmt: "text" },
  sector: { label: locx("Sector"), fmt: "text" },
  pe: { label: locx("P/E"), fmt: "x", tip: locx("Price ÷ earnings: market cap over the last 12 months' net profit") },
  pb: { label: locx("P/B"), fmt: "x", tip: locx("Price ÷ book value: market cap over shareholders' equity") },
  ps: { label: locx("P/S"), fmt: "x", tip: locx("Market cap over the last 12 months' revenue") },
  evEbitda: { label: locx("EV/EBITDA"), fmt: "x", tip: locx("Enterprise value (market cap + debt - cash) over EBITDA") },
  eps: { label: locx("EPS (TTM)"), fmt: "price", tip: locx("Last 12 months' net profit per share, in the currency the shares trade in (pence for London)") },
  bvps: { label: locx("Book value / share"), fmt: "price" },
  fcfYield: { label: locx("FCF yield"), fmt: "pct", unit: "%", tip: locx("Free cash flow (last year) over market cap") },
  roe: { label: locx("ROE"), fmt: "pct", unit: "%", tip: locx("Return on equity: last 12 months' profit over shareholders' equity") },
  roa: { label: locx("ROA"), fmt: "pct", unit: "%", tip: locx("Return on assets: profit over total assets") },
  netMargin: { label: locx("Net margin"), fmt: "pct", unit: "%" },
  opMargin: { label: locx("Operating margin"), fmt: "pct", unit: "%" },
  grossMargin: { label: locx("Gross margin"), fmt: "pct", unit: "%" },
  revenue: { label: locx("Revenue (TTM)"), fmt: "cr", unit: "₹ Cr", scale: 1e7 },
  netIncome: { label: locx("Net profit (TTM)"), fmt: "cr", unit: "₹ Cr", scale: 1e7 },
  revGrowth: { label: locx("Revenue growth (yr)"), fmt: "chg", unit: "%", tip: locx("Latest financial year's revenue vs the year before") },
  revGrowthQ: { label: locx("Revenue growth (qtr)"), fmt: "chg", unit: "%", tip: locx("Latest quarter's revenue vs the same quarter a year ago") },
  profitGrowth: { label: locx("Profit growth (yr)"), fmt: "chg", unit: "%", tip: locx("Latest financial year's net profit vs the year before") },
  profitGrowthQ: { label: locx("Profit growth (qtr)"), fmt: "chg", unit: "%", tip: locx("Latest quarter's net profit vs the same quarter a year ago") },
  revCagr3: { label: locx("Revenue 3-yr CAGR"), fmt: "chg", unit: "%", tip: locx("Revenue growth a year over the last 3 financial years") },
  profitCagr3: { label: locx("Profit 3-yr CAGR"), fmt: "chg", unit: "%", tip: locx("Net profit growth a year over the last 3 financial years") },
  roce: { label: locx("ROCE"), fmt: "pct", unit: "%", tip: locx("Return on capital employed: operating profit over equity plus debt, latest financial year") },
  roce3: { label: locx("ROCE 3-yr avg"), fmt: "pct", unit: "%", tip: locx("Return on capital employed, averaged over the last 3 financial years") },
  roe3: { label: locx("ROE 3-yr avg"), fmt: "pct", unit: "%", tip: locx("Return on equity, averaged over the last 3 financial years") },
  // India: NSE shareholding filings (lib/nse-holdings.js).
  prom: { label: locx("Promoter holding"), fmt: "pct", unit: "%", tip: locx("The promoters' share of the company, from the latest NSE shareholding filing") },
  promChg: { label: locx("Promoter change (qtr)"), fmt: "chg", unit: "%", tip: locx("Change in the promoters' share since the quarter before, in percentage points") },
  pledge: { label: locx("Pledged %"), fmt: "pct", unit: "%", tip: locx("How much of the promoters' holding is pledged, from NSE's filings") },
  divYield: { label: locx("Dividend yield"), fmt: "pct", unit: "%", tip: locx("Dividends paid last year over market cap") },
  payout: { label: locx("Payout ratio"), fmt: "pct", unit: "%", tip: locx("Dividends paid over net profit") },
  de: { label: locx("Debt / equity"), fmt: "x" },
  currentRatio: { label: locx("Current ratio"), fmt: "x", tip: locx("Current assets over current liabilities (not reported by banks)") },
  perfW: { label: locx("1 week"), fmt: "chg", unit: "%" },
  perfM: { label: locx("1 month"), fmt: "chg", unit: "%" },
  perf3M: { label: locx("3 months"), fmt: "chg", unit: "%" },
  perf6M: { label: locx("6 months"), fmt: "chg", unit: "%" },
  perfYTD: { label: locx("Year to date"), fmt: "chg", unit: "%" },
  perfY: { label: locx("1 year"), fmt: "chg", unit: "%" },
  volatility: { label: locx("Volatility"), fmt: "pct", unit: "%", tip: locx("Annualised, from the last 3 months of daily moves") },
  rsi: { label: locx("RSI (14)"), fmt: "rsi", tip: locx("Daily RSI: below 30 oversold, above 70 overbought") },
  vsSma50: { label: locx("vs 50-day avg"), fmt: "chg", unit: "%", tip: locx("Price vs its 50-day simple moving average") },
  vsSma200: { label: locx("vs 200-day avg"), fmt: "chg", unit: "%", tip: locx("Price vs its 200-day simple moving average") },
  high52: { label: locx("52-wk high"), fmt: "price" },
  low52: { label: locx("52-wk low"), fmt: "price" },
  fromHigh: { label: locx("From 52-wk high"), fmt: "chg", unit: "%" },
  fromLow: { label: locx("From 52-wk low"), fmt: "chg", unit: "%" },
  rank: { label: locx("Rank"), fmt: "int" },
  volume: { label: locx("Volume (24h)"), fmt: "num" },
  // Stocks: today's session so far (lib/volume.js).
  vol: { label: locx("Volume"), fmt: "num", tip: locx("Shares traded today so far") },
  avgVol: { label: locx("Avg volume (20d)"), fmt: "num", tip: locx("Average shares traded a day over the 20 sessions before the latest") },
  relVol: { label: locx("Rel. volume"), fmt: "x", unit: "×", tip: locx("Today's volume over the 20-day average. During the session today is only part of a day.") },
  valueTraded: { label: locx("Value traded"), fmt: "cap", tip: locx("Price × today's volume") },
  members: { label: locx("Companies"), fmt: "int" },
  // From /api/company-dates, loaded when the Earnings view or one of these filters is in use.
  earnIn: { label: locx("Next earnings"), fmt: "earn", unit: locx("days"), tip: locx("Days until the next earnings report; the date is shown, in grey while it's only expected") },
  epsEst: { label: locx("EPS estimate"), fmt: "x", tip: locx("Analysts' average estimate for the next report, in the currency the company reports in") },
  lastEps: { label: locx("Last EPS"), fmt: "x", tip: locx("Earnings per share in the last quarterly report, in the currency the company reports in") },
  surprise: { label: locx("Last surprise"), fmt: "chg", unit: "%", tip: locx("Last reported EPS against the analysts' average estimate before it") },
};
const DATE_KEYS = ["earnIn", "epsEst", "lastEps", "surprise"];
const INDIA_ONLY = ["prom", "promChg", "pledge"];
// More names a written query can use for a figure, beside its label (common wording on Indian
// screening sites among them). Case, spaces and punctuation don't matter; "3 Years" = "3Yr".
const NAMES = {
  price: ["Current price", "CMP"], changePct: ["Return over 1day", "Change"], marketCap: ["Market Capitalization", "Mcap"],
  pe: ["Price to earning", "Price to earnings", "PE"], pb: ["Price to book value", "Price to book", "PB"], ps: ["Price to sales"],
  evEbitda: ["EV to EBITDA", "Enterprise value to EBITDA"], eps: ["EPS", "EPS 12M"], bvps: ["Book value"],
  fcfYield: ["Free cash flow yield"], roe: ["Return on equity"], roa: ["Return on assets"],
  roce: ["Return on capital employed"], roce3: ["Average return on capital employed 3Years", "Average ROCE 3Years", "ROCE 3Years"],
  roe3: ["Average return on equity 3Years", "Average ROE 3Years", "ROE 3Years"],
  netMargin: ["Net profit margin", "NPM"], opMargin: ["OPM", "Operating profit margin"], grossMargin: ["Gross profit margin", "GPM"],
  revenue: ["Sales", "Sales TTM", "Revenue"], netIncome: ["Net profit", "Profit after tax", "PAT"],
  revGrowth: ["Sales growth", "Revenue growth"], revGrowthQ: ["YOY Quarterly sales growth", "Quarterly sales growth"],
  profitGrowth: ["Profit growth"], profitGrowthQ: ["YOY Quarterly profit growth", "Quarterly profit growth"],
  revCagr3: ["Sales growth 3Years", "Revenue growth 3Years"], profitCagr3: ["Profit growth 3Years"],
  divYield: ["Dividend yield"], payout: ["Dividend payout ratio", "Dividend payout", "Payout"], de: ["Debt to equity", "DE"],
  perfW: ["Return over 1week"], perfM: ["Return over 1month"], perf3M: ["Return over 3months"], perf6M: ["Return over 6months"],
  perfYTD: ["Return YTD"], perfY: ["Return over 1year"], rsi: ["RSI"], high52: ["High price", "52 week high"], low52: ["Low price", "52 week low"],
  vol: ["Volume"], avgVol: ["Volume 1month average", "Average volume"], relVol: ["Relative volume"],
  prom: ["Promoter holding", "Promoters"], promChg: ["Change in promoter holding"], pledge: ["Pledged percentage", "Pledge"],
};
const VIEWS_BY_KIND = {
  nse: {
    Overview: ["price", "changePct", "marketCap", "pe", "eps", "roe", "divYield", "revGrowth", "sector"],
    Performance: ["price", "changePct", "perfW", "perfM", "perf3M", "perf6M", "perfYTD", "perfY", "volatility"],
    Valuation: ["price", "marketCap", "pe", "pb", "ps", "evEbitda", "eps", "bvps", "fcfYield"],
    Profitability: ["roe", "roe3", "roce", "roce3", "roa", "netMargin", "opMargin", "grossMargin", "netIncome"],
    Growth: ["revGrowth", "revGrowthQ", "profitGrowth", "profitGrowthQ", "revCagr3", "profitCagr3", "revenue", "netIncome"],
    Dividends: ["price", "divYield", "payout", "eps", "pe", "fcfYield"],
    "Balance sheet": ["marketCap", "de", "currentRatio", "bvps", "pb", "roe", "prom", "promChg", "pledge"],
    Technicals: ["price", "changePct", "rsi", "vsSma50", "vsSma200", "fromHigh", "fromLow", "high52", "low52", "volatility"],
    Volume: ["price", "changePct", "vol", "avgVol", "relVol", "valueTraded", "marketCap"],
    Earnings: ["price", "changePct", "marketCap", "earnIn", "epsEst", "lastEps", "surprise"],
  },
  indices: {
    Overview: ["price", "changePct", "change", "marketCap", "members", "sector"],
    Performance: ["price", "changePct", "perfW", "perfM", "perf3M", "perf6M", "perfYTD", "perfY", "volatility"],
    Technicals: ["price", "rsi", "vsSma50", "vsSma200", "fromHigh", "fromLow", "high52", "low52"],
  },
  crypto500: { Overview: ["rank", "price", "changePct", "volume", "marketCap"] },
  crypto: { Overview: ["price", "changePct", "change", "volume"] },
};
// Ready-made screens: each sets the metric filters (min/max in the units shown).
const PRESETS_BY_KIND = {
  nse: [
    [locx("Value stocks"), locx("Cheap on earnings and still profitable: P/E under 15, ROE 15%+"), { pe: [0, 15], roe: [15, null] }],
    [locx("Quality"), locx("High return on equity, low debt, healthy margins"), { roe: [20, null], de: [null, 0.5], netMargin: [10, null] }],
    [locx("Fast growers"), locx("Revenue and profit up 20%+ last year"), { revGrowth: [20, null], profitGrowth: [20, null] }],
    [locx("Dividend payers"), locx("Dividend yield 3% or more"), { divYield: [3, null] }],
    [locx("Debt-free"), locx("Debt under a tenth of equity"), { de: [null, 0.1] }],
    [locx("Near 52-week high"), locx("Within 5% of the year's high"), { fromHigh: [-5, null] }],
    [locx("Volume shockers"), locx("Trading 3 times the 20-day average volume or more"), { relVol: [3, null] }],
    [locx("Oversold"), locx("Daily RSI under 30"), { rsi: [null, 30] }],
    [locx("Above 200-day average"), locx("Price above its 200-day average (uptrend)"), { vsSma200: [0, null] }],
    [locx("Beaten down"), locx("Down 30% or more over a year"), { perfY: [null, -30] }],
  ],
  indices: [
    [locx("Up this year"), locx("Year-to-date gain"), { perfYTD: [0, null] }],
    [locx("Near 52-week high"), locx("Within 5% of the year's high"), { fromHigh: [-5, null] }],
    [locx("Oversold"), locx("Daily RSI under 30"), { rsi: [null, 30] }],
  ],
};
const NOTES_BY_KIND = {
  nse: locx("Prices from Yahoo (can be delayed). Company figures from Yahoo's free fundamentals: consolidated results, last 12 months where available, otherwise the latest financial year. Market cap = shares × live price; sizes by SEBI rank (top 100 large, next 150 mid)."),
  indices: locx("Prices from Yahoo. Market cap = total of the member companies (NSE member lists; BSE and newer NSE indices have none). “Today's value only” means there is no free past data for that index."),
  crypto500: locx("The 500 biggest coins with a free chart feed; market data from CoinGecko."),
  crypto: locx("Every Binance USDT pair; volume in USDT over 24 hours."),
};

// Promoter holding and pledges are Indian filings: other countries' lists leave them out.
const VIEWS = new Proxy({}, {
  get: (_, u) => {
    const v = VIEWS_BY_KIND[kind(u)];
    return kind(u) !== "nse" || countryOfU(u) === "IN" ? v : Object.fromEntries(Object.entries(v).map(([n, ks]) => [n, ks.filter((k) => !INDIA_ONLY.includes(k))]));
  },
});
const PRESETS = new Proxy({}, { get: (_, u) => PRESETS_BY_KIND[kind(u)] });
const NOTES = new Proxy({}, {
  get: (_, u) => countryOfU(u) && countryOfU(u) !== "IN"
    ? kind(u) === "indices"
      ? [
        u.startsWith("us") ? loc("Prices from Yahoo.") : loc("Prices from Yahoo (can be delayed up to 15–20 minutes)."),
        loc("Size = the member companies' market caps added up, where OpenWick knows the members."),
        u.startsWith("us") ? loc("The S&P 500 sector funds (XLK…) stand in for sector indices.") : "",
      ].filter(Boolean).join(" ")
      : [
        u === "us" ? loc("Prices from Yahoo.") : loc("Prices from Yahoo (can be delayed up to 15–20 minutes)."),
        loc("Company figures from Yahoo's free fundamentals, downloaded the first time you open {place}: last 12 months where available, otherwise the latest financial year, converted to {currency} where a company reports in another currency.", { place: loc(countryByCode[countryOfU(u)].name), currency: curOf(u) }),
        u === "gb" ? loc("London prices and per-share figures are in pence.") : "",
        loc("Size by market cap in dollars: large from $10B, mid from $2B."),
      ].filter(Boolean).join(" ")
    : loc(NOTES_BY_KIND[kind(u)]),
});

// ---------- state (kept between visits) ----------
const saved = JSON.parse(localStorage.getItem("ow-screener") || "{}");
const qp = new URLSearchParams(location.search);
// /screener?sector=IT opens the picked country's list filtered to that sector (links from stock pages).
const qSector = qp.get("sector") || "";
const UNIVERSES = [STOCKS, INDEXES, "crypto500", "crypto"];
const sc = {
  universe: qSector ? STOCKS : UNIVERSES.includes(qp.get("market")) ? qp.get("market") : UNIVERSES.includes(saved.universe) ? saved.universe : STOCKS,
  view: saved.view || "Overview",
  sort: saved.sort || "marketCap",
  dir: saved.dir || -1,
  q: "",
  sector: qSector,
  capClass: "",
  metrics: qSector ? {} : saved.metrics || {}, // key -> [min, max]
  preset: qSector ? "" : saved.preset || "",
  rows: [],
  scan: null,
  query: qSector ? "" : saved.query || "", // the written query's text
  qtest: null, // its compiled test, while it reads without errors
};
const save = () =>
  localStorage.setItem("ow-screener", JSON.stringify({ universe: sc.universe, view: sc.view, sort: sc.sort, dir: sc.dir, metrics: sc.metrics, preset: sc.preset, query: sc.query }));
const views = () => VIEWS[sc.universe];
const viewCols = () => views()[sc.view] || Object.values(views())[0];
const scaleOf = (k) => scaleFor(k, sc.universe);

// ---------- formatting ----------
const signed = (v, d = 2) => `${v >= 0 ? "+" : ""}${v.toFixed(d)}%`;

function cell(k, r) {
  const v = r[k];
  const f = M[k]?.fmt;
  if (v == null || v === "") return `<td class="muted">—</td>`;
  switch (f) {
    case "price": return `<td>${fmtPrice(v)}</td>`;
    case "chg": return `<td class="${v >= 0 ? "up" : "down"}">${signed(v)}</td>`;
    case "chgAbs": return `<td class="${v >= 0 ? "up" : "down"}">${v >= 0 ? "+" : ""}${fmtPrice(v)}</td>`;
    case "pct": return `<td>${v.toFixed(2)}%</td>`;
    case "x": return `<td>${v.toFixed(2)}</td>`;
    case "cap": return `<td>${fmtCap(v, curOf(sc.universe))}</td>`;
    case "cr": return `<td>${bigMoney(v, curOf(sc.universe))}</td>`;
    case "rsi": return `<td class="${v < 30 ? "up" : v > 70 ? "down" : ""}">${v.toFixed(1)}</td>`;
    case "int": return `<td>${Math.round(v)}</td>`;
    case "num": return `<td>${fmtNum(v, 0)}</td>`;
    case "earn": return `<td class="${r.earnEst ? "muted" : ""}" title="${esc(loc("In {n} days", { n: v }))}">${esc(earnDate(r.earnDate))}</td>`;
    default: return `<td class="l muted${k === "sector" ? " wrap" : ""}">${esc(k === "sector" ? sectorName(v) : k === "capClass" ? capName(v) : v)}</td>`;
  }
}
const withChange = (r) => ({
  ...r,
  change: r.price != null && r.changePct != null ? r.price - r.price / (1 + r.changePct / 100) : null,
  ...earnBy.get(r.symbol),
});

// ---------- earnings dates (lib/company-dates.js) ----------
// Asked for only when the Earnings view or one of its filters is in use: in batches, largest
// companies first, drawn as they come. The server keeps each answer for 12 hours.
const earnBy = new Map(); // symbol -> { earnIn, earnDate, earnEst, epsEst, lastEps, surprise }
let earnLoading = null, earnDone = 0, earnOf = 0;
const earnDate = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString(lang, { day: "numeric", month: "short", year: d.slice(0, 4) === String(new Date().getFullYear()) ? undefined : "numeric", timeZone: "UTC" });
const needDates = () => kind(sc.universe) === "nse" && (sc.view === "Earnings" || DATE_KEYS.some((k) => k in sc.metrics));
function datesFields(d) {
  const n = nextEarnings(d);
  const last = d?.status === "ok" ? d.reports?.at(-1) : null;
  return {
    earnIn: n ? n.days : null, earnDate: n?.from || null, earnEst: !!n?.estimate, epsEst: n?.eps ?? null,
    lastEps: last?.eps ?? null,
    surprise: last?.eps != null && last.estimate ? ((last.eps - last.estimate) / Math.abs(last.estimate)) * 100 : null,
  };
}
async function loadEarnings() {
  if (!needDates() || earnLoading) return;
  const u = sc.universe;
  const todo = sc.rows.filter((r) => !earnBy.has(r.symbol)).sort((a, b) => (b.marketCap || 0) - (a.marketCap || 0)).map((r) => r.symbol);
  if (!todo.length) return;
  earnDone = 0;
  earnOf = todo.length;
  earnLoading = (async () => {
    for (let i = 0; i < todo.length && sc.universe === u && needDates(); i += 40) {
      const part = todo.slice(i, i + 40);
      try {
        const res = await api.get(`/api/company-dates?symbols=${encodeURIComponent(part.join(","))}`);
        for (const sym of part) earnBy.set(sym, datesFields(res[sym]));
      } catch {
        for (const sym of part) earnBy.set(sym, datesFields(null));
      }
      earnDone = Math.min(todo.length, i + 40);
      if (sc.universe !== u) break;
      sc.rows = sc.rows.map(withChange);
      drawTable();
    }
  })().finally(() => {
    earnLoading = null;
    earnOf = 0;
    if (sc.universe === u) drawTable();
  });
}

// ---------- filtering and sorting ----------
function filtered() {
  const term = sc.q.toLowerCase();
  const active = Object.entries(sc.metrics).filter(([k]) => k in M);
  const k = sc.sort;
  return sc.rows
    .filter((r) => {
      if (term && !`${r.ticker} ${r.name}`.toLowerCase().includes(term)) return false;
      if (sc.sector && r.sector !== sc.sector) return false;
      if (sc.capClass && r.capClass !== sc.capClass) return false;
      if (sc.scan && !sc.scan[r.symbol]?.pass) return false;
      if (sc.qtest && !sc.qtest(r)) return false;
      for (const [key, [min, max]] of active) {
        const v = r[key];
        if (min == null && max == null) continue;
        if (v == null) return false;
        const s = scaleOf(key);
        if (min != null && v < min * s) return false;
        if (max != null && v > max * s) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const x = a[k], y = b[k];
      if (x == null && y == null) return 0;
      if (x == null) return 1;
      if (y == null) return -1;
      return typeof x === "string" ? sc.dir * x.localeCompare(y) : sc.dir * (x - y);
    });
}

// ---------- drawing ----------
function drawPresets() {
  const list = PRESETS[sc.universe] || [];
  $("#presets").innerHTML = list.length
    ? `<span class="muted">${loc("Screens:")}</span>${list.map(([name, tip]) => `<button class="chip ${sc.preset === name ? "active" : ""}" data-p="${esc(name)}" title="${esc(loc(tip))}">${esc(loc(name))}</button>`).join("")}`
    : "";
}
function drawFilters() {
  const u = sc.universe;
  const sectors = [...new Set(sc.rows.map((r) => r.sector).filter(Boolean))].sort();
  const metricPills = Object.entries(sc.metrics)
    .filter(([k]) => M[k])
    .map(([k, [min, max]]) => {
      const m = M[k];
      const unit = unitOf(k, sc.universe);
      return `<span class="pill fp" data-k="${k}" title="${esc(m.tip ? loc(m.tip) : "")}"><b>${esc(loc(m.label))}</b><input data-min type="number" step="any" placeholder="${loc("min")}" value="${min ?? ""}">–<input data-max type="number" step="any" placeholder="${loc("max")}" value="${max ?? ""}">${unit ? `<span class="muted">${esc(loc(unit))}</span>` : ""}<button class="fx" title="${loc("Remove filter")}">×</button></span>`;
    })
    .join("");
  $("#filters").innerHTML = `
    <label class="pill search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg><input id="fq" placeholder="${loc("Filter by name")}" value="${esc(sc.q)}"></label>
    ${kind(u) === "nse" ? `<label class="pill">${loc("Size")}<select id="fcap"><option value="">${loc("All")}</option>${["Large cap", "Mid cap", "Small cap"].map((c) => `<option value="${c}" ${c === sc.capClass ? "selected" : ""}>${esc(capName(c))}</option>`).join("")}</select></label>` : ""}
    ${sectors.length > 1 ? `<label class="pill">${u === "indices" ? loc("Exchange") : kind(u) === "indices" ? loc("Kind") : loc("Sector")}<select id="fsec"><option value="">${loc("All")}</option>${sectors.map((s) => `<option value="${esc(s)}" ${s === sc.sector ? "selected" : ""}>${esc(sectorName(s))}</option>`).join("")}</select></label>` : ""}
    ${metricPills}
    <button class="pill btnlike add" id="addFilter">${loc("+ Add filter")}</button>
    ${Object.keys(sc.metrics).length || sc.q || sc.sector || sc.capClass || sc.preset ? `<button class="pill btnlike" id="reset">${loc("Clear all")}</button>` : ""}`;
  $("#fq").oninput = (e) => { sc.q = e.target.value.trim(); drawTable(); };
  $("#fcap") && ($("#fcap").onchange = (e) => { sc.capClass = e.target.value; drawTable(); drawFiltersSoon(); });
  $("#fsec") && ($("#fsec").onchange = (e) => { sc.sector = e.target.value; drawTable(); drawFiltersSoon(); });
  document.querySelectorAll("#filters .fp").forEach((p) => {
    const k = p.dataset.k;
    const read = () => {
      const n = (el) => (el.value.trim() === "" ? null : Number(el.value));
      sc.metrics[k] = [n(p.querySelector("[data-min]")), n(p.querySelector("[data-max]"))];
      sc.preset = "";
      drawPresets();
      save();
      drawTable();
    };
    p.querySelectorAll("input").forEach((i) => (i.oninput = read));
    p.querySelector(".fx").onclick = () => {
      delete sc.metrics[k];
      sc.preset = "";
      save();
      drawPresets();
      drawFilters();
      drawTable();
    };
  });
  $("#addFilter").onclick = (e) => {
    e.stopPropagation();
    openAddMenu(e.currentTarget);
  };
  $("#reset") && ($("#reset").onclick = () => {
    Object.assign(sc, { metrics: {}, q: "", sector: "", capClass: "", preset: "", scan: null });
    $("#scanState").textContent = "";
    $("#scMsg").textContent = "";
    $("#scClear").classList.add("hidden");
    save();
    drawPresets();
    drawFilters();
    drawTable();
  });
}
let filterTimer;
const drawFiltersSoon = () => { clearTimeout(filterTimer); filterTimer = setTimeout(drawFilters, 0); };

function openAddMenu(anchor) {
  document.querySelector(".add-menu")?.remove();
  const groups = Object.entries(views()).map(([name, cols]) => [name, cols.filter((k) => M[k] && !["text"].includes(M[k].fmt) && !(k in sc.metrics))]);
  const seen = new Set();
  const menu = document.createElement("div");
  menu.className = "add-menu";
  menu.innerHTML = `<input placeholder="${loc("Find a metric…")}" id="addQ">` + groups
    .map(([name, ks]) => {
      const fresh = ks.filter((k) => !seen.has(k) && seen.add(k));
      return fresh.length ? `<div class="grp">${esc(loc(name))}</div>${fresh.map((k) => `<button data-k="${k}" title="${esc(M[k].tip ? loc(M[k].tip) : "")}">${esc(loc(M[k].label))}</button>`).join("")}` : "";
    })
    .join("");
  document.body.appendChild(menu);
  const r = anchor.getBoundingClientRect();
  menu.style.left = `${Math.min(r.left, innerWidth - 280)}px`;
  menu.style.top = `${r.bottom + 6}px`;
  const q = menu.querySelector("#addQ");
  q.focus();
  q.oninput = () => {
    const t = q.value.toLowerCase();
    menu.querySelectorAll("button").forEach((b) => b.classList.toggle("hidden", !b.textContent.toLowerCase().includes(t)));
  };
  menu.onclick = (e) => {
    e.stopPropagation();
    const k = e.target.closest("[data-k]")?.dataset.k;
    if (!k) return;
    sc.metrics[k] = [null, null];
    menu.remove();
    drawFilters();
    document.querySelector(`#filters .fp[data-k="${k}"] [data-min]`)?.focus();
  };
  setTimeout(() => document.addEventListener("click", () => menu.remove(), { once: true }));
}

function drawViews() {
  const names = Object.keys(views());
  if (!names.includes(sc.view)) sc.view = names[0];
  $("#views").innerHTML = names.length > 1 ? names.map((n) => `<button class="${n === sc.view ? "active" : ""}" data-v="${esc(n)}">${esc(loc(n))}</button>`).join("") : "";
}

function drawTable() {
  markAlertButton();
  const cols = viewCols();
  // Sorting by a column this view doesn't show would look random: go back to the market's default.
  // (Largest first; the coin list by rank.)
  const fallback = sc.universe === "crypto500" ? "rank" : sc.universe === "crypto" ? "volume" : "marketCap";
  if (sc.sort !== "ticker" && sc.sort !== fallback && !cols.includes(sc.sort)) {
    sc.sort = fallback;
    sc.dir = fallback === "rank" ? 1 : -1;
  }
  const rows = filtered();
  const th = (k, l, cls = "") => `<th data-k="${k}" class="${cls} ${sc.sort === k ? "sorted" : ""}" title="${esc(M[k]?.tip ? loc(M[k].tip) : loc("Sort"))}">${esc(l).replace(/ (\S{1,4})$/, "\u00a0$1")}${sc.sort === k ? (sc.dir < 0 ? "\u00a0↓" : "\u00a0↑") : ""}</th>`;
  const head = th("ticker", loc("Symbol"), "l") + cols.map((k) => th(k, loc(M[k].label), M[k].fmt === "text" ? "l" : "")).join("");
  const sym = (r) => `<td class="l"><div class="sym-cell">${starButton(r.symbol)}<a class="sym" href="${pageUrl(r.symbol)}">${badge(r.symbol, r.ticker.replace(/^(NIFTY|BSE) /, ""))}<span><b>${esc(r.ticker)}</b><small>${esc([r.name, capName(r.capClass)].filter(Boolean).join(" · "))}</small></span></a></div></td>`;
  $("#table").innerHTML = `<thead><tr>${head}</tr></thead><tbody>${
    rows.map((r) => `<tr data-s="${esc(r.symbol)}">${sym(r)}${cols.map((k) => cell(k, r)).join("")}</tr>`).join("") ||
    `<tr><td class="l muted" colspan="${cols.length + 1}">${loc("Nothing matches these filters.")}</td></tr>`
  }</tbody>`;
  $("#count").innerHTML = loc("{n} of {of}", { n: `<b>${rows.length}</b>`, of: sc.rows.length }) + (earnOf ? ` · ${esc(loc("earnings dates {n} of {of}", { n: earnDone, of: earnOf }))}` : "");
  $("#csv").disabled = !rows.length;
  loadEarnings();
  $("#note").textContent = NOTES[sc.universe] || "";
}

// ---------- events ----------
$("#table").onclick = (e) => {
  const k = e.target.closest("th")?.dataset.k;
  if (k) {
    sc.dir = sc.sort === k ? -sc.dir : M[k]?.fmt === "text" || k === "ticker" || k === "rank" || k === "earnIn" ? 1 : -1; // soonest report first
    sc.sort = k;
    save();
    return drawTable();
  }
  if (e.target.closest("a")) return;
  const s = e.target.closest("tr")?.dataset.s;
  if (s) location.href = chartUrl(s);
};
$("#views").onclick = (e) => {
  const v = e.target.closest("[data-v]")?.dataset.v;
  if (!v) return;
  sc.view = v;
  save();
  drawViews();
  drawTable();
};
// The query and the technical rule open inside the filter panel from their buttons in the filter
// row, one at a time.
const SECTIONS = [["#queryToggle", "#queryBox"], ["#scanToggle", "#scanBox"]];
function openSection(box, open) {
  for (const [t, b] of SECTIONS) {
    const on = b === box ? open : false;
    $(b).hidden = !on;
    $(t).classList.toggle("on", on);
    $(t).setAttribute("aria-expanded", String(on));
  }
  if (open && box === "#queryBox") $("#qText").focus();
}
for (const [t, b] of SECTIONS) $(t).onclick = () => openSection(b, $(b).hidden);
document.querySelectorAll(".sx-x").forEach((x) => (x.onclick = () => openSection(x.closest(".sx") && `#${x.closest(".sx").id}`, false)));
$("#presets").onclick = (e) => {
  const name = e.target.closest("[data-p]")?.dataset.p;
  if (!name) return;
  if (sc.preset === name) {
    sc.preset = "";
    sc.metrics = {};
  } else {
    const p = (PRESETS[sc.universe] || []).find((x) => x[0] === name);
    sc.preset = name;
    sc.metrics = Object.fromEntries(Object.entries(p[2]).map(([k, v]) => [k, [...v]]));
    // Show the columns the screen is about.
    const keys = Object.keys(p[2]);
    const best = Object.entries(views()).find(([, cols]) => keys.every((k) => cols.includes(k)));
    if (best) sc.view = best[0];
  }
  save();
  drawPresets();
  drawViews();
  drawFilters();
  drawTable();
};
$("#markets").onclick = (e) => {
  const u = e.target.closest("[data-u]")?.dataset.u;
  if (u && u !== sc.universe) pickMarket(u);
};
// ---------- screener alerts ----------
// The filters on screen (sector, size and metric ranges) saved as a server-side alert: the stocks
// matching now are the starting point, and each stock that joins later fires an alert.
const MARKET_NAME = {
  nse: "NIFTY 500", indices: loc(HOME.IN.indicesHead), crypto500: loc("Top 500 coins"), crypto: loc("Binance pairs"),
  ...Object.fromEntries(STOCK_COUNTRIES.filter((c) => c.code !== "IN").flatMap((c) => [[c.code.toLowerCase(), c.list], [`${c.code.toLowerCase()}-indices`, HOME[c.code] ? loc(HOME[c.code].indicesHead) : `${c.short || c.name} indices`]])),
};
function screenRules() {
  return Object.entries(sc.metrics)
    .filter(([k, [min, max]]) => M[k] && !DATE_KEYS.includes(k) && (min != null || max != null)) // the server has no earnings dates
    .map(([k, [min, max]]) => ({ key: k, min: min == null ? null : min * scaleOf(k), max: max == null ? null : max * scaleOf(k) }));
}
function describeScreen(a) {
  const parts = [capName(a.capClass), sectorName(a.sector), a.query ? a.query.replace(/\s+/g, " ") : ""].filter(Boolean);
  for (const r of a.rules) {
    const m = M[r.key] ? { label: loc(M[r.key].label) } : { label: r.key };
    const s = scaleFor(r.key, a.universe), unit = unitOf(r.key, a.universe);
    const v = (x) => `${+(x / s).toFixed(2)}${unit === "%" || unit === "×" ? unit : unit ? ` ${unit}` : ""}`;
    parts.push(r.min != null && r.max != null ? `${m.label} ${v(r.min)}–${v(r.max)}` : r.min != null ? `${m.label} ≥ ${v(r.min)}` : `${m.label} ≤ ${v(r.max)}`);
  }
  return parts.join(" · ");
}
// The saved screener alerts, so the button can say when the filters on screen already have one.
let savedAlerts = [];
// A written query goes with the alert as its text and the figures it names (with their units), so
// the server reads it the same way (lib/screener-alerts.js).
const draftOf = () => {
  const query = sc.qtest ? sc.query.trim() : "";
  const used = query ? compileQuery(query, queryFields()).keys : [];
  return {
    universe: sc.universe, rules: screenRules(), sector: sc.sector || undefined, capClass: sc.capClass || undefined,
    ...(query ? { query, qfields: queryFields().filter((f) => used.includes(f.key)) } : {}),
  };
};
const sameScreen = (a, d) => a.universe === d.universe && (a.sector || "") === (d.sector || "") && (a.capClass || "") === (d.capClass || "") && (a.query || "") === (d.query || "")
  && JSON.stringify((a.rules || []).map(({ key, min, max }) => [key, min ?? null, max ?? null]).sort()) === JSON.stringify(d.rules.map(({ key, min, max }) => [key, min ?? null, max ?? null]).sort());
const alertFor = (d = draftOf()) => savedAlerts.find((a) => sameScreen(a, d));
function markAlertButton() {
  const b = $("#screenAlert"), a = alertFor();
  b.classList.toggle("on", !!a);
  b.querySelector("span").textContent = a ? loc("Alert set") : loc("Alert on new matches");
  b.title = a ? loc("These filters already have an alert: {name}", { name: a.name }) : loc("Get an alert when a new stock starts matching these filters");
}
async function drawScreenAlerts() {
  let list = [];
  try {
    list = await api.get("/api/screen-alerts");
  } catch {
    return;
  }
  savedAlerts = list;
  markAlertButton();
  const box = $("#screenAlerts");
  box.hidden = !list.length;
  box.innerHTML = `<span class="muted">${loc("Screener alerts")}</span>${list.map((a) => `<span class="sa-item ${a.active ? "" : "off"}" title="${esc(`${MARKET_NAME[a.universe]}: ${describeScreen(a)}`)}"><b>${esc(a.name)}</b><small>${esc(MARKET_NAME[a.universe])}${a.matching != null ? ` · ${loc("{n} matching", { n: a.matching })}` : ""}${a.fired ? ` · ${loc("fired {n}x", { n: a.fired })}` : ""}${a.active ? "" : ` · ${loc("paused")}`}</small><button data-tog="${a.id}" data-on="${a.active ? 1 : 0}" title="${a.active ? loc("Pause") : loc("Resume")}">${a.active ? loc("Pause") : loc("Resume")}</button><button data-del="${a.id}" title="${loc("Delete")}">×</button></span>`).join("")}`;
  box.onclick = async (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    try {
      if (b.dataset.del) {
        if (!(await ask(loc("Delete this screener alert?"), { ok: loc("Delete"), danger: true }))) return;
        await api.del(`/api/screen-alerts/${b.dataset.del}`);
      } else await api.patch(`/api/screen-alerts/${b.dataset.tog}`, { active: b.dataset.on !== "1" });
    } catch (err) {
      notice(err.message);
    }
    drawScreenAlerts();
  };
}
$("#screenAlert").onclick = () => {
  const rules = screenRules();
  if (!rules.length && !sc.sector && !sc.capClass && !sc.qtest)
    return notice(loc("Set some filters first (a ready-made screen, a sector or a metric range). The alert fires when a new stock starts matching them."));
  const draft = draftOf();
  const have = alertFor(draft);
  if (have) return notice(loc("These filters already have an alert: {name}. Pause or delete it in the list above the table.", { name: have.name }));
  // What matches now on the saved filters alone (the same test the server runs).
  const rows = sc.rows.filter((r) => (!draft.sector || r.sector === draft.sector) && (!draft.capClass || r.capClass === draft.capClass) && (!sc.qtest || sc.qtest(r)) &&
    rules.every(({ key, min, max }) => r[key] != null && (min == null || r[key] >= min) && (max == null || r[key] <= max)));
  const extra = [sc.q ? loc("the name search") : "", sc.scan ? loc("the custom technical rule") : "", DATE_KEYS.some((k) => sc.metrics[k]?.some((v) => v != null)) ? loc("the earnings filters") : ""].filter(Boolean);
  document.querySelector(".pf-modal")?.remove();
  const m = document.createElement("div");
  m.className = "pf-modal";
  m.innerHTML = `<div class="pf-dialog"><h3>${loc("Alert on new matches")}</h3><form class="pf-form" id="saForm">
    <label>${loc("Name")}<input id="saName" maxlength="60" value="${esc(sc.preset ? loc(sc.preset) : loc("My screen"))}" /></label>
    <p class="muted sa-desc"><b>${esc(MARKET_NAME[sc.universe])}</b>: ${esc(describeScreen(draft)) || loc("no filters")}.<br>${countryOfU(sc.universe)
      ? loc("{n} match now. You'll get an alert when another one starts matching, checked every 5 minutes while the market is open.", { n: rows.length })
      : loc("{n} match now. You'll get an alert when another one starts matching, checked every 5 minutes.", { n: rows.length })}${extra.length ? `<br>${loc("Not included: {list}.", { list: esc(extra.join(` ${loc("and")} `)) })}` : ""}</p>
    <div class="ph-box" id="saPhone"></div>
    <label>${loc("Webhook (optional: Telegram, Discord or Slack)")}<input id="saHook" placeholder="https://…" autocomplete="off" /></label>
    <p class="muted sa-desc">${loc("Alerts show up in the chart page's Alerts panel, as a pop-up on any open chart tab, and on the webhook if you add one.")}</p>
    <div class="pf-dlg-btns"><span class="spacer"></span><button type="button" class="pill btnlike" id="saNo">${loc("Cancel")}</button><button class="h-btn" type="submit">${loc("Create alert")}</button></div>
  </form></div>`;
  document.body.appendChild(m);
  const close = () => m.remove();
  m.onclick = (e) => { if (e.target === m) close(); }; // (returning false here would cancel clicks inside)
  m.querySelector("#saNo").onclick = close;
  phoneChoice(m.querySelector("#saPhone"));
  setTimeout(() => m.querySelector("#saName").select(), 30);
  m.querySelector("#saForm").onsubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/api/screen-alerts", { ...draft, name: m.querySelector("#saName").value, webhook: m.querySelector("#saHook").value.trim() || undefined, phone: !!m.querySelector("#saPhone input")?.checked, known: rows.map((r) => r.symbol) });
      close();
      drawScreenAlerts();
    } catch (err) {
      notice(err.message);
    }
  };
};
drawScreenAlerts();

$("#csv").onclick = () => {
  const cols = viewCols();
  const q = (v) => (v == null ? "" : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const lines = [["Symbol", "Name", ...cols.map((k) => M[k].label)].map(q).join(",")];
  for (const r of filtered()) lines.push([r.ticker, r.name, ...cols.map((k) => (k === "earnIn" ? r.earnDate : r[k]))].map(q).join(","));
  download(`screener-${sc.universe}-${sc.view.toLowerCase().replace(/\s+/g, "-")}.csv`, lines.join("\n"));
};

async function load() {
  $("#table").innerHTML = '<tbody><tr><td class="l"><div class="skeleton"></div></td></tr></tbody>';
  try {
    sc.rows = (await api.get(`/api/screener?universe=${sc.universe}`)).map(withChange);
  } catch (e) {
    sc.rows = [];
    $("#note").textContent = loc("Couldn't load prices: {error}", { error: e.message });
  }
  drawFilters();
  drawTable();
}
function pickMarket(u) {
  const changed = u !== sc.universe;
  sc.universe = u;
  if (changed) Object.assign(sc, { metrics: {}, preset: "", q: "", sector: "", capClass: "", scan: null, view: "Overview" });
  if (!sc.rows.length || changed) sc.sort = u === "crypto500" ? "rank" : u === "crypto" ? "volume" : "marketCap";
  sc.dir = u === "crypto500" ? 1 : -1;
  document.querySelectorAll("#markets button").forEach((b) => b.classList.toggle("active", b.dataset.u === u));
  history.replaceState(null, "", `/screener?market=${u}`);
  $("#scanState").textContent = "";
  $("#scMsg").textContent = "";
  $("#scClear").classList.add("hidden");
  save();
  drawPresets();
  drawViews();
  refreshQuery(false);
  load();
}

// ---------- custom technical rule ----------
$("#scRule").innerHTML = ruleHtml({
  left: { kind: "ind", id: "rsi", params: { length: 14 }, output: "value" },
  op: "<",
  right: { kind: "value", v: 30 },
});
$("#scRule .x")?.remove();
bindRules($("#scRule"));
$("#scTf").onclick = (e) => {
  const b = e.target.closest("[data-tf]");
  if (b) $("#scTf").querySelectorAll("button").forEach((x) => x.classList.toggle("active", x === b));
};
const scanTf = () => $("#scTf .active")?.dataset.tf || "1D";
$("#scScan").onclick = async () => {
  const [rule] = readRules($("#scRule"));
  const c = compileRules({ rules: [rule] });
  const before = sc.scan;
  sc.scan = null;
  const targets = filtered()
    .sort((a, b) => (b.marketCap || b.volume || 0) - (a.marketCap || a.volume || 0))
    .slice(0, 100)
    .map((r) => r.symbol);
  sc.scan = before;
  $("#scScan").disabled = true;
  $("#scScan").textContent = loc("Scanning {n}…", { n: targets.length });
  try {
    const res = await api.post("/api/scan", { symbols: targets, tf: scanTf(), indicators: c.indicators, rules: c.rules });
    sc.scan = Object.fromEntries(res.map((x) => [x.symbol, x]));
    const n = loc("{n} of {of} match", { n: res.filter((x) => x.pass).length, of: targets.length });
    $("#scanState").textContent = `· ${n}`;
    $("#scMsg").className = "q-msg ok";
    $("#scMsg").textContent = `${n}. ${loc("Applied to the table below.")}`;
    $("#scClear").classList.remove("hidden");
  } catch (e) {
    $("#scanState").textContent = "";
    $("#scMsg").className = "q-msg bad";
    $("#scMsg").textContent = loc("scan failed: {error}", { error: e.message });
  }
  $("#scScan").disabled = false;
  $("#scScan").textContent = loc("Scan the top 100");
  drawTable();
};
$("#scClear").onclick = () => {
  sc.scan = null;
  $("#scanState").textContent = "";
  $("#scMsg").textContent = "";
  $("#scClear").classList.add("hidden");
  drawTable();
};

// ---------- written query ----------
// The parser's messages, for the translations (public/lib/screen-query.js throws them as templates).
locx('Unexpected "{text}"'); locx("The condition is missing a comparison, such as > 10"); locx('Expected a comparison such as > or <, not "{text}"');
locx("The query ends too soon: a number or a field name is missing"); locx("A bracket isn't closed"); locx('Unknown field "{name}"');
locx('Expected a number or a field name, not "{text}"'); locx("Write a condition, such as Market cap > 500");
locx("There's a closing bracket without an opening one"); locx('Expected AND or OR before "{text}"');

// The figures a query can name on this list: every column of its views but the earnings dates
// (those load only with the Earnings view).
function queryFields() {
  const keys = [...new Set(Object.values(views()).flat())].filter((k) => M[k] && M[k].fmt !== "text" && !DATE_KEYS.includes(k));
  return keys.map((k) => ({ key: k, names: [M[k].label, loc(M[k].label), ...(NAMES[k] || [])], scale: scaleOf(k) }));
}
const QUERY_EXAMPLES = [
  [locx("Quality at a fair price"), "Return on equity > 15 AND\nDebt to equity < 0.5 AND\nPrice to earning < 30"],
  [locx("Steady compounders"), "Sales growth 3Years > 15 AND\nProfit growth 3Years > 15 AND\nAverage ROCE 3Years > 20"],
  [locx("Promoter backed"), "Promoter holding > 50 AND\nPledged percentage = 0 AND\nReturn on equity > 15", "IN"],
  [locx("Near the high on volume"), "From 52-wk high > -5 AND\nRelative volume > 1.5"],
];
const qText = $("#qText");
const lineOf = (text, at) => text.slice(0, at).split("\n").length;

// Reads the box: a query that reads filters the table; one that doesn't says why (unless quiet,
// while the user is still typing).
function applyQuery({ quiet = false, draw = true } = {}) {
  const text = qText.value;
  qText.rows = Math.min(16, Math.max(6, text.split("\n").length + 1)); // grows with the query
  sc.query = text;
  sc.qtest = null;
  const msg = $("#qMsg");
  if (!text.trim()) {
    msg.className = "q-msg";
    msg.textContent = "";
  } else {
    try {
      sc.qtest = compileQuery(text, queryFields()).test;
      msg.className = "q-msg ok";
      msg.textContent = loc("Applied to the table below.");
    } catch (e) {
      if (!(e instanceof QueryError)) throw e;
      if (!quiet) showQueryError(e, text);
    }
  }
  $("#queryState").textContent = sc.qtest ? `· ${loc("on")}` : "";
  qText.classList.toggle("bad", !sc.qtest && !!text.trim() && !quiet);
  save();
  if (draw && sc.rows.length) drawTable();
}
function showQueryError(e, text) {
  const msg = $("#qMsg");
  msg.className = "q-msg bad";
  const years = e.field && /(5|10)\s*y/i.test(e.field) ? ` ${loc("Yearly figures go back 3 years here.")}` : "";
  msg.innerHTML = `${esc(loc("Line {n}", { n: lineOf(text, e.at) }))}: ${esc(loc(e.key, e.vars))}.${esc(years)}${e.ideas?.length
    ? ` ${esc(loc("Did you mean"))} ${listOr(e.ideas.map((n) => `<button type="button" class="q-idea" data-at="${e.at}" data-len="${e.length}" data-name="${esc(n)}">${esc(loc(n))}</button>`))}?`
    : ""}`;
}
// "A, B or C"
const listOr = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} ${esc(loc("or"))} ${xs.at(-1)}` : xs.join(""));
let qTimer;
qText.oninput = () => {
  applyQuery({ quiet: true });
  clearTimeout(qTimer);
  qTimer = setTimeout(() => applyQuery({ draw: false }), 700);
};
// Ctrl/Cmd+Enter checks at once.
qText.onkeydown = (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    clearTimeout(qTimer);
    applyQuery();
  }
};
$("#qMsg").onclick = (e) => {
  const b = e.target.closest(".q-idea");
  if (!b) return;
  const at = Number(b.dataset.at), len = Number(b.dataset.len);
  qText.setRangeText(b.dataset.name, at, at + len, "end");
  qText.focus();
  applyQuery();
};
$("#qClear").onclick = () => {
  qText.value = "";
  applyQuery();
  qText.focus();
};
// A field from the list goes in where the cursor is, with AND before it after a finished condition.
function insertField(name) {
  const at = qText.selectionStart ?? qText.value.length;
  const before = qText.value.slice(0, at).replace(/[ \t]+$/, "");
  const lead = !before ? "" : /[\d)%]$/.test(before) ? " AND\n" : /\n$/.test(before) ? "" : " ";
  qText.setRangeText(`${lead}${name} `, before.length, qText.selectionEnd ?? at, "end");
  qText.focus();
  applyQuery({ quiet: true });
}
function drawQueryFields() {
  const t = $("#qFind").value.trim().toLowerCase();
  const by = new Map(queryFields().map((f) => [f.key, f]));
  const seen = new Set();
  const html = Object.entries(views()).map(([view, ks]) => {
    const list = ks.filter((k) => by.has(k) && !seen.has(k) && seen.add(k))
      .filter((k) => !t || by.get(k).names.some((n) => n.toLowerCase().includes(t)));
    return list.length
      ? `<div class="grp">${esc(loc(view))}</div>${list.map((k) => {
        const unit = unitOf(k, sc.universe);
        return `<button type="button" data-ins="${esc(M[k].label)}" title="${esc(M[k].tip ? loc(M[k].tip) : "")}"><span>${esc(loc(M[k].label))}</span>${unit ? `<small>${esc(loc(unit))}</small>` : ""}</button>`;
      }).join("")}`
      : "";
  }).join("");
  $("#qFields").innerHTML = html || `<p class="muted">${esc(loc("No field by that name"))}</p>`;
}
$("#qFind").oninput = drawQueryFields;
$("#qFields").onclick = (e) => {
  const b = e.target.closest("[data-ins]");
  if (b) insertField(b.dataset.ins);
};
$("#qExamples").onclick = async (e) => {
  const b = e.target.closest("[data-ex]");
  if (!b) return;
  const ex = QUERY_EXAMPLES[Number(b.dataset.ex)][1];
  if (qText.value.trim() && qText.value.trim() !== ex && !(await ask(loc("Replace your query with this example?"), { ok: loc("Replace") }))) return;
  qText.value = ex;
  applyQuery();
};
// What the box offers on this list: the unit hint, the examples and the field list.
function refreshQuery(draw = true) {
  const stocks = kind(sc.universe) === "nse";
  const money = unitOf("marketCap", sc.universe);
  $("#qHint").textContent = loc("One condition per line, joined by AND or OR. Money in {unit}, percentages as plain numbers (15 for 15%).", { unit: loc(money) });
  const ex = stocks ? QUERY_EXAMPLES.map((x, i) => [x, i]).filter(([x]) => !x[2] || x[2] === countryOfU(sc.universe)) : [];
  $("#qExamples").innerHTML = ex.length ? `<span class="muted">${esc(loc("Examples:"))}</span>${ex.map(([[name], i]) => `<button type="button" class="chip" data-ex="${i}">${esc(loc(name))}</button>`).join("")}` : "";
  qText.placeholder = stocks ? "Market cap > 500 AND\nReturn on equity > 15 AND\nDebt to equity < 0.5" : "Change % > 5 AND\n1 week > 10";
  drawQueryFields();
  applyQuery({ draw });
}
qText.value = sc.query;
refreshQuery(false);
if (sc.query.trim()) openSection("#queryBox", true);

await mountSite("screener");
{
  const [st, ix] = $("#markets").children;
  st.dataset.u = STOCKS;
  st.textContent = loc("{list} stocks", { list: C.list });
  ix.dataset.u = INDEXES;
  ix.textContent = loc(H.indicesHead);
}
const startMetrics = sc.metrics, startPreset = sc.preset, startView = sc.view, startSort = sc.sort, startDir = sc.dir;
pickMarket(sc.universe);
// pickMarket resets filters only when the market changes; restore the saved screen for this market.
Object.assign(sc, { metrics: startMetrics, preset: startPreset, view: startView, sort: startSort, dir: startDir });
drawPresets();
drawViews();
setInterval(async () => {
  try {
    sc.rows = (await api.get(`/api/screener?universe=${sc.universe}`)).map(withChange);
    drawTable();
  } catch { /* keep the last prices */ }
}, 60000);

// How old the company figures are (they refresh by themselves once a week), with "Refresh now".
async function drawFreshness() {
  const el = $("#freshness");
  if (!el) return;
  try {
    const d = await api.get("/api/data-status");
    const when = d.fundamentals ? new Date(d.fundamentals).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : loc("never");
    el.innerHTML = d.running
      ? loc("Refreshing company results in the background…")
      : `${loc("Company results from {date} · refreshed weekly", { date: esc(when) })}${d.lastResult === "failed" ? ` · ${loc("last refresh failed")}` : ""} · <a href="#" id="refreshNow">${loc("Refresh now")}</a>`;
    $("#refreshNow") && ($("#refreshNow").onclick = async (e) => {
      e.preventDefault();
      await api.post("/api/data-refresh");
      drawFreshness();
    });
    if (d.running) setTimeout(drawFreshness, 15000);
  } catch {
    el.textContent = "";
  }
}
drawFreshness();

