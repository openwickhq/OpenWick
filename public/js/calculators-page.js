// The Calculators page (/calculators): a list of calculators, each opening on its own (#position-size
// and so on) with its inputs on the left and the answer, its figures, a table and sometimes a chart on
// the right. The maths is public/lib/calc.js (tested, and copied to the website). What you type is
// kept on this computer; amounts are in the currency picked at the top of each calculator.
import { esc } from "./api.js";
import { $, mountSite } from "./site.js";
import { lang, loc, locx } from "./i18n.js";
import { countryCode } from "./country.js";
import * as calc from "../lib/calc.js";

// ---------- what you typed, kept ----------
const SAVE = "ow.calculators.v3";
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

// ---------- numbers in and out ----------
// "100000", "1,00,000", "100,000", "100 000", "2.5", "2,5", "-3": null for an empty box, NaN for
// anything else.
function readNum(text, signed = false) {
  let v = String(text ?? "").trim().replace(/[\s_']/g, "").replace(/^−/, "-");
  if (!v) return null;
  const neg = signed && v.startsWith("-");
  if (neg) v = v.slice(1);
  if (/^\d{1,3}(,\d{2,3})+(\.\d+)?$/.test(v)) v = v.replace(/,/g, "");
  else if (/^\d+,\d+$/.test(v)) v = v.replace(",", ".");
  if (!/^\d*\.?\d+$|^\d+\.$/.test(v)) return NaN;
  return neg ? -Number(v) : Number(v);
}
const ok = Number.isFinite;
const nf = (max, min = 0) => new Intl.NumberFormat(lang, { maximumFractionDigits: max, minimumFractionDigits: min });
const minus = (s) => s.replace(/^-/, "−");
const CURRENCIES = ["INR", "USD", "GBP", "JPY", "EUR", "HKD"];
const CUR_OF = { IN: "INR", US: "USD", GB: "GBP", JP: "JPY", DE: "EUR", HK: "HKD" };
let cur = ""; // the open calculator's currency ("" for plain numbers)
// Money: whole amounts from 1,000 up (exact: always to the cent, for charges).
const money = (v, c = cur, exact = false) => {
  if (!ok(v)) return "—";
  const d = c === "JPY" || (!exact && Math.abs(v) >= 1000) ? 0 : 2;
  if (!c) return minus(nf(d, d).format(v));
  return minus(new Intl.NumberFormat(lang, { style: "currency", currency: c, maximumFractionDigits: d, minimumFractionDigits: d }).format(v));
};
const signedMoney = (v, c, exact) => (ok(v) && v > 0 ? `+${money(v, c, exact)}` : money(v, c, exact));
const price = (v) => (ok(v) ? minus(nf(Math.abs(v) >= 1000 ? 2 : Math.abs(v) >= 1 ? 4 : 8).format(v)) : "—");
const units = (v) => (ok(v) ? nf(8).format(v) : "—");
const pct = (v, signed = false, d = 2) => (ok(v) ? `${signed && v > 0 ? "+" : ""}${minus(nf(d).format(v))}%` : "—");
const times = (v) => (ok(v) ? `${nf(2).format(v)}×` : "—");
const yearsText = (v) => (ok(v) ? loc("{n} years", { n: nf(1).format(v) }) : "—");
const tone = (v) => (!ok(v) || Math.abs(v) < 1e-12 ? "" : v > 0 ? "up" : "down");

// ---------- the calculators ----------
// fields: [key, kind, label, default, more] with kind "num" (more: { unit, hint, signed, show }),
// "seg" and "select" (more.options [[value, label]]), "check", "date", and "rows" (more.cols, a list
// of columns like a field each). show(v) hides a field it returns false for. Each calculator's
// run(v) returns what to draw: { head: [label, value, sub?, tone?], stats: [[label, value, tone?]],
// warn, table: { title, cols, rows, foot }, chart, ladder, after } or null for "fill in the boxes".
const SIDES = () => [["long", loc("Long")], ["short", loc("Short")]];
const CHARGE_MARKETS = () => [
  ["IN-delivery", loc("India (NSE), delivery")], ["IN-intraday", loc("India (NSE), intraday")], ["US", loc("United States")],
  ["GB", loc("United Kingdom")], ["JP", loc("Japan")], ["DE", loc("Germany")], ["HK", loc("Hong Kong")], ["CRYPTO", loc("Crypto")],
];
locx("Commission"); locx("Securities transaction tax"); locx("Exchange transaction charges"); locx("SEBI fee");
locx("Stamp duty"); locx("GST"); locx("SEC fee"); locx("FINRA trading activity fee"); locx("Stamp duty (UK companies)");
locx("PTM levy"); locx("Consumption tax"); locx("SFC levy"); locx("AFRC levy"); locx("Trading fee"); locx("Settlement fee");

const CALCS = [
  {
    id: "position-size", group: "trading", money: true,
    title: loc("Position size"), about: loc("How many units to buy or sell so a stop-out loses only the risk you choose."),
    fields: () => [
      ["h", "head", loc("Account")],
      ["account", "num", loc("Account size"), "100000", { money: true }],
      ["riskMode", "seg", loc("Risk per trade"), "pct", { options: [["pct", loc("% of account")], ["amt", loc("Amount")]] }],
      ["riskPct", "num", loc("Risk (%)"), "1", { unit: "%", show: (v) => v.riskMode === "pct" }],
      ["riskAmt", "num", loc("Risk amount"), "1000", { money: true, show: (v) => v.riskMode === "amt" }],
      ["h", "head", loc("Trade")],
      ["entry", "num", loc("Entry price"), "250"],
      ["stopMode", "seg", loc("Stop-loss"), "price", { options: [["price", loc("Price")], ["pct", loc("% away")]] }],
      ["stop", "num", loc("Stop-loss price"), "240", { show: (v) => v.stopMode === "price" }],
      ["stopPct", "num", loc("Stop distance (%)"), "2", { unit: "%", show: (v) => v.stopMode === "pct" }],
      ["side", "seg", loc("Side"), "long", { options: SIDES(), show: (v) => v.stopMode === "pct" }],
      ["h", "head", loc("Options")],
      ["lot", "num", loc("Units per lot"), "1", { hint: loc("For futures, options and forex lots. 1 for shares.") }],
      ["fraction", "check", loc("Allow fractional units (crypto, forex)"), false, { show: (v) => !(v.lot > 1) }],
      ["costs", "num", loc("Fees for the round trip"), "0", { money: true, hint: loc("Counted in the loss at the stop.") }],
      ["leverage", "num", loc("Leverage"), "1", { unit: "×" }],
    ],
    run: (v) => {
      const stop = v.stopMode === "pct" ? (v.side === "short" ? v.entry * (1 + v.stopPct / 100) : v.entry * (1 - v.stopPct / 100)) : v.stop;
      const r = calc.positionSize({ account: v.account, riskPct: v.riskMode === "pct" ? v.riskPct : null, riskAmount: v.riskMode === "amt" ? v.riskAmt : null, entry: v.entry, stop, decimals: v.fraction && !(v.lot > 1) ? 6 : 0, lot: v.lot, costs: v.costs, leverage: v.leverage });
      if (!r) return null;
      const lotted = r.lots != null;
      return {
        head: [loc("Quantity"), units(r.qty), lotted ? loc("{n} lots of {size}", { n: units(r.lots), size: units(v.lot) }) : r.side === "long" ? loc("Long: buy, stop below") : loc("Short: sell, stop above")],
        warn: r.qty === 0 ? loc("The risk is smaller than one unit (or lot) at this stop. Widen the risk or tighten the stop.") : r.marginExceeds ? loc("The position needs more margin than the account holds.") : null,
        stats: [
          [loc("Position value"), money(r.value)],
          [loc("Share of the account"), pct(r.pctOfAccount)],
          ...(v.leverage > 1 ? [[loc("Margin needed"), money(r.margin)]] : []),
          [loc("Loss at the stop"), money(r.risked), r.risked ? "down" : ""],
          [loc("Loss at the stop, of the account"), pct((r.risked / v.account) * 100)],
          [loc("Risk per unit"), price(r.perUnit)],
          [loc("Stop distance"), pct((r.perUnit / v.entry) * 100)],
          [loc("Stop-loss price"), price(stop)],
        ],
        ladder: { entry: v.entry, stop, targets: r.targets.map((t) => ({ price: t.price, label: `${nf(1).format(t.r)}R` })) },
        table: {
          title: loc("Targets"),
          cols: ["R", loc("Price"), loc("Profit after fees")],
          rows: r.targets.map((t) => [`${nf(1).format(t.r)}R`, price(t.price), [signedMoney(t.profit), tone(t.profit)]]),
        },
      };
    },
    how: () => loc("Quantity = (risk − fees) ÷ the distance from entry to stop, rounded down to whole units or lots, so a stop-out never loses more than the risk you chose. Margin = position value ÷ leverage. 1R is the distance to the stop; the targets are that distance times 1, 1.5, 2 and 3 in your favour."),
  },
  {
    id: "risk-reward", group: "trading", money: true,
    title: loc("Risk-reward"), about: loc("A trade's reward for its risk with up to four targets, the win rate it needs, and what it makes on average."),
    fields: () => [
      ["h", "head", loc("Trade")],
      ["side", "seg", loc("Side"), "long", { options: SIDES() }],
      ["entry", "num", loc("Entry price"), "100"],
      ["stop", "num", loc("Stop-loss price"), "95"],
      ["targets", "rows", loc("Targets"), [{ price: "110", share: "50" }, { price: "120", share: "50" }], { max: 4, add: loc("Add a target"), cols: [["price", loc("Target price")], ["share", loc("Close (%)"), { unit: "%", placeholder: loc("equal") }]] }],
      ["h", "head", loc("Optional")],
      ["qty", "num", loc("Quantity"), "100", { hint: loc("For the amounts made and lost.") }],
      ["costs", "num", loc("Fees for the round trip"), "0", { money: true }],
      ["winRate", "num", loc("Your win rate"), "45", { unit: "%", hint: loc("How often trades like this reach the targets.") }],
    ],
    run: (v) => {
      const r = calc.tradePlan({ side: v.side, entry: v.entry, stop: v.stop, targets: v.targets.map((t) => ({ price: t.price, share: t.share })), qty: v.qty, costs: v.costs, winRate: v.winRate });
      if (!r) return v.entry > 0 && v.stop > 0 && v.targets.some((t) => t.price > 0) ? { warn: loc("The stop has to be on the losing side of the entry and every target on the winning side.") } : null;
      const many = r.targets.length > 1;
      return {
        head: [loc("Risk-reward"), `1 : ${nf(2).format(r.ratio)}`, many ? loc("Blended over {n} targets, weighted by what each closes", { n: r.targets.length }) : r.side === "long" ? loc("Long") : loc("Short")],
        stats: [
          [loc("Risk per unit"), `${price(r.risk)} · ${pct(r.riskPct)}`],
          [loc("Win rate to break even"), pct(r.breakEven, false, 1)],
          ...(r.loss != null ? [[loc("Loss at the stop"), money(r.loss), "down"], [loc("Profit at the targets"), signedMoney(r.profit), tone(r.profit)]] : []),
          ...(r.evR != null ? [[loc("Average result per trade"), `${r.evR > 0 ? "+" : ""}${minus(nf(2).format(r.evR))}R`, tone(r.evR)]] : []),
          ...(r.ev != null ? [[loc("Average per trade, in money"), signedMoney(r.ev), tone(r.ev)]] : []),
        ],
        after: r.evR != null ? (r.evR > 0 ? loc("At a {p}% win rate this plan makes money on average over many trades, before slippage.", { p: nf(1).format(v.winRate) }) : loc("At a {p}% win rate this plan loses money on average over many trades.", { p: nf(1).format(v.winRate) })) : null,
        ladder: { entry: v.entry, stop: v.stop, targets: r.targets.map((t, i) => ({ price: t.price, label: `T${i + 1}` })) },
        table: {
          title: loc("Targets"),
          cols: [loc("Target"), loc("Price"), loc("Move"), "R", loc("Closes"), ...(r.loss != null ? [loc("Profit")] : [])],
          rows: r.targets.map((t, i) => [`T${i + 1}`, price(t.price), pct(t.movePct), `${nf(2).format(t.r)}R`, pct(t.share, false, 0), ...(r.loss != null ? [[signedMoney(t.profit), tone(t.profit)]] : [])]),
        },
      };
    },
    how: () => loc("Risk is the distance from entry to stop, reward the distance to each target. With several targets the ratio is the average of their rewards, weighted by the share each closes. To break even a plan has to win 1 ÷ (1 + ratio) of the time. Average result = win rate × ratio − loss rate × 1, in units of the risk (R)."),
  },
  {
    id: "average-price", group: "trading", money: true,
    title: loc("Average price"), about: loc("Your average cost over several buys and sells, the profit so far, and what it takes to reach a target average."),
    fields: () => [
      ["h", "head", loc("Trades")],
      ["trades", "rows", loc("Trades"), [{ side: "buy", price: "100", qty: "10" }, { side: "buy", price: "80", qty: "10" }], { max: 20, add: loc("Add a trade"), cols: [["side", loc("Buy or sell"), { seg: [["buy", loc("Buy")], ["sell", loc("Sell")]] }], ["price", loc("Price")], ["qty", loc("Quantity")]] }],
      ["fees", "num", loc("Fees per order"), "0", { money: true }],
      ["now", "num", loc("Current price"), "95", { hint: loc("For the profit on what you still hold.") }],
      ["h", "head", loc("Reach a target average")],
      ["at", "num", loc("Next buy at"), "75"],
      ["target", "num", loc("Target average"), "85"],
    ],
    run: (v) => {
      const l = calc.positionLedger({ trades: v.trades, fees: v.fees, price: v.now });
      if (!l) return v.trades.some((t) => t.price > 0 && t.qty > 0) ? { warn: loc("Each trade needs a price and a quantity, and a sale can't be bigger than what is held.") } : null;
      const u = l.qty ? calc.unitsToAverage({ qty: l.qty, average: l.average, price: v.at, target: v.target }) : null;
      const solve = ok(v.at) && ok(v.target);
      return {
        head: l.qty ? [loc("Average price"), price(l.average), loc("{n} units held", { n: units(l.qty) })] : [loc("Realised profit"), signedMoney(l.realised), loc("Nothing left: everything was sold"), tone(l.realised)],
        stats: [
          ...(l.qty ? [[loc("Total cost"), money(l.cost)]] : []),
          ...(l.value != null ? [[loc("Value now"), money(l.value)], [loc("Open profit"), `${signedMoney(l.unrealised)} · ${pct(l.unrealisedPct, true)}`, tone(l.unrealised)]] : []),
          ...(l.qty && l.rows.some((r) => r.side === "sell") ? [[loc("Realised profit"), signedMoney(l.realised), tone(l.realised)]] : []),
          ...(l.qty && v.fees > 0 ? [[loc("Break-even price, with the fee to sell"), price(l.breakEven)]] : []),
        ],
        extra: solve && l.qty ? (u
          ? { title: loc("To reach an average of {price}", { price: price(v.target) }), stats: [[loc("Units to buy"), units(u.units)], [loc("Cost of those"), money(u.cost)], [loc("Holding after"), units(u.qty)]] }
          : { warn: loc("The target average has to lie between the next buy price and the average.") }) : null,
        table: {
          title: loc("After each trade"),
          cols: ["#", loc("Trade"), loc("Price"), loc("Quantity"), loc("Held"), loc("Average"), loc("Realised")],
          rows: l.rows.map((r, i) => [i + 1, r.side === "buy" ? loc("Buy") : loc("Sell"), price(r.price), units(r.qty), units(r.holding), r.average != null ? price(r.average) : "—", [signedMoney(r.realised), tone(r.realised)]]),
        },
      };
    },
    how: () => loc("Average cost: every buy adds its price × quantity (and its fee) to the cost, and the average is cost ÷ units held. A sale takes units out at that average and books the difference as realised profit, so selling doesn't change the average of what is left. Units to reach a target = held × (average − target) ÷ (target − next price)."),
  },
  {
    id: "liquidation-price", group: "trading", money: true,
    title: loc("Liquidation price"), about: loc("Where an isolated-margin futures position is closed by the exchange, its margin, and its return at an exit."),
    fields: () => [
      ["h", "head", loc("Position")],
      ["side", "seg", loc("Side"), "long", { options: SIDES() }],
      ["entry", "num", loc("Entry price"), "60000"],
      ["leverage", "num", loc("Leverage"), "10", { unit: "×" }],
      ["qty", "num", loc("Quantity"), "0.1", { hint: loc("Contracts or coins, for the margin in money.") }],
      ["h", "head", loc("Exchange")],
      ["mm", "num", loc("Maintenance margin"), "0.5", { unit: "%", hint: loc("The exchange's rate for your position's size.") }],
      ["fee", "num", loc("Fee to close"), "0.05", { unit: "%", hint: loc("The taker fee.") }],
      ["extra", "num", loc("Margin added"), "0", { money: true, show: (v) => v.qty > 0 }],
      ["h", "head", loc("Exit")],
      ["exit", "num", loc("Exit price"), "63000", { hint: loc("For the profit and the return on margin.") }],
    ],
    run: (v) => {
      const r = calc.futuresPosition({ side: v.side, entry: v.entry, leverage: v.leverage, maintenancePct: v.mm, feePct: v.fee, qty: v.qty, extraMargin: v.extra, exit: v.exit });
      if (!r) return v.entry > 0 && v.leverage >= 1 ? { warn: loc("At this leverage the margin is smaller than the maintenance margin and fee: the position can't be opened.") } : null;
      return {
        head: [loc("Liquidation price"), r.price > 0 ? price(r.price) : "—", r.price > 0 ? loc("{pct} against you", { pct: pct(r.movePct) }) : loc("A long at 1× is never liquidated: the price can't fall below zero")],
        stats: [
          ...(r.margin != null ? [[loc("Margin"), money(r.margin)], [loc("Position value"), money(r.notional)], [loc("Maintenance margin"), money(r.maintenance)]] : []),
          ...(r.roe != null ? [[loc("Profit at the exit"), r.pnl != null ? signedMoney(r.pnl) : "—", tone(r.roe)], [loc("Return on margin"), pct(r.roe, true), tone(r.roe)]] : []),
        ],
        table: {
          title: r.margin != null && v.extra > 0 ? loc("At other leverage, without the margin added") : loc("At other leverage"),
          cols: [loc("Leverage"), loc("Liquidation price"), loc("Move against you")],
          rows: r.ladder.map((l) => [`${l.leverage}×`, l.price > 0 ? price(l.price) : "—", pct(l.movePct)]),
          mark: r.ladder.findIndex((l) => l.leverage === v.leverage),
        },
        after: loc("An estimate: exchanges use tiers of maintenance margin by position size, and funding payments move it too."),
      };
    },
    how: () => loc("The exchange closes the position when its margin plus the open loss falls to the maintenance margin plus the fee to close it. Per unit the margin is entry ÷ leverage (plus any margin added). For a long that gives price = (entry − margin) ÷ (1 − maintenance rate − fee rate); a short is the mirror image."),
  },
  {
    id: "trading-charges", group: "trading", chargeCur: true,
    title: loc("Trading charges"), about: loc("The taxes, exchange fees and commission on a buy and a sale, side by side, and the price to break even."),
    fields: () => [
      ["h", "head", loc("Trade")],
      ["market", "select", loc("Market"), countryCode() === "IN" ? "IN-delivery" : CUR_OF[countryCode()] ? countryCode() : "US", { options: CHARGE_MARKETS() }],
      ["qty", "num", loc("Quantity"), "100"],
      ["buy", "num", loc("Buy price"), "1000"],
      ["sell", "num", loc("Sell price"), "1050"],
      ["h", "head", loc("Your broker")],
      ["commMode", "seg", loc("Commission"), "flat", { options: [["flat", loc("Per order")], ["pct", loc("% of value")], ["cap", loc("% up to a maximum")]] }],
      ["commission", "num", loc("Commission per order"), "0", { money: true, show: (v) => v.commMode === "flat" }],
      ["commissionPct", "num", loc("Commission"), "0.03", { unit: "%", show: (v) => v.commMode !== "flat" }],
      ["commissionMax", "num", loc("At most, per order"), "20", { money: true, show: (v) => v.commMode === "cap" }],
    ],
    run: (v) => {
      const r = calc.tradeCharges({ market: v.market, qty: v.qty, buy: v.buy, sell: v.sell, commission: v.commMode === "flat" ? v.commission : 0, commissionPct: v.commMode !== "flat" ? v.commissionPct : 0, commissionMax: v.commMode === "cap" ? v.commissionMax : 0 });
      if (!r) return null;
      const c = r.cur;
      return {
        head: [loc("Total charges"), money(r.total, c, true), loc("{pct} of the money traded", { pct: pct(r.pctOfTurnover, false, 3) })],
        stats: [
          [loc("Money traded"), money(r.turnover, c, true)],
          [loc("Profit before charges"), signedMoney(r.gross, c, true), tone(r.gross)],
          [loc("Profit after charges"), signedMoney(r.net, c, true), tone(r.net)],
          [loc("Sale price to break even"), price(r.breakEven)],
          [loc("Points to break even"), price(r.breakEven - v.buy)],
        ],
        table: {
          title: loc("Charges"),
          cols: [loc("Charge"), loc("Rate"), loc("Buy"), loc("Sell"), loc("Total")],
          rows: r.lines.map((l) => [loc(l.name), l.rate != null ? `${nf(6).format(l.rate)}%` : "", money(l.buy, c, true), money(l.sell, c, true), money(l.amount, c, true)]),
          foot: [loc("Total"), "", money(r.buyTotal, c, true), money(r.sellTotal, c, true), money(r.total, c, true)],
          empty: loc("No taxes or exchange fees in this market: only your broker's commission."),
        },
        after: loc("Rates checked on {date}. They change: check your broker's contract note.", { date: new Date(`${calc.CHARGES_CHECKED}T00:00:00Z`).toLocaleDateString(lang, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) }),
      };
    },
    how: () => loc("Each charge is its published rate times the value of the side it applies to (the buy, the sale or both), or a fixed amount per share or per order. Taxes on the commission (GST in India, consumption tax in Japan) are worked out last. Break-even sale price = buy price + total charges ÷ quantity."),
  },
  {
    id: "sip", group: "investing", money: true,
    title: loc("SIP"), about: loc("What a monthly investment could grow to, or the monthly amount a goal needs, year by year."),
    fields: () => [
      ["mode", "seg", loc("Work out"), "value", { options: [["value", loc("What it grows to")], ["goal", loc("For a goal")]] }],
      ["monthly", "num", loc("Monthly amount"), "10000", { money: true, show: (v) => v.mode === "value" }],
      ["target", "num", loc("Goal"), "5000000", { money: true, show: (v) => v.mode === "goal" }],
      ["rate", "num", loc("Yearly return"), "12", { unit: "%" }],
      ["years", "num", loc("Years"), "10"],
      ["h", "head", loc("Options")],
      ["step", "num", loc("Yearly step-up"), "0", { unit: "%", hint: loc("Raise the monthly amount by this much each year.") }],
      ["initial", "num", loc("Lump sum at the start"), "0", { money: true }],
      ["inflation", "num", loc("Inflation"), "0", { unit: "%", hint: loc("For the value in today's money.") }],
    ],
    run: (v) => {
      let monthly = v.monthly, goal = null;
      if (v.mode === "goal") {
        goal = calc.sipGoal({ target: v.target, annualPct: v.rate, years: v.years, stepUpPct: v.step, initial: v.initial });
        if (!goal) return null;
        monthly = goal.monthly;
      }
      const r = calc.sip({ monthly, annualPct: v.rate, years: v.years, stepUpPct: v.step, initial: v.initial, inflationPct: v.inflation });
      if (!r) return null;
      return {
        head: goal ? [loc("Monthly amount needed"), money(goal.monthly), goal.reached ? loc("The lump sum reaches the goal on its own") : v.step > 0 ? loc("In the first year, then {pct} more each year", { pct: pct(v.step, false, 1) }) : loc("For {n} years", { n: nf(1).format(v.years) })]
          : [loc("Estimated value"), money(r.value), loc("{x} what went in", { x: times(r.multiple) })],
        stats: [
          ...(goal ? [[loc("Estimated value"), money(r.value)]] : []),
          [loc("Invested"), money(r.invested)],
          [loc("Gain"), signedMoney(r.gain), tone(r.gain)],
          ...(v.inflation > 0 ? [[loc("In today's money"), money(r.real)]] : []),
          ...(v.step > 0 ? [[loc("Monthly amount in the last year"), money(monthly * (1 + v.step / 100) ** (Math.ceil(v.years) - 1))]] : []),
        ],
        chart: { rows: r.rows.map((x) => ({ label: x.year, a: x.invested, b: x.gain })), a: loc("Invested"), b: loc("Gain") },
        table: {
          title: loc("Year by year"),
          cols: [loc("Year"), loc("Paid in"), loc("Invested"), loc("Value"), loc("Gain")],
          rows: r.rows.map((x) => [x.year, money(x.paid), money(x.invested), money(x.value), [signedMoney(x.gain), tone(x.gain)]]),
        },
      };
    },
    how: () => loc("Each month's amount is paid at the start of the month and grows at the yearly return ÷ 12 a month, the usual convention for SIPs. The step-up raises the amount once a year. A goal's monthly amount is the goal (less what the lump sum grows to) ÷ what 1 a month grows to. Today's money divides by (1 + inflation) for each year. Real returns vary from year to year."),
  },
  {
    id: "lump-sum", group: "investing", money: true,
    title: loc("Lump sum"), about: loc("A one-time investment compounded at a steady return, or what a goal needs today."),
    fields: () => [
      ["mode", "seg", loc("Work out"), "value", { options: [["value", loc("What it grows to")], ["goal", loc("For a goal")]] }],
      ["amount", "num", loc("Amount invested"), "100000", { money: true, show: (v) => v.mode === "value" }],
      ["target", "num", loc("Goal"), "1000000", { money: true, show: (v) => v.mode === "goal" }],
      ["have", "num", loc("Amount you have"), "300000", { money: true, show: (v) => v.mode === "goal", hint: loc("For the return it would need.") }],
      ["rate", "num", loc("Yearly return"), "10", { unit: "%" }],
      ["years", "num", loc("Years"), "10"],
      ["h", "head", loc("Options")],
      ["perYear", "select", loc("Compounded"), "1", { options: [["1", loc("Yearly")], ["2", loc("Half-yearly")], ["4", loc("Quarterly")], ["12", loc("Monthly")], ["365", loc("Daily")]] }],
      ["inflation", "num", loc("Inflation"), "0", { unit: "%", hint: loc("For the value in today's money.") }],
    ],
    run: (v) => {
      const perYear = Number(v.perYear) || 1;
      let amount = v.amount, goal = null;
      if (v.mode === "goal") {
        goal = calc.compoundGoal({ target: v.target, amount: v.have, annualPct: v.rate, years: v.years, perYear });
        if (!goal?.amount) return null;
        amount = goal.amount;
      }
      const r = calc.compound({ amount, annualPct: v.rate, years: v.years, perYear, inflationPct: v.inflation });
      if (!r) return null;
      return {
        head: goal ? [loc("Amount to invest now"), money(goal.amount), loc("At {pct} a year for {n} years", { pct: pct(v.rate, false, 2), n: nf(1).format(v.years) })]
          : [loc("Estimated value"), money(r.value), loc("{x} what went in", { x: times(r.multiple) })],
        stats: [
          ...(goal?.ratePct != null ? [[loc("Yearly return needed for {amount}", { amount: money(v.have) }), pct(goal.ratePct, false, 2)]] : []),
          ...(goal ? [[loc("Estimated value"), money(r.value)]] : [[loc("Invested"), money(r.invested)]]),
          [loc("Gain"), signedMoney(r.gain), tone(r.gain)],
          ...(v.inflation > 0 ? [[loc("In today's money"), money(r.real)]] : []),
          [loc("Doubles in"), r.doubling ? yearsText(r.doubling) : "—"],
          [loc("Effective yearly return"), pct(((1 + v.rate / 100 / perYear) ** perYear - 1) * 100, false, 2)],
        ],
        chart: { rows: r.rows.map((x) => ({ label: x.year, a: r.invested, b: x.gain })), a: loc("Invested"), b: loc("Gain") },
        table: {
          title: loc("Year by year"),
          cols: [loc("Year"), loc("Value"), loc("Gain"), ...(v.inflation > 0 ? [loc("In today's money")] : [])],
          rows: r.rows.map((x) => [x.year, money(x.value), [signedMoney(x.gain), tone(x.gain)], ...(v.inflation > 0 ? [money(x.value / (1 + v.inflation / 100) ** x.year)] : [])]),
        },
      };
    },
    how: () => loc("Value = amount × (1 + return ÷ n)^(n × years), where n is how many times a year it compounds. The amount a goal needs is the goal divided by that growth, and the return a given amount needs is the rate that grows it to the goal. Doubling time = log 2 ÷ log(1 + effective yearly return)."),
  },
  {
    id: "cagr", group: "investing",
    title: loc("CAGR"), about: loc("The steady yearly growth rate between two values, from a number of years or two dates."),
    fields: () => [
      ["start", "num", loc("Start value"), "100000"],
      ["end", "num", loc("End value"), "250000"],
      ["period", "seg", loc("Period"), "years", { options: [["years", loc("Years")], ["dates", loc("Dates")]] }],
      ["years", "num", loc("Years"), "8", { show: (v) => v.period === "years" }],
      ["from", "date", loc("From"), "2018-01-01", { show: (v) => v.period === "dates" }],
      ["to", "date", loc("To"), "2026-01-01", { show: (v) => v.period === "dates" }],
      ["h", "head", loc("Options")],
      ["income", "num", loc("Cash paid out along the way"), "0", { hint: loc("Dividends or interest received, counted with the end value.") }],
    ],
    run: (v) => {
      const r = calc.cagr({ start: v.start, end: v.end, income: v.income, ...(v.period === "dates" ? { from: v.from, to: v.to } : { years: v.years }) });
      if (!r) return null;
      return {
        head: [loc("CAGR"), pct(r.cagr, true), loc("A year, over {n}", { n: yearsText(r.years) }), tone(r.cagr)],
        stats: [
          [loc("Total return"), pct(r.totalPct, true), tone(r.totalPct)],
          [loc("Multiple"), times(r.multiple)],
          [loc("Doubles in"), r.doubling ? yearsText(r.doubling) : "—"],
          ...(v.period === "dates" ? [[loc("Years"), nf(2).format(r.years)]] : []),
        ],
        chart: r.rows.length ? { rows: [...r.rows, { year: Math.round(r.years * 10) / 10, value: v.end + (v.income || 0) }].map((x) => ({ label: x.year, a: v.start, b: x.value - v.start })), a: loc("Start value"), b: loc("Growth") } : null,
        table: r.rows.length ? {
          title: loc("On that steady path"),
          cols: [loc("Year"), loc("Value")],
          rows: r.rows.map((x) => [x.year, price(x.value)]),
        } : null,
      };
    },
    how: () => loc("CAGR = (end value ÷ start value)^(1 ÷ years) − 1: the one yearly rate that turns the start into the end. From dates, years = days ÷ 365.25. The path shows where a steady rate would have been each year; real prices move unevenly around it."),
  },
  {
    id: "currency-return", group: "investing", money: true,
    title: loc("Return in your currency"), about: loc("An investment priced in another currency: its own return and the exchange rate's, together and in money."),
    fields: () => [
      ["mode", "seg", loc("Enter values as"), "prices", { options: [["prices", loc("Prices and rates")], ["pct", loc("Percent changes")]] }],
      ["buy", "num", loc("Buy price"), "150", { show: (v) => v.mode === "prices", hint: loc("In the investment's currency.") }],
      ["sell", "num", loc("Sell or current price"), "200", { show: (v) => v.mode === "prices" }],
      ["rateBuy", "num", loc("Exchange rate when bought"), "75", { show: (v) => v.mode === "prices", hint: loc("Units of your currency for one unit of the investment's, such as 83.2 rupees a dollar.") }],
      ["rateSell", "num", loc("Exchange rate now or when sold"), "85", { show: (v) => v.mode === "prices" }],
      ["local", "num", loc("Its return in its currency"), "20", { unit: "%", signed: true, show: (v) => v.mode === "pct" }],
      ["fx", "num", loc("Its currency against yours"), "10", { unit: "%", signed: true, show: (v) => v.mode === "pct", hint: loc("How much the investment's currency rose (or fell) against yours.") }],
      ["h", "head", loc("Optional")],
      ["amount", "num", loc("Amount invested"), "100000", { money: true, hint: loc("In your currency.") }],
      ["years", "num", loc("Years held"), "5", { hint: loc("For the yearly rates.") }],
    ],
    run: (v) => {
      const r = calc.currencyReturn({ ...(v.mode === "prices" ? { buy: v.buy, sell: v.sell, rateBuy: v.rateBuy, rateSell: v.rateSell } : { localPct: v.local, fxPct: v.fx }), amount: v.amount, years: v.years });
      if (!r) return null;
      return {
        head: [loc("Your return"), pct(r.totalPct, true), r.yearlyPct != null ? loc("{pct} a year", { pct: pct(r.yearlyPct, true) }) : loc("In your currency"), tone(r.totalPct)],
        splitFirst: true,
        stats: r.yearlyPct != null ? [[loc("Its own return, a year"), pct(r.yearlyLocalPct, true), tone(r.yearlyLocalPct)], [loc("The exchange rate, a year"), pct(r.yearlyFxPct, true), tone(r.yearlyFxPct)]] : [],
        extra: r.value != null ? { title: loc("In money"), stats: [[loc("Value now"), money(r.value)], [loc("Gain"), signedMoney(r.gain), tone(r.gain)], [loc("From the price"), signedMoney(r.fromPrice), tone(r.fromPrice)], [loc("From the exchange rate"), signedMoney(r.fromRate), tone(r.fromRate)], [loc("From both together"), signedMoney(r.fromBoth), tone(r.fromBoth)]] } : null,
        split: [[loc("Its own return"), r.localPct], [loc("From the exchange rate"), r.fxPct], [loc("From both together"), r.crossPct]],
      };
    },
    how: () => loc("(1 + your return) = (1 + its return in its currency) × (1 + the change in the exchange rate). The two parts add up to your return plus a small cross term, the price move on the exchange rate move. An exchange rate here is units of your currency for one unit of the investment's."),
  },
];
const byId = Object.fromEntries(CALCS.map((c) => [c.id, c]));
const GROUPS = () => [["trading", loc("Trading")], ["investing", loc("Investing")]];

// ---------- drawing ----------
// A field's saved value, or its default.
const valueOf = (c, key, dflt) => (saved[c.id]?.[key] !== undefined ? saved[c.id][key] : dflt);
const segHtml = (name, options, val) => `<div class="cx-seg" role="radiogroup" data-seg="${esc(name)}">${options.map(([k, l]) => `<button type="button" role="radio" data-v="${esc(k)}" aria-checked="${k === val}" class="${k === val ? "on" : ""}">${esc(l)}</button>`).join("")}</div>`;
const inputHtml = (id, key, val, more = {}) => `<span class="cx-box${more.unit ? " has-unit" : ""}"><input id="${id}" data-k="${esc(key)}" inputmode="decimal" autocomplete="off" value="${esc(val)}"${more.placeholder ? ` placeholder="${esc(more.placeholder)}"` : ""} />${more.unit ? `<i>${esc(more.unit)}</i>` : more.money && cur ? `<i>${esc(cur)}</i>` : ""}</span>`;

function fieldHtml(c, [key, kind, label, dflt, more = {}]) {
  if (kind === "head") return `<h3 class="cx-h">${esc(label)}</h3>`;
  const id = `cx-${key}`, val = valueOf(c, key, dflt);
  const hint = more.hint ? `<small>${esc(more.hint)}</small>` : "";
  const wrap = (inner, cls = "") => `<div class="cx-f ${cls}" data-f="${esc(key)}">${inner}${hint}</div>`;
  if (kind === "seg") return wrap(`<span class="cx-l">${esc(label)}</span>${segHtml(key, more.options, val)}`);
  if (kind === "select") return wrap(`<label class="cx-l" for="${id}">${esc(label)}</label><select id="${id}" data-k="${esc(key)}">${more.options.map(([k, l]) => `<option value="${esc(k)}"${k === val ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`);
  if (kind === "check") return wrap(`<label class="cx-check"><input type="checkbox" id="${id}" data-k="${esc(key)}"${val ? " checked" : ""} /> ${esc(label)}</label>`);
  if (kind === "date") return wrap(`<label class="cx-l" for="${id}">${esc(label)}</label><input type="date" class="cx-date" id="${id}" data-k="${esc(key)}" value="${esc(val)}" />`);
  if (kind === "rows") {
    const rows = Array.isArray(val) && val.length ? val : dflt;
    return `<div class="cx-f cx-rows" data-f="${esc(key)}" data-rows="${esc(key)}"><div class="cx-rh" style="--n:${more.cols.length}">${more.cols.map(([, l]) => `<span>${esc(l)}</span>`).join("")}<span></span></div>${rows.map((r, i) =>
      `<div class="cx-row" data-i="${i}" style="--n:${more.cols.length}">${more.cols.map(([ck, , cm = {}]) => (cm.seg ? segHtml(`${key}.${i}.${ck}`, cm.seg, r[ck] || cm.seg[0][0]) : inputHtml(`cx-${key}-${i}-${ck}`, `${key}.${i}.${ck}`, r[ck] ?? "", cm))).join("")}<button type="button" class="cx-x" data-del="${i}" title="${esc(loc("Remove"))}"${rows.length < 2 ? " disabled" : ""}>×</button></div>`).join("")}${rows.length < (more.max || 10) ? `<button type="button" class="cx-add" data-add="${esc(key)}">+ ${esc(more.add)}</button>` : ""}</div>`;
  }
  return wrap(`<label class="cx-l" for="${id}">${esc(label)}</label>${inputHtml(id, key, val, more)}`);
}

// What the boxes hold now: numbers read (NaN for unreadable), the rest as they are.
function readValues(c, el) {
  const v = {}, raw = {};
  for (const [key, kind, , dflt, more = {}] of c.fields()) {
    if (kind === "head") continue;
    if (kind === "seg") raw[key] = v[key] = el.querySelector(`[data-seg="${key}"] .on`)?.dataset.v ?? dflt;
    else if (kind === "select" || kind === "date") raw[key] = v[key] = el.querySelector(`[data-k="${key}"]`).value;
    else if (kind === "check") raw[key] = v[key] = el.querySelector(`[data-k="${key}"]`).checked;
    else if (kind === "rows") {
      raw[key] = [...el.querySelectorAll(`[data-rows="${key}"] .cx-row`)].map((row, i) => Object.fromEntries(more.cols.map(([ck, , cm = {}]) => [ck, cm.seg ? row.querySelector(`[data-seg="${key}.${i}.${ck}"] .on`)?.dataset.v : row.querySelector(`[data-k="${key}.${i}.${ck}"]`).value])));
      v[key] = raw[key].map((r) => Object.fromEntries(more.cols.map(([ck, , cm = {}]) => [ck, cm.seg ? r[ck] : readNum(r[ck]) ?? NaN])));
    } else {
      const input = el.querySelector(`[data-k="${key}"]`);
      raw[key] = input.value;
      const n = readNum(input.value, more.signed);
      v[key] = n == null ? NaN : n;
      input.closest(".cx-box").classList.toggle("bad", Number.isNaN(n));
    }
  }
  for (const input of el.querySelectorAll(".cx-row input")) input.closest(".cx-box").classList.toggle("bad", Number.isNaN(readNum(input.value)));
  return { v, raw };
}

const statsHtml = (stats) => `<dl class="cx-stats">${stats.map(([k, val, t = ""]) => `<div><dt>${esc(k)}</dt><dd class="${t}">${esc(val)}</dd></div>`).join("")}</dl>`;
const cell = (x) => (Array.isArray(x) ? `<td class="${x[1]}">${esc(x[0])}</td>` : `<td>${esc(x)}</td>`);
function tableHtml(t) {
  if (!t) return "";
  const body = t.rows.length ? t.rows.map((r, i) => `<tr class="${i === t.mark ? "mark" : ""}">${r.map(cell).join("")}</tr>`).join("") : `<tr><td colspan="${t.cols.length}" class="cx-none">${esc(t.empty || "—")}</td></tr>`;
  return `<section class="cx-sec"><h3 class="cx-h">${esc(t.title)}</h3><div class="cx-tw"><table class="cx-t"><thead><tr>${t.cols.map((c) => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${body}</tbody>${t.foot && t.rows.length ? `<tfoot><tr>${t.foot.map(cell).join("")}</tr></tfoot>` : ""}</table></div></section>`;
}

// Stacked bars a year each: a (what went in, quiet) under b (the gain, green; red when negative).
function chartHtml(ch) {
  if (!ch?.rows?.length) return "";
  const W = 640, H = 190, top = 10, bottom = 22, n = ch.rows.length;
  const max = Math.max(...ch.rows.map((r) => r.a + Math.max(0, r.b)), 1);
  const y = (val) => top + (H - top - bottom) * (1 - val / max);
  const bw = Math.min(36, ((W - 8) / n) * 0.7), step = (W - 8) / n;
  const every = Math.ceil(n / 12);
  const bars = ch.rows.map((r, i) => {
    const x = 4 + i * step + (step - bw) / 2, gain = Math.max(0, r.b), loss = Math.min(0, r.b);
    const tip = `${ch.a} ${money(r.a)} · ${ch.b} ${signedMoney(r.b)}`;
    return `<g><title>${esc(String(r.label))}: ${esc(tip)}</title><rect class="a" x="${x}" y="${y(r.a + loss)}" width="${bw}" height="${Math.max(0, y(0) - y(r.a + loss))}" rx="2" />${gain ? `<rect class="b" x="${x}" y="${y(r.a + gain)}" width="${bw}" height="${y(r.a) - y(r.a + gain)}" rx="2" />` : ""}${i % every === 0 || i === n - 1 ? `<text x="${x + bw / 2}" y="${H - 6}">${esc(String(r.label))}</text>` : ""}</g>`;
  }).join("");
  return `<section class="cx-sec"><div class="cx-legend"><span class="a">${esc(ch.a)}</span><span class="b">${esc(ch.b)}</span></div><svg class="cx-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(ch.a)}, ${esc(ch.b)}"><line x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}" />${bars}</svg></section>`;
}

// The trade's levels on one line: the stop, the entry and the targets, in price order.
function ladderHtml(l) {
  if (!l || !(l.entry > 0) || !(l.stop > 0)) return "";
  const pts = [{ price: l.stop, label: loc("Stop"), k: "stop" }, { price: l.entry, label: loc("Entry"), k: "entry" }, ...l.targets.map((t) => ({ ...t, k: "target" }))];
  const lo = Math.min(...pts.map((p) => p.price)), hi = Math.max(...pts.map((p) => p.price));
  if (!(hi > lo)) return "";
  const at = (p) => 3 + ((p - lo) / (hi - lo)) * 94;
  const far = l.targets.length ? l.targets.reduce((a, t) => (Math.abs(t.price - l.entry) > Math.abs(a - l.entry) ? t.price : a), l.targets[0].price) : l.entry;
  const seg = (a, b, cls) => `<span class="cx-lg ${cls}" style="left:${Math.min(at(a), at(b))}%;width:${Math.abs(at(b) - at(a))}%"></span>`;
  return `<section class="cx-sec"><div class="cx-ladder">${seg(l.stop, l.entry, "loss")}${seg(l.entry, far, "gain")}${pts.map((p, i) => `<span class="cx-pt ${p.k} ${i % 2 ? "low" : ""}" style="left:${at(p.price)}%"><b>${esc(p.label)}</b><small>${esc(price(p.price))}</small></span>`).join("")}</div></section>`;
}

// The return split into its parts, as bars from a middle line.
function splitHtml(parts) {
  if (!parts) return "";
  const max = Math.max(...parts.map(([, p]) => Math.abs(p)), 0.0001);
  return `<section class="cx-sec"><div class="cx-split">${parts.map(([k, p]) => `<div><span>${esc(k)}</span><span class="cx-bar"><i class="${p >= 0 ? "up" : "down"}" style="${p >= 0 ? "left:50%" : `right:50%`};width:${(Math.abs(p) / max) * 50}%"></i></span><b class="${tone(p)}">${esc(pct(p, true))}</b></div>`).join("")}</div></section>`;
}

function outHtml(c, out) {
  if (!out) return `<div class="cx-empty">${esc(loc("Fill in the boxes to see the result."))}</div>`;
  const [hl, hv, hs, ht = ""] = out.head || [];
  return (out.head ? `<div class="cx-head"><span>${esc(hl)}</span><b class="${ht}">${esc(hv)}</b>${hs ? `<small>${esc(hs)}</small>` : ""}</div>` : "") +
    (out.warn ? `<p class="cx-warn">${esc(out.warn)}</p>` : "") +
    (out.splitFirst ? splitHtml(out.split) : "") +
    (out.stats?.length ? statsHtml(out.stats) : "") +
    (out.after ? `<p class="cx-note">${esc(out.after)}</p>` : "") +
    (out.extra ? `<section class="cx-sec">${out.extra.title ? `<h3 class="cx-h">${esc(out.extra.title)}</h3>` : ""}${out.extra.warn ? `<p class="cx-warn">${esc(out.extra.warn)}</p>` : statsHtml(out.extra.stats)}</section>` : "") +
    (out.splitFirst ? "" : splitHtml(out.split)) + ladderHtml(out.ladder) + chartHtml(out.chart) + tableHtml(out.table);
}

// ---------- the page ----------
let open = null; // the calculator on screen

function listHtml(activeId) {
  return GROUPS().map(([g, name]) => `<div class="cx-group"><h3>${esc(name)}</h3>${CALCS.filter((c) => c.group === g).map((c) => `<a href="#${c.id}" class="${c.id === activeId ? "on" : ""}"${c.id === activeId ? ' aria-current="page"' : ""}>${esc(c.title)}</a>`).join("")}</div>`).join("");
}

function showHub() {
  open = null;
  document.title = `${loc("Calculators")} · OpenWick`;
  $("#calcMain").innerHTML = `<div class="pg-head"><h1>${esc(loc("Calculators"))}</h1></div><p class="cx-lede">${esc(loc("For sizing trades, their costs and risk, and for planning investments. Pick one to open it."))}</p>` +
    GROUPS().map(([g, name]) => `<section class="cx-hub"><h2>${esc(name)}</h2><div class="cx-tiles">${CALCS.filter((c) => c.group === g).map((c) => `<a class="cx-tile" href="#${c.id}"><b>${esc(c.title)}</b><span>${esc(c.about)}</span></a>`).join("")}</div></section>`).join("") +
    `<p class="cx-foot">${esc(loc("Estimates from plain arithmetic. Not investment advice."))}</p>`;
}

function showCalc(c) {
  open = c;
  document.title = `${c.title} · ${loc("Calculators")} · OpenWick`;
  cur = c.money ? (saved[c.id]?.$cur ?? CUR_OF[countryCode()] ?? "") : "";
  const curPick = c.money ? `<label class="cx-cur"><span>${esc(loc("Currency"))}</span><select id="cxCur"><option value="">${esc(loc("None"))}</option>${CURRENCIES.map((k) => `<option value="${k}"${k === cur ? " selected" : ""}>${k}</option>`).join("")}</select></label>` : "";
  $("#calcMain").innerHTML = `<div class="cx">
    <nav class="cx-nav" aria-label="${esc(loc("Calculators"))}"><a class="cx-all" href="#">‹ ${esc(loc("All calculators"))}</a>${listHtml(c.id)}</nav>
    <div class="cx-main">
      <div class="cx-top"><div><a class="cx-back" href="#">‹ ${esc(loc("All calculators"))}</a><h1>${esc(c.title)}</h1><p>${esc(c.about)}</p></div><div class="cx-tools">${curPick}<button type="button" class="cx-reset" id="cxReset">${esc(loc("Reset"))}</button></div></div>
      <div class="cx-body">
        <form class="cx-in" id="cxIn" autocomplete="off">${c.fields().map((f) => fieldHtml(c, f)).join("")}</form>
        <div class="cx-out" id="cxOut" aria-live="polite"></div>
      </div>
      <details class="cx-how"><summary>${esc(loc("How it's worked out"))}</summary><p>${esc(c.how())}</p></details>
      <p class="cx-foot">${esc(loc("Estimates from plain arithmetic. Not investment advice."))}</p>
    </div></div>`;
  update();
  scrollTo(0, 0);
}

// Reads the boxes, keeps them, shows or hides the fields that depend on others, and redraws the answer.
function update() {
  const c = open, el = $("#cxIn");
  const { v, raw } = readValues(c, el);
  saved[c.id] = { ...raw, ...(c.money ? { $cur: cur } : {}) };
  keep();
  for (const [key, kind, , , more = {}] of c.fields()) if (kind !== "head" && more.show) el.querySelector(`[data-f="${key}"]`).hidden = !more.show(v);
  let out;
  try {
    out = c.run(v);
  } catch {
    out = null;
  }
  $("#cxOut").innerHTML = outHtml(c, out);
}

function route() {
  const c = byId[location.hash.slice(1)];
  c ? showCalc(c) : showHub();
}

await mountSite("calculators");
$("#calcMain").addEventListener("submit", (e) => e.preventDefault());
$("#calcMain").addEventListener("input", (e) => open && e.target.closest("#cxIn") && update());
$("#calcMain").addEventListener("change", (e) => {
  if (!open) return;
  if (e.target.id === "cxCur") {
    cur = e.target.value;
    saved[open.id] = { ...(saved[open.id] || {}), $cur: cur };
    keep();
    return showCalc(open);
  }
  if (e.target.closest("#cxIn")) update();
});
$("#calcMain").addEventListener("click", (e) => {
  if (!open) return;
  const seg = e.target.closest(".cx-seg button");
  if (seg) {
    seg.parentElement.querySelectorAll("button").forEach((b) => { b.classList.toggle("on", b === seg); b.setAttribute("aria-checked", b === seg); });
    return update();
  }
  const add = e.target.closest("[data-add]"), del = e.target.closest("[data-del]");
  if (add || del) {
    const key = (add || del).closest("[data-rows]").dataset.rows;
    const { raw } = readValues(open, $("#cxIn"));
    const [, , , dflt] = open.fields().find((f) => f[0] === key);
    const rows = raw[key];
    if (add) rows.push({ ...dflt[0], ...(rows.at(-1)?.side ? { side: rows.at(-1).side } : {}) });
    else rows.splice(Number(del.dataset.del), 1);
    saved[open.id] = { ...raw, [key]: rows, ...(open.money ? { $cur: cur } : {}) };
    keep();
    showCalc(open);
    if (add) $(`[data-k="${key}.${rows.length - 1}.${open.fields().find((f) => f[0] === key)[4].cols.find(([, , cm = {}]) => !cm.seg)[0]}"]`)?.focus();
    return;
  }
  if (e.target.id === "cxReset") {
    delete saved[open.id];
    keep();
    showCalc(open);
  }
});
addEventListener("hashchange", route);
route();
