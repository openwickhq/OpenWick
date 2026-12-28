// OpenWick home page for the country picked in the top bar: search, a market summary strip, that
// country's movers, breadth and sectors, crypto movers, news and calendar.
import { api, esc, fmtPct, fmtPriceOf } from "./api.js";
import { $, chartUrl, pageUrl, cls, mountSite, wireSearch, ago, badge, onThemeChange, fmtCap } from "./site.js";
import { breadthStats, indexMembers, rowsOf, groupOf, slugOf } from "./breadth.js";
import { country, countryCode, home, PICKS } from "./country.js";
import { exchangeStatus } from "./market-status.js";
import { loc, lang } from "./i18n.js";
import { sectorName } from "./sector-names.js";
import { recentSymbols } from "./sym-search.js";
import { symMark } from "./sym-mark.js";
import { countryOf } from "../lib/markets.js";
import { trackVisit, visitFrom } from "./last-visit.js";
import { movesSince } from "./big-moves.js";
import { openDailyMoveCard } from "./move-card.js";
import { homePicture, homePainting, paintingPicked } from "./home-picture.js";
import { reportsWithin } from "./company-dates.js";
import { learnHref, preferredWiki, titleText } from "./learn-link.js";

// The painting beside the headline (Settings → Appearance), or your own photo in its place. With
// none picked it follows the theme: the Sierra Nevada in light themes, the Pearl Earring in dark ones.
const myPicture = homePicture();
function hangPainting(base) {
  const art = document.querySelector(".hero-art"), box = document.querySelector(".dk-art");
  if (myPicture) {
    box.style.setProperty("--art", `url("${myPicture}")`);
    art.classList.add("mine");
    document.querySelector(".art-credit")?.remove();
    return null;
  }
  const painting = homePainting(base);
  box.style.setProperty("--art", `url("${painting.img}")`);
  art.classList.toggle("bright", !!painting.bright);
  return painting;
}
function labelPainting(painting) {
  const credit = document.querySelector(".art-credit");
  if (!painting || !credit) return;
  credit.href = painting.page;
  credit.innerHTML = `<b>${esc(loc(painting.title))}</b><span>${esc(loc(painting.note))}</span>`;
}
hangPainting();

await mountSite("home");
labelPainting(hangPainting());
onThemeChange((base) => !myPicture && !paintingPicked() && labelPainting(hangPainting(base)));
wireSearch($("#heroQ"), $("#heroResults"));
const H = home(), C = country(), INDIA = countryCode() === "IN";
$("#chips").innerHTML = H.chips.map(([l, s]) => `<a href="${chartUrl(s)}">${esc(l)}</a>`).join("");
$("#heroQ").placeholder = loc("Search a stock, index or coin: {examples}", { examples: H.placeholder });
document.querySelectorAll("[data-list]").forEach((el) => (el.textContent = loc(C.list)));
$("#newsHead").textContent = loc(H.marketsHead);
$("#newsSources").textContent = H.newsSources;
$("#calHead").textContent = loc(H.calendar);
$("#calNote").textContent = loc(H.calendarNote);

// ---------- version ----------
// Small, above the headline: green when this is the newest release on GitHub, grey when a newer one is
// out (or GitHub can't be asked). It opens What's new.
api.get("/api/version").then((v) => {
  const el = $("#heroVer");
  if (!v?.version) return;
  el.classList.add(v.status === "latest" ? "live" : "old");
  el.title = v.status === "latest" ? loc("The newest version") : v.status === "old" ? loc("Version {latest} is out", { latest: v.latest }) : loc("GitHub couldn't be reached to check for a newer version");
  el.innerHTML = `<span class="hv-dot"></span><b>v${esc(v.version)}</b><span class="hv-sep">·</span><span>${esc(v.status === "old" ? loc("Version {latest} is out", { latest: v.latest }) : loc("What's new"))}</span>`;
  el.hidden = false;
}).catch(() => {});

// ---------- weekly review ----------
// From Saturday to Monday, a line beside the version that opens /review, until it's been opened.
const reviewSeen = Number(localStorage.getItem("ow.reviewSeen")) || 0;
if ([6, 0, 1].includes(new Date().getDay()) && Date.now() - reviewSeen > 3 * 86400e3) $("#heroWeek").hidden = false;

// ---------- market summary, a rolling strip under the top bar ----------
// The list is written twice so the strip can loop without a gap; the copy is hidden from screen
// readers and the keyboard. Later refreshes only change the numbers, so the strip never jumps.
const TILES = H.tiles;
let tileQuotes = {};
function drawTicker() {
  const item = ([name, sym], copy) => `<a class="tk-i" href="${pageUrl(sym)}" data-sym="${esc(sym)}"${copy ? ' tabindex="-1"' : ""}><span class="tk-n">${esc(name)}</span><span class="tk-p"></span><span class="ch"></span></a>`;
  const track = $("#ticker");
  track.innerHTML = `<div class="tk-set">${TILES.map((t) => item(t)).join("")}</div><div class="tk-set" aria-hidden="true">${TILES.map((t) => item(t, true)).join("")}</div>`;
  track.style.setProperty("--tk-time", `${Math.max(30, TILES.length * 6)}s`);
}
function fillTicker() {
  for (const el of document.querySelectorAll("#ticker .tk-i")) {
    const q = tileQuotes[el.dataset.sym] || {};
    el.querySelector(".tk-p").textContent = fmtPriceOf(el.dataset.sym, q.price);
    const ch = el.querySelector(".ch");
    ch.className = `ch ${cls(q.changePct)}`;
    ch.textContent = fmtPct(q.changePct);
  }
}
async function loadTiles() {
  drawTicker();
  fillTicker();
  try {
    tileQuotes = await api.quotes(TILES.map((t) => t[1]));
    fillTicker();
  } catch { /* the strip keeps its dashes */ }
}

// ---------- your watchlist, as a compact list ----------
// Slim rows (logo, name, price, today's move as a pill) flowing into columns. Folded it shows the
// first few; "Show all" opens the whole list in place, scrolling inside its box when it's long.
// The switch picks the list (remembered on this computer only, so the chart page keeps its own).
const WL_FOLDED = 10;
const wl = { lists: {}, name: null, quotes: {}, open: false };
const allSymbols = () => (wl.lists[wl.name] || []).filter((s) => !s.startsWith("###"));
const shownSymbols = () => (wl.open ? allSymbols() : allSymbols().slice(0, WL_FOLDED));
function drawWatchlist() {
  const names = Object.keys(wl.lists);
  $("#wlLists").innerHTML = names.length > 1 ? names.map((n) => `<button data-l="${esc(n)}" class="${n === wl.name ? "active" : ""}">${esc(n)}</button>`).join("") : "";
  const all = allSymbols(), syms = shownSymbols();
  if (!all.length) {
    $("#wlSum").textContent = "";
    $("#wlRows").innerHTML = `<div class="hw-empty">${loc("Nothing here yet. Tap the star on any stock, index or coin to add it, and it shows up here.")}</div>`;
    $("#wlMore").innerHTML = "";
    return;
  }
  const moves = all.map((s) => wl.quotes[s]?.changePct).filter((v) => v != null);
  const up = moves.filter((v) => v > 0).length, down = moves.filter((v) => v < 0).length;
  $("#wlSum").textContent = loc(all.length === 1 ? "1 symbol" : "{n} symbols", { n: all.length }) + (moves.length ? ` · ${loc("{n} up", { n: up })} · ${loc("{n} down", { n: down })}` : "");
  $("#wlRows").classList.toggle("open", wl.open);
  $("#wlRows").innerHTML = syms.map((s) => {
    const q = wl.quotes[s] || {};
    const label = q.label || s.split(":").pop().replace(/\.(NS|BO)$/, "");
    const sub = q.title && q.title !== label ? q.title : q.market || "";
    return `<a class="hw-row" href="${esc(pageUrl(s))}">${badge(s, label)}<span class="hw-name"><b>${esc(label)}</b><small>${esc(sub)}</small></span><span class="hw-px">${fmtPriceOf(s, q.price)}</span><span class="hw-ch ${cls(q.changePct)}">${fmtPct(q.changePct)}</span></a>`;
  }).join("");
  $("#wlMore").innerHTML = all.length > WL_FOLDED ? `<button class="hw-toggle">${wl.open ? loc("Show less") : loc("Show all {n}", { n: all.length })}</button>` : "";
}
async function loadWatchlist() {
  try {
    const st = (await api.get("/api/state")) || {};
    wl.lists = st.watchlists || {};
    const saved = localStorage.getItem("ow.homeWatchlist");
    wl.name = wl.lists[saved] ? saved : wl.lists[st.activeWatchlist] ? st.activeWatchlist : Object.keys(wl.lists)[0] || null;
  } catch {
    wl.lists = {};
  }
  await refreshWatchlist();
}
// Prices for every symbol of the list (one request, up to 600), so the up / down count covers all.
async function refreshWatchlist() {
  drawWatchlist();
  const syms = allSymbols();
  if (!syms.length) return;
  try {
    Object.assign(wl.quotes, await api.quotes(syms.slice(0, 600)));
    drawWatchlist();
  } catch { /* keep the last prices */ }
}
// ---------- since you were last here ----------
// The unusual daily moves (big-moves.js movesSince) of the symbols in all your watchlists since your
// last visit (last-visit.js), biggest first. Hidden on a first visit, and when nothing moved much.
const SINCE_MAX = 60, SINCE_SHOWN = 6;
async function loadSince() {
  const from = visitFrom(trackVisit());
  if (from == null) return;
  const syms = [...new Set(Object.values(wl.lists).flat().filter((s) => typeof s === "string" && !s.startsWith("###")))].slice(0, SINCE_MAX);
  const bars = {};
  for (let k = 0; k < syms.length; k += 6)
    await Promise.all(syms.slice(k, k + 6).map((s) => api.candles(s, "1D", 120).then((r) => { bars[s] = r.candles; }, () => {})));
  const moves = movesSince(bars, from);
  $("#sinceBlock").hidden = !moves.length;
  if (!moves.length) return;
  $("#sinceWhen").textContent = new Date(from * 1000).toLocaleDateString(lang, { weekday: "short", day: "numeric", month: "short" });
  const day = (t) => new Date(t * 1000).toLocaleDateString(lang, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  $("#sinceRows").innerHTML = moves.slice(0, SINCE_SHOWN).map((m) => {
    const label = wl.quotes[m.symbol]?.label || m.symbol.split(":").pop().replace(/\.(NS|BO)$/, "");
    return `<div class="hw-row sn-row"><a class="sn-sym" href="${esc(pageUrl(m.symbol))}">${badge(m.symbol, label)}<span class="hw-name"><b>${esc(label)}</b><small>${esc(day(m.time))} · ${esc(loc("{x}× its usual move", { x: m.x.toFixed(1) }))}</small></span></a><span class="hw-ch ${cls(m.pct)}">${fmtPct(m.pct)}</span><button class="why-btn" data-why="${esc(m.symbol)}" data-label="${esc(label)}" data-t="${m.time}" title="${esc(loc("Why did it move?"))}">${esc(loc("Why?"))}</button></div>`;
  }).join("");
  $("#sinceMore").textContent = moves.length > SINCE_SHOWN ? loc("and {n} more", { n: moves.length - SINCE_SHOWN }) : "";
}
$("#sinceRows").onclick = (e) => {
  const b = e.target.closest("[data-why]");
  if (!b) return;
  const r = b.getBoundingClientRect();
  openDailyMoveCard({ symbol: b.dataset.why, label: b.dataset.label }, Number(b.dataset.t), r.right - 300, r.bottom + 24);
};

$("#wlLists").onclick = (e) => {
  const n = e.target.closest("[data-l]")?.dataset.l;
  if (!n || n === wl.name) return;
  wl.name = n;
  wl.open = false;
  localStorage.setItem("ow.homeWatchlist", n);
  refreshWatchlist();
};
$("#wlMore").onclick = (e) => {
  if (!e.target.closest(".hw-toggle")) return;
  wl.open = !wl.open;
  drawWatchlist();
  if (!wl.open) $("#wlBlock").scrollIntoView({ block: "nearest" });
};

// ---------- recently viewed ----------
// The last stocks opened on their own page or on the chart (kept on this computer by sym-search.js, up
// to 24; indices, coins and currencies are left out), in up to two lines under the search: the logo,
// the symbol and today's move. It takes the popular picks' place once there is one; what doesn't fit
// in two lines is cut off.
const RV = 16;
const rv = { quotes: {} };
const isStock = (s) => !symMark(s) && !!countryOf(s) && countryOf(s).code !== "CRYPTO" && (rv.quotes[s]?.kind ?? "stock") === "stock";
const recentStocks = () => recentSymbols().filter((r) => isStock(r.symbol)).slice(0, RV);
const rvSymbols = () => recentStocks().map((r) => r.symbol);
function drawRecent() {
  const list = recentStocks();
  $("#rvBlock").hidden = !list.length;
  $("#chips").hidden = !!list.length;
  $("#rvRows").innerHTML = list.map((r) => {
    const q = rv.quotes[r.symbol] || {};
    const label = q.label || r.symbol.split(":").pop().replace(/\.(NS|BO)$/, "");
    const name = q.title || r.name || label;
    const shown = /^\d/.test(label) ? name : label; // 7203.T reads as Toyota Motor Corporation
    return `<a class="rv-i" href="${esc(pageUrl(r.symbol))}" title="${esc(`${label} · ${name}`)}">${badge(r.symbol, shown.toUpperCase())}<b>${esc(shown)}</b><span class="rv-ch ${cls(q.changePct)}">${fmtPct(q.changePct)}</span></a>`;
  }).join("");
}
async function refreshRecent() {
  drawRecent();
  const syms = rvSymbols();
  if (!syms.length) return;
  try {
    Object.assign(rv.quotes, await api.quotes(syms));
    drawRecent();
  } catch { /* keep the last prices */ }
}
// Back from a stock page (the browser may show this page from its cache) or a change in another tab.
window.addEventListener("pageshow", (e) => e.persisted && refreshRecent());
window.addEventListener("storage", (e) => e.key === "ow.recentSymbols" && refreshRecent());
// A recent taken out with the × in a search box on this page.
window.addEventListener("ow:recents", drawRecent);

// ---------- market breadth, in short ----------
// The main list's advances and declines as one bar, then four numbers: stocks at a 52-week high and
// low, and the share above their 50- and 200-day averages. The full view is on /breadth.
function breadthMini(rows) {
  const s = breadthStats(rows);
  if (!s.moved.length) return empty(loc("No prices yet."));
  const pctOf = (n, of) => (of ? Math.round((n / of) * 100) : 0);
  const stat = (v, lbl, c = "") => `<div><b class="${c}">${v}</b><small>${lbl}</small></div>`;
  return `<div class="bm-row"><span class="up">${loc("{n} up", { n: s.up })}</span><span class="down">${loc("{n} down", { n: s.down })}</span></div>
    <div class="b-ad-bar"><span class="u" style="flex:${s.up}"></span><span class="f" style="flex:${s.flat}"></span><span class="d" style="flex:${s.down}"></span></div>
    <div class="bm-stats">${stat(s.highs, loc("At 52-week high"), "up")}${stat(s.lows, loc("At 52-week low"), "down")}${stat(`${pctOf(s.a50.n, s.a50.of)}%`, loc("Above 50-day average"))}${stat(`${pctOf(s.a200.n, s.a200.of)}%`, loc("Above 200-day average"))}</div>`;
}

// ---------- markets now ----------
// Each stock market, open or closed (when that changes is in the row's tooltip, market-status.js),
// then crypto.
function drawMarkets() {
  const row = (name, open, text) => `<div class="mk" title="${esc(text)}"><span class="mk-dot${open ? " open" : ""}"></span><b>${esc(name)}</b><small class="${open ? "open" : ""}">${esc(loc(open ? "Open" : "Closed"))}</small></div>`;
  $("#mkts").innerHTML = PICKS.map((c) => {
    const st = exchangeStatus(c.ex);
    return row(loc(c.name), st.open, st.text);
  }).join("") + row(loc("Crypto"), true, loc("Open 24/7"));
}
drawMarkets();
setInterval(drawMarkets, 60e3);

// ---------- lists ----------
const listRow = (sym, title, sub, price, pct) =>
  `<a href="${pageUrl(sym)}">${badge(sym, title)}<span class="s"><b>${esc(title)}</b><span>${esc(sub || "")}</span></span><span class="p">${fmtPriceOf(sym, price)}</span><span class="c ${cls(pct)}">${fmtPct(pct)}</span></a>`;
const empty = (msg) => `<div class="empty">${esc(msg)}</div>`;
const skeleton = (ids) => ids.forEach((id) => ($(id).innerHTML = '<div class="skeleton"></div>'));

// Sector moves for a country without sector indices: the main list grouped by sector, each
// sector's move weighted by market cap.
function sectorMoves(all) {
  const by = {};
  for (const r of all) {
    if (r.changePct == null || !r.sector || r.sector === "Other") continue;
    const g = (by[r.sector] ||= { w: 0, s: 0, n: 0 });
    const w = r.marketCap > 0 ? r.marketCap : 1;
    g.w += w; g.s += w * r.changePct; g.n++;
  }
  return Object.entries(by).filter(([, g]) => g.n >= 2).map(([name, g]) => ({ ticker: name, changePct: g.s / g.w, href: `/movers?tab=sectors` }));
}
// ---------- the country's gainers and losers ----------
// From the main list, or from one of its broad-market indices picked above them (NIFTY 50, NIFTY 100,
// NIFTY MIDCAP 100…, the S&P 500, Nasdaq-100…). The pick is remembered per country on this computer,
// and "See all" opens the Movers page on the same index.
const MAIN = INDIA ? "NIFTY-500" : "ALL"; // the main list's slug, as on the Movers page
const MV_KEY = `ow.homeIndex.${countryCode()}`;
const mv = { stocks: [], picks: [], index: localStorage.getItem(MV_KEY) || MAIN };
function drawMovers() {
  const pick = mv.index !== MAIN ? mv.picks.find((p) => p.slug === mv.index) : null;
  const label = pick?.name || loc(C.list);
  const rows = rowsOf(mv.stocks, pick).filter((r) => r.changePct != null && r.price != null);
  const up = rows.filter((r) => r.changePct > 0.0001).sort((a, b) => b.changePct - a.changePct).slice(0, 8);
  const down = rows.filter((r) => r.changePct < -0.0001).sort((a, b) => a.changePct - b.changePct).slice(0, 8);
  const none = (msg) => empty(rows.length ? loc(msg, { list: label }) : loc("No prices yet."));
  $("#nseUp").innerHTML = up.map((r) => listRow(r.symbol, r.ticker, r.name, r.price, r.changePct)).join("") || none("No {list} stock is up today.");
  $("#nseDown").innerHTML = down.map((r) => listRow(r.symbol, r.ticker, r.name, r.price, r.changePct)).join("") || none("No {list} stock is down today.");
  // Volume: the most traded by value, and the stocks at 3 times their usual volume or more.
  const active = rows.filter((r) => r.valueTraded > 0).sort((a, b) => b.valueTraded - a.valueTraded).slice(0, 8);
  const shock = rows.filter((r) => r.relVol >= 3).sort((a, b) => b.relVol - a.relVol).slice(0, 8);
  $("#mvActive").innerHTML = active.map((r) => listRow(r.symbol, r.ticker, loc("{value} traded", { value: fmtCap(r.valueTraded, C.cur) }), r.price, r.changePct)).join("") || none("No volume figures yet.");
  $("#mvShock").innerHTML = shock.map((r) => listRow(r.symbol, r.ticker, loc("{x}× usual volume", { x: r.relVol.toFixed(1) }), r.price, r.changePct)).join("")
    || (rows.some((r) => r.relVol != null) ? none("No {list} stock is trading 3 times its usual volume.") : empty(loc("Usual volumes are still loading. Try again in a minute or two.")));
  document.querySelectorAll("#india [data-list]").forEach((el) => (el.textContent = label));
  mv.query = pick ? `&index=${encodeURIComponent(pick.slug)}` : "";
  drawMoversLink();
}
// Movers' tabs: the country's stocks, crypto, or its sectors. The pick is remembered on this computer.
const MV_TAB = "ow.homeMovers";
mv.tab = ["stocks", "volume", "crypto", "sectors"].includes(localStorage.getItem(MV_TAB)) ? localStorage.getItem(MV_TAB) : "stocks";
function drawMoversLink() {
  const a = $("#mvMore");
  a.href = mv.tab === "crypto" ? "/crypto" : mv.tab === "sectors" ? "/movers?tab=sectors" : `/movers?tab=${mv.tab === "volume" ? "active" : "gainers"}${mv.query || ""}`;
  a.querySelector("span").textContent = mv.tab === "crypto" ? loc("All coins") : loc("All movers");
}
function showMoversTab(t) {
  mv.tab = t;
  for (const b of document.querySelectorAll("#mvTabs [data-t]")) {
    b.classList.toggle("active", b.dataset.t === t);
    b.setAttribute("aria-selected", String(b.dataset.t === t));
  }
  for (const p of document.querySelectorAll("#india .mv-pane")) p.hidden = p.dataset.p !== t;
  $("#mvPick").classList.toggle("off", t !== "stocks" && t !== "volume");
  drawMoversLink();
}
$("#mvTabs").onclick = (e) => {
  const t = e.target.closest("[data-t]")?.dataset.t;
  if (!t) return;
  localStorage.setItem(MV_TAB, t);
  showMoversTab(t);
};
showMoversTab(mv.tab);
// The broad-market indices whose members are known; the picker shows only when there are two or more.
async function loadMoverPicks() {
  if (mv.picks.length) return;
  try {
    const members = await indexMembers();
    const main = members.find((m) => m.all) || members.find((m) => slugOf(m.name) === MAIN);
    const rest = members.filter((m) => m !== main && !m.all && groupOf(m.name) === "broad");
    mv.picks = [...(main ? [{ ...main, slug: MAIN }] : []), ...rest.map((m) => ({ ...m, slug: slugOf(m.name) }))];
  } catch {
    mv.picks = [];
  }
  if (!mv.picks.some((p) => p.slug === mv.index)) mv.index = MAIN;
  $("#mvIndex").innerHTML = mv.picks.map((p) => `<option value="${esc(p.slug)}">${esc(p.name)}</option>`).join("");
  $("#mvIndex").value = mv.index;
  $("#mvPick").hidden = mv.picks.length < 2;
  drawMovers();
}
$("#mvIndex").onchange = (e) => {
  mv.index = e.target.value;
  localStorage.setItem(MV_KEY, mv.index);
  drawMovers();
};

async function loadIndia() {
  const again = mv.stocks.length > 0; // a refresh: keep what's shown if it fails
  if (!again) skeleton(["#nseUp", "#nseDown", "#mvActive", "#mvShock", "#sectors"]);
  let all = [];
  try {
    all = await api.get(`/api/screener?universe=${H.universe}`);
    $("#breadth").innerHTML = breadthMini(all);
    mv.stocks = all;
    drawMovers();
    loadMoverPicks();
  } catch (e) {
    if (again) return;
    $("#breadth").innerHTML = empty(loc("Breadth isn't available right now ({error}).", { error: e.message }));
    $("#nseUp").innerHTML = $("#nseDown").innerHTML = empty(loc("Prices aren't loading right now ({error}).", { error: e.message }));
  }
  try {
    const SECTORS = ["NIFTY BANK", "NIFTY IT", "NIFTY AUTO", "NIFTY PHARMA", "NIFTY FMCG", "NIFTY METAL", "NIFTY REALTY", "NIFTY ENERGY", "NIFTY PSU BANK", "NIFTY INFRA", "NIFTY FINANCIAL SERVICES", "NIFTY MNC", "NIFTY CONSUMPTION", "NIFTY PSE"];
    const rows = INDIA ? (await api.get("/api/screener?universe=indices")).filter((r) => SECTORS.includes(r.ticker) && r.changePct != null) : sectorMoves(all);
    rows.sort((a, b) => b.changePct - a.changePct);
    const max = Math.max(1, ...rows.map((r) => Math.abs(r.changePct)));
    $("#sectors").innerHTML = rows.map((r) => {
      const w = (Math.abs(r.changePct) / max) * 50;
      const col = r.changePct >= 0 ? "var(--up)" : "var(--down)";
      const pos = r.changePct >= 0 ? `left:50%;width:${w}%` : `left:${50 - w}%;width:${w}%`;
      return `<a href="${r.href || pageUrl(r.symbol)}"><span class="nm">${esc(INDIA ? r.ticker.replace(/^NIFTY /, "") : sectorName(r.ticker))}</span><span class="track"><span class="fill" style="${pos};background:${col}"></span></span><span class="v ${cls(r.changePct)}">${fmtPct(r.changePct)}</span></a>`;
    }).join("") || empty(loc("No sector prices yet."));
  } catch (e) {
    if (again) return;
    $("#sectors").innerHTML = empty(loc("Sector prices aren't loading right now ({error}).", { error: e.message }));
  }
}

async function loadCrypto() {
  skeleton(["#coinsUp", "#coinsDown"]);
  try {
    const rows = (await api.get("/api/screener?universe=crypto500")).filter((r) => r.price != null && r.changePct != null);
    const liquid = rows.filter((r) => (r.volume || 0) > 2e6);
    const sorted = [...liquid].sort((a, b) => b.changePct - a.changePct);
    $("#coinsUp").innerHTML = sorted.slice(0, 8).map((r) => listRow(r.symbol, r.ticker, r.name, r.price, r.changePct)).join("");
    $("#coinsDown").innerHTML = sorted.slice(-8).reverse().map((r) => listRow(r.symbol, r.ticker, r.name, r.price, r.changePct)).join("");
  } catch (e) {
    $("#coinsUp").innerHTML = $("#coinsDown").innerHTML = empty(loc("Crypto prices aren't loading right now ({error}).", { error: e.message }));
  }
}

async function loadNews(box, symbol) {
  try {
    const r = await api.get(`/api/news?symbol=${encodeURIComponent(symbol)}`);
    // The latest headline leads, with its summary; the rest follow as a list.
    $(box).innerHTML = (r.items || []).slice(0, 5).map((n, i) =>
      `<a href="${esc(n.url)}" target="_blank" rel="noopener" class="${i ? "" : "lead"}"><span>${esc(n.source || "")}${n.time ? ` · ${esc(ago(n.time))}` : ""}</span><b>${esc(n.title)}</b>${!i && n.summary ? `<p>${esc(n.summary)}</p>` : ""}</a>`,
    ).join("") || empty(loc("No headlines right now."));
  } catch (e) {
    $(box).innerHTML = empty(loc("News isn't loading right now ({error}).", { error: e.message }));
  }
}

// ---------- earnings this week ----------
// Reports due in the next 7 days among the stocks of all your watchlists and your holdings
// (lib/company-dates.js), soonest first. Hidden when none is due.
const holdingSym = (s) => (String(s).includes(":") ? String(s) : `YAHOO:${s}.NS`); // bare tickers are Indian (lib/phone-data.js)
async function loadEarnings() {
  try {
    const [st, pf] = await Promise.all([api.get("/api/state").catch(() => ({})), api.get("/api/portfolio").catch(() => ({}))]);
    const held = new Set((pf?.holdings || []).filter((h) => h?.symbol).map((h) => holdingSym(h.symbol)));
    const syms = new Set(held);
    for (const list of Object.values(st?.watchlists || {})) for (const s of Array.isArray(list) ? list : []) if (!String(s).startsWith("###")) syms.add(String(s));
    if (!syms.size) return;
    const due = reportsWithin(await api.get(`/api/company-dates?symbols=${encodeURIComponent([...syms].slice(0, 300).join(","))}`), 7);
    if (!due.length) return;
    const q = await api.quotes(due.map((r) => r.symbol)).catch(() => ({}));
    const soon = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
    $("#earnSum").textContent = loc(due.length === 1 ? "1 report" : "{n} reports", { n: due.length });
    $("#earnRows").innerHTML = due.map((r) => {
      const d = new Date(`${r.from}T12:00:00Z`);
      const label = q[r.symbol]?.label || r.symbol.split(":").pop().replace(/\.(NS|BO)$/, "");
      const name = q[r.symbol]?.title && q[r.symbol].title !== label ? q[r.symbol].title : "";
      const facts = [soon.format(r.days, "day"), r.estimate ? loc("expected") : "", r.eps != null ? loc("EPS estimate {eps}", { eps: r.eps.toLocaleString(lang, { maximumFractionDigits: 2 }) }) : ""].filter(Boolean).join(" · ");
      return `<a class="ev" href="${esc(pageUrl(r.symbol))}"><span class="dt"><b>${d.toLocaleDateString(lang, { day: "numeric", timeZone: "UTC" })}</b><small>${esc(d.toLocaleDateString(lang, { month: "short", timeZone: "UTC" }))}</small></span><span class="what"><b>${esc(label)}${name ? ` <span class="muted">${esc(name)}</span>` : ""}</b><small>${esc(facts)}</small></span>${held.has(r.symbol) ? `<span class="cc big">${loc("Holding")}</span>` : ""}</a>`;
    }).join("");
    $("#earnBlock").hidden = false;
  } catch {
    /* no dates: the block stays hidden */
  }
}

async function loadCalendar() {
  try {
    const rows = (await api.get(INDIA ? "/api/calendar" : `/api/calendar?country=${countryCode()}`)).filter((r) => r.impact === "High" && Date.parse(r.date) > Date.now() - 6 * 3600e3);
    const BANK = { US: "Fed", GB: "BoE", DE: "ECB", JP: "BoJ", HK: loc("Rates") };
    const KIND = { rbi: "RBI", data: loc("Data"), expiry: INDIA ? "F&O" : loc("Expiry"), market: "NSE", budget: loc("Budget"), bank: BANK[countryCode()] || loc("Rates") };
    // Each event: its date as a small block, what it is, its time and how far off, and its kind.
    const soon = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
    const today = new Date().setHours(0, 0, 0, 0);
    $("#calendar").innerHTML = rows.slice(0, 6).map((r) => {
      const d = new Date(r.date);
      const days = Math.round((new Date(d).setHours(0, 0, 0, 0) - today) / 864e5);
      const time = d.toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" });
      const big = ["rbi", "bank", "budget"].includes(r.kind);
      return `<div class="ev"><span class="dt"><b>${d.toLocaleDateString(lang, { day: "numeric" })}</b><small>${esc(d.toLocaleDateString(lang, { month: "short" }))}</small></span><span class="what"><b>${esc(r.title.replace(/: NIFTY, BANKNIFTY.*/, " (NSE)"))}</b><small>${esc(time)} · ${esc(soon.format(days, "day"))}</small></span><span class="cc${big ? " big" : ""}">${esc(KIND[r.kind] || r.country)}</span></div>`;
    }).join("") || empty(loc("No key events coming up."));
  } catch (e) {
    $("#calendar").innerHTML = empty(/429/.test(e.message) ? loc("The calendar source is busy. It comes back on its own within a few minutes.") : loc("The calendar isn't loading right now ({error}).", { error: e.message }));
  }
}

loadTiles();
refreshRecent();
loadWatchlist().then(loadSince);
loadIndia();
// ---------- world indices ----------
// The world's best-known indices, then Bitcoin: price and today's move, with the country under the
// name (the Markets panel above says which are open). Refreshed with the ticker.
const BY_CODE = Object.fromEntries(PICKS.map((c) => [c.code, c]));
const WORLD = [["US", "S&P 500", "YAHOO:^GSPC"], ["US", "Nasdaq", "YAHOO:^IXIC"], ["GB", "FTSE 100", "YAHOO:^FTSE"],
  ["DE", "DAX", "YAHOO:^GDAXI"], ["JP", "Nikkei 225", "YAHOO:^N225"], ["HK", "Hang Seng", "YAHOO:^HSI"], ["IN", "NIFTY 50", "YAHOO:^NSEI"]]
  .map(([code, name, sym]) => ({ name, sym, c: BY_CODE[code] })).concat({ name: "Bitcoin", sym: "BINANCE:BTCUSDT" });
let worldQuotes = {};
function drawWorld() {
  $("#world").innerHTML = WORLD.map((w) => {
    const q = worldQuotes[w.sym] || {};
    return listRow(w.sym, w.name, w.c ? loc(w.c.name) : loc("Crypto"), q.price, q.changePct);
  }).join("");
}
async function loadWorld() {
  try {
    worldQuotes = await api.quotes(WORLD.map((w) => w.sym));
  } catch { /* keep the last prices */ }
  drawWorld();
}
drawWorld();
loadWorld();

loadCrypto();
loadNews("#newsIndia", H.news);
loadNews("#news", "crypto");
loadCalendar();
loadEarnings();
setInterval(async () => {
  try {
    tileQuotes = await api.quotes(TILES.map((t) => t[1]));
    fillTicker();
  } catch { /* keep the last prices */ }
  refreshWatchlist();
  refreshRecent();
  loadWorld();
}, 15000);
// The country's movers, breadth and sectors once a minute (the server's lists are a minute old at most).
setInterval(() => !document.hidden && loadIndia(), 60e3);

// Learn the basics: a few first articles from Learn's reading list, by their titles in the Wikipedia
// Learn reads (the app's language unless picked there). Hidden when the list can't be had.
const LEARN_PICKS = ["Compound interest", "Inflation", "Diversification (finance)", "Candlestick chart", "Price–earnings ratio", "Exchange-traded fund", "Bitcoin", "Tulip mania"];
(async () => {
  const w = preferredWiki();
  let t;
  try {
    t = await api.get(`/api/learn/topics?w=${w}`);
  } catch {
    return;
  }
  const items = new Map(t.sections.flatMap((s) => s.items).map((it) => [it.en, it]));
  const picks = LEARN_PICKS.map((en) => items.get(en)).filter((it) => it?.title);
  if (picks.length < 4) return;
  $("#learnRow").innerHTML = picks.map((it) => `<a class="learn-chip" href="${esc(learnHref(it.title, { w }))}">${esc(titleText(it.title))}</a>`).join("");
  $("#learnBlock").hidden = false;
})();
