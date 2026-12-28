// Shared top bar for the full pages (home, screener, heatmap, news): logo, search, the Ctrl+K palette,
// page links, light/dark switch and the "Charts" button.
import { api, esc, fmtNum, ticker, logoUrl, logoImg } from "./api.js";
import { loc, locx, lang, LANGS, savedLang, setLang } from "./i18n.js";
import { FILTERS, POPULAR, POPULAR_TITLE, categoryOf, recentSymbols, rememberSymbol, localSearch, forgetSymbol, forgetButton } from "./sym-search.js";
import INDEX_NAMES from "./index-names.js";
import { markBadge } from "./sym-mark.js";
import SYMBOLS from "./symbol-index.js";
import { askText, notice } from "./dialog.js";
import "./selects.js";
import { country, setCountry, PICKS, placeName } from "./country.js";
import { firstRun } from "./first-run.js";
import { exchangeStatus } from "./market-status.js";
import { adoptOld, onThemeChange as onTheme, toggleTheme } from "./theme.js";
import { EXCHANGES, sessionNow, shortName, bigMoney } from "../lib/markets.js";
import { trackVisit } from "./last-visit.js";
import { mountPalette, openPalette, paletteKeys } from "./palette.js";
import { startGlossary } from "./glossary.js";

// The captions the server sends (lib/market-info.js), translated here.
locx("Latest Indian market headlines"); locx("Latest crypto headlines"); locx("Latest {place} market headlines");
locx("Headlines about {name}"); locx("No recent headlines about {name}, so these are the latest {place} market headlines");
locx("{place} market headlines (for {index})"); locx("No recent headlines about {name}, so these are the latest Indian market headlines");
locx("Indian market headlines (for {index})"); locx("Headlines mentioning {name}");
locx("Few headlines mention {name} right now, so these are the latest crypto headlines"); locx("Headlines for {name} from Nasdaq");
locx("No headlines found for {name}"); locx("No headlines for this symbol.");
export const newsNote = (r) => (r?.noteKey ? loc(r.noteKey, { ...r.noteVars, ...(r.noteVars?.place ? { place: loc(r.noteVars.place) } : {}) }) : r?.note || "");

export const $ = (s, el = document) => el.querySelector(s);
export const chartUrl = (sym) => `/chart?symbol=${encodeURIComponent(sym)}`;
// Stocks and indices on OpenWick's lists have their own page (/symbol/RELIANCE, /symbol/NIFTY-50,
// /symbol/AAPL.US, /symbol/SHEL.L, /symbol/S-AND-P-500); the rest open the chart.
let LISTED = null;
const listed = (s) => (LISTED ||= new Set(SYMBOLS.filter((r) => r[2] === "stock").map((r) => r[0]))).has(s);
export const pageUrl = (sym) => {
  const s = String(sym || "");
  if (/^US:/.test(s)) return listed(s) ? `/symbol/${encodeURIComponent(s.slice(3))}.US` : chartUrl(s);
  if (/^YAHOO:.+\.(L|T|DE|HK)$/.test(s) && !INDEX_NAMES[s.slice(6)]) return listed(s) ? `/symbol/${encodeURIComponent(s.slice(6))}` : chartUrl(s);
  if (!/^YAHOO:/.test(s) || /\.BO$/.test(s)) return chartUrl(s);
  const t = s.slice(6);
  if (INDEX_NAMES[t]) return `/symbol/${INDEX_NAMES[t].toUpperCase().replace(/&/g, " AND ").replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
  return `/symbol/${encodeURIComponent(t.endsWith(".NS") ? t.slice(0, -3) : t)}`;
};
export const cls = (v) => (v == null ? "" : v >= 0 ? "up" : "down");

const LOGO = `<img src="/img/logo.svg" width="30" height="30" alt="" />`;
const LINKS = [
  ["markets", "/movers", loc("Markets")],
  ["screener", "/screener", loc("Screener")],
  ["news", "/news", loc("News")],
  ["journal", "/journal", loc("Journal")],
  ["calculators", "/calculators", loc("Calculators")],
  ["practice", "/practice", loc("Practice")],
];
const MENU_ICON = '<svg viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16" /></svg>';
const MOON_ICON = '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /></svg>';
const GLOBE_ICON = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.4 2.5 3.6 5.3 3.6 8.5s-1.2 6-3.6 8.5c-2.4-2.5-3.6-5.3-3.6-8.5s1.2-6 3.6-8.5z" /></svg>';
// Pages redraw their charts and colours when the theme changes (theme.js), with the base: "dark" or "light".
export const onThemeChange = (fn) => onTheme((base) => fn(base));

// Live search box with filter tabs (All, Stocks, Indices, Crypto, Forex). Empty, it suggests your
// recent symbols and popular ones; typing shows matches. Results open the stock or index page (others
// the chart); Enter opens the highlighted one, or whatever was typed.
export function wireSearch(input, box) {
  let results = [], items = [], sel = 0, timer, filter = "all", loading = false;
  // While a result is pressed the list isn't redrawn (late server matches wait for the release), so
  // the press and the release land on the same link and the click opens it.
  let pressing = false, redraw = false;
  const keep = (r) => filter === "all" || categoryOf(r) === filter;
  const rowHtml = (r, i, recent = false) => `<a href="${pageUrl(r.symbol)}" data-i="${i}" class="${i === sel ? "sel" : ""} ${recent ? "recent" : ""}">${recent ? forgetButton(r.symbol) : ""}<b class="with-logo">${markBadge(r.symbol, "sm") || (logoUrl(r.symbol) ? `<span class="badge logo sm" data-bg="transparent" data-t="">${logoImg(logoUrl(r.symbol))}</span>` : "")}${esc(ticker(r.symbol))}</b><span class="t">${esc(r.exchange || r.type || "")}</span><span class="n">${esc(r.name || "")}</span></a>`;
  const draw = (open = true) => {
    if (pressing) { redraw = true; return; }
    const q = input.value.trim();
    const chips = `<div class="hs-filters">${FILTERS.map(([k, l]) => `<button type="button" data-f="${k}" class="${k === filter ? "on" : ""}">${l}</button>`).join("")}</div>`;
    let html = "";
    if (!q) {
      const recent = recentSymbols().filter(keep).slice(0, 5);
      const seen = new Set(recent.map((r) => r.symbol));
      const popular = POPULAR[filter].filter((r) => !seen.has(r.symbol));
      items = [...recent, ...popular];
      let i = 0;
      if (recent.length) html += `<div class="hs-h">${loc("Recent")}</div>${recent.map((r) => rowHtml(r, i++, true)).join("")}`;
      html += `<div class="hs-h">${loc(POPULAR_TITLE.all)}</div>${popular.map((r) => rowHtml(r, i++)).join("")}`;
    } else {
      items = results.filter(keep).slice(0, 12);
      const allFilters = filter === "all";
      html = items.map(rowHtml).join("") || `<div class="hs-empty">${loading ? loc("Searching…") : loc(allFilters ? "Nothing found for “{q}”. Press Enter to open it on the chart." : "Nothing found for “{q}” here. Press Enter to open it on the chart.", { q: esc(q) })}</div>`;
    }
    box.innerHTML = chips + html;
    box.classList.toggle("open", open);
  };
  const remember = (r) => r && rememberSymbol({ symbol: r.symbol, name: r.name, type: r.type, exchange: r.exchange });
  // Built-in matches at once; the server's extra ones join the end when they arrive.
  const run = () => {
    clearTimeout(timer);
    const q = input.value.trim();
    sel = 0;
    results = localSearch(q);
    loading = false;
    draw();
    if (q.length < 2) return;
    loading = !results.length;
    timer = setTimeout(async () => {
      let r = [];
      try { r = await api.search(q); } catch { r = []; }
      if (input.value.trim() !== q) return;
      const have = new Set(results.map((x) => x.symbol));
      const extra = r.filter((x) => !have.has(x.symbol));
      loading = false;
      if (!extra.length && results.length) return;
      results = [...results, ...extra];
      draw();
    }, 250);
  };
  input.oninput = run;
  // Pressing a filter tab or a result mustn't take the focus away: that closes the list, and a
  // slow click would then land on nothing.
  box.onmousedown = (e) => {
    if (e.target.closest("[data-f], [data-forget]")) e.preventDefault();
    else if (e.target.closest("a[data-i]") && e.button === 0) {
      e.preventDefault();
      pressing = true;
      window.addEventListener("mouseup", () => setTimeout(() => {
        pressing = false;
        if (redraw) { redraw = false; draw(); }
      }), { once: true });
    }
  };
  box.onclick = (e) => {
    // The × on a recent row takes it out of the list instead of opening it.
    const x = e.target.closest("[data-forget]");
    if (x) {
      e.preventDefault();
      forgetSymbol(x.dataset.forget);
      sel = 0;
      draw();
      return;
    }
    const f = e.target.closest("[data-f]");
    if (f) { filter = f.dataset.f; sel = 0; draw(); return; }
    const a = e.target.closest("a[data-i]");
    if (a) remember(items[Number(a.dataset.i)]);
  };
  input.onkeydown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + items.length) % Math.max(1, items.length);
      draw();
      box.querySelector("a.sel")?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      const q = input.value.trim();
      if (items[sel]) { remember(items[sel]); location.href = pageUrl(items[sel].symbol); }
      else if (q) location.href = chartUrl(q);
    } else if (e.key === "Escape") {
      box.classList.remove("open");
      input.blur();
    }
  };
  input.onblur = () => setTimeout(() => box.classList.remove("open"), 150);
  input.onfocus = () => draw();
}

// ---------- "Add to watchlist" (star buttons and the list menu) ----------
// Any element with data-watch="<symbol>" opens a menu of your watchlists with ticks; picking one
// adds or removes the symbol there. The chart page picks up the change straight away.
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" /></svg>';
let WL = null;
async function loadWatchlists() {
  const st = (await api.get("/api/state")) || {};
  WL = { lists: st.watchlists || { Main: [] }, active: st.activeWatchlist };
  return WL;
}
export const inWatchlist = (sym) => !!WL && Object.values(WL.lists).some((l) => l.includes(sym));
export const starButton = (sym, label = "") =>
  `<button type="button" class="wstar ${inWatchlist(sym) ? "on" : ""} ${label ? "labelled" : ""}" data-watch="${esc(sym)}" title="${loc("Add to a watchlist")}">${STAR}${label ? `<span>${esc(label)}</span>` : ""}</button>`;
const markStars = (sym) => document.querySelectorAll("[data-watch]").forEach((b) => b.dataset.watch === sym && b.classList.toggle("on", inWatchlist(sym)));

export async function openWatchMenu(sym, x, y) {
  document.querySelector(".wpop")?.remove();
  try {
    await loadWatchlists();
  } catch {
    return;
  }
  const m = document.createElement("div");
  m.className = "wpop";
  const draw = () => {
    m.innerHTML = `<div class="wpop-h">${loc("Add {symbol} to", { symbol: esc(ticker(sym)) })}</div>${Object.entries(WL.lists)
      .map(([n, l]) => `<button data-l="${esc(n)}" class="${l.includes(sym) ? "in" : ""}"><span class="tick">${l.includes(sym) ? "✓" : ""}</span><span>${esc(n)}</span><span class="n">${l.filter((s) => !s.startsWith("###")).length}</span></button>`)
      .join("")}<button data-new="1"><span class="tick">+</span><span>${loc("New list…")}</span></button>`;
  };
  draw();
  document.body.appendChild(m);
  m.style.left = `${Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8))}px`;
  m.style.top = `${Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8))}px`;
  m.onclick = async (e) => {
    e.stopPropagation();
    const b = e.target.closest("button");
    if (!b) return;
    let body;
    if (b.dataset.new) {
      const name = await askText(loc("Name for the new list:"), "", { ok: loc("Create"), field: { placeholder: loc("e.g. Swing ideas"), max: 60 } });
      if (!name?.trim()) return;
      body = { action: "create", list: name.trim(), symbol: sym };
    } else body = { action: WL.lists[b.dataset.l].includes(sym) ? "remove" : "add", list: b.dataset.l, symbol: sym };
    try {
      const r = await api.post("/api/watchlist", body);
      WL.lists = r.watchlists;
      draw();
      markStars(sym);
    } catch (err) {
      notice(err.message);
    }
  };
  setTimeout(() => document.addEventListener("click", function close(e) {
    if (m.contains(e.target)) return document.addEventListener("click", close, { once: true });
    m.remove();
  }, { once: true }));
}

// The country picker's menu: each market with its exchange and whether it's open now.
function openCountryMenu(btn) {
  document.querySelector(".country-menu")?.remove();
  const cur = country().code;
  const m = document.createElement("div");
  m.className = "dd-menu country-menu";
  m.setAttribute("role", "menu");
  m.innerHTML = `<div class="cm-title">${loc("Market")}</div>${PICKS.map((c) => {
    const st = sessionNow(c.ex);
    return `<button role="menuitemradio" aria-checked="${c.code === cur}" data-c="${c.code}" class="${c.code === cur ? "on" : ""}"><span class="cm-name">${esc(loc(c.name))}</span><span class="cm-ex">${esc(loc(EXCHANGES[c.ex].name))}</span><span class="cm-dot ${st.open ? "open" : ""}" title="${esc(exchangeStatus(c.ex).text)}"></span></button>`;
  }).join("")}<div class="cm-foot">${loc("Charts, watchlists and notes work for every market, whichever is picked. Crypto is on every page.")}</div>`;
  document.body.append(m);
  const r = btn.getBoundingClientRect();
  m.style.top = `${r.bottom + 8}px`;
  m.style.left = `${Math.max(8, Math.min(r.right - m.offsetWidth, innerWidth - m.offsetWidth - 8))}px`;
  m.onclick = (e) => {
    const c = e.target.closest("[data-c]")?.dataset.c;
    if (c && c !== cur) setCountry(c);
    else if (c) m.remove();
  };
  wireMenu(m, btn);
}

// Arrow keys move through a top-bar menu, Escape closes it, and a click outside it closes it.
function wireMenu(m, btn) {
  m.querySelector("button.on")?.focus();
  m.onkeydown = (e) => {
    const items = [...m.querySelectorAll("button")];
    const i = items.indexOf(document.activeElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      items[(i + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length].focus();
    } else if (e.key === "Escape") {
      m.remove();
      btn.focus();
    }
  };
  setTimeout(() => document.addEventListener("click", function close(ev) {
    if (m.contains(ev.target)) return document.addEventListener("click", close, { once: true });
    m.remove();
  }, { once: true }));
}

// The language picker's menu, the same choice as Settings → General → Language. A new language
// loads the page again in it.
function openLangMenu(btn) {
  document.querySelector(".country-menu")?.remove();
  const cur = savedLang();
  const m = document.createElement("div");
  m.className = "dd-menu country-menu lang-menu";
  m.setAttribute("role", "menu");
  m.innerHTML = `<div class="cm-title">${loc("Language")}</div>${[["auto", loc("Same as the system")], ...LANGS].map(([code, name]) =>
    `<button role="menuitemradio" aria-checked="${code === cur}" data-l="${code}" class="${code === cur ? "on" : ""}"${code === "auto" ? "" : ` lang="${code}"`}><span class="cm-name">${esc(name)}</span></button>`).join("")}`;
  document.body.append(m);
  const r = btn.getBoundingClientRect();
  m.style.top = `${r.bottom + 8}px`;
  m.style.left = `${Math.max(8, Math.min(r.right - m.offsetWidth, innerWidth - m.offsetWidth - 8))}px`;
  m.onclick = (e) => {
    const l = e.target.closest("[data-l]")?.dataset.l;
    if (!l) return;
    m.remove();
    if (l === cur) return;
    setLang(l);
    location.reload();
  };
  wireMenu(m, btn);
}

// The site menu (☰, before the brand): Portfolio, Net worth, Notes, Weekly review, Learn, the language and Settings, and on a narrow
// window the page links too. The language row opens the list of languages in the same panel, with a
// way back; Settings opens the chart's Settings window.
const MM = {
  markets: '<path d="M4.5 19.5h15M7.5 16v-5M12 16V6.5M16.5 16v-8" />',
  screener: '<path d="M4.5 5.5h15l-5.8 7v6l-3.4-1.8v-4.2z" />',
  news: '<rect x="4" y="5" width="16" height="14" rx="2" /><path d="M8 9h8M8 12.5h8M8 16h4.5" />',
  journal: '<path d="M6.5 18V6A1.5 1.5 0 0 1 8 4.5h10V17H8A1.5 1.5 0 0 0 6.5 18.5 1.5 1.5 0 0 0 8 20h10" /><path d="M10 8.5h5" />',
  calculators: '<rect x="5.5" y="3.5" width="13" height="17" rx="2" /><path d="M8.5 7.5h7M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01" />',
  chart: '<path d="M8.5 4v3M8.5 15v4.5M15.5 7v3M15.5 17v3" /><rect x="6.5" y="7" width="4" height="8" rx="1" /><rect x="13.5" y="10" width="4" height="7" rx="1" />',
  portfolio: '<path d="M12 4a8 8 0 1 0 8 8h-8z" /><path d="M15 3.6A8 8 0 0 1 20.4 9H15z" />',
  notes: '<path d="M14 4H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9zM14 4v5h5M8.5 13h7M8.5 16.5h4.5" />',
  networth: '<path d="M4 19.5h16M6 16.5v-4M10 16.5V9M14 16.5v-5.5M18 16.5V6" /><path d="M5.5 9.5 10 5.5l4 3 4.5-4" />',
  today: '<path d="M4 17.5h16M7.5 17.5a4.5 4.5 0 0 1 9 0M12 6v2.5M5.6 9.6l1.7 1.7M18.4 9.6l-1.7 1.7" />',
  review: '<rect x="4" y="5.5" width="16" height="14" rx="2" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4M8 14.5l2.5 2 5-4.5" />',
  practice: '<circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="4" /><path d="M12 12h.01" />',
  learn: '<path d="M12 6.5c-2-1.4-4.6-2-7.5-2v13c2.9 0 5.5.6 7.5 2 2-1.4 4.6-2 7.5-2v-13c-2.9 0-5.5.6-7.5 2zM12 6.5v13" />',
  lang: '<path d="M4 5.5h9M8.5 3.5v2M11 5.5c-.6 3.4-2.8 6.4-6.5 8.5M6.5 9c1.2 2.2 3 3.8 5.2 4.8M12.5 20.5l4-9 4 9M14 17.5h5" />',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  palette: '<rect x="3.5" y="5" width="17" height="14" rx="2" /><path d="M7.5 10l2.5 2-2.5 2M12 14.5h4.5" />',
  next: '<path d="M9.5 6.5 15 12l-5.5 5.5" />',
  back: '<path d="M14.5 6.5 9 12l5.5 5.5" />',
  check: '<path d="M5.5 12.5 10 17l8.5-9.5" />',
};
const mmIcon = (k, cls = "mm-ic") => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${MM[k]}</svg>`;
const langName = () => (savedLang() === "auto" ? loc("Same as the system") : LANGS.find(([c]) => c === lang)?.[1] || lang);
function menuMain(active, header) {
  const link = ([k, href, label]) => `<button role="menuitem" class="mm-row${k === active ? " here" : ""}" data-href="${href}">${mmIcon(k)}<span class="mm-name">${esc(label)}</span></button>`;
  // The page links and Charts join the menu when the top bar has folded them away.
  const hidden = (sel) => { const el = header.querySelector(sel); return !el || !el.offsetParent; };
  const pages = hidden(".h-links") ? [...LINKS, ...(hidden(".h-btn") ? [["chart", "/chart", loc("Charts")]] : [])] : [];
  return (pages.length ? pages.map(link).join("") + '<div class="mm-sep"></div>' : "") +
    [["portfolio", "/portfolio", loc("Portfolio")], ["networth", "/net-worth", loc("Net worth")], ["notes", "/notes", loc("Notes")], ["today", "/today", loc("Today")], ["review", "/review", loc("Weekly review")], ["learn", "/learn", loc("Learn")]].map(link).join("") +
    '<div class="mm-sep"></div>' +
    `<button role="menuitem" class="mm-row" data-lang>${mmIcon("lang")}<span class="mm-name">${loc("Language")}</span><span class="mm-val">${esc(langName())}</span>${mmIcon("next", "mm-go")}</button>` +
    `<button role="menuitem" class="mm-row" data-href="/chart#settings/appearance">${mmIcon("settings")}<span class="mm-name">${loc("Settings")}</span></button>` +
    `<button role="menuitem" class="mm-row" data-palette>${mmIcon("palette")}<span class="mm-name">${loc("Command palette")}</span><span class="mm-val mm-keys">${paletteKeys()}</span></button>`;
}
function menuLangs() {
  const cur = savedLang();
  return `<button class="mm-back" data-main aria-label="${esc(loc("Back"))}">${mmIcon("back", "mm-go")}<span>${loc("Language")}</span></button><div class="mm-list">` +
    [["auto", loc("Same as the system")], ...LANGS].map(([code, name]) => `<button role="menuitemradio" class="mm-row mm-opt${code === cur ? " on" : ""}" aria-checked="${code === cur}" data-l="${code}"${code === "auto" ? "" : ` lang="${code}"`}><span class="mm-name">${esc(name)}</span>${code === cur ? mmIcon("check", "mm-ok") : ""}</button>`).join("") + "</div>";
}
function openSiteMenu(btn, active) {
  const open = document.querySelector(".site-menu");
  document.querySelector(".country-menu")?.remove();
  if (open) return; // the ☰ button again closes it
  const header = btn.closest("header");
  const m = document.createElement("div");
  m.className = "dd-menu country-menu site-menu";
  m.setAttribute("role", "menu");
  const show = (v) => {
    m.innerHTML = v === "lang" ? menuLangs() : menuMain(active, header);
    const r = btn.getBoundingClientRect();
    m.style.top = `${r.bottom + 8}px`;
    m.style.left = `${Math.max(8, Math.min(r.left, innerWidth - m.offsetWidth - 8))}px`;
    (m.querySelector(v === "lang" ? ".mm-opt.on" : ".mm-row.here") || m.querySelector("button"))?.focus();
  };
  document.body.append(m);
  btn.setAttribute("aria-expanded", "true");
  new MutationObserver(() => m.isConnected || btn.setAttribute("aria-expanded", "false")).observe(document.body, { childList: true });
  show("main");
  m.onclick = (e) => {
    const t = e.target;
    const href = t.closest("[data-href]")?.dataset.href;
    const l = t.closest("[data-l]")?.dataset.l;
    if (href) location.href = href;
    // Redrawing takes the clicked button out of the page, so the click mustn't reach the outside-click close.
    else if (t.closest("[data-palette]")) m.remove(), openPalette();
    else if (t.closest("[data-lang]")) e.stopPropagation(), show("lang");
    else if (t.closest("[data-main]")) e.stopPropagation(), show("main");
    else if (l) {
      m.remove();
      if (l === savedLang()) return;
      setLang(l);
      location.reload();
    }
  };
  wireMenu(m, btn);
}

// Keeps the top bar on one line: folds it a step at a time (see .f1 to .f4 in site.css) until it fits.
const FOLDS = ["f1", "f2", "f3", "f4", "f5", "f6"];
function fitHeader(header) {
  const search = header.querySelector(".h-search");
  // The folded search box is a round button: a click anywhere on it puts the cursor in it.
  search.addEventListener("mousedown", (e) => {
    if (header.classList.contains("f2") && e.target !== search.querySelector("input") && !e.target.closest(".h-results")) {
      e.preventDefault();
      search.querySelector("input").focus();
    }
  });
  // Squeezed below its full width, the search box has no room for both its text and the Ctrl K hint,
  // which the first fold hides.
  const squeezed = () => !header.classList.contains("f1") && search.offsetWidth < 210;
  const fit = () => {
    header.classList.remove(...FOLDS);
    for (const f of FOLDS) {
      if (header.scrollWidth <= header.clientWidth + 1 && !squeezed()) break;
      header.classList.add(f);
    }
  };
  let raf = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(fit);
  }).observe(header);
  document.fonts?.ready.then(fit);
  fit();
}

// Fills <header class="h-nav"> and applies the saved theme. `active` names the current page.
export async function mountSite(active) {
  trackVisit();
  await firstRun();
  const header = $("header.h-nav");
  header.innerHTML = `<button class="h-icon h-menu${["portfolio", "networth", "notes", "review", "learn"].includes(active) ? " active" : ""}" id="menuBtn" title="${loc("Menu")}" aria-label="${loc("Menu")}" aria-haspopup="menu" aria-expanded="false">${MENU_ICON}</button>
    <a class="h-brand" href="/">${LOGO}<span>OpenWick</span></a>
    <nav class="h-links">${LINKS.map(([k, href, label]) => `<a href="${href}" class="${k === active ? "active" : ""}"${k === active ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>
    <span class="spacer"></span>
    <div class="h-search"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg><input id="navQ" data-palette-seed placeholder="${loc("Search")}" aria-label="${loc("Search")}" autocomplete="off" /><kbd class="h-kbd" id="navKbd" data-palette title="${loc("Command palette")}" aria-hidden="true">${paletteKeys()}</kbd><div class="h-results" id="navResults"></div></div>
    <div class="h-tools">
    <button class="h-country" id="countryBtn" title="${loc("Pick the market the pages show")}" aria-haspopup="menu">${GLOBE_ICON}<span>${esc(placeName(country()))}</span><svg class="chev" viewBox="0 0 24 24"><path d="M7 10l5 5 5-5" /></svg></button>
    <button class="h-icon" id="themeBtn" title="${loc("Light / dark")}" aria-label="${loc("Light / dark")}">${MOON_ICON}</button>
    </div>
    <a class="h-btn" href="/chart">${loc("Charts")}</a>`;
  wireSearch($("#navQ"), $("#navResults"));
  $("#countryBtn").onclick = (e) => {
    e.stopPropagation();
    openCountryMenu($("#countryBtn"));
  };
  $("#menuBtn").onclick = (e) => {
    e.stopPropagation();
    openSiteMenu($("#menuBtn"), active);
  };
  $("#themeBtn").onclick = () => toggleTheme();
  fitHeader(header);
  // The small header with a drawn picture on the main pages (page-hero.js).
  const hero = {
    markets: ["main .pg-head", loc("Markets"), loc("Today's movers, breadth and the world's markets in one place."), "globe"],
    screener: ["main .pg-head", loc("Screener"), loc("Filter stocks, indices and coins by the numbers that matter to you."), "funnel"],
    news: ["main .pg-head", loc("News"), loc("Headlines for your market and the coins, as they come in."), "paper"],
    journal: [".jn-bar", loc("Journal"), loc("Your trades and your numbers, kept on this computer."), "notebook"],
    portfolio: ["main.pf .pg-head", loc("Portfolio"), loc("Your holdings, what they're worth and how they move together."), "ring"],
    networth: ["#nwHeroAt", loc("Net worth"), loc("What you own, what you owe, and how it changes month by month."), "stacks"],
    notes: ["main .pg-head", loc("Notes"), loc("Trade plans, ideas and lessons, tagged and kept on this computer."), "cards"],
    today: ["main.wr .pg-head", loc("Today"), loc("Your market's day in one page: before the open and after the close."), "sun"],
    review: ["main.wr .pg-head", loc("Weekly review"), loc("Your week in one place: markets, holdings, trades and notes."), "week"],
    learn: ["main.lw .pg-head", loc("Learn"), loc("Markets, money and investing explained, from Wikipedia."), "book"],
  }[active];
  const heroAt = hero && document.querySelector(hero[0]);
  if (heroAt) import("./page-hero.js").then((m) => m.mountHero(heroAt, hero[1], hero[2], hero[3]));
  startGlossary();
  // Star buttons anywhere on the page (captured first, so a star inside a link or row only opens the menu).
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-watch]");
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    const r = b.getBoundingClientRect();
    openWatchMenu(b.dataset.watch, r.left, r.bottom + 6);
  }, true);
  loadWatchlists().then(() => document.querySelectorAll("[data-watch]").forEach((b) => b.classList.toggle("on", inWatchlist(b.dataset.watch)))).catch(() => {});
  // Ctrl+K (Cmd+K on a Mac) opens the command palette (palette.js), which searches symbols too; the
  // hint in the search box opens it as well, with whatever was typed there.
  mountPalette({ chartButton: true, openSymbol: (sym, { chart } = {}) => { location.href = chart ? chartUrl(sym) : pageUrl(sym); } });
  $("#navKbd").onmousedown = (e) => { e.preventDefault(); openPalette($("#navQ").value.trim()); };
  // The theme is kept on this computer (theme.js). An older light or dark choice, kept with the charts
  // before, is taken over once.
  try {
    const state = (await api.get("/api/state")) || {};
    adoptOld(state.settings?.theme);
  } catch {
    /* the theme on this computer, or the system's, stays */
  }
}

// "5 min ago", "3 h ago", "2 Nov".
export function ago(t) {
  if (!t) return "";
  const m = Math.round((Date.now() - t) / 60e3);
  if (m < 1) return loc("just now");
  if (m < 60) return loc("{n} min ago", { n: m });
  if (m < 24 * 60) return loc("{n} h ago", { n: Math.round(m / 60) });
  return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

// Market cap: Indian companies in crore (₹18.29 L Cr = 18.29 lakh crore), coins in dollars.
// `cur`: true for rupees (crore), a currency code (USD, GBP, JPY…) for millions and billions, or
// nothing for dollars.
export function fmtCap(v, cur) {
  if (v == null || !Number.isFinite(v) || v <= 0) return "—";
  return bigMoney(v, cur === true ? "INR" : cur || "USD");
}

export function badge(sym, text) {
  const mark = markBadge(sym);
  if (mark) return mark;
  const t = String(text).slice(0, 2), url = logoUrl(sym);
  return url
    ? `<span class="badge logo mono" data-bg="" data-t="${esc(t)}">${logoImg(url)}</span>`
    : `<span class="badge mono">${esc(t)}</span>`;
}
