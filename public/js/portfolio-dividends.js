// The portfolio page's Dividends section: what each holding paid in the last 12 months with today's
// quantity, its yield on cost and current yield, the 12 months ahead if each payment came again in the
// same month, and the year's total in the home currency and per currency. The maths is in
// ../lib/dividends.js; the past payments come from /api/dividends (Yahoo, kept for a day).
import { api, esc } from "./api.js";
import { $ } from "./site.js";
import { loc, lang } from "./i18n.js";
import { currencySign } from "../lib/markets.js";
import { holdingDividends, monthlyEstimate, dividendTotals } from "../lib/dividends.js";

const monthName = (m, style = "short") => new Date(Date.UTC(2026, m, 15)).toLocaleString(lang, { month: style, timeZone: "UTC" });
const pct = (v) => (v == null || !Number.isFinite(v) ? "—" : `${v.toFixed(2)}%`);
const dec = (cur) => (["JPY", "KRW"].includes(cur) ? 0 : 2);
const day = (t) => new Date(t * 1000).toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

// `box`: the section's element; `base`: the home currency; `money(v, cur, d)`: the page's money format;
// `yahoo(symbol)`: the page's symbol as the app's own; `ensureFx(currencies)`: loads exchange rates the
// page doesn't have yet and resolves when it has.
export function createDividends({ box, base, money, yahoo, ensureFx }) {
  let data = {}; // app symbol -> /api/dividends answer
  let asked = ""; // the symbols last asked for
  let last = null; // the last rows and rates, to draw again when an answer arrives

  async function fetchFor(syms) {
    const key = syms.join(",");
    if (key === asked) return;
    asked = key;
    try {
      const got = await api.get(`/api/dividends?symbols=${encodeURIComponent(key)}`);
      if (asked !== key) return;
      data = got || {};
    } catch {
      if (asked !== key) return;
      data = Object.fromEntries(syms.map((s) => [s, { status: "error" }]));
    }
    // Dividends can be in a currency the holdings' prices aren't (rare): fetch its rate first.
    const curs = Object.values(data).filter((d) => d?.status === "ok" && d.currency).map((d) => (["GBp", "GBX"].includes(d.currency) ? "GBP" : d.currency.toUpperCase()));
    await ensureFx([...new Set(curs)]).catch(() => {});
    if (last) draw(...last);
  }

  // `rows`: the page's holdings rows ({ symbol, qty, avg, ltp, cost, value, label, name }) with cost
  // and value in the home currency; `fx`: currency -> its value in the home currency.
  function update(rows, fx) {
    last = [rows, fx];
    const syms = [...new Set(rows.map((r) => yahoo(r.symbol)))].sort();
    if (syms.length) fetchFor(syms);
    draw(rows, fx);
  }

  function draw(rows, fx) {
    if (!rows.length) return (box.hidden = true);
    box.hidden = false;
    const now = Date.now() / 1000;
    const items = rows.map((r) => ({ r, symbol: r.symbol, cost: r.cost, value: r.value, div: holdingDividends({ qty: r.qty, avg: r.avg, price: r.ltp }, data[yahoo(r.symbol)], now) }));
    const loading = items.every((x) => x.div.status === "loading");
    const tot = dividendTotals(items, fx);
    const months = monthlyEstimate(items, fx, new Date().getMonth());
    const curLine = Object.entries(tot.byCur).sort((a, b) => (b[1] * (fx[b[0]] ?? 0)) - (a[1] * (fx[a[0]] ?? 0)));
    const card = (l, v, sub = "") => `<div class="panel pf-card"><div class="lbl">${l}</div><div class="val">${v}</div><div class="sub">${sub}</div></div>`;
    const paying = tot.count.pays, known = items.length - tot.count.unknown - tot.count.loading;
    $("#divCards", box).innerHTML = loading
      ? `<div class="panel pf-card"><div class="lbl">${loc("Dividends in the last 12 months")}</div><div class="val">…</div><div class="sub">${loc("Loading past payments…")}</div></div>`
      : [
          card(loc("Dividends in the last 12 months"), money(tot.income, base), `${loc("with today's holdings")} · ${loc("{n} of {m} paid", { n: paying, m: known })}`),
          card(loc("Yield on cost"), pct(tot.yieldOnCost), loc("a year's dividends ÷ what you paid")),
          card(loc("Current yield"), pct(tot.currentYield), loc("a year's dividends ÷ today's value")),
          card(loc("Per currency"), curLine.length ? curLine.map(([c, v]) => `<span class="pf-div-cur">${esc(money(v, c, dec(c)))}</span>`).join(" ") : "—", loc("as paid, before any tax withheld")),
        ].join("");

    // The 12 months ahead, starting next month.
    const max = Math.max(...months.map((m) => m.total));
    const compact = (v) => `${currencySign(base)}${v.toLocaleString(base === "INR" ? "en-IN" : "en-US", { notation: "compact", maximumFractionDigits: v >= 1000 ? 1 : 0 })}`;
    $("#divChart", box).innerHTML = loading
      ? `<div class="skeleton"></div>`
      : max > 0
      ? `<div class="pf-div-bars">${months.map((m) => {
          const tip = `${monthName(m.month, "long")}: ${money(m.total, base)}${m.parts.length ? `\n${m.parts.map((p) => `${rows.find((r) => r.symbol === p.symbol)?.label || p.symbol} ${money(p.amount, base)}`).join("\n")}` : ""}`;
          return `<div class="pf-div-col" title="${esc(tip)}"><span class="pf-div-v">${m.total > 0 ? esc(compact(m.total)) : ""}</span><div class="pf-div-track"><div class="pf-div-bar${m.total > 0 ? "" : " zero"}" style="height:${m.total > 0 ? Math.max(3, (m.total / max) * 100) : 0}%"></div></div><span class="pf-div-m">${esc(monthName(m.month))}</span></div>`;
        }).join("")}</div>`
      : `<div class="empty">${loc("None of these holdings paid a dividend in the last 12 months.")}</div>`;

    // Per holding: payers first, by income in the home currency.
    const inBase = (x) => (x.div.status === "pays" ? x.div.income * (fx[x.div.cur] ?? 0) : -1);
    const order = { pays: 0, none: 1, nothing: 2, unknown: 3, loading: 4 };
    items.sort((a, b) => order[a.div.status] - order[b.div.status] || inBase(b) - inBase(a));
    // Written like the page's other amounts (the money format), to four decimals under 0.1.
    const perShare = (d) => (d.k === 0.01 && d.cur === "GBP" ? `${d.perShare.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: d.perShare < 0.1 ? 4 : 2 })}p` : money(d.perShare, d.cur, d.perShare < 0.1 ? 4 : 2));
    const exText = (d) => {
      const names = d.months.map((m) => monthName(m)).join(", ");
      return d.usual ? loc("usually in {months}", { months: names }) : loc("{months} in the last 12 months", { months: names });
    };
    const why = { crypto: loc("Coins pay no dividends"), index: loc("An index pays no dividends"), other: loc("Pays no dividends") };
    const stock = (x) => `<td class="l"><b>${esc(x.r.label)}</b><small class="muted">${esc(x.r.name)}</small></td>`;
    const row = (x) => {
      const d = x.div;
      if (d.status === "pays")
        return `<tr>${stock(x)}<td>${perShare(d)}<small>${(d.payments.length === 1 ? loc("1 payment") : loc("{n} payments", { n: d.payments.length }))}</small></td><td>${esc(money(d.income, d.cur, dec(d.cur)))}${d.cur !== base ? `<small>${Number.isFinite(fx[d.cur]) ? esc(money(d.income * fx[d.cur], base)) : "…"}</small>` : ""}</td><td>${pct(d.yieldOnCost)}</td><td>${pct(d.currentYield)}</td><td class="l muted">${esc(exText(d))}</td></tr>`;
      const text = d.status === "none"
        ? `${loc("None in the last 12 months")}${d.lastPaid ? ` · ${loc("last ex-date {date}", { date: day(d.lastPaid) })}` : ""}`
        : d.status === "nothing" ? why[d.reason] || why.other
        : d.status === "unknown" ? loc("Couldn't load past payments")
        : loc("Loading…");
      return `<tr>${stock(x)}<td class="l muted" colspan="5">${esc(text)}</td></tr>`;
    };
    $("#divTable", box).innerHTML = `<thead><tr><th class="l">${loc("Stock")}</th><th>${loc("Per share")}</th><th>${loc("Last 12 months")}</th><th>${loc("Yield on cost")}</th><th>${loc("Current yield")}</th><th class="l">${loc("Ex-dates")}</th></tr></thead><tbody>${items.map(row).join("")}</tbody>`;
  }

  return { update };
}
