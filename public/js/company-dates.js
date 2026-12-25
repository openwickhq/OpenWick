// What a company's coming dates (lib/company-dates.js, /api/company-dates) mean on a given day. Dates are
// YYYY-MM-DD strings, as Yahoo gives them for where the company is; "today" is the reader's own date.

export const todayYmd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400e3);

// The next earnings report, or null when there's none still to come. Yahoo keeps the last date for a
// while after a report, before it knows the next one: a date that has passed counts as unknown.
export function nextEarnings(d, today = todayYmd()) {
  const e = d?.status === "ok" ? d.earnings : null;
  if (!e?.from || (e.to || e.from) < today) return null;
  return { ...e, days: Math.max(0, daysBetween(today, e.from)) };
}

// The ex-dividend date Yahoo knows (the next one, or else the last one), or null.
export function exDividend(d, today = todayYmd()) {
  const x = d?.status === "ok" ? d.exDividend : null;
  if (!x) return null;
  return { date: x, upcoming: x >= today, days: daysBetween(today, x) };
}

// The reports due within `days` days (today included) among { [symbol]: answer }, soonest first:
// [{ symbol, from, to, estimate, eps, days }]. For the home page's "Earnings this week".
export function reportsWithin(bySymbol, days = 7, today = todayYmd()) {
  const out = [];
  for (const [symbol, d] of Object.entries(bySymbol || {})) {
    const n = nextEarnings(d, today);
    if (n && n.days < days) out.push({ symbol, ...n });
  }
  return out.sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.symbol < b.symbol ? -1 : 1));
}

// The coming earnings reports and ex-dividend dates within `days` days among { [symbol]: answer },
// soonest first (a report before an ex-dividend date on the same day):
// [{ symbol, kind: "earnings" | "exdiv", date, days, estimate?, eps? }]. For the portfolio page.
export function comingUp(bySymbol, days = 90, today = todayYmd()) {
  const out = [];
  for (const [symbol, d] of Object.entries(bySymbol || {})) {
    const n = nextEarnings(d, today);
    if (n && n.days < days) out.push({ symbol, kind: "earnings", date: n.from, days: n.days, estimate: n.estimate, eps: n.eps });
    const x = exDividend(d, today);
    if (x?.upcoming && x.days < days) out.push({ symbol, kind: "exdiv", date: x.date, days: x.days });
  }
  const rank = { earnings: 0, exdiv: 1 };
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : rank[a.kind] - rank[b.kind] || (a.symbol < b.symbol ? -1 : 1)));
}
