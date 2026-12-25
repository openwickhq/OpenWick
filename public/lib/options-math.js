// Option math shared by the server (lib/options.js) and the Options view: Black-Scholes prices and
// Greeks, implied volatility from a price, and what a chain adds up to (open interest, put/call
// ratio, max pain, the move the market prices in).
//
// Conventions: T in years, rates and volatility as decimals (0.25 = 25%). For an option on a future
// (Deribit's crypto options) pass the future's price as S with r = q = 0, which is Black-76.
// theta is per calendar day and vega per one point of volatility (0.01).

const SQRT2PI = Math.sqrt(2 * Math.PI);
export const normPdf = (x) => Math.exp(-0.5 * x * x) / SQRT2PI;
// Cumulative normal (Zelen and Severo 26.2.17; error under 7.5e-8).
export function normCdf(x) {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const p = t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  const c = 1 - normPdf(x) * p;
  return x >= 0 ? c : 1 - c;
}

const ok = (...v) => v.every((x) => Number.isFinite(x));

export function bsPrice(type, S, K, T, sigma, r = 0, q = 0) {
  if (!ok(S, K, T, sigma) || S <= 0 || K <= 0) return NaN;
  const call = type === "call";
  if (T <= 0 || sigma <= 0) return Math.max(0, call ? S - K : K - S);
  const v = sigma * Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r - q + 0.5 * sigma * sigma) * T) / v;
  const d2 = d1 - v;
  const dq = Math.exp(-q * T), dr = Math.exp(-r * T);
  return call ? S * dq * normCdf(d1) - K * dr * normCdf(d2) : K * dr * normCdf(-d2) - S * dq * normCdf(-d1);
}

export function greeks(type, S, K, T, sigma, r = 0, q = 0) {
  if (!ok(S, K, T, sigma) || S <= 0 || K <= 0 || T <= 0 || sigma <= 0) return null;
  const call = type === "call";
  const sq = Math.sqrt(T), v = sigma * sq;
  const d1 = (Math.log(S / K) + (r - q + 0.5 * sigma * sigma) * T) / v;
  const d2 = d1 - v;
  const dq = Math.exp(-q * T), dr = Math.exp(-r * T);
  const pdf = normPdf(d1);
  const delta = call ? dq * normCdf(d1) : dq * (normCdf(d1) - 1);
  const gamma = (dq * pdf) / (S * v);
  const vega = (S * dq * pdf * sq) / 100;
  const decay = -(S * dq * pdf * sigma) / (2 * sq);
  const theta = (call ? decay - r * K * dr * normCdf(d2) + q * S * dq * normCdf(d1) : decay + r * K * dr * normCdf(-d2) - q * S * dq * normCdf(-d1)) / 365;
  return { delta, gamma, theta, vega };
}

// The volatility at which Black-Scholes gives `price`, or null when no volatility does (a price
// under the option's intrinsic value, or above what it could ever be worth).
export function impliedVol(price, type, S, K, T, r = 0, q = 0) {
  if (!ok(price, S, K, T) || price <= 0 || S <= 0 || K <= 0 || T <= 0) return null;
  const lo0 = bsPrice(type, S, K, T, 1e-4, r, q), hi0 = bsPrice(type, S, K, T, 5, r, q);
  if (price < lo0 - 1e-9 || price > hi0) return null;
  let lo = 1e-4, hi = 5;
  for (let i = 0; i < 100 && hi - lo > 1e-6; i++) {
    const mid = (lo + hi) / 2;
    if (bsPrice(type, S, K, T, mid, r, q) > price) hi = mid;
    else lo = mid;
  }
  const iv = (lo + hi) / 2;
  return iv <= 1.5e-4 || iv >= 4.99 ? null : iv;
}

// The strike at which option holders, all together, would get the least at expiry: for each strike
// in the chain, what the open calls and puts would pay if the price ended there.
export function maxPain(rows) {
  const r = rows.filter((x) => Number.isFinite(x.strike));
  if (!r.length) return null;
  let best = null;
  for (const { strike: at } of r) {
    let pay = 0;
    for (const x of r) pay += (x.call?.oi || 0) * Math.max(0, at - x.strike) + (x.put?.oi || 0) * Math.max(0, x.strike - at);
    if (!best || pay < best.pay) best = { strike: at, pay };
  }
  return best.pay > 0 || r.some((x) => x.call?.oi || x.put?.oi) ? best.strike : null;
}

// One expiry's chain in a few numbers. rows: [{ strike, call: { oi, volume, iv }, put: {...} }].
export function chainSummary(rows, S, T) {
  const sum = (side, k) => rows.reduce((a, x) => a + (Number.isFinite(x[side]?.[k]) ? x[side][k] : 0), 0);
  const callOi = sum("call", "oi"), putOi = sum("put", "oi"), callVol = sum("call", "volume"), putVol = sum("put", "volume");
  const atm = rows.length && Number.isFinite(S) ? rows.reduce((a, x) => (Math.abs(x.strike - S) < Math.abs(a.strike - S) ? x : a)) : null;
  const ivs = atm ? [atm.call?.iv, atm.put?.iv].filter((v) => Number.isFinite(v) && v > 0) : [];
  const atmIv = ivs.length ? ivs.reduce((a, b) => a + b, 0) / ivs.length : null;
  return {
    callOi,
    putOi,
    callVol,
    putVol,
    pcrOi: callOi > 0 ? putOi / callOi : null,
    pcrVol: callVol > 0 ? putVol / callVol : null,
    atmStrike: atm?.strike ?? null,
    atmIv,
    // One standard deviation either way by expiry, as the at-the-money volatility prices it.
    expectedMove: atmIv != null && T > 0 && S > 0 ? S * atmIv * Math.sqrt(T) : null,
    maxPain: maxPain(rows),
  };
}
