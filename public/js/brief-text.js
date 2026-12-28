// The words of the morning brief and the evening recap (lib/brief.js builds the numbers), sent to
// your phone by lib/phone.js. Pure: the server passes in a `loc` made from public/locales/<lang>.js.
//
// briefSections(b) lays the brief out once, as a title, a line under it and sections of rows
// (a name, then figures) or lines; briefMessage(b) draws that for each service: Telegram as HTML with
// the figures in aligned monospace columns, Discord as Markdown with code blocks, ntfy as plain text.
//
//   Morning brief · NSE
//   Tuesday 29 December · opens 09:15 IST
//
//   Overnight
//   S&P 500      7,420.23  -0.14%
//   Bitcoin     48,718.86  -2.96%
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
  const a = Math.abs(v), sign = v > 0.004 ? "+" : v < -0.004 ? "-" : "";
  return `${sign}${currencySign(cur)}${nf(cur === "INR" ? "en-IN" : lang, a >= 100 ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(a)}`;
};
export const level = (v, lang = "en") => nf(lang, { minimumFractionDigits: Math.abs(v) >= 1 ? 2 : 0, maximumFractionDigits: Math.abs(v) >= 1 ? 2 : 6 }).format(v);
const dayName = (date, lang) => {
  try {
    return new Intl.DateTimeFormat(lang, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
  } catch {
    return date;
  }
};
const timeIn = (iso, tz, lang) => {
  try {
    return new Intl.DateTimeFormat(lang, { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: tz }).format(new Date(iso));
  } catch {
    return "";
  }
};
const short = (s) => String(s || "").replace(/^[A-Z_]+:/, "").replace(/\.(NS|BO)$/, "");
const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

// The brief as sections. A row is [name, ...figures]; a line is plain text.
export function briefSections(b, loc = english, lang = "en") {
  const ex = EXCHANGES[b.exchange] || { name: b.exchange, tzLabel: "", tz: "UTC" };
  const at = (mins) => `${hhmm(mins)}${ex.tzLabel ? ` ${ex.tzLabel}` : ""}`;
  const morning = b.kind === "morning";
  const title = `${morning ? loc("Morning brief") : loc("Evening recap")} · ${ex.name}`;
  const day = dayName(b.date, lang);
  const sub = !b.trading
    ? (b.holiday ? loc("{day} · closed today ({holiday})", { day, holiday: b.holiday }) : loc("{day} · closed today", { day }))
    : b.mins < b.opens ? loc("{day} · opens {time}", { day, time: at(b.opens) })
    : b.mins >= b.closes ? loc("{day} · closed {time}", { day, time: at(b.closes) })
    : loc("{day} · open until {time}", { day, time: at(b.closes) });
  const sections = [];
  const world = (w) => [cut(w.name, 12), w.price == null ? "" : level(w.price, lang), pct(w.changePct, lang)];
  const home = b.world.find((w) => w.code === b.home);
  const rest = b.world.filter((w) => w !== home);
  // Morning: how the other markets and Bitcoin moved since yours closed. Evening: yours first.
  if (morning && rest.length) sections.push({ head: loc("Overnight"), rows: rest.map(world) });
  if (!morning && b.world.length) sections.push({ head: loc("Markets"), rows: [...(home ? [home] : []), ...rest].map(world) });
  if (b.holdings) {
    const rows = b.holdings.totals.map((t) => [t.currency || "", money(t.change, t.currency, lang), pct(t.changePct, lang)]);
    if (b.holdings.top.length) rows.push([""]); // a gap between the totals and the holdings
    for (const h of b.holdings.top) rows.push([cut(short(h.label), 12), money(h.change, h.currency, lang), pct(h.changePct, lang)]);
    sections.push({ head: morning ? loc("Your holdings, last session") : loc("Your holdings today"), rows });
  }
  if (b.movers.length) sections.push({ head: loc("Biggest moves on your lists"), rows: b.movers.map((m) => [cut(short(m.label), 12), level(m.price, lang), pct(m.changePct, lang)]) });
  const due = [
    ...b.events.map((e) => `${timeIn(e.date, ex.tz, lang)}  ${e.title}`),
    ...b.earnings.map((e) => loc(e.estimate ? "{symbol} reports earnings (date expected)" : "{symbol} reports earnings", { symbol: short(e.label) })),
  ];
  if (due.length) sections.push({ head: morning && b.trading ? loc("Due today") : loc("Next session · {day}", { day: dayName(b.target, lang) }), lines: due });
  if (b.near.length) sections.push({ head: loc("Alerts close to firing"), rows: b.near.map((n) => [cut(short(n.label), 12), `${level(n.price, lang)} → ${level(n.level, lang)}`, `${nf(lang, { maximumFractionDigits: 1 }).format(Math.abs(n.awayPct))}%`]) });
  if (!morning && b.fired.length) sections.push({ head: loc("Alerts fired today ({n})", { n: b.fired.length }), lines: b.fired.map((e) => `${timeIn(e.at, ex.tz, lang)}  ${String(e.text || "").replace(/^Alert: /, "")}`) });
  if (!morning) sections.push({ lines: [loc("Traded today? Add your trades to the Journal while you remember why you took them.")] });
  return { title, sub, sections };
}

// Rows as aligned columns for a monospace block: the name on the left, the figures on the right.
export function table(rows) {
  const n = Math.max(...rows.map((r) => r.length));
  const width = Array.from({ length: n }, (_, i) => Math.max(...rows.map((r) => [...(r[i] || "")].length)));
  const pad = (s, w, left) => (left ? s + " ".repeat(w - [...s].length) : " ".repeat(w - [...s].length) + s);
  return rows.map((r) => width.map((w, i) => pad(r[i] || "", w, i === 0)).join("  ").trimEnd()).join("\n");
}
const html = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// { title, body } for ntfy (and anything else), plus `telegram` (HTML) and `discord` (Markdown).
export function briefMessage(b, loc = english, lang = "en") {
  const { title, sub, sections } = briefSections(b, loc, lang);
  const plain = (s) => [s.head, ...(s.rows ? s.rows.map((r) => r.filter(Boolean).join("  ")).filter(Boolean) : s.lines)].filter(Boolean).join("\n");
  const tg = (s) => [s.head ? `<b>${html(s.head)}</b>` : "", s.rows ? `<pre>${html(table(s.rows))}</pre>` : s.lines.map(html).join("\n")].filter(Boolean).join("\n");
  const dc = (s) => [s.head ? `**${s.head}**` : "", s.rows ? `\`\`\`\n${table(s.rows)}\n\`\`\`` : s.lines.join("\n")].filter(Boolean).join("\n");
  return {
    title,
    body: [sub, ...sections.map(plain)].join("\n\n"),
    telegram: [`<b>${html(title)}</b>\n<i>${html(sub)}</i>`, ...sections.map(tg)].join("\n\n"),
    discord: [`**${title}**\n*${sub}*`, ...sections.map(dc)].join("\n\n"),
  };
}
