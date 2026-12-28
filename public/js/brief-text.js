// The words of the morning brief and the evening recap (lib/brief.js builds the numbers). Pure, so
// the Today page shows the same sentences the phone gets: the server passes in a `loc` made from
// public/locales/<lang>.js, the page its own.
//
//   briefLines(b) -> ["NSE opens at 09:15 IST.", "Elsewhere: S&P 500 -0.16%, Bitcoin -2.94%.", …]
//   briefMessage(b) -> { title: "Morning brief · NSE", body: "…one line each…" }
import { EXCHANGES, hhmm, currencySign } from "../lib/markets.js";

const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s);
const english = (s, vars) => fill(s, vars);

const nf = (lang, opts) => {
  try {
    return new Intl.NumberFormat(lang, opts);
  } catch {
    return new Intl.NumberFormat("en", opts);
  }
};
export const pct = (v, lang = "en") => `${nf(lang, { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" }).format(v)}%`;
export const money = (v, cur, lang = "en") => {
  const a = Math.abs(v), sign = v > 0.004 ? "+" : v < -0.004 ? "−" : "";
  return `${sign}${currencySign(cur)}${nf(cur === "INR" ? "en-IN" : lang, { maximumFractionDigits: a >= 100 ? 0 : 2 }).format(a)}`;
};
export const level = (v, lang = "en") => nf(lang, { maximumFractionDigits: Math.abs(v) >= 1000 ? 2 : Math.abs(v) >= 1 ? 4 : 8 }).format(v);
const dayName = (date, lang) => {
  try {
    return new Intl.DateTimeFormat(lang, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
  } catch {
    return date;
  }
};
// "A, B and 3 more": the first few names of a longer list.
const few = (names, n, loc) => (names.length > n ? `${names.slice(0, n).join(", ")} ${loc("and {n} more", { n: names.length - n })}` : names.join(", "));
const short = (s) => String(s || "").replace(/^[A-Z_]+:/, "").replace(/\.(NS|BO)$/, "");

export function briefLines(b, loc = english, lang = "en") {
  const ex = EXCHANGES[b.exchange] || { name: b.exchange, tzLabel: "" };
  const at = (mins) => `${hhmm(mins)}${ex.tzLabel ? ` ${ex.tzLabel}` : ""}`;
  const morning = b.kind === "morning";
  const out = [];
  if (!b.trading) {
    out.push(b.holiday ? loc("{exchange} is closed today ({holiday}).", { exchange: ex.name, holiday: b.holiday }) : loc("{exchange} is closed today.", { exchange: ex.name }));
    if (b.next) out.push(loc("Next session: {day}.", { day: dayName(b.next, lang) }));
  } else if (b.mins < b.opens) out.push(loc("{exchange} opens at {time}.", { exchange: ex.name, time: at(b.opens) }));
  else if (b.mins >= b.closes) out.push(loc("{exchange} closed at {time}.", { exchange: ex.name, time: at(b.closes) }));
  else out.push(morning ? loc("{exchange} opened at {time}.", { exchange: ex.name, time: at(b.opens) }) : loc("{exchange} is open until {time}.", { exchange: ex.name, time: at(b.closes) }));

  const home = b.world.find((w) => w.code === b.home);
  const rest = b.world.filter((w) => w !== home).map((w) => `${w.name} ${pct(w.changePct, lang)}`);
  if (home && !morning) out.push(loc("{index} today: {change}.", { index: home.name, change: pct(home.changePct, lang) }));
  if (rest.length) out.push(loc(morning ? "Last moves elsewhere: {list}." : "Elsewhere: {list}.", { list: rest.join(", ") }));
  if (b.holdings) out.push(loc(morning ? "Your holdings, last session: {list}." : "Your holdings today: {list}.", { list: b.holdings.totals.map((t) => `${money(t.change, t.currency, lang)} (${pct(t.changePct, lang)})`).join(", ") }));
  if (b.movers.length) out.push(loc("Biggest moves on your lists: {list}.", { list: b.movers.slice(0, 4).map((m) => `${short(m.label)} ${pct(m.changePct, lang)}`).join(", ") }));
  const due = morning && b.trading ? "today" : "next";
  if (b.earnings.length) out.push(loc(due === "today" ? "Reporting today: {list}." : "Reporting next session: {list}.", { list: few(b.earnings.map((e) => short(e.label)), 5, loc) }));
  if (b.events.length) out.push(loc(due === "today" ? "On the calendar today: {list}." : "On the calendar next session: {list}.", { list: few(b.events.map((e) => e.title), 3, loc) }));
  if (b.near.length) {
    const list = b.near.slice(0, 3).map((n) => loc("{symbol} at {level}, {away} away", { symbol: short(n.label), level: level(n.level, lang), away: `${nf(lang, { maximumFractionDigits: 1 }).format(Math.abs(n.awayPct))}%` })).join("; ");
    out.push(loc(b.near.length === 1 ? "1 alert is close to firing: {list}." : "{n} alerts are close to firing: {list}.", { n: b.near.length, list }));
  }
  if (!morning && b.fired.length) out.push(loc(b.fired.length === 1 ? "1 alert fired today." : "{n} alerts fired today.", { n: b.fired.length }));
  return out;
}

export function briefMessage(b, loc = english, lang = "en") {
  const ex = EXCHANGES[b.exchange]?.name || b.exchange;
  return { title: `${b.kind === "morning" ? loc("Morning brief") : loc("Evening recap")} · ${ex}`, body: briefLines(b, loc, lang).join("\n") };
}
