// The Calculators page (/calculators): position size, risk-reward, average price, futures
// liquidation, SIP, lump sum, CAGR, a return across currencies, and a trade's charges per market. Each card works out its answer as
// you type, from public/lib/calc.js (the same maths as the website's calculator pages). Amounts are
// plain numbers in whatever currency you use; what you type is kept on this computer.
import { esc } from "./api.js";
import { $, mountSite } from "./site.js";
import { lang, loc, locx } from "./i18n.js";
import { parseAmount } from "./position-size.js";
import { countryCode } from "./country.js";
import * as calc from "../lib/calc.js";

const SAVE = "ow.calculators";
let saved = {};
try {
  saved = JSON.parse(localStorage.getItem(SAVE) || "{}") || {};
} catch {
  saved = {};
}
const keep = () => {
  try {
    localStorage.setItem(SAVE, JSON.stringify(saved));
  } catch {
    /* private mode or full */
  }
};

const nf = (d) => new Intl.NumberFormat(lang, { maximumFractionDigits: d, minimumFractionDigits: 0 });
const money = (v) => (Number.isFinite(v) ? nf(Math.abs(v) >= 100 ? 2 : 4).format(v) : "—");
const cents = (v) => (Number.isFinite(v) ? new Intl.NumberFormat(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v) : "—");
const price = (v) => (Number.isFinite(v) ? nf(Math.abs(v) >= 1 ? 4 : 8).format(v) : "—");
const qty = (v) => (Number.isFinite(v) ? nf(8).format(v) : "—");
const pct = (v, signed = false) => (Number.isFinite(v) ? `${signed && v > 0 ? "+" : ""}${nf(2).format(v)}%` : "—");
const cls = (v) => (!Number.isFinite(v) || v === 0 ? "" : v > 0 ? "up" : "down");

// The charges card's markets, and the names of the charge lines (calc.js CHARGE_MARKETS).
const CHARGE_LABELS = {
  "IN-delivery": loc("India (NSE), delivery"), "IN-intraday": loc("India (NSE), intraday"), US: loc("United States"),
  GB: loc("United Kingdom"), JP: loc("Japan"), DE: loc("Germany"), HK: loc("Hong Kong"), CRYPTO: loc("Crypto"),
};
locx("Commission"); locx("Securities transaction tax"); locx("Exchange transaction charges"); locx("SEBI fee");
locx("Stamp duty"); locx("GST"); locx("SEC fee"); locx("FINRA trading activity fee"); locx("Stamp duty (UK companies)");
locx("PTM levy"); locx("Consumption tax"); locx("SFC levy"); locx("AFRC levy"); locx("Trading fee"); locx("Settlement fee");
const checked = new Date(`${calc.CHARGES_CHECKED}T00:00:00Z`).toLocaleDateString(lang, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// Each card: its fields ([key, label, default, kind]) and what it shows from them.
// kind: "num" (the default), "side" (long/short), "check".
const CARDS = [
  {
    id: "size", title: loc("Position size"), about: loc("How many units to buy or sell so a stop-out loses only the risk you choose."),
    fields: [["account", loc("Account size"), "100000"], ["risk", loc("Risk per trade (%)"), "1"], ["entry", loc("Entry price"), ""], ["stop", loc("Stop-loss price"), ""], ["split", loc("Fractional units (crypto, forex)"), false, "check"]],
    run: (v) => {
      const r = calc.positionSize({ account: v.account, riskPct: v.risk, entry: v.entry, stop: v.stop, decimals: v.split ? 6 : 0 });
      return r && [
        [loc("Quantity"), qty(r.qty), "big"],
        [loc("Position value"), money(r.value)],
        [loc("Amount at risk"), money(r.risked)],
        [loc("Risk per unit"), price(r.perUnit)],
        ...(r.exceeds ? [[loc("The position is worth more than the account: it needs margin."), "", "warn"]] : []),
      ];
    },
  },
  {
    id: "rr", title: loc("Risk-reward"), about: loc("A trade's reward for its risk, and how often it has to win to break even."),
    fields: [["entry", loc("Entry price"), ""], ["stop", loc("Stop-loss price"), ""], ["target", loc("Target price"), ""]],
    run: (v) => {
      const r = calc.riskReward(v);
      return r && [
        [loc("Risk-reward"), `1 : ${nf(2).format(r.ratio)}`, "big"],
        [loc("Side"), r.side === "long" ? loc("Long") : loc("Short")],
        [loc("Risk"), `${price(r.risk)} (${pct(r.riskPct)})`],
        [loc("Reward"), `${price(r.reward)} (${pct(r.rewardPct)})`],
        [loc("Win rate to break even"), pct(r.breakEven)],
      ];
    },
  },
  {
    id: "avg", title: loc("Average price"), about: loc("The average price of several buys, and how many more to buy to reach a target average."),
    fields: [["p1", loc("Buy 1 price"), ""], ["q1", loc("Buy 1 quantity"), ""], ["p2", loc("Buy 2 price"), ""], ["q2", loc("Buy 2 quantity"), ""], ["p3", loc("Buy 3 price"), ""], ["q3", loc("Buy 3 quantity"), ""], ["at", loc("Next buy at"), ""], ["target", loc("Target average"), ""]],
    run: (v) => {
      const a = calc.averagePrice([1, 2, 3].map((i) => ({ price: v[`p${i}`], qty: v[`q${i}`] })));
      if (!a) return null;
      const u = calc.unitsToAverage({ qty: a.qty, average: a.average, price: v.at, target: v.target });
      return [
        [loc("Average price"), price(a.average), "big"],
        [loc("Total quantity"), qty(a.qty)],
        [loc("Total cost"), money(a.cost)],
        ...(Number.isFinite(v.at) && Number.isFinite(v.target)
          ? u ? [[loc("Units to buy"), qty(u.units)], [loc("Cost of those"), money(u.cost)]]
            : [[loc("The target average has to lie between the next buy price and the average."), "", "warn"]]
          : []),
      ];
    },
  },
  {
    id: "liq", title: loc("Liquidation price"), about: loc("Roughly where an isolated-margin futures position is closed by the exchange."),
    fields: [["side", loc("Side"), "long", "side"], ["entry", loc("Entry price"), ""], ["leverage", loc("Leverage (×)"), "10"], ["mm", loc("Maintenance margin (%)"), "0.5"]],
    run: (v) => {
      const r = calc.liquidationPrice({ side: v.side, entry: v.entry, leverage: v.leverage, maintenancePct: v.mm });
      return r && [
        [loc("Liquidation price"), price(r.price), "big"],
        [loc("Move against you"), pct(r.movePct)],
        [loc("An estimate: exchanges add fees, funding and margin tiers."), "", "note"],
      ];
    },
  },
  {
    id: "sip", title: loc("SIP"), about: loc("What a monthly investment could grow to at a steady yearly return."),
    fields: [["monthly", loc("Monthly amount"), "10000"], ["rate", loc("Yearly return (%)"), "12"], ["years", loc("Years"), "10"], ["step", loc("Yearly step-up (%)"), "0"]],
    run: (v) => {
      const r = calc.sip({ monthly: v.monthly, annualPct: v.rate, years: v.years, stepUpPct: v.step || 0 });
      return r && [
        [loc("Estimated value"), money(r.value), "big"],
        [loc("Invested"), money(r.invested)],
        [loc("Gain"), money(r.gain), cls(r.gain)],
        [loc("Paid at the start of each month; monthly rate is the yearly rate ÷ 12."), "", "note"],
      ];
    },
  },
  {
    id: "lump", title: loc("Lump sum"), about: loc("A one-time investment compounded at a steady yearly return."),
    fields: [["amount", loc("Amount invested"), "100000"], ["rate", loc("Yearly return (%)"), "10"], ["years", loc("Years"), "10"]],
    run: (v) => {
      const r = calc.compound({ amount: v.amount, annualPct: v.rate, years: v.years });
      return r && [[loc("Estimated value"), money(r.value), "big"], [loc("Invested"), money(r.invested)], [loc("Gain"), money(r.gain), cls(r.gain)]];
    },
  },
  {
    id: "cagr", title: loc("CAGR"), about: loc("The steady yearly growth rate between a start and an end value."),
    fields: [["start", loc("Start value"), ""], ["end", loc("End value"), ""], ["years", loc("Years"), ""]],
    run: (v) => {
      const r = calc.cagr(v);
      return r && [[loc("CAGR"), pct(r.cagr, true), `big ${cls(r.cagr)}`], [loc("Total change"), pct(r.totalPct, true), cls(r.totalPct)]];
    },
  },
  {
    id: "fx", title: loc("Return in your currency"), about: loc("An investment priced in another currency: its own return and the exchange rate's, together."),
    fields: [["buy", loc("Buy price"), ""], ["sell", loc("Sell or current price"), ""], ["rateBuy", loc("Exchange rate when bought"), ""], ["rateSell", loc("Exchange rate now or when sold"), ""]],
    run: (v) => {
      const r = calc.currencyReturn({ buy: v.buy, sell: v.sell, rateBuy: v.rateBuy, rateSell: v.rateSell });
      return r && [
        [loc("Your return"), pct(r.totalPct, true), `big ${cls(r.totalPct)}`],
        [loc("In its own currency"), pct(r.localPct, true), cls(r.localPct)],
        [loc("From the exchange rate"), pct(r.fxPct, true), cls(r.fxPct)],
        [loc("Rates are units of your currency for one unit of the investment's."), "", "note"],
      ];
    },
  },
  {
    id: "charges", title: loc("Trading charges"), about: loc("The taxes and exchange fees on a buy and a sale, plus your broker's commission."),
    fields: [["market", loc("Market"), countryCode() === "IN" ? "IN-delivery" : countryCode(), "market"], ["qty", loc("Quantity"), "100"], ["buy", loc("Buy price"), ""], ["sell", loc("Sell price"), ""], ["commission", loc("Commission per order"), "0"], ["commissionPct", loc("Commission (%)"), "0"]],
    run: (v) => {
      const r = calc.tradeCharges(v);
      return r && [
        [loc("Total charges"), cents(r.total), "big"],
        ...r.lines.map((l) => [l.rate != null ? `${loc(l.name)} (${nf(6).format(l.rate)}%)` : loc(l.name), cents(l.amount)]),
        [loc("Profit or loss after charges"), cents(r.net), cls(r.net)],
        [loc("Sale price to break even"), price(r.breakEven)],
        [loc("Rates checked on {date}. They change: check your broker's contract note.", { date: checked }), "", "note"],
      ];
    },
  },
];

function field(card, [key, label, dflt, kind = "num"]) {
  const id = `c-${card.id}-${key}`;
  const val = saved[card.id]?.[key] ?? dflt;
  if (kind === "check")
    return `<label class="calc-check"><input type="checkbox" id="${id}" data-k="${key}"${val ? " checked" : ""} /> ${esc(label)}</label>`;
  if (kind === "market")
    return `<label class="calc-f wide" for="${id}"><span>${esc(label)}</span><select id="${id}" data-k="${key}">${Object.entries(CHARGE_LABELS).map(([k, l]) => `<option value="${k}"${val === k ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
  if (kind === "side")
    return `<label class="calc-f" for="${id}"><span>${esc(label)}</span><select id="${id}" data-k="${key}"><option value="long"${val === "long" ? " selected" : ""}>${esc(loc("Long"))}</option><option value="short"${val === "short" ? " selected" : ""}>${esc(loc("Short"))}</option></select></label>`;
  return `<label class="calc-f" for="${id}"><span>${esc(label)}</span><input id="${id}" data-k="${key}" inputmode="decimal" autocomplete="off" value="${esc(val)}" /></label>`;
}

function update(card, el) {
  const v = {}, raw = {};
  for (const [key, , , kind = "num"] of card.fields) {
    const input = el.querySelector(`[data-k="${key}"]`);
    if (kind === "check") v[key] = raw[key] = input.checked;
    else if (kind === "side" || kind === "market") v[key] = raw[key] = input.value;
    else {
      raw[key] = input.value;
      const n = parseAmount(input.value);
      v[key] = n == null ? NaN : n;
      input.classList.toggle("bad", Number.isNaN(n) && input.value.trim() !== "");
    }
  }
  saved[card.id] = raw;
  keep();
  const rows = card.run(v);
  el.querySelector(".calc-out").innerHTML = rows
    ? rows.map(([k, val, kind = ""]) => (val === "" ? `<p class="calc-${kind}">${esc(k)}</p>` : `<div class="calc-r ${kind}"><span>${esc(k)}</span><b>${esc(val)}</b></div>`)).join("")
    : `<p class="calc-empty">${esc(loc("Fill in the boxes to see the result."))}</p>`;
}

await mountSite("calculators");
$("#calcTitle").textContent = loc("Calculators");
$("#calcFoot").textContent = loc("Estimates from plain arithmetic. Not investment advice.");
$("#calcs").innerHTML = CARDS.map((c) =>
  `<section class="calc" id="calc-${c.id}"><h2>${esc(c.title)}</h2><p class="calc-about">${esc(c.about)}</p><div class="calc-fields">${c.fields.map((f) => field(c, f)).join("")}</div><div class="calc-out" aria-live="polite"></div></section>`).join("");
for (const c of CARDS) {
  const el = $(`#calc-${c.id}`);
  el.addEventListener("input", () => update(c, el));
  el.addEventListener("change", () => update(c, el));
  update(c, el);
}
if (location.hash) document.querySelector(location.hash.replace(/[^#\w-]/g, ""))?.scrollIntoView();
