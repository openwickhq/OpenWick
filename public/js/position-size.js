// Position sizing for the long and short position tools (drawings.js): from an account size and the
// risk per trade, how many units to buy or sell so that a fill at the entry and an exit at the stop
// loses that risk, and what the stop and the target come to in money. Pure, so the maths is tested
// on its own (test/position-size.test.js); the drawing's toolbar (draw-toolbar.js) sets the values.
//
// A drawing with sizing holds { account, risk, riskUnit }: riskUnit "percent" means `risk` is a
// percentage of the account, "amount" a fixed sum. Amounts are in the chart's currency as shown.

export const RISK_UNITS = ["percent", "amount"];

// The sizing a drawing (or the remembered last values) holds, as { account, risk, riskUnit }, or
// null when sizing is off or the values can't be used (old drawings have none of these fields).
export function cleanSizing(s) {
  if (!s || typeof s !== "object") return null;
  const account = Number(s.account), risk = Number(s.risk);
  const riskUnit = s.riskUnit === "amount" ? "amount" : "percent";
  if (!Number.isFinite(account) || account <= 0 || !Number.isFinite(risk) || risk <= 0) return null;
  if (riskUnit === "percent" ? risk > 100 : risk > account) return null;
  return { account, risk, riskUnit };
}

// A number typed in the sizing box: "10000", "10,000", "10 000", "2.5" or "2,5". Returns null for an
// empty box and NaN for anything else that isn't a number.
export function parseAmount(text) {
  let v = String(text ?? "").trim().replace(/[\s_']/g, "");
  if (!v) return null;
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(v)) v = v.replace(/,/g, ""); // thousands separators
  else if (/^\d+,\d+$/.test(v)) v = v.replace(",", "."); // a decimal comma
  if (!/^\d*\.?\d+$|^\d+\.$/.test(v)) return NaN;
  return Number(v);
}

// What was typed in the sizing box, checked. Returns { sizing } to save, { off: true } when the
// account was cleared, or { error: "account" | "risk" } for the box that's wrong.
export function readSizing({ account, risk, riskUnit }) {
  const acc = parseAmount(account);
  if (acc == null) return { off: true };
  if (!(acc > 0) || !Number.isFinite(acc)) return { error: "account" };
  const r = parseAmount(risk);
  const unit = riskUnit === "amount" ? "amount" : "percent";
  if (r == null || !(r > 0) || !Number.isFinite(r) || (unit === "percent" ? r > 100 : r > acc)) return { error: "risk" };
  return { sizing: { account: acc, risk: r, riskUnit: unit } };
}

// How many decimals a quantity can have. Stocks, indices and anything else trade in whole units.
// Crypto and forex can be split: more decimals the higher the price, so the smallest step stays
// worth little (BTC at 90,000: 5 decimals; ETH at 3,000: 4; a coin under 1: whole coins). Forex
// stops at 2.
const CRYPTO = /^(BINANCE|COINBASE|KRAKEN|BYBIT|BLOFIN):/;
export function qtyDigits(symbol, price) {
  const s = String(symbol || "");
  const fx = /^FX:/.test(s) || /=X$/.test(s);
  if (!fx && !CRYPTO.test(s)) return 0;
  const p = Math.abs(Number(price));
  if (!Number.isFinite(p) || p <= 0) return 0;
  return Math.min(fx ? 2 : 8, Math.max(0, Math.ceil(Math.log10(p))));
}

// The money a chart's prices are in: London prices are in pence (GBX), so amounts are in pounds and
// one price unit is worth 0.01. `code` is "" when the chart isn't priced in a currency (most indices).
export const moneyOf = (currency) => (currency === "GBX" ? { code: "GBP", unit: 0.01 } : { code: currency || "", unit: 1 });

const floorTo = (x, digits) => {
  const f = 10 ** digits;
  return Math.floor(x * f + 1e-9) / f;
};

// The size of a position. entry, stop and target are prices; unit is the money one price unit is
// worth (moneyOf). Returns null when it can't be worked out (sizing off, bad numbers, or the stop at
// the entry). Otherwise:
//   riskAmount  what the trade may lose: account × risk % or the fixed amount
//   qty         riskAmount ÷ the loss per unit, rounded down to `digits` decimals
//   atStop      what qty loses at the stop (at most riskAmount, since qty is rounded down)
//   atTarget    what qty makes at the target (null without a target)
//   cost        what qty costs at the entry
//   exceeds     true when that cost is more than the account
export function positionSize({ entry, stop, target, account, risk, riskUnit = "percent", digits = 0, unit = 1 }) {
  const s = cleanSizing({ account, risk, riskUnit });
  if (!s || ![entry, stop, unit].every(Number.isFinite) || unit <= 0) return null;
  const perUnit = Math.abs(entry - stop) * unit;
  if (!(perUnit > 0)) return null;
  const riskAmount = s.riskUnit === "amount" ? s.risk : (s.account * s.risk) / 100;
  const raw = riskAmount / perUnit;
  if (!Number.isFinite(raw)) return null;
  const qty = floorTo(raw, Math.max(0, Math.min(8, Math.floor(digits) || 0)));
  const cost = qty * Math.abs(entry) * unit;
  return {
    riskAmount,
    qty,
    atStop: qty * perUnit,
    atTarget: Number.isFinite(target) ? qty * Math.abs(target - entry) * unit : null,
    cost,
    exceeds: cost > s.account,
  };
}

// A quantity as text: up to `digits` decimals, no trailing zeros.
export const fmtQty = (q, digits = 0, locale) =>
  Number.isFinite(q) ? q.toLocaleString(locale, { minimumFractionDigits: 0, maximumFractionDigits: Math.max(0, Math.min(8, digits)) }) : "—";

// An amount of money as text, with its currency code when there is one: whole numbers from 1,000,
// two decimals from 1, and three significant digits below (amounts in BTC or ETH can be small).
export function fmtMoney(v, code = "", locale) {
  if (!Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  const opts = a >= 1000 ? { maximumFractionDigits: 0 } : a >= 1 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : a > 0 ? { maximumSignificantDigits: 3 } : { maximumFractionDigits: 0 };
  const n = v.toLocaleString(locale, opts);
  return code ? `${n} ${code}` : n;
}

// The paper order ticket for a long or short plan (prices in the symbol's own currency), filled in for
// the user to check and send: the side; an order type that fills at the plan's entry (a limit when the
// price has to come back to it, a stop when it has to break through it, a market order when the price
// is already there, within 0.05%); the amount for the sized quantity (null without sizing, so the
// ticket keeps its own); and the stop and target as percentages from the entry, as the ticket takes
// them (it measures them from the fill). null when a price is missing.
export function paperTicket({ dir, entry, stop, target, current, qty }) {
  if (![entry, stop, target].every((v) => Number.isFinite(v) && v > 0)) return null;
  const long = dir > 0;
  let type = "market";
  if (Number.isFinite(current) && current > 0 && Math.abs(current - entry) / entry > 0.0005)
    type = long === entry < current ? "limit" : "stop";
  const pct = (v) => Math.round((Math.abs(v - entry) / entry) * 1e6) / 1e4;
  return {
    side: long ? "buy" : "sell",
    type,
    price: entry,
    sl: pct(stop),
    tp: pct(target),
    amount: Number.isFinite(qty) && qty > 0 ? qty * entry : null,
  };
}
