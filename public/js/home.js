// OpenWick home page for the country picked in the top bar: search, market summary tiles, that
// country's movers, breadth and sectors, crypto movers, news and calendar.
import { api, esc, fmtPct, fmtPriceOf } from "./api.js";
import { $, chartUrl, pageUrl, cls, mountSite, onThemeChange, wireSearch, ago, badge } from "./site.js";
import { breadthHtml, indexMembers, rowsOf, groupOf, slugOf } from "./breadth.js";
import { country, countryCode, home } from "./country.js";
import { loc, lang } from "./i18n.js";
import { sectorName } from "./sector-names.js";
import { recentSymbols } from "./sym-search.js";
import { trackVisit, visitFrom } from "./last-visit.js";
import { movesSince } from "./big-moves.js";
import { openDailyMoveCard } from "./move-card.js";
import { homePicture, homePainting } from "./home-picture.js";
import { reportsWithin } from "./company-dates.js";
import { learnHref, preferredWiki, titleText } from "./learn-link.js";

// Your own photo in place of the painting, if you picked one (Settings → Appearance).
const myPicture = homePicture();
const painting = homePainting();
if (myPicture) {
  const art = document.querySelector(".hero-art");
  art.style.backgroundImage = `url("${myPicture}")`;
  art.classList.add("mine");
  document.querySelector(".art-credit")?.remove();
} else if (painting.id !== "tulips") {
  // Another painting takes the tulips' place: fading into the page in the dark theme, a framed print
  // in the light one (site.css).
  const art = document.querySelector(".hero-art");
  art.style.backgroundImage = `url("${painting.img}")`;
  art.classList.add("painting");
  if (painting.bright) art.classList.add("bright");
}

await mountSite("home");
if (!myPicture && painting.id !== "tulips") {
  const credit = document.querySelector(".art-credit");
  if (credit) {
    credit.href = painting.page;
    credit.innerHTML = `<b>${esc(loc(painting.title))}</b><span>${esc(loc(painting.note))}</span>`;
  }
}
onThemeChange(() => drawTiles());
wireSearch($("#heroQ"), $("#heroResults"));
const H = home(), C = country(), INDIA = countryCode() === "IN";
$("#chips").innerHTML = H.chips.map(([l, s]) => `<a href="${chartUrl(s)}">${esc(l)}</a>`).join("");
$("#heroQ").placeholder = loc("Search a stock, index or coin: {examples}", { examples: H.placeholder });
$("#stocksHead").textContent = loc(H.stocksHead);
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

// ---------- market summary tiles with sparklines ----------
const TILES = H.tiles;
const spark = {};
let tileQuotes = {};
function sparkSvg(closes, up) {
  // A line needs two points (a market that has only just opened can have one).
  closes = (closes || []).filter(Number.isFinite);
  if (closes.length < 2) return "<svg></svg>";
  const w = 160, h = 44, min = Math.min(...closes), max = Math.max(...closes);
  const pts = closes.map((c, i) => `${((i / (closes.length - 1)) * w).toFixed(1)},${(h - 3 - ((c - min) / (max - min || 1)) * (h - 6)).toFixed(1)}`);
  const col = getComputedStyle(document.documentElement).getPropertyValue(up ? "--up" : "--down").trim();
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs><linearGradient id="g${up ? 1 : 0}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity="0.28"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs><path d="M0,${h} L${pts.join(" L")} L${w},${h}Z" fill="url(#g${up ? 1 : 0})" stroke="none"/><polyline points="${pts.join(" ")}" fill="none" stroke="${col}" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>`;
}
function drawTiles() {
  $("#tiles").innerHTML = TILES.map(([name, sym]) => {
    const q = tileQuotes[sym] || {};
    const closes = spark[sym];
    const pct = q.changePct;
    const up = pct != null ? pct >= 0 : closes ? closes.at(-1) >= closes[0] : true;
    return `<a class="tile" href="${pageUrl(sym)}"><div class="nm">${esc(name)}</div><div class="tile-q"><span class="px">${fmtPriceOf(sym, q.price ?? closes?.at(-1))}</span><span class="ch ${cls(pct)}">${fmtPct(pct)}</span></div>${sparkSvg(closes, up)}</a>`;
  }).join("");
}
async function loadTiles() {
  drawTiles();
  try {
    tileQuotes = await api.quotes(TILES.map((t) => t[1]));
    drawTiles();
  } catch { /* tiles stay empty */ }
  await Promise.all(TILES.map(async ([, sym]) => {
    try {
      const r = await api.candles(sym, "1D", 60);
      spark[sym] = r.candles.map((c) => c.close);
    } catch { /* no sparkline */ }
  }));
  drawTiles();
}

// ---------- your watchlist, as a compact list ----------
// Slim rows (logo, name, price, today's move as a pill) flowing into columns. Folded it shows the
// first few; "Show all" opens the whole list in place, scrolling inside its box when it's long.
// The switch picks the list (remembered on this computer only, so the chart page keeps its own).
const WL_FOLDED = 9;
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
// The last 8 symbols opened on their own page or on the chart (kept on this computer by
// sym-search.js), with today's prices. Hidden until there is one.
const RV = 8;
const rv = { quotes: {} };
const rvSymbols = () => recentSymbols().slice(0, RV).map((r) => r.symbol);
function drawRecent() {
  const list = recentSymbols().slice(0, RV);
  $("#rvBlock").hidden = !list.length;
  $("#rvRows").innerHTML = list.map((r) => {
    const q = rv.quotes[r.symbol] || {};
    const label = q.label || r.symbol.split(":").pop().replace(/\.(NS|BO)$/, "");
    const sub = r.name && r.name !== label ? r.name : q.title && q.title !== label ? q.title : r.exchange || "";
    return `<a class="rv-card" href="${esc(pageUrl(r.symbol))}" title="${esc(sub || label)}"><b class="rv-tk">${esc(label)}</b><span class="rv-q"><span class="rv-px">${fmtPriceOf(r.symbol, q.price)}</span><span class="rv-ch ${cls(q.changePct)}">${fmtPct(q.changePct)}</span></span><span class="rv-nm">${esc(sub)}</span></a>`;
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
  $("#upList").textContent = $("#downList").textContent = label;
  const q = pick ? `&index=${encodeURIComponent(pick.slug)}` : "";
  $("#upMore").href = `/movers?tab=gainers${q}`;
  $("#downMore").href = `/movers?tab=losers${q}`;
}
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
  if (!again) skeleton(["#nseUp", "#nseDown", "#sectors"]);
  let all = [];
  try {
    all = await api.get(`/api/screener?universe=${H.universe}`);
    $("#breadth").innerHTML = breadthHtml(all);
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
  skeleton(["#coinsTop", "#coinsUp", "#coinsDown"]);
  try {
    const rows = (await api.get("/api/screener?universe=crypto500")).filter((r) => r.price != null && r.changePct != null);
    const top = [...rows].sort((a, b) => (a.rank || 1e9) - (b.rank || 1e9)).slice(0, 8);
    const liquid = rows.filter((r) => (r.volume || 0) > 2e6);
    const sorted = [...liquid].sort((a, b) => b.changePct - a.changePct);
    $("#coinsTop").innerHTML = top.map((r) => listRow(r.symbol, r.ticker, r.name, r.price, r.changePct)).join("");
    $("#coinsUp").innerHTML = sorted.slice(0, 8).map((r) => listRow(r.symbol, r.ticker, r.name, r.price, r.changePct)).join("");
    $("#coinsDown").innerHTML = sorted.slice(-8).reverse().map((r) => listRow(r.symbol, r.ticker, r.name, r.price, r.changePct)).join("");
  } catch (e) {
    $("#coinsTop").innerHTML = $("#coinsUp").innerHTML = $("#coinsDown").innerHTML = empty(loc("Crypto prices aren't loading right now ({error}).", { error: e.message }));
  }
}

async function loadNews(box, symbol) {
  try {
    const r = await api.get(`/api/news?symbol=${encodeURIComponent(symbol)}`);
    // The latest headline leads, with its summary; the rest follow as a list.
    $(box).innerHTML = (r.items || []).slice(0, 7).map((n, i) =>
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
    $("#calendar").innerHTML = rows.slice(0, 9).map((r) => {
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
loadCrypto();
loadNews("#newsIndia", H.news);
loadNews("#news", "crypto");
loadCalendar();
loadEarnings();
setInterval(async () => {
  try {
    tileQuotes = await api.quotes(TILES.map((t) => t[1]));
    drawTiles();
  } catch { /* keep the last prices */ }
  refreshWatchlist();
  refreshRecent();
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
