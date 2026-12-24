// The portfolio page's transactions mode: the ledger (data/ledger.json) with its accounts, import,
// add, edit and delete, returns worked out from it (public/lib/ledger.js) in the home currency and
// in each holding's own, and a chart of value over time against the money put in.
import { api, esc, download } from "./api.js";
import { $, onThemeChange } from "./site.js";
import { readRowsFile } from "./holdings-import.js";
import { ask } from "./dialog.js";
import { loc, lang } from "./i18n.js";
import { crossRate, fiatOf, canConvert } from "./fx.js";
import { currencySign } from "../lib/markets.js";
import { BROKERS, summarise } from "../lib/journal.js";
import {
  SIDES, TRADE_SIDES, AMOUNT_SIDES, readTransactions, mergeTxns, toCsv, summary, timeline, timelineDays, twr,
  splitList, splitsFromEvents, appSymbol, ownCurrency, unitFactor, dayOf, dateOf, usable,
} from "../lib/ledger.js";

const LW = window.LightweightCharts;
const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
const SIDE_TEXT = () => ({ buy: loc("Buy"), sell: loc("Sell"), dividend: loc("Dividend"), split: loc("Split"), fee: loc("Fee"), deposit: loc("Deposit"), withdrawal: loc("Withdrawal") });
const today = () => dateOf(Math.floor(Date.now() / 1000));
const newId = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function mountLedger({ base, symbolOf, onHoldings, msg }) {
  let doc = null, quotes = {}, closes = {}, loadedCloses = false, chart = null, series = null, account = "", showAll = false;
  const rates = {}; // currency -> { times, closes } of units per US dollar, null for USD
  const fmt = (v, cur = base, d = 0) => (v == null || !Number.isFinite(v) ? "—" : `${currencySign(cur === "GBX" ? "GBP" : cur) || ""}${Number(cur === "GBX" ? v / 100 : v).toLocaleString(lang, { minimumFractionDigits: d, maximumFractionDigits: d })}`);
  const signed = (v, cur = base, d = 0) => (v == null || !Number.isFinite(v) ? "—" : `${v >= 0 ? "+" : "−"}${fmt(Math.abs(v), cur, d)}`);
  const pct = (v) => (v == null || !Number.isFinite(v) ? "—" : `${v >= 0 ? "+" : "−"}${Math.abs(v).toLocaleString(lang, { maximumFractionDigits: 2, minimumFractionDigits: 2 })}%`);
  const num = (v) => (v == null || v === "" ? "" : Number(v).toLocaleString(lang, { maximumFractionDigits: 8 }));
  const cls = (v) => (v == null || !Number.isFinite(v) || Math.abs(v) < 1e-9 ? "" : v > 0 ? "up" : "down");
  const day = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString(lang, { timeZone: "UTC", year: "numeric", month: "short", day: "numeric" });

  // ---------- exchange rates (daily, as the chart converts with) ----------
  async function loadRate(code) {
    if (code === "USD" || code in rates) return;
    rates[code] = undefined;
    try {
      const r = await api.candles(`FX:USD${code}`, "1D", 4000);
      const c = (r.candles || []).filter((b) => b.close > 0);
      rates[code] = c.length ? { times: c.map((b) => b.time), closes: c.map((b) => b.close) } : undefined;
    } catch { /* that currency stays unconverted */ }
  }
  const famOf = (c) => fiatOf(c === "GBX" ? "GBP" : c);
  // Home-currency units one unit of `cur` was worth on unix day d.
  const rate = (cur, d) => {
    const c = String(cur || "").toUpperCase(), f = famOf(c), h = famOf(base);
    if (!c || !canConvert(f)) return null;
    const a = f === "USD" ? null : rates[f], b = h === "USD" ? null : rates[h];
    if (a === undefined || b === undefined) return null;
    return crossRate(a, b, d) * (c === "GBX" ? 0.01 : 1) / (base === "GBX" ? 0.01 : 1);
  };
  const currencies = () => [...new Set([base, ...doc.txns.flatMap((t) => [t.currency, t.symbol ? ownCurrency(t.symbol) : null])].filter(Boolean).map(famOf))].filter((c) => canConvert(c));

  // ---------- data ----------
  const splitsNow = () => splitList(doc.txns, doc.settings?.autoSplits === false ? {} : doc.splits);
  const symbols = () => [...new Set(doc.txns.filter((t) => t.symbol && usable(t)).map((t) => t.symbol))];
  const shown = () => (account ? doc.txns.filter((t) => t.account === account) : doc.txns);
  async function save(next) {
    doc = await api.put("/api/ledger", next);
    await onHoldings();
    draw();
  }
  async function loadPrices() {
    await Promise.all(currencies().map(loadRate));
    const syms = symbols();
    if (!syms.length) return;
    try {
      const q = await api.quotes(syms.map(appSymbol));
      quotes = Object.fromEntries(syms.map((s) => [s, q[appSymbol(s)]?.price]).filter(([, p]) => p > 0));
    } catch { /* prices come with the next refresh */ }
  }
  // Daily bars of every symbol in the ledger (for the chart) and the splits they carry.
  async function loadCloses() {
    const first = doc.txns.filter(usable).map((t) => t.date).sort()[0];
    if (!first) return;
    const n = Math.min(5000, Math.ceil((Date.now() / 1000 - dayOf(first)) / 86400) + 10);
    const found = {};
    const queue = symbols().filter((s) => !closes[s]);
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let s; (s = queue.shift()); ) {
        try {
          // US bars come from Nasdaq, which carries no splits: Yahoo's same bars carry them.
          const us = /^US:/.test(s) ? `YAHOO:${s.slice(3)}` : null;
          const r = us ? await api.candles(us, "1D", n).catch(() => api.candles(appSymbol(s), "1D", n)) : await api.candles(appSymbol(s), "1D", n);
          const c = (r.candles || []).filter((b) => b.close > 0);
          closes[s] = { times: c.map((b) => b.time), closes: c.map((b) => b.close) };
          const sp = splitsFromEvents(r.events);
          if (sp.length) found[s] = sp;
        } catch { closes[s] = { times: [], closes: [] }; }
      }
    }));
    loadedCloses = true;
    const merged = { ...(doc.splits || {}), ...found };
    if (JSON.stringify(merged) !== JSON.stringify(doc.splits || {})) await save({ ...doc, splits: merged });
  }

  // ---------- drawing ----------
  function draw() {
    if (!doc) return;
    $("#ledgerTop").hidden = $("#ledgerTx").hidden = false;
    drawTop();
    drawTx();
  }
  function drawTop() {
    const tx = shown();
    const accts = doc.accounts || [];
    if (!doc.txns.length) {
      $("#ledgerTop").innerHTML = `<div class="panel lg-empty"><h3>${loc("Your portfolio from transactions")}</h3>
        <p>${loc("Import a broker file (any the journal reads: Interactive Brokers, Zerodha, Trading 212, Schwab, Binance and others) or a CSV with Date, Type, Symbol, Quantity, Price, Amount, Fees and Currency columns, or add transactions by hand. Holdings, gains, dividends, XIRR and time-weighted return are worked out from them.")}</p>
        <p class="muted">${loc("Kept in data/ledger.json on this computer. Your snapshot of holdings stays saved: switch back to it at any time.")}</p>
        <div class="lg-btns"><button class="h-btn" data-act="import">${loc("Import a file")}</button><button class="pill btnlike" data-act="add">${loc("Add a transaction")}</button></div></div>`;
      return;
    }
    const s = summary(tx, { splits: splitsNow(), rate, prices: quotes, today: today() });
    const t = s.totals;
    const points = loadedCloses ? timeline(tx, { splits: splitsNow(), rate, closes, days: timelineDays(tx, closes, today()) }) : [];
    const tw = points.length ? twr(points) : null;
    const card = (l, v, sub = "", c = "") => `<div class="lg-card"><div class="lbl">${l}</div><div class="val ${c}">${v}</div><div class="sub">${sub}</div></div>`;
    const notes = [
      s.notes.oversold ? loc("{n} sales were of more than the account held then; the extra was left out.", { n: s.notes.oversold }) : "",
      s.notes.missingRates.length ? loc("No exchange rate for {list}, so those amounts are left out of the totals in {currency}.", { list: s.notes.missingRates.join(", "), currency: base }) : "",
      t.unpriced ? loc("{n} holdings have no price yet and count at their cost.", { n: t.unpriced }) : "",
    ].filter(Boolean);
    $("#ledgerTop").innerHTML = `
      <div class="lg-head"><h2>${loc("Returns")}</h2>
        <label class="pill">${loc("Account")}<select id="lgAcct"><option value="">${loc("All accounts")}</option>${accts.map((a) => `<option value="${esc(a.id)}" ${a.id === account ? "selected" : ""}>${esc(a.name)}</option>`).join("")}</select></label>
        <span class="muted lg-method">${loc("Method: average cost. Totals in {currency} at each day's exchange rate.", { currency: base })}</span></div>
      <div class="lg-cards">
        ${card(loc("Value"), fmt(t.value), t.cash ? loc("{amount} of it cash", { amount: fmt(t.cash) }) : loc("{n} holdings", { n: s.holdings.filter((h) => h.qty > 0).length }))}
        ${card(loc("Money put in"), fmt(t.invested), loc("{in} in, {out} out", { in: fmt(t.putIn), out: fmt(t.takenOut) }))}
        ${card(loc("Total gain"), signed(t.gain), loc("unrealised, realised and dividends, less fees"), cls(t.gain))}
        ${card(loc("Unrealised"), signed(t.unrealised), loc("on what is held now"), cls(t.unrealised))}
        ${card(loc("Realised"), signed(t.realised), loc("from sales, after their fees"), cls(t.realised))}
        ${card(loc("Dividends"), fmt(t.dividends), loc("the ones recorded, after tax held back"))}
        ${card("XIRR", t.xirr ? pct(t.xirr.ratePct) : "—", loc("a year, counting when money went in and out"), cls(t.xirr?.ratePct))}
        ${card(loc("Time-weighted"), tw ? pct(tw.pct) : loadedCloses ? "—" : "…", tw?.yearlyPct != null ? loc("{pct} a year", { pct: pct(tw.yearlyPct) }) : loc("the holdings' own growth, day by day"), cls(tw?.pct))}
      </div>
      ${notes.length ? `<p class="lg-note">${esc(notes.join(" "))}</p>` : ""}
      <div class="panel lg-chartbox"><div class="lg-legend"><span><i class="v"></i>${loc("Value")}</span><span><i class="c"></i>${loc("Money put in")}</span><span class="muted">${loc("Each day's closing prices × what you held that day. Past results don't predict future ones.")}</span></div><div id="lgChart" class="lg-chart">${loadedCloses ? "" : `<div class="skeleton"></div>`}</div></div>
      <div class="panel"><div class="pf-table-head"><h3>${loc("By holding, in its own currency")}</h3></div><div class="sc-wrap"><table class="sc lg-table">
        <thead><tr><th class="l">${loc("Symbol")}</th><th>${loc("Quantity")}</th><th>${loc("Avg cost")}</th><th>${loc("Price")}</th><th>${loc("Value")}</th><th>${loc("Unrealised")}</th><th>${loc("Realised")}</th><th>${loc("Dividends")}</th><th>${loc("Gain in {currency}", { currency: esc(base) })}</th></tr></thead>
        <tbody>${s.holdings.sort((a, b) => (b.valueHome ?? b.costHome) - (a.valueHome ?? a.costHome)).map((h) => {
          const c = h.own, gainHome = (h.unrealisedHome ?? 0) + h.realisedHome + h.divHome - h.feesHome;
          return `<tr class="${h.qty > 0 ? "" : "lg-closed"}"><td class="l"><b>${esc(h.symbol.replace(/^(US|YAHOO):/, ""))}</b><small>${esc(c)}${h.qty > 0 ? "" : ` · ${loc("sold")}`}</small></td><td>${num(h.qty)}</td><td>${h.avgOwn != null ? fmt(h.avgOwn, c, 2) : "—"}</td><td>${h.price != null ? fmt(h.price, c, 2) : "—"}</td><td>${fmt(h.valueOwn, c)}</td><td class="${cls(h.unrealisedOwn)}">${h.qty > 0 ? signed(h.unrealisedOwn, c) : "—"}</td><td class="${cls(h.realisedOwn)}">${h.sells ? signed(h.realisedOwn, c) : "—"}</td><td>${h.divOwn ? fmt(h.divOwn, c) : "—"}</td><td class="${cls(gainHome)}">${signed(gainHome)}</td></tr>`;
        }).join("")}</tbody></table></div></div>`;
    $("#lgAcct").onchange = (e) => { account = e.target.value; showAll = false; draw(); };
    if (loadedCloses) drawChart(points);
  }
  function drawChart(points) {
    const el = $("#lgChart");
    if (!LW) return (el.innerHTML = `<p class="muted">${loc("The chart library didn't load. An ad blocker is the usual cause.")}</p>`);
    if (!points.length) return (el.innerHTML = `<p class="muted">${loc("No prices for these dates yet.")}</p>`);
    chart?.remove();
    chart = LW.createChart(el, {
      autoSize: true, handleScroll: false, handleScale: false,
      layout: { background: { type: "solid", color: css("--chart-bg") }, textColor: css("--chart-text"), fontSize: 11, attributionLogo: false },
      grid: { vertLines: { color: css("--chart-grid") }, horzLines: { color: css("--chart-grid") } },
      rightPriceScale: { borderColor: css("--chart-border") }, timeScale: { borderColor: css("--chart-border") },
      crosshair: { vertLine: { color: css("--chart-crosshair"), labelBackgroundColor: css("--chart-crosshair-label") }, horzLine: { color: css("--chart-crosshair"), labelBackgroundColor: css("--chart-crosshair-label") } },
      localization: { locale: lang, priceFormatter: (v) => fmt(v) },
    });
    const accent = css("--accent");
    series = chart.addSeries(LW.AreaSeries, { lineColor: accent, topColor: `color-mix(in srgb, ${accent} 22%, transparent)`, bottomColor: "transparent", lineWidth: 2, priceLineVisible: false });
    const put = chart.addSeries(LW.LineSeries, { color: css("--muted"), lineWidth: 1.5, lineStyle: LW.LineStyle.Dashed, priceLineVisible: false, lastValueVisible: false });
    series.setData(points.map((p) => ({ time: dayOf(p.date), value: p.value })));
    put.setData(points.map((p) => ({ time: dayOf(p.date), value: p.invested })));
    chart.timeScale().fitContent();
  }
  onThemeChange(() => draw());

  function drawTx() {
    const names = Object.fromEntries((doc.accounts || []).map((a) => [a.id, a.name]));
    const S = SIDE_TEXT();
    const rows = shown().map((t, i) => ({ t, i })).sort((a, b) => b.t.date.localeCompare(a.t.date) || b.i - a.i);
    const list = showAll ? rows : rows.slice(0, 100);
    $("#ledgerTx").innerHTML = `<div class="panel">
      <div class="pf-table-head"><h3>${loc("Transactions")} <small class="muted">${rows.length}</small></h3><span class="spacer"></span>
        <div class="lg-btns"><button class="pill btnlike" data-act="add">${loc("+ Add a transaction")}</button><button class="pill btnlike" data-act="import">${loc("Import a file")}</button><button class="pill btnlike" data-act="accounts">${loc("Accounts")}</button>${doc.txns.length ? `<button class="pill btnlike" data-act="csv">${loc("Download CSV")}</button>` : ""}</div></div>
      ${rows.length ? `<div class="sc-wrap"><table class="sc lg-table"><thead><tr><th class="l">${loc("Date")}</th><th class="l">${loc("Account")}</th><th class="l">${loc("Type")}</th><th class="l">${loc("Symbol")}</th><th>${loc("Quantity")}</th><th>${loc("Price")}</th><th>${loc("Amount")}</th><th>${loc("Fees")}</th><th class="l">${loc("Note")}</th><th></th></tr></thead><tbody>
        ${list.map(({ t, i }) => `<tr><td class="l">${esc(day(t.date))}</td><td class="l muted">${esc(names[t.account] || "")}</td><td class="l">${esc(S[t.side])}</td><td class="l">${esc((t.symbol || "").replace(/^(US|YAHOO):/, ""))}</td><td>${t.side === "split" ? esc(t.ratio) : num(t.qty)}</td><td>${t.price ? `${num(t.price)} <small>${esc(t.currency)}</small>` : ""}</td><td>${t.amount ? `${num(t.amount)} <small>${esc(t.currency)}</small>` : ""}</td><td>${t.fees ? num(t.fees) : ""}</td><td class="l muted lg-notecell">${esc(t.note || "")}</td><td class="pf-acts"><button class="pf-icon" data-edit="${i}" title="${loc("Edit")}"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/></svg></button></td></tr>`).join("")}
      </tbody></table></div>${rows.length > list.length ? `<p><button class="linklike" data-act="all">${loc("Show all {n}", { n: rows.length })}</button></p>` : ""}` : `<p class="muted">${loc("No transactions yet.")}</p>`}
      <label class="lg-check"><input type="checkbox" id="lgSplits" ${doc.settings?.autoSplits === false ? "" : "checked"} /> ${loc("Apply splits from the price data (turn off if your broker's file already shows quantities after each split)")}</label>
    </div>`;
    const idx = new Map(shown().map((t, i) => [i, t]));
    $("#ledgerTx").querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => editTxn(idx.get(Number(b.dataset.edit)))));
    $("#lgSplits").onchange = (e) => save({ ...doc, settings: { ...doc.settings, autoSplits: e.target.checked } });
  }
  for (const id of ["#ledgerTop", "#ledgerTx"]) $(id).addEventListener("click", (e) => {
    const a = e.target.closest("[data-act]")?.dataset.act;
    if (a === "add") editTxn();
    else if (a === "import") $("#file").click();
    else if (a === "accounts") editAccounts();
    else if (a === "csv") download("openwick-transactions.csv", toCsv(doc));
    else if (a === "all") { showAll = true; drawTx(); }
  });

  // ---------- add, edit, delete ----------
  const modal = (html) => {
    $("#dialog").innerHTML = html;
    $("#modal").classList.remove("hidden");
    $("#modal").onclick = (e) => { if (e.target === $("#modal")) close(); };
  };
  const close = () => $("#modal").classList.add("hidden");
  const accountOptions = (sel) => `${(doc.accounts || []).map((a) => `<option value="${esc(a.id)}" ${a.id === sel ? "selected" : ""}>${esc(a.name)}</option>`).join("")}<option value="+">${loc("New account…")}</option>`;
  function editTxn(t = null) {
    const S = SIDE_TEXT();
    const v = t || { side: "buy", date: today(), account: account || doc.accounts?.[0]?.id || "" };
    modal(`<h3>${t ? loc("Edit transaction") : loc("Add a transaction")}</h3>
      <form id="lgF" class="pf-form lg-form">
        <div class="lg-row"><label>${loc("Type")}<select id="lgSide">${SIDES.map((s) => `<option value="${s}" ${s === v.side ? "selected" : ""}>${esc(S[s])}</option>`).join("")}</select></label>
        <label>${loc("Date")}<input id="lgDate" type="date" value="${esc(v.date)}" required /></label></div>
        <label>${loc("Account")}<select id="lgAcc">${accountOptions(v.account)}</select></label>
        <label id="lgNewWrap" hidden>${loc("Name of the new account")}<input id="lgNew" maxlength="60" /></label>
        <label data-for="sym">${loc("Symbol")}<input id="lgSym" value="${esc(v.symbol || "")}" placeholder="AAPL, SHEL.L, 7203.T, SAP.DE, 0700.HK, NSE:TCS, BINANCE:BTCUSDT" autocomplete="off" /></label>
        <div class="lg-row" data-for="trade"><label>${loc("Quantity")}<input id="lgQty" type="number" step="any" min="0" value="${v.qty ?? ""}" /></label><label>${loc("Price")}<input id="lgPx" type="number" step="any" min="0" value="${v.price ?? ""}" /></label></div>
        <label data-for="amount">${loc("Amount")}<input id="lgAmt" type="number" step="any" min="0" value="${v.amount ?? ""}" /></label>
        <label data-for="ratio">${loc("New shares for old")} <small class="muted">2:1, 1:10</small><input id="lgRatio" value="${esc(v.ratio || "")}" placeholder="2:1" /></label>
        <div class="lg-row"><label data-for="fees">${loc("Fees or tax")}<input id="lgFees" type="number" step="any" min="0" value="${v.fees ?? ""}" /></label>
        <label data-for="cur">${loc("Currency")} <small class="muted">${loc("GBX for pence")}</small><input id="lgCur" value="${esc(v.currency || "")}" maxlength="5" placeholder="${esc(base)}" /></label></div>
        <label>${loc("Note")}<input id="lgNote" value="${esc(v.note || "")}" maxlength="500" /></label>
        <div class="pf-dlg-btns">${t ? `<button type="button" class="pill btnlike danger" id="lgDel">${loc("Delete")}</button><span class="spacer"></span>` : ""}<button type="button" class="pill btnlike" id="lgNo">${loc("Cancel")}</button><button class="h-btn" type="submit">${loc("Save")}</button></div>
      </form>`);
    const show = () => {
      const s = $("#lgSide").value;
      const on = { sym: s !== "deposit" && s !== "withdrawal", trade: TRADE_SIDES.has(s), amount: AMOUNT_SIDES.has(s), ratio: s === "split", fees: s !== "split", cur: s !== "split" };
      $("#lgF").querySelectorAll("[data-for]").forEach((el) => (el.hidden = !on[el.dataset.for]));
    };
    $("#lgSide").onchange = show;
    show();
    $("#lgNo").onclick = close;
    $("#lgAcc").onchange = (e) => ($("#lgNewWrap").hidden = e.target.value !== "+");
    $("#lgNewWrap").hidden = $("#lgAcc").value !== "+";
    if (t) $("#lgDel").onclick = async () => { close(); await save({ ...doc, txns: doc.txns.filter((x) => x !== t) }); };
    $("#lgF").onsubmit = async (e) => {
      e.preventDefault();
      const side = $("#lgSide").value;
      const symbol = $("#lgSym").value.trim() ? symbolOf($("#lgSym").value, "") : "";
      const n = (id) => ($(id).value === "" ? undefined : Number($(id).value));
      const row = { ...(t || {}), id: t?.id, side, date: $("#lgDate").value, account: $("#lgAcc").value === "+" ? "" : $("#lgAcc").value, symbol: side === "deposit" || side === "withdrawal" ? "" : symbol, note: $("#lgNote").value.trim() };
      for (const k of ["qty", "price", "amount", "ratio", "fees"]) delete row[k];
      if (TRADE_SIDES.has(side)) Object.assign(row, { qty: n("#lgQty"), price: n("#lgPx") });
      if (AMOUNT_SIDES.has(side)) row.amount = n("#lgAmt");
      if (side === "split") row.ratio = $("#lgRatio").value.trim();
      if (side !== "split" && n("#lgFees")) row.fees = n("#lgFees");
      row.currency = side === "split" ? "" : ($("#lgCur").value.trim().toUpperCase() || (symbol && ownCurrency(symbol)) || base);
      if (!usable(row)) return void ($("#lgF").querySelector(".lg-err")?.remove(), $("#lgF").insertAdjacentHTML("beforeend", `<p class="lg-err">${loc("Fill in the date, the symbol and the numbers this type needs (above zero).")}</p>`));
      if (!row.account) row.account = await ensureAccount($("#lgNew").value.trim() || loc("Main"), "");
      close();
      await save({ ...doc, txns: t ? doc.txns.map((x) => (x === t ? row : x)) : [...doc.txns, row] });
      await refreshPrices();
    };
    setTimeout(() => $("#lgSide").focus(), 30);
  }
  // An account with this name (or for this broker), made if missing. Returns its id.
  async function ensureAccount(name, broker, saveNow = false) {
    const have = (doc.accounts || []).find((a) => (broker ? a.broker === broker : a.name.toLowerCase() === name.toLowerCase()));
    if (have) return have.id;
    const a = { id: newId("a"), name: name.slice(0, 60), broker };
    doc = { ...doc, accounts: [...(doc.accounts || []), a] };
    if (saveNow) doc = await api.put("/api/ledger", doc);
    return a.id;
  }
  function editAccounts() {
    const count = (id) => doc.txns.filter((t) => t.account === id).length;
    modal(`<h3>${loc("Accounts")}</h3><p class="muted">${loc("One per broker, or as you like. Each keeps its own average cost.")}</p>
      <form id="lgA" class="pf-form">${(doc.accounts || []).map((a) => `<div class="lg-acc"><input data-id="${esc(a.id)}" value="${esc(a.name)}" maxlength="60" /><small class="muted">${loc("{n} transactions", { n: count(a.id) })}</small><button type="button" class="pill btnlike danger" data-del="${esc(a.id)}">${loc("Delete")}</button></div>`).join("") || `<p class="muted">${loc("No accounts yet. Importing a broker file makes one.")}</p>`}
      <label>${loc("Name of the new account")}<span class="lg-acc"><input id="lgNew" maxlength="60" /><button type="button" class="pill btnlike" id="lgAdd">${loc("Add")}</button></span></label>
      <div class="pf-dlg-btns"><span class="spacer"></span><button type="button" class="pill btnlike" id="lgNo">${loc("Cancel")}</button><button class="h-btn" type="submit">${loc("Save")}</button></div></form>`);
    $("#lgNo").onclick = close;
    $("#lgAdd").onclick = async () => {
      const name = $("#lgNew").value.trim();
      if (name) { await ensureAccount(name, "", true); editAccounts(); }
    };
    $("#lgA").querySelectorAll("[data-del]").forEach((b) => (b.onclick = async () => {
      const id = b.dataset.del, n = count(id);
      close();
      if (n && !(await ask(loc("Delete this account and its {n} transactions?", { n }), { ok: loc("Delete"), danger: true }))) return editAccounts();
      await save({ ...doc, accounts: doc.accounts.filter((a) => a.id !== id), txns: doc.txns.filter((t) => t.account !== id) });
      if (account === id) account = "";
      editAccounts();
    }));
    $("#lgA").onsubmit = async (e) => {
      e.preventDefault();
      const names = Object.fromEntries([...$("#lgA").querySelectorAll("input[data-id]")].map((i) => [i.dataset.id, i.value.trim()]));
      close();
      await save({ ...doc, accounts: doc.accounts.map((a) => ({ ...a, name: names[a.id] || a.name })) });
    };
  }

  // ---------- import ----------
  async function importFile(file) {
    msg(loc("Reading {file}…", { file: esc(file.name) }));
    try {
      const rows = await readRowsFile(file);
      const imp = newId("i");
      const named = {}; // account names in the file -> ids
      const res = readTransactions(rows, { symbol: symbolOf, account: (n) => (n ? (named[n] ||= `?${n}`) : ""), fallbackAccount: "", imp });
      // One account per broker; the ledger's own CSV names its accounts (or goes to Main).
      const needed = res.broker !== "ledger" || res.txns.some((t) => !t.account);
      const fallback = !needed ? "" : res.broker === "ledger" ? await ensureAccount(loc("Main"), "") : await ensureAccount(BROKERS[res.broker] || res.broker, res.broker);
      for (const [n, tmp] of Object.entries(named)) named[n] = await ensureAccount(n, "");
      const byTmp = Object.fromEntries(Object.entries(named).map(([n, id]) => [`?${n}`, id]));
      let txns = res.txns.map((t) => ({ ...t, account: byTmp[t.account] || t.account || fallback }));
      txns = await convertForeign(txns);
      const m = mergeTxns(doc.txns, txns);
      await save({ ...doc, txns: m.txns, imports: [...(doc.imports || []), { id: imp, name: file.name, broker: res.broker, account: fallback, added: m.added, at: new Date().toISOString() }] });
      const notes = [m.dupes ? loc("{n} were already in the ledger.", { n: m.dupes }) : "", summarise(res.skipped)].filter(Boolean).join(" ");
      msg(`${loc("Added {n} transactions from {file}.", { n: m.added, file: esc(file.name) })} ${esc(notes)}`, m.added ? "ok" : "info");
      await refreshPrices();
    } catch (e) {
      msg(loc("Couldn't read {file}: {error}", { file: esc(file.name), error: esc(e.message) }), "bad");
    }
    $("#file").value = "";
  }
  // A buy or sale priced in another currency than the share's own is converted at that day's rate,
  // so the saved holdings (and the server's copy of them) are in the share's currency.
  async function convertForeign(txns) {
    const odd = txns.filter((t) => TRADE_SIDES.has(t.side) && t.currency && ownCurrency(t.symbol) && unitFactor(t.currency, ownCurrency(t.symbol)) == null);
    if (!odd.length) return txns;
    await Promise.all([...new Set(odd.flatMap((t) => [t.currency, ownCurrency(t.symbol)]).map(famOf))].filter(canConvert).map(loadRate));
    return txns.map((t) => {
      if (!odd.includes(t)) return t;
      const own = ownCurrency(t.symbol), a = rate(t.currency, dayOf(t.date)), b = rate(own, dayOf(t.date));
      if (!(a > 0 && b > 0)) return t;
      const k = a / b;
      return { ...t, price: t.price * k, ...(t.fees ? { fees: t.fees * k } : {}), currency: own, note: [t.note, loc("Converted from {price} {currency}", { price: t.price, currency: t.currency })].filter(Boolean).join(" · ") };
    });
  }

  async function refreshPrices() {
    await loadPrices();
    draw();
    await loadCloses();
    draw();
  }
  return {
    importFile,
    async show(on) {
      $("#ledgerTop").hidden = $("#ledgerTx").hidden = !on;
      if (!on) return;
      doc = await api.get("/api/ledger");
      draw();
      await refreshPrices();
    },
  };
}
