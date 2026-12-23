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
// shares). { riskAmount, perUnit, qty, value, risked, exceeds }: risked is what the rounded-down
// quantity really risks; exceeds when the position is worth more than the account.
export function positionSize({ account, riskPct, riskAmount, entry, stop, decimals = 0 }) {
  account = num(account), entry = num(entry), stop = num(stop);
  const amount = riskAmount != null && riskAmount !== "" ? num(riskAmount) : (num(riskPct) / 100) * account;
  if (!pos(account) || !pos(entry) || !pos(stop) || !pos(amount) || amount > account) return null;
  const perUnit = Math.abs(entry - stop);
  if (!(perUnit > 0)) return null;
  const qty = floorTo(amount / perUnit, Math.max(0, Math.min(8, decimals | 0)));
  return { riskAmount: amount, perUnit, qty, value: qty * entry, risked: qty * perUnit, exceeds: qty * entry > account };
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

// Where an isolated-margin futures position is liquidated, roughly: the entry moved against it by the
// margin (1 / leverage) less the maintenance margin rate. Exchanges add fees and tiers, so this is an
// estimate. side "long" | "short". { price, movePct }: how far the price can move against it, in %.
export function liquidationPrice({ side, entry, leverage, maintenancePct = 0.5 }) {
  entry = num(entry), leverage = num(leverage);
  const mmr = num(maintenancePct) / 100;
  if (!pos(entry) || !(leverage >= 1) || !(mmr >= 0) || mmr >= 1 / leverage) return null;
  const move = 1 / leverage - mmr;
  const price = side === "short" ? entry * (1 + move) : entry * (1 - move);
  return { price, movePct: move * 100 };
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

// A monthly investment (SIP) growing at `annualPct` a year, paid at the start of each month, with
// the monthly amount raised by `stepUpPct` each year. Monthly rate = annual / 12, the usual
// convention. { invested, value, gain, rows: [{ year, invested, value }] }.
export function sip({ monthly, annualPct, years, stepUpPct = 0 }) {
  monthly = num(monthly), years = num(years);
  const r = num(annualPct) / 100 / 12, step = num(stepUpPct) / 100;
  if (!pos(monthly) || !pos(years) || years > 100 || !Number.isFinite(r) || r <= -1 || !(step >= 0)) return null;
  let value = 0, invested = 0, pay = monthly;
  const rows = [];
  const months = Math.round(years * 12);
  for (let m = 1; m <= months; m++) {
    value = (value + pay) * (1 + r);
    invested += pay;
    if (m % 12 === 0 || m === months) {
      rows.push({ year: Math.ceil(m / 12), invested, value });
      if (m % 12 === 0) pay *= 1 + step;
    }
  }
  return { invested, value, gain: value - invested, rows };
}

// A lump sum compounded once a year (or `perYear` times a year) at `annualPct`.
export function compound({ amount, annualPct, years, perYear = 1 }) {
  amount = num(amount), years = num(years), perYear = num(perYear);
  const r = num(annualPct) / 100;
  if (!pos(amount) || !pos(years) || years > 100 || !pos(perYear) || !Number.isFinite(r) || r / perYear <= -1) return null;
  const value = amount * (1 + r / perYear) ** (perYear * years);
  return { invested: amount, value, gain: value - amount };
}

// The steady yearly growth that turns `start` into `end` over `years`, in % (and the total change).
export function cagr({ start, end, years }) {
  start = num(start), end = num(end), years = num(years);
  if (!pos(start) || !(end >= 0) || !pos(years)) return null;
  return { cagr: ((end / start) ** (1 / years) - 1) * 100, totalPct: (end / start - 1) * 100 };
}

// A return in your own currency on an investment priced in another: `localPct` the investment's
// return in its currency, `fxPct` how much that currency moved against yours. Or from prices: buy
// and sell in the investment's currency, and the rate (your currency per unit of it) at each.
// { totalPct, localPct, fxPct }, with (1 + total) = (1 + local) × (1 + fx).
export function currencyReturn({ localPct, fxPct, buy, sell, rateBuy, rateSell }) {
  let a = num(localPct) / 100, b = num(fxPct) / 100;
  if (buy != null && buy !== "") {
    buy = num(buy), sell = num(sell), rateBuy = num(rateBuy), rateSell = num(rateSell);
    if (!pos(buy) || !(sell >= 0) || !pos(rateBuy) || !pos(rateSell)) return null;
    a = sell / buy - 1;
    b = rateSell / rateBuy - 1;
  }
  if (!Number.isFinite(a) || !Number.isFinite(b) || a < -1 || b <= -1) return null;
  return { totalPct: ((1 + a) * (1 + b) - 1) * 100, localPct: a * 100, fxPct: b * 100 };
}
