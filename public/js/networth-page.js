// The Net worth page (/net-worth): accounts you type in (cash, deposits, property, gold, pensions,
// loans, cards…), the live value of your Portfolio holdings as one more line, the total in the picked
// country's currency split by kind, a history from monthly snapshots, and goals with how they stand.
// Nothing connects to a bank. The maths is public/lib/networth.js (and calc.js for the goals); what
// you type is kept in data/networth.json on this computer.
import { api, esc } from "./api.js";
import { $, mountSite } from "./site.js";
import { lang, loc, locx } from "./i18n.js";
import { country } from "./country.js";
import { currencyOf } from "./currency.js";
import { CURRENCIES } from "./fx.js";
import { ask } from "./dialog.js";
import * as nw from "../lib/networth.js";

await mountSite("networth");
document.title = loc("Net worth · OpenWick");

const BASE = country().cur;
const TODAY = nw.isoDay();
const MONTH = nw.monthOf(TODAY);
const ok = Number.isFinite;
const minus = (s) => s.replace(/^-/, "−");
const numLang = (c) => (c === "INR" && lang === "en" ? "en-IN" : lang);
// Whole amounts from 100 up; yen, won, rupiah and forint always whole.
const money = (v, c = BASE) => {
  if (!ok(v)) return "—";
  const d = ["JPY", "KRW", "IDR", "HUF"].includes(c) || Math.abs(v) >= 100 ? 0 : 2;
  try {
    return minus(new Intl.NumberFormat(numLang(c), { style: "currency", currency: c, minimumFractionDigits: d, maximumFractionDigits: d }).format(v));
  } catch {
    return `${c} ${minus(v.toFixed(d))}`;
  }
};
const compact = (v) => minus(new Intl.NumberFormat(numLang(BASE), { style: "currency", currency: BASE, notation: "compact", maximumFractionDigits: 1 }).format(v));
const pctText = (v) => `${minus(new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(v))}%`;
const dayText = (d) => new Date(`${d}T00:00:00`).toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric" });
// "20 Dec", with the year when it isn't this year's.
const shortDay = (d) => new Date(`${d}T00:00:00`).toLocaleDateString(lang, { day: "numeric", month: "short", ...(d.slice(0, 4) === TODAY.slice(0, 4) ? {} : { year: "numeric" }) });
const monthText = (m, long = false) => new Date(`${m}-01T00:00:00`).toLocaleDateString(lang, { month: long ? "long" : "short", year: "numeric" });
const readNum = (s) => {
  const v = String(s ?? "").trim().replace(/[\s_',]/g, "");
  return v === "" ? null : Number(v);
};

const KIND_NAMES = {
  cash: locx("Cash"), bank: locx("Bank deposit"), fd: locx("Fixed deposit"), property: locx("Property"), gold: locx("Gold"),
  pension: locx("Pension"), other: locx("Other asset"), loan: locx("Loan"), card: locx("Credit card"), investments: locx("Investments"),
};
const kindName = (k) => loc(KIND_NAMES[k] || KIND_NAMES.other);
const UNIT_NAMES = { g: locx("grams"), oz: locx("troy ounces"), kg: locx("kilograms"), tola: locx("tola") };

// ---------- state ----------
let doc = { accounts: [], goals: [], snapshots: [] };
let fx = { [BASE]: 1 }; // currency -> its value in BASE
let goldOz = null; // US dollars per troy ounce (FX:XAUUSD)
let pfValue = null; // { value, priced, count }
let loading = true;

const msg = (html, kind = "info") => ($("#msg").innerHTML = html ? `<div class="pf-msg ${kind}">${html}</div>` : "");

// ---------- prices and rates ----------
// A holding's Yahoo symbol, trading currency and the size of one price unit (London quotes pence),
// as on the Portfolio page.
const yahoo = (s) => (s.includes(":") ? s : `YAHOO:${s}.NS`);
const pfCur = (s) => { const c = currencyOf(yahoo(s)); return c === "GBX" ? "GBP" : c || "INR"; };
const pfUnit = (s) => (currencyOf(yahoo(s)) === "GBX" ? 0.01 : 1);

async function loadRates(curs) {
  const need = [...new Set(curs)].filter((c) => c && !(c in fx));
  if (!need.length) return;
  try {
    const q = await api.quotes(need.map((c) => `YAHOO:${c}${BASE}=X`));
    for (const c of need) if (q[`YAHOO:${c}${BASE}=X`]?.price > 0) fx[c] = q[`YAHOO:${c}${BASE}=X`].price;
  } catch { /* shown as missing until the rate loads */ }
}
async function loadGold() {
  if (goldOz || !doc.accounts.some((a) => a.by === "weight")) return;
  try {
    const q = await api.quotes(["FX:XAUUSD"]);
    if (q["FX:XAUUSD"]?.price > 0) goldOz = q["FX:XAUUSD"].price;
  } catch { /* by weight shows "no gold price yet" */ }
}
async function loadPortfolio() {
  const pf = await api.get("/api/portfolio").catch(() => ({ holdings: [] }));
  if (!pf.holdings?.length) return (pfValue = null);
  const syms = pf.holdings.map((h) => h.symbol);
  await loadRates(syms.map(pfCur));
  let q = {};
  try { q = await api.quotes(syms.map(yahoo)); } catch { /* valued at cost */ }
  pfValue = nw.holdingsValue(pf.holdings, (s) => q[yahoo(s)]?.price ?? null, (s) => (fx[pfCur(s)] != null ? fx[pfCur(s)] * pfUnit(s) : null));
}

// ---------- the lines ----------
// Every account in the home currency: { id, name, kind, ownValue, ownCur, base }.
function lines() {
  const out = [];
  if (pfValue) out.push({ id: nw.PORTFOLIO_ID, name: loc("Portfolio"), kind: nw.PORTFOLIO_KIND, live: true, base: pfValue.value, sub: loc("{n} holdings, at today's prices", { n: pfValue.count }) });
  for (const a of doc.accounts) {
    let ownValue = a.value, ownCur = a.currency;
    if (a.by === "weight") (ownValue = nw.goldUsd(a, goldOz)), (ownCur = "USD");
    const rate = fx[ownCur];
    const signed = nw.signedValue(a.kind, ownValue);
    out.push({ ...a, ownValue: signed, ownCur, base: signed != null && rate != null ? signed * rate : null });
  }
  return out;
}

// ---------- drawing ----------
function draw() {
  const L = lines();
  const t = nw.totals(L);
  const last = [...doc.snapshots].reverse().find((s) => s.month < MONTH);
  const lastBase = last ? inBase(last.total, last.currency) : null;
  const change = lastBase != null && !t.missing ? t.total - lastBase : null;
  const card = (l, v, sub = "", c = "") => `<div class="panel pf-card"><div class="lbl">${l}</div><div class="val ${c}">${v}</div><div class="sub">${sub}</div></div>`;

  $("#nwMain").innerHTML = `
    <div class="pg-head"><h1>${esc(loc("Net worth"))}</h1><span class="muted">${esc(loc("in {currency}", { currency: BASE }))}</span><span class="spacer"></span>
      <div class="pf-btns"><button class="pill btnlike" id="snapNow">${esc(loc("Save snapshot now"))}</button><button class="pill btnlike" id="addAcc">+ ${esc(loc("Add an account"))}</button></div></div>
    <div id="msg"></div>
    <div class="pf-cards">
      ${card(esc(loc("Net worth")), loading ? "…" : money(t.total), t.missing ? esc(loc("{n} without a price or rate yet", { n: t.missing })) : esc(loc("{n} accounts", { n: L.length })), t.total < 0 ? "down" : "")}
      ${card(esc(loc("What you own")), loading ? "…" : money(t.assets))}
      ${card(esc(loc("What you owe")), loading ? "…" : money(t.owed), esc(loc("loans and credit cards")))}
      ${card(esc(last ? loc("Since {month}", { month: monthText(last.month) }) : loc("Since last month")), change == null ? "—" : `${change >= 0 ? "+" : ""}${money(change)}`, last ? esc(loc("against the snapshot of {date}", { date: dayText(last.day) })) : esc(loc("after your first monthly snapshot")), change == null ? "" : change >= 0 ? "up" : "down")}
    </div>
    <div class="pf-grid">
      <div class="panel"><div class="pf-table-head"><h3>${esc(loc("Accounts"))}</h3></div>${accountsHtml(L)}</div>
      <div class="pf-side"><div class="panel"><h3>${esc(loc("By kind"))}</h3>${kindsHtml(t)}</div></div>
    </div>
    <section class="block"><div class="block-head"><h2>${esc(loc("History"))}</h2></div><div class="panel nw-hist">${historyHtml()}</div></section>
    <section class="block"><div class="block-head"><h2>${esc(loc("Goals"))}</h2><button class="pill btnlike" id="addGoal">+ ${esc(loc("Add a goal"))}</button></div>${goalsHtml(L)}</section>
    <p class="cx-foot nw-foot">${esc(loc("Values are what you type in, kept in data/networth.json on this computer. No bank connections. Gold by weight uses the live gold price; other currencies use today's exchange rates. Estimates from plain arithmetic. Not investment advice."))}</p>`;

  $("#snapNow").onclick = () => saveSnapshot(true);
  $("#addAcc").onclick = () => accountDialog();
  $("#addGoal").onclick = () => goalDialog();
  $("#nwMain").querySelectorAll("[data-acc]").forEach((b) => (b.onclick = () => accountDialog(doc.accounts.find((a) => a.id === b.dataset.acc))));
  $("#nwMain").querySelectorAll("[data-goal]").forEach((b) => (b.onclick = () => goalDialog(doc.goals.find((g) => g.id === b.dataset.goal))));
  $("#nwMain").querySelectorAll("[data-unsnap]").forEach((b) => (b.onclick = () => removeSnapshot(b.dataset.unsnap)));
  drawChart();
}

const EDIT_ICON = '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/></svg>';
function accountsHtml(L) {
  if (!L.length) return `<div class="nw-empty">${esc(loc("Add what you own and what you owe: cash, bank and fixed deposits, property, gold, pensions, loans and credit cards. Holdings on the Portfolio page join by themselves."))}</div>`;
  const rows = L.map((r) => {
    const old = r.updated && Date.parse(r.updated) < Date.now() - 180 * 864e5;
    const own = r.live ? "" : r.by === "weight" ? `${esc(new Intl.NumberFormat(lang, { maximumFractionDigits: 3 }).format(r.weight))} ${esc(loc(UNIT_NAMES[r.unit]))} · ${r.karat}K${r.ownValue != null ? (BASE === "USD" ? "" : `<small>${money(r.ownValue, "USD")}</small>`) : `<small>${esc(loc("no gold price yet"))}</small>`}` : r.ownCur !== BASE ? money(r.ownValue, r.ownCur) : "";
    // On a phone the own-currency column folds into the line under the name.
    const ownShort = r.live ? "" : r.by === "weight" ? `${esc(new Intl.NumberFormat(lang, { maximumFractionDigits: 3 }).format(r.weight))} ${esc(loc(UNIT_NAMES[r.unit]))} · ${r.karat}K` : r.ownCur !== BASE ? money(r.ownValue, r.ownCur) : "";
    const when = r.live ? `<a href="/portfolio">${esc(loc("live"))}</a>` : `<span class="${old ? "nw-old" : ""}" title="${esc(dayText(r.updated))}">${esc(r.updated === TODAY ? loc("today") : shortDay(r.updated))}</span>`;
    return `<tr><td class="l"><b>${r.live ? `<a href="/portfolio">${esc(r.name)}</a>` : esc(r.name)}</b><small>${esc(kindName(r.kind))}${r.sub ? ` · ${esc(r.sub)}` : ""}${ownShort ? `<span class="nw-m"> · ${ownShort}</span>` : ""}</small></td>
      <td class="muted">${own}</td><td class="${r.base < 0 ? "down" : ""}">${r.base == null ? (loading ? "…" : "—") : money(r.base)}</td><td class="muted nw-when">${when}</td>
      <td class="pf-acts">${r.live ? "" : `<button class="pf-icon" data-acc="${esc(r.id)}" title="${esc(loc("Edit"))}" aria-label="${esc(loc("Edit"))}">${EDIT_ICON}</button>`}</td></tr>`;
  }).join("");
  return `<div class="cx-tw"><table class="cx-t nw-t"><thead><tr><th class="l">${esc(loc("Account"))}</th><th>${esc(loc("Own currency"))}</th><th>${esc(loc("In {currency}", { currency: BASE }))}</th><th>${esc(loc("Updated"))}</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

// Each kind's share: assets against what you own, debts against what you owe.
function kindsHtml(t) {
  const ks = Object.entries(t.byKind).filter(([, v]) => v !== 0).sort((a, b) => b[1] - a[1]);
  if (!ks.length) return `<div class="nw-empty">${esc(loc("Nothing yet."))}</div>`;
  const max = Math.max(...ks.map(([, v]) => Math.abs(v)));
  return ks.map(([k, v]) => {
    const share = v >= 0 ? (t.assets ? (v / t.assets) * 100 : 0) : t.owed ? (-v / t.owed) * 100 : 0;
    return `<div class="pf-sec nw-kind"><div class="nm"><span>${esc(kindName(k))}</span><span>${money(v)} <small>${pctText(share)}</small></span></div><div class="bar ${v < 0 ? "owe" : "me"}" style="width:${(Math.abs(v) / max) * 100}%"></div></div>`;
  }).join("") + `<p class="nw-note">${esc(loc("Shares of what you own; loans and cards as shares of what you owe."))}</p>`;
}

// ---------- history ----------
const inBase = (v, c) => (c === BASE ? v : fx[c] != null ? v * fx[c] : null);
let points = [];
// The chart's size and scales, drawn at the box's own width so its text stays 11px: months spread
// evenly, the value axis from zero (or the lowest value when it goes below) to the highest.
function geometry(W) {
  const H = W < 520 ? 190 : 230, padL = 58, padR = 14, top = 12, bottom = 26, n = points.length;
  const vals = points.map((p) => p.value);
  const lo = Math.min(0, ...vals);
  let hi = Math.max(...vals);
  if (hi === lo) hi = lo + (Math.abs(lo) || 1);
  const x = (i) => (n === 1 ? (padL + W - padR) / 2 : padL + (i / (n - 1)) * (W - padL - padR));
  const y = (v) => top + (1 - (v - lo) / (hi - lo)) * (H - top - bottom);
  return { W, H, padL, padR, top, bottom, n, lo, hi, x, y };
}
function historyHtml() {
  points = doc.snapshots.map((s) => ({ ...s, value: inBase(s.total, s.currency) })).filter((s) => s.value != null);
  const other = doc.snapshots.some((s) => s.currency !== BASE);
  const note = `<p class="nw-note">${esc(loc("A snapshot is saved by itself on your first visit each month; Save snapshot now replaces this month's."))}${other ? ` ${esc(loc("Snapshots saved in another currency are converted at today's rate."))}` : ""}</p>`;
  if (!points.length) return `<div class="nw-empty">${esc(loc("No snapshots yet."))}</div>${note}`;
  const list = [...doc.snapshots].reverse().slice(0, 12).map((s) => `<li><span>${esc(monthText(s.month, true))}</span><b>${money(s.total, s.currency)}</b><button class="cx-x" data-unsnap="${esc(s.month)}" title="${esc(loc("Remove this snapshot"))}" aria-label="${esc(loc("Remove this snapshot"))}">×</button></li>`).join("");
  return `<div class="nw-chart-wrap" id="nwChartBox"></div><div class="nw-hist-side"><ul class="nw-snaps">${list}</ul></div>${note}`;
}
let chartSeen = null;
function drawChart() {
  const box = $("#nwChartBox");
  if (!box || !points.length) return;
  const { W, H, padL, padR, top, bottom, n, lo, hi, x, y } = geometry(Math.max(260, Math.round(box.clientWidth)));
  const ticks = [lo, (lo + hi) / 2, hi];
  const grid = ticks.map((v) => `<line class="g" x1="${padL}" x2="${W - padR}" y1="${y(v)}" y2="${y(v)}" /><text class="yl" x="${padL - 8}" y="${y(v) + 4}">${esc(compact(v))}</text>`).join("");
  const every = Math.ceil(n / Math.max(2, Math.floor((W - padL) / 80)));
  const xl = points.map((p, i) => (i % every === 0 || i === n - 1 ? `<text class="xl" x="${x(i)}" y="${H - 6}">${esc(monthText(p.month))}</text>` : "")).join("");
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  const area = n > 1 ? `<path class="ar" d="${path}L${x(n - 1)},${y(lo)}L${x(0)},${y(lo)}Z" />` : "";
  const dots = n <= 24 ? points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.value)}" r="3.5" />`).join("") : "";
  box.innerHTML = `<svg class="nw-chart" id="nwChart" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(loc("Net worth by month"))}">${grid}${xl}${area}${n > 1 ? `<path class="ln" d="${path}" />` : ""}${dots}<line class="xh" id="nwXh" x1="0" x2="0" y1="${top}" y2="${H - bottom}" visibility="hidden" /><circle class="hd" id="nwHd" r="5" visibility="hidden" /></svg><div class="nw-tip" id="nwTip" hidden></div>`;
  const svg = $("#nwChart"), tip = $("#nwTip"), xh = $("#nwXh"), hd = $("#nwHd");
  // The pointer picks the nearest month: a line down to it, its dot, and its value above.
  const show = (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = n === 1 ? 0 : Math.max(0, Math.min(n - 1, Math.round(((px - padL) / (W - padL - padR)) * (n - 1))));
    const p = points[i];
    for (const [el, k, v] of [[xh, "x1", x(i)], [xh, "x2", x(i)], [hd, "cx", x(i)], [hd, "cy", y(p.value)]]) el.setAttribute(k, v);
    xh.setAttribute("visibility", "visible");
    hd.setAttribute("visibility", "visible");
    tip.hidden = false;
    tip.innerHTML = `<span>${esc(monthText(p.month, true))}</span><b>${money(p.value)}</b>`;
    tip.style.left = `${Math.max(0, Math.min(W - tip.offsetWidth, x(i) - tip.offsetWidth / 2))}px`;
    tip.style.top = `${Math.max(0, y(p.value) - tip.offsetHeight - 12)}px`;
  };
  const hide = () => { tip.hidden = true; xh.setAttribute("visibility", "hidden"); hd.setAttribute("visibility", "hidden"); };
  svg.onpointermove = show;
  svg.onpointerdown = show;
  svg.onpointerleave = hide;
  // Drawn again at the new width when the window changes size.
  if (chartSeen !== box) {
    chartSeen = box;
    let w = box.clientWidth;
    new ResizeObserver(() => { if (box.isConnected && Math.abs(box.clientWidth - w) > 4) (w = box.clientWidth), drawChart(); }).observe(box);
  }
}

// ---------- goals ----------
const goalCurrent = (g, L) => L.filter((l) => nw.counts(g, l.id) && ok(l.base)).reduce((s, l) => s + l.base, 0);
function goalsHtml(L) {
  if (!doc.goals.length) return `<div class="panel nw-empty">${esc(loc("A goal has a target amount and a date. Pick the accounts that count toward it, what you put in each month and the yearly return you assume, and it shows whether that gets there or what a month would."))}</div>`;
  return `<div class="nw-goals">${doc.goals.map((g) => {
    const target = inBase(g.target, g.currency);
    const current = goalCurrent(g, L), monthly = inBase(g.monthly, g.currency);
    const st = target != null && monthly != null ? nw.goalStatus({ target, current, monthly, ratePct: g.ratePct, date: g.date, today: TODAY }) : null;
    const at = { pct: pctText(g.ratePct), date: dayText(g.date), monthly: money(monthly), projected: money(st?.projected), needed: money(st?.needed), current: money(current) };
    const line = !st ? loc("Waiting for the exchange rate.")
      : st.status === "reached" ? loc("Reached: the counted accounts hold {current}.", at)
      : st.status === "passed" ? loc("The target date has passed. The counted accounts hold {current}.", at)
      : st.status === "on-track" ? loc("On track: {monthly} a month at {pct} a year comes to about {projected} by {date}.", at)
      : loc("{monthly} a month at {pct} a year comes to about {projected} by {date}. Reaching the target takes about {needed} a month.", at);
    const tag = !st ? "" : st.status === "reached" || st.status === "on-track" ? `<span class="nw-tag up">${esc(st.status === "reached" ? loc("Reached") : loc("On track"))}</span>` : `<span class="nw-tag">${esc(st.status === "passed" ? loc("Date passed") : loc("Short of the target"))}</span>`;
    const which = g.counts === "all" ? loc("All accounts") : L.filter((l) => nw.counts(g, l.id)).map((l) => l.name).join(", ") || loc("No accounts picked");
    return `<div class="panel nw-goal"><div class="nw-goal-top"><h3>${esc(g.name)}</h3>${tag}<span class="spacer"></span><button class="pf-icon" data-goal="${esc(g.id)}" title="${esc(loc("Edit"))}" aria-label="${esc(loc("Edit"))}">${EDIT_ICON}</button></div>
      <div class="nw-goal-fig"><b>${money(current)}</b><span>${esc(loc("of {target} by {date}", { target: money(target ?? g.target, target != null ? BASE : g.currency), date: dayText(g.date) }))}</span></div>
      <div class="nw-prog" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round((st?.progress || 0) * 100)}"><i style="width:${(st?.progress || 0) * 100}%"></i></div>
      <p class="nw-goal-line">${esc(line)}</p><p class="nw-note">${esc(loc("Counts: {accounts}.", { accounts: which }))} ${esc(loc("The {pct} a year is your own assumption; real returns vary and past returns don't predict them.", { pct: pctText(g.ratePct) }))}</p></div>`;
  }).join("")}</div>`;
}

// ---------- saving ----------
async function saveDoc(next) {
  try {
    doc = await api.put("/api/networth", { accounts: next.accounts, goals: next.goals });
  } catch (e) {
    msg(loc("Couldn't save: {error}", { error: esc(e.message) }), "bad");
  }
  await Promise.all([loadRates(doc.accounts.map((a) => a.currency).concat(doc.goals.map((g) => g.currency), "USD")), loadGold()]);
  draw();
}
async function saveSnapshot(replace) {
  const t = nw.totals(lines());
  if (t.missing) {
    if (replace) msg(loc("Some prices or exchange rates haven't loaded yet, so no snapshot was saved. Try again in a moment."), "bad");
    return;
  }
  try {
    doc = await api.post("/api/networth/snapshot", { month: MONTH, day: TODAY, currency: BASE, total: t.total, byKind: t.byKind, replace });
    draw();
    if (replace) msg(loc("Saved a snapshot for {month}.", { month: monthText(MONTH, true) }), "ok");
  } catch (e) {
    msg(loc("Couldn't save: {error}", { error: esc(e.message) }), "bad");
  }
}
async function removeSnapshot(month) {
  if (!(await ask(loc("Remove the snapshot of {month}?", { month: monthText(month, true) }), { ok: loc("Remove"), danger: true }))) return;
  doc = await api.del(`/api/networth/snapshot/${encodeURIComponent(month)}`).catch(() => doc);
  draw();
}

// ---------- dialogs ----------
function openDialog(html, onSubmit, onDelete) {
  $("#dialog").innerHTML = html;
  $("#modal").classList.remove("hidden");
  const close = () => $("#modal").classList.add("hidden");
  $("#modal").onclick = (e) => { if (e.target === $("#modal")) close(); };
  $("#modal").onkeydown = (e) => { if (e.key === "Escape") close(); };
  $("#dNo").onclick = close;
  if (onDelete) $("#dDel").onclick = async () => { close(); await onDelete(); };
  $("#df").onsubmit = async (e) => {
    e.preventDefault();
    if ((await onSubmit()) !== false) close();
  };
  setTimeout(() => $("#df input")?.focus(), 30);
}
const btns = (del) => `<div class="pf-dlg-btns">${del ? `<button type="button" class="pill btnlike danger" id="dDel">${esc(loc("Remove"))}</button><span class="spacer"></span>` : ""}<button type="button" class="pill btnlike" id="dNo">${esc(loc("Cancel"))}</button><button class="h-btn" type="submit">${esc(loc("Save"))}</button></div>`;
const options = (list, val) => list.map(([k, l]) => `<option value="${esc(k)}"${String(k) === String(val) ? " selected" : ""}>${esc(l)}</option>`).join("");
// Currency names in the page's language, from the browser.
const curName = (() => { try { const d = new Intl.DisplayNames([lang], { type: "currency" }); return (c, n) => d.of(c) || n; } catch { return (c, n) => n; } })();
const curOptions = (val) => options(CURRENCIES.map(([c, name]) => [c, `${c} · ${curName(c, name)}`]), val);

function accountDialog(a = null) {
  const kinds = nw.KINDS.map((k) => [k, kindName(k)]);
  const v = a || { kind: "bank", currency: BASE, updated: TODAY, unit: "g", karat: 24 };
  openDialog(`<h3>${esc(a ? loc("Edit {name}", { name: a.name }) : loc("Add an account"))}</h3>
    <form id="df" class="pf-form" novalidate>
      <label>${esc(loc("Name"))}<input id="aName" maxlength="120" value="${esc(v.name || "")}" placeholder="${esc(loc("Savings account, flat, car loan…"))}" /></label>
      <label>${esc(loc("Kind"))}<select id="aKind">${options(kinds, v.kind)}</select></label>
      <label id="aByRow">${esc(loc("Gold"))}<select id="aBy">${options([["value", loc("By value")], ["weight", loc("By weight, at the live gold price")]], v.by || "value")}</select></label>
      <div class="nw-row" id="aWeightRow"><label>${esc(loc("Weight"))}<input id="aWeight" inputmode="decimal" value="${esc(v.weight ?? "")}" /></label><label>${esc(loc("Unit"))}<select id="aUnit">${options(Object.entries(UNIT_NAMES).map(([k, l]) => [k, loc(l)]), v.unit || "g")}</select></label><label>${esc(loc("Purity"))}<select id="aKarat">${options(nw.KARATS.map((k) => [k, `${k}K`]), v.karat || 24)}</select></label></div>
      <div class="nw-row" id="aValueRow"><label><span id="aValueLabel"></span><input id="aValue" inputmode="decimal" value="${esc(v.value ?? "")}" /></label><label>${esc(loc("Currency"))}<select id="aCur">${curOptions(v.currency || BASE)}</select></label></div>
      <label>${esc(loc("Date updated"))}<input id="aDate" type="date" value="${esc(v.updated || TODAY)}" /></label>
      ${btns(!!a)}
    </form>`, async () => {
    const kind = $("#aKind").value, by = kind === "gold" ? $("#aBy").value : "value";
    const value = readNum($("#aValue").value), weight = readNum($("#aWeight").value);
    const name = $("#aName").value.trim();
    if (!name) return ($("#aName").focus(), false);
    if (by === "weight" ? !(weight > 0) : !(value >= 0)) return ((by === "weight" ? $("#aWeight") : $("#aValue")).focus(), false);
    // A changed value with the date left as it was counts as updated today.
    let updated = $("#aDate").value || TODAY;
    if (a && updated === a.updated && (value !== a.value || weight !== (a.weight ?? null))) updated = TODAY;
    const next = { id: a?.id, name, kind, currency: $("#aCur").value, value, updated, ...(by === "weight" ? { by, weight, unit: $("#aUnit").value, karat: Number($("#aKarat").value) } : {}) };
    await saveDoc({ ...doc, accounts: a ? doc.accounts.map((x) => (x.id === a.id ? next : x)) : [...doc.accounts, next] });
  }, a ? async () => {
    if (!(await ask(loc("Remove {name}?", { name: a.name }), { ok: loc("Remove"), danger: true }))) return;
    await saveDoc({ ...doc, accounts: doc.accounts.filter((x) => x.id !== a.id), goals: doc.goals.map((g) => (Array.isArray(g.counts) ? { ...g, counts: g.counts.filter((id) => id !== a.id) } : g)) });
  } : null);
  const sync = () => {
    const kind = $("#aKind").value, weight = kind === "gold" && $("#aBy").value === "weight";
    $("#aByRow").hidden = kind !== "gold";
    $("#aWeightRow").hidden = !weight;
    $("#aValueRow").hidden = weight;
    $("#aValueLabel").textContent = nw.isDebt(kind) ? loc("Amount owed") : loc("Value");
  };
  $("#aKind").onchange = sync;
  $("#aBy").onchange = sync;
  sync();
}

function goalDialog(g = null) {
  const L = lines();
  const v = g || { counts: "all", monthly: "", ratePct: "", date: nw.isoDay(new Date(Date.now() + 5 * 365.25 * 864e5)), currency: BASE };
  const picked = (id) => (v.counts === "all" ? true : v.counts.includes(id));
  openDialog(`<h3>${esc(g ? loc("Edit {name}", { name: g.name }) : loc("Add a goal"))}</h3>
    <form id="df" class="pf-form" novalidate>
      <label>${esc(loc("Name"))}<input id="gName" maxlength="120" value="${esc(v.name || "")}" placeholder="${esc(loc("House deposit, retirement…"))}" /></label>
      <div class="nw-row"><label>${esc(loc("Target amount"))}<input id="gTarget" inputmode="decimal" value="${esc(v.target ?? "")}" /></label><label>${esc(loc("Currency"))}<select id="gCur">${curOptions(v.currency || BASE)}</select></label></div>
      <label>${esc(loc("Target date"))}<input id="gDate" type="date" value="${esc(v.date)}" /></label>
      <label>${esc(loc("What counts toward it"))}<select id="gAll">${options([["all", loc("All accounts")], ["some", loc("Chosen accounts")]], v.counts === "all" ? "all" : "some")}</select></label>
      <div class="nw-picks" id="gPicks">${L.map((l) => `<label class="cx-check"><input type="checkbox" value="${esc(l.id)}"${picked(l.id) ? " checked" : ""} /> ${esc(l.name)} <small>${esc(kindName(l.kind))}</small></label>`).join("") || `<span class="muted">${esc(loc("No accounts yet."))}</span>`}</div>
      <div class="nw-row"><label>${esc(loc("Monthly saving"))}<input id="gMonthly" inputmode="decimal" value="${esc(v.monthly ?? "")}" placeholder="0" /></label><label>${esc(loc("Yearly return you expect, %"))}<input id="gRate" inputmode="decimal" value="${esc(v.ratePct ?? "")}" placeholder="0" /></label></div>
      <small class="muted">${esc(loc("The monthly saving is in the goal's currency. The return is your own assumption, not a forecast."))}</small>
      ${btns(!!g)}
    </form>`, async () => {
    const name = $("#gName").value.trim(), target = readNum($("#gTarget").value);
    if (!name) return ($("#gName").focus(), false);
    if (!(target > 0)) return ($("#gTarget").focus(), false);
    const counts = $("#gAll").value === "all" ? "all" : [...$("#gPicks").querySelectorAll("input:checked")].map((i) => i.value);
    const rate = readNum($("#gRate").value), monthly = readNum($("#gMonthly").value);
    const next = { id: g?.id, name, target, currency: $("#gCur").value, date: $("#gDate").value, counts, monthly: monthly > 0 ? monthly : 0, ratePct: ok(rate) ? rate : 0 };
    await saveDoc({ ...doc, goals: g ? doc.goals.map((x) => (x.id === g.id ? next : x)) : [...doc.goals, next] });
  }, g ? async () => {
    if (!(await ask(loc("Remove {name}?", { name: g.name }), { ok: loc("Remove"), danger: true }))) return;
    await saveDoc({ ...doc, goals: doc.goals.filter((x) => x.id !== g.id) });
  } : null);
  const sync = () => ($("#gPicks").hidden = $("#gAll").value === "all");
  $("#gAll").onchange = sync;
  sync();
}

// ---------- start ----------
doc = await api.get("/api/networth").catch(() => doc);
draw();
await Promise.all([
  loadRates(doc.accounts.map((a) => a.currency).concat(doc.goals.map((g) => g.currency), doc.snapshots.map((s) => s.currency), "USD")),
  loadGold(),
  loadPortfolio(),
]);
loading = false;
draw();
// The first visit of the month saves a snapshot, once every value has its price and rate.
if (nw.snapshotDue(doc.snapshots, MONTH) && lines().length) await saveSnapshot(false);
