// The community library in the indicator picker (ind-picker.js): browse and search the scripts other
// people published, sorted by likes, newest or recently updated; open one for its description, a
// preview on the active chart, a strategy's results, the code and what changed since the version you
// have; and add, update or remove it. Added scripts run in the sandbox (sandbox.js, app.js
// startCommunity); the library itself is read through the server (lib/community.js).
import { api, esc, ticker } from "./api.js";
import { loc, locx, lang } from "./i18n.js";
import { BY_ID } from "../lib/indicators.js";
import { backtest } from "../lib/backtest.js";
import { SandboxedScript } from "./sandbox.js";
import { highlight, signalRules } from "./script-editor.js";
import { lineDiff, diffHunks } from "../lib/line-diff.js";
import { ask } from "./dialog.js";
import { likeUrl, reportUrl } from "./community-publish.js";

// What the server (lib/community.js) can answer, listed here so it's translated where it's shown.
export const SERVER_TEXT = [
  locx("The script's code doesn't match the library's fingerprint, so it wasn't used"),
  locx("That script isn't in the community library"),
  locx("The community library's index isn't in the expected form"),
];
export const LIB_TABS = [locx("Indicators"), locx("Strategies"), locx("Added")];
const SORTS = [["likes", locx("Most liked")], ["new", locx("Newest")], ["updated", locx("Recently updated")]];
const STRATEGY_KEYS = ["initialCapital", "positionPct", "feePct", "slippagePct", "spreadPct", "stopLossPct", "takeProfitPct", "trailingStopPct", "maxBarsInTrade", "intrabar", "exitMatch"];
const libUrl = () => new URL("/lib/indicators.js", location.href).href;
const dateText = (d) => (d ? new Date(d.length === 10 ? `${d}T12:00:00Z` : d).toLocaleDateString(lang, { day: "numeric", month: "short", year: "numeric" }) : "");
const likesText = (n) => (n === 1 ? loc("1 like") : loc("{n} likes", { n: n.toLocaleString(lang) }));
const signed = (v) => (v == null ? "—" : `${v > 0 ? "+" : ""}${v.toLocaleString(lang, { maximumFractionDigits: 2 })}%`);

// The library's list, kept on the app while it runs (the server keeps it for an hour too).
export async function loadLibrary(app, force = false) {
  const lib = (app.communityLib ||= { data: null, loading: null });
  if (lib.data && !force) return lib.data;
  lib.loading ||= api.get(`/api/community/library${force ? "?refresh=1" : ""}`)
    .then((d) => (lib.data = d))
    .catch((e) => (lib.data = { scripts: [], error: e.message }))
    .finally(() => (lib.loading = null));
  return lib.loading;
}

const installedMap = (app) => new Map((app.communityList || []).map((c) => [c.id, c]));
// An update: the library has other code than yours, in a later version.
const hasUpdate = (mine, entry) => mine && entry && mine.sha256 !== entry.sha256 && entry.version >= mine.version;

// The rows for the Community section (or for a search across the picker): library entries and added
// scripts, each opening its details.
export function libraryRows(app, { tab, sort, term = "" }) {
  const data = app.communityLib?.data;
  const mine = installedMap(app);
  const byId = new Map((data?.scripts || []).map((e) => [e.id, e]));
  let list;
  if (tab === "Added") list = [...mine.values()].map((c) => ({ ...(byId.get(c.id) || {}), ...c, likes: byId.get(c.id)?.likes ?? 0, inLibrary: byId.has(c.id), lib: byId.get(c.id) }));
  else list = (data?.scripts || []).filter((e) => (tab === "Strategies" ? e.kind === "strategy" : e.kind !== "strategy")).map((e) => ({ ...e, lib: e }));
  const t = term.trim().toLowerCase();
  if (t) list = list.filter((e) => `${e.name} ${e.author} ${e.description} ${(e.tags || []).join(" ")}`.toLowerCase().includes(t));
  const by = {
    likes: (a, b) => b.likes - a.likes || String(b.updated).localeCompare(String(a.updated)),
    new: (a, b) => String(b.created).localeCompare(String(a.created)),
    updated: (a, b) => String(b.updated).localeCompare(String(a.updated)),
  }[sort] || (() => 0);
  return list.sort(by).map((e) => {
    const m = mine.get(e.id);
    return {
      id: e.id,
      html: `<div class="ip-row ipc-row" data-lib-open="${esc(e.id)}"><span class="ipc-kind" title="${esc(e.kind === "strategy" ? loc("Strategy") : loc("Indicator"))}">${e.kind === "strategy" ? "S" : "I"}</span><span class="ip-name"><span class="ipc-rname">${esc(e.name)}${e.author ? ` <span class="ipc-by">${esc(loc("by {author}", { author: e.author }))}</span>` : ""}</span>${e.description ? `<span class="ipc-rdesc">${esc(e.description)}</span>` : ""}</span>${hasUpdate(m, e.lib) ? `<span class="ipc-badge up">${loc("Update")}</span>` : m ? `<span class="ipc-badge">${loc("Added")}</span>` : ""}${e.likes ? `<span class="ip-meta">${likesText(e.likes)}</span>` : ""}</div>`,
    };
  });
}

// The Community section's body: a sort and refresh line, then the rows (or why there are none).
export function libraryHtml(app, view) {
  const data = app.communityLib?.data;
  const lv = (view.lib ||= { sort: "likes" });
  const tab = view.tab.lib || "Indicators";
  const head = `<div class="ipc-bar"><label class="ipc-sort">${loc("Sort")}<select data-lib-sort>${SORTS.map(([k, l]) => `<option value="${k}" ${lv.sort === k ? "selected" : ""}>${loc(l)}</option>`).join("")}</select></label><span class="ipc-state">${data?.stale ? esc(loc("Showing the copy from {date}: the library can't be reached right now.", { date: dateText(new Date(data.fetchedAt).toISOString()) })) : ""}</span><button class="ip-act ipc-small" data-lib-refresh><span>${loc("Refresh")}</span></button></div>`;
  if (!data) return `${head}<div class="ip-empty">${loc("Loading the community library…")}</div>`;
  const rows = libraryRows(app, { tab, sort: lv.sort });
  // An invitation to share, under the library's own lists.
  const share = tab === "Added" || (data.error && !data.scripts.length) ? "" : `<div class="ipc-share"><p>${loc("Made something useful? Write it in the Script editor and choose Publish to share it here.")}</p><button class="ip-act ipc-small" data-editor="new"><span>${loc("Open the Script editor")}</span></button></div>`;
  if (rows.length) return head + rows.map((r) => r.html).join("") + share;
  const why = tab === "Added"
    ? loc("Scripts you add from the library show here.")
    : data.error && !data.scripts.length
      ? loc("The community library can't be reached right now ({error}).", { error: esc(data.error) })
      : tab === "Strategies" ? loc("No strategies in the library yet.") : loc("No indicators in the library yet.");
  return `${head}<div class="ip-empty">${why}</div>${share}`;
}

// ---------- one script ----------
const safety = () =>
  `<div class="ipc-safe"><b>${loc("Runs sealed off")}</b><p>${loc("It sees only the chart's bars and its own inputs. It has no internet and no access to your portfolio, journal, alerts or settings, and it's stopped if it runs for more than 5 seconds. Community scripts can't be used in alerts.")}</p></div>`;

const statsRows = (s) =>
  [[loc("Net result"), signed(s.netPct)], [loc("Trades"), s.trades?.toLocaleString(lang) ?? "—"], [loc("Winning trades"), s.winPct == null ? "—" : `${s.winPct}%`], [loc("Largest fall"), s.maxDrawdownPct == null ? "—" : `${s.maxDrawdownPct}%`], [loc("Profit factor"), s.profitFactor ?? "—"]]
    .map(([k, v]) => `<div><span>${k}</span><b>${esc(String(v))}</b></div>`).join("");

export function detailHtml(app, d) {
  const mine = installedMap(app).get(d.id);
  const update = hasUpdate(mine, d.lib);
  const strategy = d.kind === "strategy";
  const meta = [d.author ? loc("by {author}", { author: d.author }) : "", d.version ? loc("version {n}", { n: d.version }) : "", d.updated ? loc("updated {date}", { date: dateText(d.updated) }) : "", d.likes ? likesText(d.likes) : ""].filter(Boolean);
  const acts = [
    mine ? `<button class="ip-act primary" data-lib-add="${esc(d.id)}"><span>${strategy ? loc("Open in the Strategy tester") : loc("Add to chart")}</span></button>` : `<button class="ip-act primary" data-lib-install="${esc(d.id)}"><span>${strategy ? loc("Add and test it") : loc("Add to chart")}</span></button>`,
    update ? `<button class="ip-act" data-lib-install="${esc(d.id)}"><span>${loc("Update to version {n}", { n: d.lib.version })}</span></button>` : "",
    mine ? `<button class="ip-act" data-lib-remove="${esc(d.id)}"><span>${loc("Remove")}</span></button>` : "",
    d.code ? `<button class="ip-act" data-lib-mine="${esc(d.id)}" title="${esc(loc("Copy it into your own scripts, where you can change it and use it in alerts"))}"><span>${loc("Make it mine")}</span></button>` : "",
  ].join("");
  // Likes and reports are on GitHub, in the browser.
  const links = d.lib ? [
    likeUrl(d.lib.issue) ? `<a href="${likeUrl(d.lib.issue)}" target="_blank" rel="noopener noreferrer" title="${esc(loc("A like is a thumbs-up on the script's page on GitHub"))}">${loc("Like it on GitHub")}</a>` : "",
    `<a href="${reportUrl(d.id)}" target="_blank" rel="noopener noreferrer">${loc("Report a problem")}</a>`,
  ].filter(Boolean).join("") : "";
  const lines = d.code ? d.code.split("\n").length : d.lines;
  return `<div class="ipc-detail">
    <button class="ipc-back" data-lib-back><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg><span>${loc("Community library")}</span></button>
    <div class="ipc-title"><h3>${esc(d.name)}</h3><span class="ipc-badge">${strategy ? loc("Strategy") : loc("Indicator")}</span></div>
    <div class="ipc-meta">${esc(meta.join(" · "))}</div>
    ${d.tags?.length ? `<div class="ipc-tags">${d.tags.map((t) => `<span>${esc(t)}</span>`).join("")}</div>` : ""}
    ${d.description ? `<p class="ipc-desc">${esc(d.description)}</p>` : ""}
    <div class="ipc-acts">${acts}</div>
    ${links ? `<div class="ipc-links">${links}</div>` : ""}
    <div class="ipc-preview" data-lib-preview><div class="ipc-h">${strategy ? loc("On this chart") : loc("Preview on this chart")}</div><div class="ipc-pv-body"><span class="muted">${loc("Running it in the sandbox…")}</span></div></div>
    ${strategy && d.lib?.stats ? `<div class="ipc-stats"><div class="ipc-h">${esc(loc("On the library's test data ({data})", { data: d.lib.stats.data || "" }))}</div><div class="ipc-grid">${statsRows(d.lib.stats)}</div></div>` : ""}
    ${safety()}
    ${update && mine?.code && d.code ? `<details class="ipc-code" open><summary>${loc("What changed since your version")}</summary>${diffHtml(mine.code, d.code)}</details>` : ""}
    ${d.code ? `<details class="ipc-code"><summary>${lines === 1 ? loc("The code (1 line)") : loc("The code ({n} lines)", { n: lines })}</summary><pre class="ipc-src">${highlight(d.code)}</pre></details>` : ""}
  </div>`;
}

function diffHtml(before, after) {
  const hunks = diffHunks(lineDiff(before, after));
  const added = hunks.filter((h) => h.t === "+").length, removed = hunks.filter((h) => h.t === "-").length;
  return `<div class="ipc-diff-sum">${esc(loc("{a} lines added, {r} removed", { a: added, r: removed }))}</div><pre class="ipc-diff">${hunks.map((h) => (h.t === "…" ? `<span class="skip">${esc(loc("{n} unchanged lines", { n: h.n }))}</span>` : `<span class="${h.t === "+" ? "add" : h.t === "-" ? "del" : ""}">${h.t === " " ? " " : h.t} ${esc(h.s)}</span>`)).join("\n")}</pre>`;
}

// The details' preview: the script run in a sandbox of its own on the active chart's bars. An
// indicator is drawn over the last 160 bars (with the price, for one on the price chart); a strategy
// is backtested with its own settings.
export async function fillPreview(app, d, el) {
  const body = el.querySelector(".ipc-pv-body");
  const pane = app.active;
  const bars = pane?.bars?.slice(-2000) || [];
  if (!bars.length) return (body.innerHTML = `<span class="muted">${loc("The active chart has no bars yet.")}</span>`);
  const box = new SandboxedScript(d.code, { libUrl: libUrl() });
  try {
    const meta = await box.start();
    const p = Object.fromEntries(meta.inputs.map((i) => [i.key, i.default]));
    const res = await box.run(bars, p);
    if (res.error) throw new Error(res.error);
    const sym = pane.cfg.symbol;
    const where = `${app.panels?.labelOf?.(sym) || ticker(sym).replace(/\.(NS|BO)$/, "")} · ${pane.cfg.tf}`;
    if (d.kind === "strategy") {
      if (!Array.isArray(res.position)) throw new Error(loc("A strategy's calc() must return `position`: 1 long, 0 flat or -1 short for each bar."));
      const tmp = `community-preview:${Math.random().toString(36).slice(2, 8)}`;
      BY_ID[tmp] = { id: tmp, name: meta.name, inputs: meta.inputs, outputs: [{ key: "position" }], calc: () => res };
      try {
        const settings = Object.fromEntries(Object.entries(meta.strategy || {}).filter(([k]) => STRATEGY_KEYS.includes(k)));
        const st = backtest(bars, { ...settings, ...signalRules(tmp, p) }).stats;
        body.innerHTML = `<div class="ipc-where">${esc(where)}, ${esc(loc("the last {n} bars", { n: bars.length.toLocaleString(lang) }))}</div><div class="ipc-grid">${statsRows({ netPct: st.netProfitPct, trades: st.totalTrades, winPct: st.winRatePct, maxDrawdownPct: st.maxDrawdownPct, profitFactor: st.profitFactor })}</div>`;
      } finally {
        delete BY_ID[tmp];
      }
      return;
    }
    body.innerHTML = `<div class="ipc-where">${esc(where)}</div>${sparkSvg(bars, res, meta)}`;
  } catch (e) {
    body.innerHTML = `<span class="down">${esc(loc(e.message))}</span>`;
  } finally {
    box.stop("Preview done.");
  }
}

// The last 160 bars as lines: the outputs in their colours, with the price behind them when the
// script draws on the price chart, and its levels dashed when it has a pane of its own.
function sparkSvg(bars, res, meta) {
  const N = Math.min(160, bars.length), from = bars.length - N, W = 560, H = 120, pad = 6;
  const series = meta.outputs.filter((o) => !o.hidden && Array.isArray(res[o.key])).map((o) => ({ color: o.color, kind: o.kind, v: res[o.key].slice(from, from + N) }));
  const price = meta.overlay ? bars.slice(from).map((b) => b.close) : null;
  const all = [...series.flatMap((s) => s.v), ...(price || []), ...(meta.overlay ? [] : meta.levels || [])].filter(Number.isFinite);
  if (!all.length) return `<span class="muted">${loc("Nothing to draw on these bars yet.")}</span>`;
  let lo = Math.min(...all), hi = Math.max(...all);
  if (hi === lo) (hi += 1), (lo -= 1);
  const x = (i) => pad + (i / Math.max(1, N - 1)) * (W - 2 * pad);
  const y = (v) => pad + (1 - (v - lo) / (hi - lo)) * (H - 2 * pad);
  const path = (v) => {
    let d = "", pen = false;
    v.forEach((val, i) => {
      if (!Number.isFinite(val)) return (pen = false);
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)} ${y(val).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const levels = meta.overlay ? "" : (meta.levels || []).map((l) => `<line x1="${pad}" x2="${W - pad}" y1="${y(l)}" y2="${y(l)}" class="lvl"/>`).join("");
  const priceLine = price ? `<path d="${path(price)}" class="px"/>` : "";
  const lines = series.map((s) => (s.kind === "histogram"
    ? s.v.map((v, i) => (Number.isFinite(v) ? `<rect x="${(x(i) - 1).toFixed(1)}" width="2" y="${Math.min(y(v), y(Math.max(lo, Math.min(hi, 0)))).toFixed(1)}" height="${Math.abs(y(v) - y(Math.max(lo, Math.min(hi, 0)))).toFixed(1)}" fill="${esc(s.color)}"/>` : "")).join("")
    : `<path d="${path(s.v)}" stroke="${esc(s.color)}"/>`)).join("");
  return `<svg class="ipc-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(loc("Preview on this chart"))}">${levels}${priceLine}${lines}</svg>`;
}

// ---------- actions ----------
// Adds (or updates) a library script, starts it in its sandbox and puts it to use.
export async function installScript(app, id) {
  const entry = await api.post("/api/community", { id });
  app.communityList = [entry, ...(app.communityList || []).filter((c) => c.id !== id)];
  await app.startCommunity(entry);
  const err = app.communityErrors?.[`community:${id}`];
  if (err) throw new Error(err);
  return entry;
}

export function useScript(app, id) {
  const full = `community:${id}`;
  const d = BY_ID[full];
  if (!d) return app.toast(esc(app.communityErrors?.[full] || loc("That script isn't ready.")), "err");
  if (d.strategy) {
    app.closeModal();
    return app.panels.loadStrategy(`cs:${full}`);
  }
  app.active.addIndicator(full);
  app.toast(loc("Added {name}", { name: esc(d.name) }));
}

export async function removeScript(app, id) {
  const c = installedMap(app).get(id);
  if (!(await ask(loc("Remove {name}? It's also taken off any chart that shows it.", { name: c?.name || id }), { ok: loc("Remove"), danger: true }))) return false;
  await app.removeCommunity(id);
  app.toast(loc("Removed {name}", { name: esc(c?.name || id) }));
  return true;
}

// The details of one script: the library's entry with its code (fetched through the server and
// checked against its fingerprint), or, for one no longer in the library, the copy you have.
export async function loadDetail(app, id) {
  const data = await loadLibrary(app);
  const lib = data.scripts.find((e) => e.id === id) || null;
  const mine = installedMap(app).get(id);
  if (!lib) return mine ? { ...mine, lib: null, likes: 0 } : null;
  try {
    const full = await api.get(`/api/community/library/${encodeURIComponent(id)}`);
    return { ...lib, code: full.code, lib };
  } catch (e) {
    if (mine) return { ...lib, ...mine, lib, likes: lib.likes, codeError: e.message };
    throw e;
  }
}
