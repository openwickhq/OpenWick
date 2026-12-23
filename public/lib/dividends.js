// Dividend income worked out from past payments (the portfolio page's Dividends section). Pure maths:
// no fetching and no page. A holding's payments of the last 12 months times today's quantity, its
// yield on cost and current yield, and the 12 months ahead if each of those payments came again in
// the same month. It is an estimate from what was paid, not a forecast of what will be.
//
// Amounts per share are in the unit of the share's price (pence for London, like its price), dated by
// their ex-dividend day (unix seconds at the start of that day where the stock trades).

export const DAY = 86400;
export const YEAR = 365 * DAY;

// The currency a price unit belongs to, and what one unit is worth in it: London's pence (GBp, GBX)
// are 0.01 pounds; Johannesburg's cents and Tel Aviv's agorot likewise.
export function currencyUnit(cur) {
  const c = String(cur || "").trim();
  if (["GBp", "GBX", "GBx"].includes(c)) return { cur: "GBP", k: 0.01 };
  if (c === "ZAc" || c === "ZAC") return { cur: "ZAR", k: 0.01 };
  if (c === "ILA") return { cur: "ILS", k: 0.01 };
  return { cur: c ? c.toUpperCase() : null, k: 1 };
}

// Shares after a split for each share before it: "10:1" is 10, a 9-into-8 consolidation "8:9" is 0.89.
export function splitFactor(ratio) {
  const m = /^\s*([\d.]+)\s*[:/]\s*([\d.]+)\s*$/.exec(String(ratio ?? ""));
  if (!m) return null;
  const a = Number(m[1]), b = Number(m[2]);
  return a > 0 && b > 0 ? a / b : null;
}

const sum = (xs) => xs.reduce((a, x) => a + x, 0);

// Every payment per share as it stands today, so it can be multiplied by today's quantity. Yahoo already
// states older payments per today's share (after a 10-for-1 split a 0.04 payment reads 0.004), so this
// changes nothing there. If a source gives the amount as paid instead, the payment just before a big
// split sits near the split's multiple of the one just after it: then the earlier ones are divided by it.
// Small consolidations (under 1.5 either way) can't be told apart from an ordinary change and are left.
export function perTodayShare(dividends = [], splits = []) {
  const divs = dividends
    .filter((d) => Number.isFinite(d?.time) && d.amount > 0)
    .map((d) => ({ time: d.time, amount: d.amount }))
    .sort((a, b) => a.time - b.time);
  const sp = splits
    .map((s) => ({ time: s.time, f: splitFactor(s.ratio) }))
    .filter((s) => Number.isFinite(s.time) && s.f && Math.abs(Math.log(s.f)) >= Math.log(1.5))
    .sort((a, b) => b.time - a.time); // latest first, so earlier payments take every later split
  for (const s of sp) {
    const before = divs.filter((d) => d.time < s.time);
    const after = divs.find((d) => d.time >= s.time);
    if (!before.length || !after) continue;
    const r = Math.log(before.at(-1).amount / after.amount);
    if (Math.abs(r - Math.log(s.f)) < Math.abs(r))
      for (const d of before) {
        d.amount /= s.f;
        d.adjusted = true;
      }
  }
  return divs;
}

// London prices are in pence and so are their dividends, but a source now and then gives a pence-priced
// share's dividends in pounds (or the other way round). A year's payments of under 0.05% of the price
// that would be an ordinary yield times 100 are pounds; over 50% that would be ordinary divided by 100
// are the reverse. Returns what to multiply the amounts by (1 when they look right).
export function unitFix(perShareYear, price, k) {
  if (k !== 0.01 || !(price > 0) || !(perShareYear > 0)) return 1;
  const y = perShareYear / price;
  if (y < 0.0005 && y * 100 <= 0.25) return 100;
  if (y > 0.5 && y / 100 >= 0.0005) return 0.01;
  return 1;
}

// The months (0 = January) of the ex-dates in the 12 months to `now`, and whether each of them also had
// an ex-date in the same or a neighbouring month the year before ("usually in March"), or only last year.
export function exMonths(divs, now) {
  const month = (t) => new Date(t * 1000).getUTCMonth();
  const last = divs.filter((d) => d.time > now - YEAR && d.time <= now);
  const before = divs.filter((d) => d.time > now - 2 * YEAR && d.time <= now - YEAR).map((d) => month(d.time));
  const months = [...new Set(last.map((d) => month(d.time)))].sort((a, b) => a - b);
  const near = (m) => before.some((b) => Math.min((b - m + 12) % 12, (m - b + 12) % 12) <= 1);
  return { months, usual: months.length > 0 && months.every(near) };
}

// One holding. `h`: { qty, avg, price } with the average and today's price in the price's unit (pence
// for London); `d`: the server's answer for its symbol: { status: "ok", currency, price, dividends,
// splits }, { status: "none", reason } for coins, indices and others that pay nothing, or
// { status: "error" }. Returns status "pays", "none" (a share with no payment in the last 12 months),
// "nothing" (pays no dividends at all), "unknown" (couldn't be loaded) or "loading".
export function holdingDividends(h, d, now = Date.now() / 1000) {
  if (!d) return { status: "loading" };
  if (d.status === "none") return { status: "nothing", reason: d.reason || null };
  if (d.status !== "ok") return { status: "unknown" };
  const { cur, k } = currencyUnit(d.currency);
  const price = h.price > 0 ? h.price : d.price > 0 ? d.price : null;
  const qty = Number(h.qty) || 0;
  let divs = perTodayShare(d.dividends, d.splits);
  const inYear = (x) => x.time > now - YEAR && x.time <= now;
  const fix = unitFix(sum(divs.filter(inYear).map((x) => x.amount)), price, k);
  if (fix !== 1) divs = divs.map((x) => ({ ...x, amount: x.amount * fix }));
  const last = divs.filter(inYear);
  const base = { cur, k, unitsFixed: fix !== 1, lastPaid: divs.at(-1)?.time ?? null };
  if (!last.length) return { status: "none", ...base };
  const perShare = sum(last.map((x) => x.amount));
  return {
    status: "pays",
    ...base,
    payments: last.map((x) => ({ time: x.time, perShare: x.amount, amount: x.amount * qty * k, month: new Date(x.time * 1000).getUTCMonth() })),
    perShare,
    income: perShare * qty * k,
    yieldOnCost: h.avg > 0 ? (perShare / h.avg) * 100 : null,
    currentYield: price ? (perShare / price) * 100 : null,
    splitAdjusted: last.some((x) => x.adjusted),
    ...exMonths(divs, now),
  };
}

// The 12 months after the current one (`month`, 0 = January), each with what the holdings would bring
// in it if every payment of the last 12 months came again in the month of its ex-date, in the home
// currency. `items`: [{ symbol, div }] with `div` from holdingDividends; `fx`: currency -> its value
// in the home currency. Returns [{ month, total, parts: [{ symbol, amount }] }]; payments whose
// rate hasn't loaded are left out and counted in `missing`.
export function monthlyEstimate(items, fx, month = new Date().getUTCMonth()) {
  const out = Array.from({ length: 12 }, (_, i) => ({ month: (month + 1 + i) % 12, total: 0, parts: [] }));
  let missing = 0;
  for (const { symbol, div } of items) {
    if (div?.status !== "pays") continue;
    const rate = fx[div.cur];
    for (const p of div.payments) {
      if (!Number.isFinite(rate)) { missing++; continue; }
      const slot = out[(p.month - month - 1 + 24) % 12];
      const v = p.amount * rate;
      slot.total += v;
      const part = slot.parts.find((x) => x.symbol === symbol);
      if (part) part.amount += v;
      else slot.parts.push({ symbol, amount: v });
    }
  }
  for (const s of out) s.parts.sort((a, b) => b.amount - a.amount);
  return Object.assign(out, { missing });
}

// The whole portfolio: a year's income in the home currency and per currency paid, with the yield on
// what was paid for the holdings and on what they are worth now. `items`: [{ div, cost, value }] with
// cost and value in the home currency (value null while the price loads). Holdings that couldn't be
// loaded are left out of both sides of the yields; ones that pay nothing count, at zero.
export function dividendTotals(items, fx) {
  let income = 0, cost = 0, value = 0, missingFx = 0;
  const byCur = {};
  const count = { pays: 0, none: 0, nothing: 0, unknown: 0, loading: 0 };
  for (const { div, cost: c, value: v } of items) {
    const st = div?.status || "loading";
    count[st] = (count[st] || 0) + 1;
    if (st === "unknown" || st === "loading") continue;
    if (st === "pays") {
      byCur[div.cur] = (byCur[div.cur] || 0) + div.income;
      const rate = fx[div.cur];
      if (!Number.isFinite(rate)) { missingFx++; continue; }
      income += div.income * rate;
    }
    cost += c || 0;
    value += v ?? c ?? 0;
  }
  return {
    income,
    byCur,
    count,
    missingFx,
    yieldOnCost: cost > 0 ? (income / cost) * 100 : null,
    currentYield: value > 0 ? (income / value) * 100 : null,
  };
}
