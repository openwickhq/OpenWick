// Net worth and goals, the pure part (no page, no network): the kinds of account, gold by weight,
// totals split by kind, the monthly snapshots and how a goal stands. The goal maths is calc.js's
// SIP (a monthly amount paid at the start of each month, growing at the yearly return ÷ 12); the
// return is whatever the person typed in, never a forecast. The server cleans what it stores with
// clean() (lib/networth.js); the page (js/networth-page.js) draws it.
import { sip, sipGoal } from "./calc.js";

// What an account can be. Loans and credit cards are money owed: their value is typed as the amount
// owed and counts against the total. "investments" is the live portfolio line (never typed in).
export const KINDS = ["cash", "bank", "fd", "property", "gold", "pension", "other", "loan", "card"];
export const DEBTS = new Set(["loan", "card"]);
export const PORTFOLIO_ID = "portfolio";
export const PORTFOLIO_KIND = "investments";
export const isDebt = (kind) => DEBTS.has(kind);

// Gold by weight: grams in each unit, and the share of gold in each carat (24 carat = pure).
export const GOLD_UNITS = { g: 1, oz: 31.1034768, kg: 1000, tola: 11.6638038 };
export const KARATS = [24, 22, 18, 14, 10];
const GRAMS_PER_TROY_OZ = 31.1034768;
// US dollars for a weight of gold, at `usdPerOz` (a troy ounce of pure gold, FX:XAUUSD). null when
// the weight or the price is missing.
export function goldUsd({ weight, unit = "g", karat = 24 }, usdPerOz) {
  const w = Number(weight), g = GOLD_UNITS[unit], k = Number(karat);
  if (!(w > 0) || !g || !(k > 0 && k <= 24) || !(usdPerOz > 0)) return null;
  return ((w * g) / GRAMS_PER_TROY_OZ) * (k / 24) * usdPerOz;
}

// An account's value counted in the total: what's owed is negative.
export const signedValue = (kind, value) => (Number.isFinite(value) ? (isDebt(kind) ? -Math.abs(value) : value) : null);

// lines: [{ kind, base }] with base the signed value in the home currency, or null while its price or
// exchange rate is missing. { total, assets, owed (a positive amount), byKind: { kind: sum }, missing }.
export function totals(lines) {
  const byKind = {};
  let assets = 0, owed = 0, missing = 0;
  for (const l of lines) {
    if (!Number.isFinite(l.base)) { missing++; continue; }
    byKind[l.kind] = (byKind[l.kind] || 0) + l.base;
    if (l.base < 0) owed -= l.base;
    else assets += l.base;
  }
  return { total: assets - owed, assets, owed, byKind, missing };
}

// The portfolio's value now in the home currency: holdings [{ symbol, qty, avg }], priceOf(symbol) →
// the last price or null, rateOf(symbol) → what one unit of that price is worth in the home
// currency (pence and exchange rate included) or null. A holding without a price counts at its cost,
// as on the Portfolio page. { value, priced, count } (value null when no rate is known at all).
export function holdingsValue(holdings, priceOf, rateOf) {
  let value = 0, priced = 0, known = 0;
  for (const h of holdings || []) {
    const k = rateOf(h.symbol), p = priceOf(h.symbol);
    if (!Number.isFinite(k)) continue;
    known++;
    if (Number.isFinite(p)) { value += p * h.qty * k; priced++; }
    else value += (h.avg || 0) * h.qty * k;
  }
  return { value: known ? value : null, priced, count: (holdings || []).length };
}

// ---------- dates ----------
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
// "YYYY-MM-DD" for a Date in this computer's time zone.
export const isoDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const monthOf = (day) => String(day).slice(0, 7);
// Whole months from one day to another ("2026-12-24" → "2027-06-24" is 6; to "2027-06-23" is 5).
export function monthsBetween(from, to) {
  if (!DAY.test(from) || !DAY.test(to)) return NaN;
  const [ay, am, ad] = from.split("-").map(Number), [by, bm, bd] = to.split("-").map(Number);
  return (by - ay) * 12 + (bm - am) - (bd < ad ? 1 : 0);
}

// ---------- snapshots ----------
// One snapshot a month: { month: "YYYY-MM", day, currency, total, byKind }. The first visit of a month
// saves one by itself; "Save snapshot now" replaces that month's.
export const snapshotDue = (snapshots, month) => !(snapshots || []).some((s) => s.month === month);
// Adds or replaces the month's snapshot (only replaces when `replace`), oldest first.
export function withSnapshot(snapshots, snap, replace = false) {
  const list = (snapshots || []).filter((s) => s.month !== snap.month);
  if (!replace && list.length !== (snapshots || []).length) return snapshots;
  return [...list, snap].sort((a, b) => (a.month < b.month ? -1 : 1));
}

// ---------- goals ----------
// The accounts a goal counts: all of them (the portfolio included), or the ids it lists.
export const counts = (goal, id) => goal.counts === "all" || (Array.isArray(goal.counts) && goal.counts.includes(id));

// How a goal stands on `today`: current is what the counted accounts hold now (home currency), with
// `monthly` added each month and everything growing at `ratePct` a year. Money owed in the counted
// accounts is taken off as it is, not grown. Returns { status, months, projected, needed, progress }:
//   reached   the accounts already hold the target
//   passed    the target date is less than a month away or gone, and it isn't reached
//   on-track  monthly at ratePct reaches the target by the date (projected ≥ target)
//   behind    it doesn't; needed is the monthly amount that would
export function goalStatus({ target, current, monthly = 0, ratePct = 0, date, today = isoDay() }) {
  target = Number(target), current = Number(current) || 0, monthly = Number(monthly) || 0, ratePct = Number(ratePct) || 0;
  if (!(target > 0)) return null;
  const progress = Math.max(0, Math.min(1, current / target));
  const months = monthsBetween(today, date);
  if (current >= target) return { status: "reached", months, projected: current, needed: 0, progress };
  if (!(months >= 1)) return { status: "passed", months, projected: current, needed: null, progress };
  const years = months / 12, start = Math.max(current, 0), owed = Math.min(current, 0);
  const grown = monthly > 0 || start > 0 ? sip({ monthly: Math.max(monthly, 0), initial: start, annualPct: ratePct, years }) : null;
  const projected = (grown ? grown.value : 0) + owed;
  const g = sipGoal({ target: target - owed, annualPct: ratePct, years, initial: start });
  const needed = g ? g.monthly : null;
  // A cent's rounding mustn't turn an exact plan into "behind".
  const onTrack = projected >= target * (1 - 1e-9);
  return { status: onTrack ? "on-track" : "behind", months, projected, needed, progress };
}

// ---------- cleaning what is stored ----------
const str = (v, n) => (v == null ? "" : String(v).slice(0, n));
const num = (v) => {
  const x = typeof v === "string" ? Number(v.replace(/[,\s]/g, "")) : Number(v);
  return v === "" || v == null || !Number.isFinite(x) ? null : x;
};
const id = (v) => str(v, 40).replace(/[^\w-]/g, "") || Math.random().toString(36).slice(2, 12);
const cur = (v) => (/^[A-Z]{3}$/.test(String(v || "").toUpperCase()) ? String(v).toUpperCase() : "USD");
const day = (v) => (DAY.test(String(v || "")) ? String(v) : null);

export function cleanAccount(a, today = isoDay()) {
  const kind = KINDS.includes(a.kind) ? a.kind : "other";
  const out = { id: id(a.id), name: str(a.name, 120).trim() || "Account", kind, currency: cur(a.currency), value: num(a.value), updated: day(a.updated) || today };
  if (out.value != null) out.value = Math.abs(out.value) > 1e15 ? Math.sign(out.value) * 1e15 : out.value;
  if (isDebt(kind) && out.value != null) out.value = Math.abs(out.value);
  if (kind === "gold" && a.by === "weight") {
    out.by = "weight";
    out.weight = Math.max(0, num(a.weight) || 0);
    out.unit = GOLD_UNITS[a.unit] ? a.unit : "g";
    out.karat = KARATS.includes(Number(a.karat)) ? Number(a.karat) : 24;
    out.value = null;
    out.currency = "USD";
  }
  return out;
}

export function cleanGoal(g) {
  const rate = num(g.ratePct);
  return {
    id: id(g.id),
    name: str(g.name, 120).trim() || "Goal",
    target: Math.max(0, num(g.target) || 0),
    currency: cur(g.currency),
    date: day(g.date) || isoDay(new Date(Date.now() + 365 * 864e5)),
    counts: Array.isArray(g.counts) ? [...new Set(g.counts.map((x) => str(x, 40)).filter(Boolean))].slice(0, 500) : "all",
    monthly: Math.max(0, num(g.monthly) || 0),
    ratePct: rate == null ? 0 : Math.max(-50, Math.min(50, rate)),
  };
}

export function cleanSnapshot(s, today = isoDay()) {
  const d = day(s.day) || today;
  const month = MONTH.test(String(s.month || "")) ? String(s.month) : monthOf(d);
  const byKind = {};
  for (const [k, v] of Object.entries(s.byKind || {}).slice(0, 20)) if ((KINDS.includes(k) || k === PORTFOLIO_KIND) && Number.isFinite(Number(v))) byKind[k] = Number(v);
  return { month, day: d, currency: cur(s.currency), total: num(s.total) ?? 0, byKind };
}

// The whole file: { accounts, goals, snapshots }.
export function clean(doc, today = isoDay()) {
  const accounts = (Array.isArray(doc?.accounts) ? doc.accounts : []).slice(0, 500).map((a) => cleanAccount(a || {}, today));
  const goals = (Array.isArray(doc?.goals) ? doc.goals : []).slice(0, 100).map((g) => cleanGoal(g || {}));
  let snapshots = [];
  for (const s of (Array.isArray(doc?.snapshots) ? doc.snapshots : []).slice(-600)) snapshots = withSnapshot(snapshots, cleanSnapshot(s || {}, today), true);
  return { accounts, goals, snapshots };
}
