// The calculators' maths (the Calculators page, calculators.js, and the same file on the website's
// calculator pages). Pure functions with plain numbers in and out, tested in test/calc.test.js.
// Each returns null when its inputs can't give an answer (a missing value, a stop at the entry…),
// so the page shows a dash instead of a wrong number. Nothing here is advice; it is arithmetic.

const num = (v) => (typeof v === "number" ? v : v == null || v === "" ? NaN : Number(v));
const pos = (v) => Number.isFinite(v) && v > 0;
const floorTo = (v, decimals) => {
  const k = 10 ** decimals;
  return Math.floor(v * k + 1e-9) / k;
};

// How many units to trade so a fill at `entry` and an exit at `stop` loses the risk: `riskPct` of
// the account, or `riskAmount` if given. decimals: how finely the quantity can be split (0 for
// shares); lot: units per lot (futures, options, forex lots), the quantity rounded down to whole
// lots; costs: a round trip's fees, counted in the loss at the stop; leverage: for the margin it
// needs. { riskAmount, perUnit, qty, lots, value, risked, exceeds, pctOfAccount, margin,
// marginExceeds, side, targets }: risked is what the rounded quantity really loses at the stop,
// with costs; exceeds when the position is worth more than the account; targets: the prices 1, 1.5,
// 2 and 3 times the risk away, with the profit after costs at each.
export function positionSize({ account, riskPct, riskAmount, entry, stop, decimals = 0, lot = 1, costs = 0, leverage = 1 }) {
  account = num(account), entry = num(entry), stop = num(stop);
  const amount = riskAmount != null && riskAmount !== "" ? num(riskAmount) : (num(riskPct) / 100) * account;
  lot = lot === "" || lot == null ? 1 : num(lot);
  costs = costs === "" || costs == null ? 0 : num(costs);
  leverage = leverage === "" || leverage == null ? 1 : num(leverage);
  if (!pos(account) || !pos(entry) || !pos(stop) || !pos(amount) || amount > account || !pos(lot) || !(costs >= 0) || costs >= amount || !(leverage >= 1)) return null;
  const perUnit = Math.abs(entry - stop);
  if (!(perUnit > 0)) return null;
  const raw = (amount - costs) / perUnit;
  const qty = lot !== 1 ? Math.floor(raw / lot + 1e-9) * lot : floorTo(raw, Math.max(0, Math.min(8, decimals | 0)));
  const value = qty * entry, side = stop < entry ? "long" : "short", dir = side === "long" ? 1 : -1;
  const targets = [1, 1.5, 2, 3].map((r) => ({ r, price: entry + dir * r * perUnit, profit: qty * perUnit * r - costs })).filter((t) => t.price > 0);
  return {
    riskAmount: amount, perUnit, qty, lots: lot !== 1 ? qty / lot : null, value, risked: qty * perUnit + (qty > 0 ? costs : 0),
    exceeds: value > account, pctOfAccount: (value / account) * 100, margin: value / leverage, marginExceeds: value / leverage > account, side, targets,
  };
}

// The average price of several buys: lots [{ price, qty }] (empty rows are skipped).
// { qty, cost, average } or null with nothing to average.
export function averagePrice(lots) {
  let qty = 0, cost = 0;
  for (const l of lots || []) {
    const p = num(l?.price), q = num(l?.qty);
    if (!Number.isFinite(p) && !Number.isFinite(q)) continue;
    if (!pos(p) || !pos(q)) return null;
    qty += q;
    cost += p * q;
  }
  return qty > 0 ? { qty, cost, average: cost / qty } : null;
}

// How many more units to buy at `price` to bring a holding of `qty` at `average` down (or up) to
// `target`. null when it can't get there: the target has to lie between the price and the average.
export function unitsToAverage({ qty, average, price, target }) {
  qty = num(qty), average = num(average), price = num(price), target = num(target);
  if (!pos(qty) || !pos(average) || !pos(price) || !pos(target)) return null;
  const lo = Math.min(price, average), hi = Math.max(price, average);
  if (!(target > lo && target < hi)) return null;
  const units = (qty * (average - target)) / (target - price);
  return { units, cost: units * price, qty: qty + units };
}

// A holding built from buys and sells, at average cost: each buy adds to the cost (with `fees` per
// order), each sale takes units out at the average and books the difference as realised profit
// (less its fee). trades: [{ side: "buy" | "sell", price, qty }], empty rows skipped; price: the
// current price, for the open profit. { qty, average, cost, realised, unrealised, unrealisedPct,
// value, breakEven, rows } with a row after each trade ({ side, price, qty, holding, average,
// realised }), or null when a row is incomplete or a sale is bigger than the holding.
export function positionLedger({ trades, fees = 0, price }) {
  fees = fees === "" || fees == null ? 0 : num(fees);
  price = num(price);
  if (!(fees >= 0)) return null;
  let qty = 0, cost = 0, realised = 0;
  const rows = [];
  for (const t of trades || []) {
    const p = num(t?.price), q = num(t?.qty);
    if (!Number.isFinite(p) && !Number.isFinite(q)) continue;
    if (!pos(p) || !pos(q)) return null;
    if (t.side === "sell") {
      if (q > qty + 1e-9) return null;
      const avg = cost / qty;
      realised += (p - avg) * q - fees;
      cost -= avg * q;
      qty -= q;
      if (qty < 1e-9) qty = 0, cost = 0;
    } else {
      cost += p * q + fees;
      qty += q;
    }
    rows.push({ side: t.side === "sell" ? "sell" : "buy", price: p, qty: q, holding: qty, average: qty ? cost / qty : null, realised });
  }
  if (!rows.length) return null;
  const average = qty ? cost / qty : null;
  const open = qty && pos(price) ? (price - average) * qty - fees : null;
  return {
    qty, average, cost, realised, rows,
    value: qty && pos(price) ? price * qty : null,
    unrealised: open, unrealisedPct: open != null && cost ? (open / cost) * 100 : null,
    breakEven: qty ? (cost + fees) / qty : null,
  };
}

// Where an isolated-margin futures position is liquidated: when its margin plus the open loss falls
// to the maintenance margin plus the fee to close. Per unit: margin entry / leverage (plus
// `extraMargin` spread over `qty`); long: entry − margin + p − entry = mmr·p + fee·p, short the
// mirror. Exchanges add margin tiers and funding, so this is an estimate. side "long" | "short".
// { price, movePct, margin, notional, maintenance, pnl, roe, ladder }: movePct how far the price
// can move against it in %; margin, notional and maintenance with a qty; pnl and roe (return on the
// margin, in %) at `exit`; ladder: the liquidation price at common leverages.
const LEVERAGES = [2, 3, 5, 10, 20, 25, 50, 75, 100, 125];
const liqAt = (side, entry, lev, mmr, fee, extra) => {
  const im = entry / lev + extra;
  const p = side === "short" ? (entry + im) / (1 + mmr + fee) : (entry - im) / (1 - mmr - fee);
  return Math.max(0, p);
};
export function futuresPosition({ side, entry, leverage, maintenancePct = 0.5, feePct = 0, qty, extraMargin = 0, exit }) {
  entry = num(entry), leverage = num(leverage);
  const mmr = num(maintenancePct) / 100, fee = feePct === "" || feePct == null ? 0 : num(feePct) / 100;
  qty = num(qty), exit = num(exit);
  const extra = pos(qty) && extraMargin !== "" && extraMargin != null ? num(extraMargin) : 0;
  if (!pos(entry) || !(leverage >= 1) || leverage > 1000 || !(mmr >= 0) || !(fee >= 0) || mmr + fee >= 1 / leverage || !(extra >= 0)) return null;
  const price = liqAt(side, entry, leverage, mmr, fee, pos(qty) ? extra / qty : 0);
  const dir = side === "short" ? -1 : 1;
  const out = { price, movePct: (Math.abs(price - entry) / entry) * 100 };
  if (pos(qty)) Object.assign(out, { notional: qty * entry, margin: (qty * entry) / leverage + extra, maintenance: mmr * qty * entry });
  if (pos(exit)) {
    const perUnit = dir * (exit - entry) - fee * (entry + exit);
    out.roe = (perUnit / (entry / leverage + (pos(qty) ? extra / qty : 0))) * 100;
    if (pos(qty)) out.pnl = perUnit * qty;
  }
  out.ladder = LEVERAGES.filter((l) => mmr + fee < 1 / l).map((l) => {
    const p = liqAt(side, entry, l, mmr, fee, 0);
    return { leverage: l, price: p, movePct: (Math.abs(p - entry) / entry) * 100 };
  });
  return out;
}
// The liquidation price alone (the website's calculator): { price, movePct }.
export function liquidationPrice({ side, entry, leverage, maintenancePct = 0.5 }) {
  const r = futuresPosition({ side, entry, leverage, maintenancePct });
  return r && { price: r.price, movePct: r.movePct };
}

// A trade's risk and reward: long when the target is above the entry. { side, risk, reward, ratio,
// riskPct, rewardPct, breakEven }: breakEven is the share of trades (in %) that must win for this
// ratio to break even, before costs.
export function riskReward({ entry, stop, target }) {
  entry = num(entry), stop = num(stop), target = num(target);
  if (!pos(entry) || !pos(stop) || !pos(target)) return null;
  const side = target > entry ? "long" : "short";
  const risk = side === "long" ? entry - stop : stop - entry;
  const reward = Math.abs(target - entry);
  if (!(risk > 0) || !(reward > 0)) return null;
  const ratio = reward / risk;
  return { side, risk, reward, ratio, riskPct: (risk / entry) * 100, rewardPct: (reward / entry) * 100, breakEven: 100 / (1 + ratio) };
}

// A trade plan with up to several targets, each closing a share of the position: `side` "long" or
// "short" (worked out from the first target when left out), entry, stop, targets [{ price, share }]
// (shares in %, scaled to add up to 100; equal when none given), and optionally qty (units), costs
// (a round trip's fees) and winRate (in %). { side, risk, riskPct, ratio, breakEven, targets: [{
// price, share, movePct, r, profit }], loss, profit, evR, ev }: ratio is the blended reward for the
// risk, loss and profit what the whole position makes at the stop and at the targets, evR the
// average result per trade in R at that win rate, ev the same in money. null when a level is on
// the wrong side.
export function tradePlan({ side, entry, stop, targets, qty, costs = 0, winRate }) {
  entry = num(entry), stop = num(stop), qty = num(qty);
  costs = costs === "" || costs == null ? 0 : num(costs);
  const ts = (targets || []).map((t) => ({ price: num(t?.price), share: t?.share === "" || t?.share == null ? NaN : num(t.share) })).filter((t) => Number.isFinite(t.price));
  if (!pos(entry) || !pos(stop) || !ts.length || !(costs >= 0)) return null;
  side = side === "long" || side === "short" ? side : ts[0].price > entry ? "long" : "short";
  const dir = side === "long" ? 1 : -1;
  const risk = dir * (entry - stop);
  if (!(risk > 0) || ts.some((t) => !pos(t.price) || !(dir * (t.price - entry) > 0))) return null;
  const given = ts.filter((t) => Number.isFinite(t.share));
  if (given.some((t) => !(t.share >= 0))) return null;
  const sum = given.reduce((a, t) => a + t.share, 0);
  const weights = given.length === ts.length && sum > 0 ? ts.map((t) => t.share / sum) : ts.map(() => 1 / ts.length);
  const rows = ts.map((t, i) => {
    const r = (dir * (t.price - entry)) / risk;
    return { price: t.price, share: weights[i] * 100, movePct: ((dir * (t.price - entry)) / entry) * 100, r, profit: pos(qty) ? qty * weights[i] * dir * (t.price - entry) : null };
  });
  const ratio = rows.reduce((a, t, i) => a + weights[i] * t.r, 0);
  const out = { side, risk, riskPct: (risk / entry) * 100, ratio, breakEven: 100 / (1 + ratio), targets: rows, loss: null, profit: null, evR: null, ev: null };
  if (pos(qty)) {
    out.loss = qty * risk + costs;
    out.profit = rows.reduce((a, t) => a + t.profit, 0) - costs;
  }
  const p = num(winRate) / 100;
  if (p >= 0 && p <= 1) {
    out.evR = p * ratio - (1 - p);
    if (pos(qty)) out.ev = p * out.profit - (1 - p) * out.loss;
  }
  return out;
}

// A monthly investment (SIP) growing at `annualPct` a year, paid at the start of each month, with
// the monthly amount raised by `stepUpPct` each year, and optionally a lump sum `initial` at the
// start. Monthly rate = annual / 12, the usual convention. inflationPct gives the value in today's
// money. { invested, value, gain, real, multiple, rows: [{ year, paid, invested, value, gain }] }:
// paid is what went in that year.
export function sip({ monthly, annualPct, years, stepUpPct = 0, initial = 0, inflationPct = 0 }) {
  monthly = num(monthly), years = num(years);
  initial = initial === "" || initial == null ? 0 : num(initial);
  const inf = inflationPct === "" || inflationPct == null ? 0 : num(inflationPct) / 100;
  const r = num(annualPct) / 100 / 12, step = stepUpPct === "" || stepUpPct == null ? 0 : num(stepUpPct) / 100;
  if (!(monthly >= 0) || !(initial >= 0) || !(monthly > 0 || initial > 0) || !pos(years) || years > 100 || !Number.isFinite(r) || r <= -1 || !(step >= 0) || !(inf > -1)) return null;
  let value = initial, invested = initial, pay = monthly, paid = initial;
  const rows = [];
  const months = Math.round(years * 12);
  if (!months) return null;
  for (let m = 1; m <= months; m++) {
    value = (value + pay) * (1 + r);
    invested += pay;
    paid += pay;
    if (m % 12 === 0 || m === months) {
      rows.push({ year: Math.ceil(m / 12), paid, invested, value, gain: value - invested });
      paid = 0;
      if (m % 12 === 0) pay *= 1 + step;
    }
  }
  return { invested, value, gain: value - invested, real: value / (1 + inf) ** years, multiple: value / invested, rows };
}

// The monthly amount a SIP needs to reach `target` (the value grows in step with the amount, so it is
// target ÷ the value of 1 a month, after what `initial` grows to). { monthly, reached } with reached
// true when the initial sum gets there alone (monthly 0).
export function sipGoal({ target, annualPct, years, stepUpPct = 0, initial = 0 }) {
  target = num(target);
  initial = initial === "" || initial == null ? 0 : num(initial);
  const unit = sip({ monthly: 1, annualPct, years, stepUpPct });
  if (!pos(target) || !unit || !(initial >= 0)) return null;
  const start = initial > 0 ? sip({ monthly: 0, initial, annualPct, years }).value : 0;
  if (start >= target) return { monthly: 0, reached: true };
  return { monthly: (target - start) / unit.value, reached: false };
}

// SWP: a systematic withdrawal plan. `corpus` grows at annualPct ÷ 12 a month and `monthly` is taken
// out at the end of each month, raised by stepUpPct once a year. Runs for `years`, or until the money
// runs out. { withdrawn, value, growth, months, ranOut, real, lastMonthly, rows: [{ year, withdrawn,
// growth, value }] }: ranOut is the month the money ran out (the last withdrawal partly paid), or
// null; real is the value left in today's money.
export function swp({ corpus, monthly, annualPct, years, stepUpPct = 0, inflationPct = 0 }) {
  corpus = num(corpus), monthly = num(monthly), years = num(years);
  const r = num(annualPct) / 100 / 12, step = stepUpPct === "" || stepUpPct == null ? 0 : num(stepUpPct) / 100;
  const inf = inflationPct === "" || inflationPct == null ? 0 : num(inflationPct) / 100;
  if (!pos(corpus) || !pos(monthly) || !pos(years) || years > 100 || !Number.isFinite(r) || r <= -1 || !(step >= 0) || !(inf > -1)) return null;
  const months = Math.round(years * 12);
  if (!months) return null;
  let value = corpus, pay = monthly, withdrawn = 0, ranOut = null, yearOut = 0, yearGrowth = 0, lastMonthly = monthly;
  const rows = [];
  for (let m = 1; m <= months; m++) {
    const growth = value * r;
    value += growth;
    yearGrowth += growth;
    const take = Math.min(pay, value);
    value -= take;
    withdrawn += take;
    yearOut += take;
    lastMonthly = pay;
    if (value <= 1e-9 && ranOut == null) {
      value = 0;
      ranOut = m;
    }
    if (m % 12 === 0 || m === months || ranOut === m) {
      rows.push({ year: Math.ceil(m / 12), withdrawn: yearOut, growth: yearGrowth, value });
      yearOut = 0, yearGrowth = 0;
      if (ranOut === m) break;
    }
    if (m % 12 === 0) pay *= 1 + step;
  }
  return { withdrawn, value, growth: withdrawn + value - corpus, months, ranOut, real: value / (1 + inf) ** years, lastMonthly, rows };
}

// How long an SWP lasts: the month the money runs out, looking up to 100 years ahead, or null when
// it lasts longer (forever, if the withdrawals don't rise and the growth covers them).
export function swpLasts({ corpus, monthly, annualPct, stepUpPct = 0 }) {
  const s = swp({ corpus, monthly, annualPct, years: 100, stepUpPct });
  return s ? { months: s.ranOut, forever: s.ranOut == null && !(num(stepUpPct) > 0) && num(monthly) <= num(corpus) * (num(annualPct) / 100 / 12) } : null;
}

// The most an SWP can take each month (in the first year, raised by stepUpPct each year after) so that
// `leave` is left after `years`. The end value falls in a straight line with the amount, so it is
// (what the corpus grows to − leave) ÷ what 1 a month takes out of it. null when nothing can be taken.
export function swpMax({ corpus, annualPct, years, stepUpPct = 0, leave = 0 }) {
  corpus = num(corpus), years = num(years);
  leave = leave === "" || leave == null ? 0 : num(leave);
  const r = num(annualPct) / 100 / 12, step = stepUpPct === "" || stepUpPct == null ? 0 : num(stepUpPct) / 100;
  if (!pos(corpus) || !pos(years) || years > 100 || !Number.isFinite(r) || r <= -1 || !(step >= 0) || !(leave >= 0)) return null;
  const months = Math.round(years * 12);
  if (!months) return null;
  let grown = corpus, drain = 0, pay = 1;
  for (let m = 1; m <= months; m++) {
    grown *= 1 + r;
    drain = drain * (1 + r) + pay;
    if (m % 12 === 0) pay *= 1 + step;
  }
  const monthly = (grown - leave) / drain;
  return monthly > 0 ? { monthly } : null;
}

// XIRR: the yearly return of money put in and taken out on different dates. flows: [{ date:
// "YYYY-MM-DD", amount }] with amounts put in negative and taken out (or the value today) positive;
// rows without a date or an amount are skipped. { ratePct, invested, received, gain, multiple, from,
// to, years } or null (it needs money both ways, and a rate between −99.99% and 1,000,000%).
export function xirr(flows) {
  const day = (d) => (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? Date.parse(`${d}T00:00:00Z`) / 86400000 : NaN);
  const fs = (flows || []).map((f) => ({ t: day(f?.date), a: num(f?.amount) })).filter((f) => Number.isFinite(f.t) && Number.isFinite(f.a) && f.a !== 0);
  if (!fs.some((f) => f.a < 0) || !fs.some((f) => f.a > 0)) return null;
  const t0 = Math.min(...fs.map((f) => f.t)), t1 = Math.max(...fs.map((f) => f.t));
  if (!(t1 > t0)) return null;
  const npv = (x) => fs.reduce((s, f) => s + f.a / (1 + x) ** ((f.t - t0) / 365), 0);
  let lo = -0.9999, hi = 1, flo = npv(lo), fhi = npv(hi);
  while (flo * fhi > 0 && hi < 1e4) (hi *= 10), (fhi = npv(hi));
  if (!(flo * fhi <= 0)) return null;
  for (let i = 0; i < 200 && hi - lo > 1e-12; i++) {
    const mid = (lo + hi) / 2, fm = npv(mid);
    if (flo * fm <= 0) (hi = mid), (fhi = fm);
    else (lo = mid), (flo = fm);
  }
  const invested = -fs.filter((f) => f.a < 0).reduce((s, f) => s + f.a, 0), received = fs.filter((f) => f.a > 0).reduce((s, f) => s + f.a, 0);
  const iso = (t) => new Date(t * 86400000).toISOString().slice(0, 10);
  return { ratePct: ((lo + hi) / 2) * 100, invested, received, gain: received - invested, multiple: received / invested, from: iso(t0), to: iso(t1), years: (t1 - t0) / 365.25 };
}

// A lump sum compounded once a year (or `perYear` times a year) at `annualPct`. inflationPct gives
// the value in today's money. { invested, value, gain, real, multiple, doubling, rows: [{ year,
// value, gain }] }: doubling is the years it takes to double at this rate (null when it doesn't grow).
export function compound({ amount, annualPct, years, perYear = 1, inflationPct = 0 }) {
  amount = num(amount), years = num(years), perYear = num(perYear);
  const r = num(annualPct) / 100, inf = inflationPct === "" || inflationPct == null ? 0 : num(inflationPct) / 100;
  if (!pos(amount) || !pos(years) || years > 100 || !pos(perYear) || !Number.isFinite(r) || r / perYear <= -1 || !(inf > -1)) return null;
  const at = (y) => amount * (1 + r / perYear) ** (perYear * y);
  const value = at(years), yearly = (1 + r / perYear) ** perYear;
  const rows = [];
  for (let y = 1; y < years; y++) rows.push({ year: y, value: at(y), gain: at(y) - amount });
  rows.push({ year: Math.ceil(years), value, gain: value - amount });
  return { invested: amount, value, gain: value - amount, real: value / (1 + inf) ** years, multiple: value / amount, doubling: yearly > 1 ? Math.log(2) / Math.log(yearly) : null, rows };
}

// What reaching `target` in `years` takes: the amount to put in now at `annualPct`, or the yearly
// return a given `amount` needs. { amount, ratePct } (either null without its inputs).
export function compoundGoal({ target, amount, annualPct, years, perYear = 1 }) {
  target = num(target), amount = num(amount), years = num(years), perYear = num(perYear);
  const r = num(annualPct) / 100;
  if (!pos(target) || !pos(years) || !pos(perYear)) return null;
  return {
    amount: Number.isFinite(r) && r / perYear > -1 ? target / (1 + r / perYear) ** (perYear * years) : null,
    ratePct: pos(amount) ? ((target / amount) ** (1 / (perYear * years)) - 1) * perYear * 100 : null,
  };
}

// The steady yearly growth that turns `start` into `end` over `years` (or from the date `from` to
// `to`, "YYYY-MM-DD"), in % (and the total change). income: cash paid out along the way (dividends),
// counted with the end value. { cagr, totalPct, multiple, years, doubling, rows: [{ year, value }] }
// with the value each whole year on that steady path.
export function cagr({ start, end, years, from, to, income = 0 }) {
  start = num(start), end = num(end);
  income = income === "" || income == null ? 0 : num(income);
  if (from && to) years = (Date.parse(to) - Date.parse(from)) / (365.25 * 86400e3);
  years = num(years);
  if (!pos(start) || !(end >= 0) || !pos(years) || !(income >= 0)) return null;
  const total = end + income, g = (total / start) ** (1 / years);
  const rows = [];
  for (let y = 1; y < years && y <= 100; y++) rows.push({ year: y, value: start * g ** y });
  return { cagr: (g - 1) * 100, totalPct: (total / start - 1) * 100, multiple: total / start, years, doubling: g > 1 ? Math.log(2) / Math.log(g) : null, rows };
}

// A return in your own currency on an investment priced in another: `localPct` the investment's
// return in its currency, `fxPct` how much that currency moved against yours. Or from prices: buy
// and sell in the investment's currency, and the rate (your currency per unit of it) at each.
// { totalPct, localPct, fxPct, crossPct }, with (1 + total) = (1 + local) × (1 + fx); with amount (in
// your currency) also value, gain and its parts fromPrice, fromRate and fromBoth; with years the
// yearly rates.
export function currencyReturn({ localPct, fxPct, buy, sell, rateBuy, rateSell, amount, years }) {
  let a = num(localPct) / 100, b = num(fxPct) / 100;
  if (buy != null && buy !== "") {
    buy = num(buy), sell = num(sell), rateBuy = num(rateBuy), rateSell = num(rateSell);
    if (!pos(buy) || !(sell >= 0) || !pos(rateBuy) || !pos(rateSell)) return null;
    a = sell / buy - 1;
    b = rateSell / rateBuy - 1;
  }
  if (!Number.isFinite(a) || !Number.isFinite(b) || a < -1 || b <= -1) return null;
  const out = { totalPct: ((1 + a) * (1 + b) - 1) * 100, localPct: a * 100, fxPct: b * 100, crossPct: a * b * 100 };
  // With the amount put in (your currency): what it is worth now and where the gain came from.
  const amt = num(amount);
  if (pos(amt)) Object.assign(out, { value: amt * (1 + a) * (1 + b), gain: amt * ((1 + a) * (1 + b) - 1), fromPrice: amt * a, fromRate: amt * b, fromBoth: amt * a * b });
  // Over `years`: the yearly rate of each.
  const y = num(years);
  if (pos(y)) Object.assign(out, { yearlyPct: ((1 + out.totalPct / 100) ** (1 / y) - 1) * 100, yearlyLocalPct: ((1 + a) ** (1 / y) - 1) * 100, yearlyFxPct: ((1 + b) ** (1 / y) - 1) * 100 });
  return out;
}

// ---------- trading charges ----------
// The taxes and exchange fees on one round trip (a buy and a sale), per market, as published and
// checked on CHARGES_CHECKED. They change: the page shows each rate it used and asks you to check
// your broker's contract note. Your broker's commission is yours to enter (per order and/or %).
// rate: a share of the side's value; perShare / perOrder: amounts; side: "buy", "sell" or "both";
// onCommission: a tax on the commission and on the lines marked taxed (India's GST, Japan's
// consumption tax); over: only when the side's value is above it; cap: most per side; off: a
// [from, to] date range when it isn't charged; roundUp: to a whole unit (Hong Kong's stamp duty).
export const CHARGES_CHECKED = "2026-12-23";
export const CHARGE_MARKETS = {
  "IN-delivery": { cur: "INR", lines: [
    { name: "Securities transaction tax", rate: 0.001, side: "both" },
    { name: "Exchange transaction charges", rate: 0.0000307, side: "both", taxed: true },
    { name: "SEBI fee", rate: 0.000001, side: "both", taxed: true },
    { name: "Stamp duty", rate: 0.00015, side: "buy" },
    { name: "GST", onCommission: 0.18 },
  ] },
  "IN-intraday": { cur: "INR", lines: [
    { name: "Securities transaction tax", rate: 0.00025, side: "sell" },
    { name: "Exchange transaction charges", rate: 0.0000307, side: "both", taxed: true },
    { name: "SEBI fee", rate: 0.000001, side: "both", taxed: true },
    { name: "Stamp duty", rate: 0.00003, side: "buy" },
    { name: "GST", onCommission: 0.18 },
  ] },
  US: { cur: "USD", lines: [
    { name: "SEC fee", rate: 0.0000206, side: "sell" },
    { name: "FINRA trading activity fee", perShare: 0.000195, side: "sell", cap: 9.79, off: ["2026-10-01", "2026-12-31"] },
  ] },
  GB: { cur: "GBP", lines: [
    { name: "Stamp duty (UK companies)", rate: 0.005, side: "buy" },
    { name: "PTM levy", perOrder: 1.5, side: "both", over: 10000 },
  ] },
  JP: { cur: "JPY", lines: [{ name: "Consumption tax", onCommission: 0.1 }] },
  DE: { cur: "EUR", lines: [] },
  HK: { cur: "HKD", lines: [
    { name: "Stamp duty", rate: 0.001, side: "both", roundUp: true },
    { name: "SFC levy", rate: 0.000027, side: "both" },
    { name: "AFRC levy", rate: 0.0000015, side: "both" },
    { name: "Trading fee", rate: 0.0000565, side: "both" },
    { name: "Settlement fee", rate: 0.000042, side: "both" },
  ] },
  CRYPTO: { cur: "", lines: [] },
};

// One round trip's charges: buy `qty` at `buy`, sell at `sell`, in `market` (a CHARGE_MARKETS key).
// commission: per order (charged on the buy and the sale); commissionPct: % of each side's value;
// commissionMax: the most commission per order (0.03% or 20, whichever is lower), 0 for none.
// { cur, lines: [{ name, rate?, amount, buy, sell }], total, buyTotal, sellTotal, turnover, gross,
// net, breakEven, pctOfTurnover } where breakEven is the sale price at which the trade covers its
// charges (charges held at this trade's size).
export function tradeCharges({ market, buy, sell, qty, commission = 0, commissionPct = 0, commissionMax = 0, date = new Date().toISOString().slice(0, 10) }) {
  const m = CHARGE_MARKETS[market];
  buy = num(buy), sell = num(sell), qty = num(qty);
  const perOrder = commission === "" || commission == null ? 0 : num(commission);
  const pctC = commissionPct === "" || commissionPct == null ? 0 : num(commissionPct) / 100;
  const cap = commissionMax === "" || commissionMax == null ? 0 : num(commissionMax);
  if (!m || !pos(buy) || !(sell >= 0) || !pos(qty) || !(perOrder >= 0) || !(pctC >= 0) || !(cap >= 0)) return null;
  const value = { buy: buy * qty, sell: sell * qty };
  const SIDES = ["buy", "sell"];
  const sides = (s) => (s === "both" ? SIDES : [s]);
  const lines = [];
  const taxedBase = { buy: 0, sell: 0 };
  const comm = {};
  for (const s of SIDES) {
    const c = value[s] > 0 ? perOrder + pctC * value[s] : 0;
    comm[s] = cap > 0 ? Math.min(c, cap) : c;
    taxedBase[s] += comm[s];
  }
  if (comm.buy + comm.sell) lines.push({ name: "Commission", amount: comm.buy + comm.sell, buy: comm.buy, sell: comm.sell });
  for (const l of m.lines) {
    if (l.onCommission != null || (l.off && date >= l.off[0] && date <= l.off[1])) continue;
    const per = { buy: 0, sell: 0 };
    for (const s of sides(l.side)) {
      if (l.over != null && !(value[s] > l.over)) continue;
      let a = l.rate != null ? l.rate * value[s] : l.perShare != null ? l.perShare * qty : l.perOrder;
      if (l.cap != null) a = Math.min(a, l.cap);
      if (l.roundUp) a = Math.ceil(a - 1e-9);
      per[s] = a;
      if (l.taxed) taxedBase[s] += a;
    }
    lines.push({ name: l.name, ...(l.rate != null ? { rate: l.rate * 100 } : {}), amount: per.buy + per.sell, buy: per.buy, sell: per.sell });
  }
  for (const l of m.lines)
    if (l.onCommission != null && taxedBase.buy + taxedBase.sell > 0)
      lines.push({ name: l.name, rate: l.onCommission * 100, amount: l.onCommission * (taxedBase.buy + taxedBase.sell), buy: l.onCommission * taxedBase.buy, sell: l.onCommission * taxedBase.sell });
  const total = lines.reduce((a, l) => a + l.amount, 0);
  const gross = value.sell - value.buy, turnover = value.buy + value.sell;
  return {
    cur: m.cur, lines, total, buyTotal: lines.reduce((a, l) => a + l.buy, 0), sellTotal: lines.reduce((a, l) => a + l.sell, 0),
    turnover, gross, net: gross - total, breakEven: buy + total / qty, pctOfTurnover: turnover ? (total / turnover) * 100 : 0,
  };
}
