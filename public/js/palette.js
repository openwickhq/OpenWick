// The command palette: Ctrl+K (Cmd+K on a Mac) on every page opens one box to go anywhere. It lists
// the pages, each calculator, the Settings pages, actions (light or dark, the language, the market,
// and on the chart its own actions from palette-chart.js) and symbols from the same search as the
// top bar's box. Arrow keys move, Enter runs, Esc closes; a click works too. With nothing typed it
// shows the recent commands first. The matching is in palette-match.js.
//
// mountPalette(opts) once per page:
//   openSymbol(symbol, { chart })  what picking a symbol does (chart: true for its Chart button)
//   openSettings(page)             opens a Settings page (default: /chart#settings/<page>)
//   commands()                     more commands for this page ([{ id, group, label, en, keys, hint, on, run }])
//   chartButton                    true to give symbol rows a Chart button
import { api, esc, ticker, logoUrl, logoImg } from "./api.js";
import { loc, locx, LANGS, savedLang, setLang } from "./i18n.js";
import { localSearch, recentSymbols, rememberSymbol } from "./sym-search.js";
import { PICKS, country, setCountry, placeName } from "./country.js";
import { toggleTheme } from "./theme.js";
import { EXCHANGES } from "../lib/markets.js";
import { norm, rankCommands, groupResults, pushRecent } from "./palette-match.js";

const RECENT_KEY = "ow.palette.recent";
const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const paletteKeys = () => (mac ? "⌘K" : "Ctrl K");

// [path, label] for every page. The English text is the loc() key, kept as `en` for matching.
const PAGES = [
  ["/", locx("Home")], ["/movers", locx("Markets")], ["/world", locx("World")], ["/heatmap", locx("Heatmap")], ["/breadth", locx("Breadth")],
  ["/crypto", locx("Crypto")], ["/screener", locx("Screener")], ["/news", locx("News")], ["/journal", locx("Journal")], ["/notes", locx("Notes")],
  ["/portfolio", locx("Portfolio")], ["/net-worth", locx("Net worth")], ["/review", locx("Weekly review")], ["/practice", locx("Practice")], ["/learn", locx("Learn")],
  ["/calculators", locx("Calculators")], ["/chart", locx("Charts")], ["/whats-new", locx("What's new")],
];
// The calculators (public/js/calculators-page.js CALCS), opened at /calculators#<id>.
export const CALCULATORS = [
  ["position-size", locx("Position size")], ["risk-reward", locx("Risk-reward")], ["average-price", locx("Average price")],
  ["liquidation-price", locx("Liquidation price")], ["trading-charges", locx("Trading charges")], ["sip", locx("SIP")], ["swp", locx("SWP")],
  ["lump-sum", locx("Lump sum")], ["cagr", locx("CAGR")], ["xirr", locx("XIRR")], ["currency-return", locx("Return in your currency")],
];
// The chart's Settings pages (app.js openSettings), with a few more words to find them by.
export const SETTINGS_PAGES = [
  ["appearance", locx("Appearance"), [locx("Theme")]], ["symbol", locx("Candles"), [locx("Symbol")]], ["status", locx("Labels"), [locx("Status line")]],
  ["scales", locx("Scales"), [locx("Scales and lines"), locx("Price scale")]], ["canvas", locx("Background"), [locx("Canvas"), locx("Grid")]], ["events", locx("Marks"), [locx("Events"), locx("Earnings")]],
  ["network", locx("Network"), [locx("Proxy")]], ["backup", locx("Backup"), []], ["notify", locx("Notifications"), [locx("Telegram"), locx("Daily briefs"), locx("Morning brief"), locx("Evening recap")]], ["phonewifi", locx("Phone on Wi-Fi"), []], ["general", locx("General"), [locx("Language"), locx("Markets")]],
];

const readRecent = () => {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};
const keepRecent = (id) => {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(pushRecent(readRecent(), id))); } catch { /* storage off */ }
};

const go = (href) => () => { location.href = href; };
const cmd = (id, group, en, run, more = {}) => ({ id, group, label: loc(en), en, run, ...more, keys: (more.keys || []).flatMap((k) => [loc(k), k]) });

// The group names, translated where shown.
locx("Pages"); locx("Calculators"); locx("Settings"); locx("Actions"); locx("Language"); locx("Market"); locx("Symbols"); locx("Recent");

// The commands every page has.
function baseCommands(opts) {
  const here = location.pathname.replace(/\/$/, "") || "/";
  const list = PAGES.map(([href, en]) => cmd(`page:${href}`, "Pages", en, go(href), { home: true, on: here === href }));
  list.push(...CALCULATORS.map(([id, en]) => cmd(`calc:${id}`, "Calculators", en, go(`/calculators#${id}`), { keys: [locx("Calculators")], on: here === "/calculators" && location.hash === `#${id}` })));
  const settings = opts.openSettings || ((p) => { location.href = `/chart#settings/${p}`; });
  list.push(...SETTINGS_PAGES.map(([id, en, keys]) => cmd(`set:${id}`, "Settings", en, () => settings(id), { keys: [locx("Settings"), ...keys] })));
  list.push(cmd("act:theme", "Actions", locx("Light / dark"), () => toggleTheme(), { home: true, keys: [locx("Light"), locx("Dark"), locx("Theme")] }));
  const cur = savedLang();
  list.push(...[["auto", locx("Same as the system")], ...LANGS].map(([code, name]) => ({
    id: `lang:${code}`, group: "Language", label: code === "auto" ? loc(name) : name, en: code === "auto" ? name : undefined,
    keys: [loc("Language"), "Language"], on: code === cur,
    run: () => { if (code !== savedLang()) { setLang(code); location.reload(); } },
  })));
  const home = country().code;
  list.push(...PICKS.map((c) => ({
    id: `mkt:${c.code}`, group: "Market", label: placeName(c), en: c.name, hint: loc(EXCHANGES[c.ex].name),
    keys: [loc("Market"), "Market", loc(EXCHANGES[c.ex].name), EXCHANGES[c.ex].name], on: c.code === home,
    run: () => { if (c.code !== country().code) setCountry(c.code); },
  })));
  return list;
}

// The size of each group.
const GROUP_MAX = { Symbols: 8, Pages: 17, Recent: 6, Calculators: 11, Settings: 9, Language: 10, Market: 6 };

let opts = null, wrap = null;

export function mountPalette(options = {}) {
  opts = options;
  if (!document.querySelector('link[href="/css/palette.css"]')) {
    const l = document.createElement("link");
    l.rel = "stylesheet";
    l.href = "/css/palette.css";
    document.head.append(l);
  }
  // Text boxes and the Script editor that have a Ctrl+K of their own stop the key or mark themselves
  // with data-own-ctrl-k; any other key with Ctrl or Cmd goes on as before.
  document.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    if (!(e.key?.toLowerCase() === "k" || (!/^[a-z]$/i.test(e.key || "") && e.code === "KeyK"))) return;
    if (e.defaultPrevented || e.target?.closest?.("[data-own-ctrl-k]")) return;
    e.preventDefault();
    if (wrap) closePalette();
    // From a search box marked data-palette-seed (the top bar's), what was typed there carries over.
    else openPalette(e.target?.matches?.("input[data-palette-seed]") ? e.target.value.trim() : "");
  });
}

// Another dialog is open: the palette waits (the chart's own dialogs, the in-app questions).
const busy = () => document.querySelector(".ow-dlg-wrap, .fr-wrap") || (document.getElementById("modal") && !document.getElementById("modal").classList.contains("hidden"));

export function closePalette() {
  if (!wrap) return;
  const w = wrap;
  wrap = null;
  w.remove();
  w._before?.focus?.({ preventScroll: true });
}

const SEARCH_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>';
const CHECK_ICON = '<svg class="pal-ok" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5 10 17l8.5-9.5" /></svg>';

export function openPalette(initial = "") {
  if (wrap || !opts || busy()) return;
  const before = document.activeElement;
  // Other menus close first.
  document.querySelectorAll(".country-menu, .wl-menu, .wpop").forEach((m) => m.remove());
  const commands = [...(opts.commands?.() || []), ...baseCommands(opts)];
  wrap = document.createElement("div");
  wrap._before = before;
  wrap.className = "pal-wrap";
  wrap.innerHTML = `<div class="pal" role="dialog" aria-modal="true" aria-label="${esc(loc("Command palette"))}">
    <div class="pal-in">${SEARCH_ICON}<input type="text" role="combobox" aria-expanded="true" aria-controls="palList" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="${esc(loc("Type a page, setting, action or symbol"))}" /><kbd>Esc</kbd></div>
    <div class="pal-list" id="palList" role="listbox"></div>
  </div>`;
  document.body.append(wrap);
  const input = wrap.querySelector("input"), list = wrap.querySelector(".pal-list");
  let rows = [], sel = 0, symbols = [], loading = false, timer = 0, asked = "";

  const symRow = (r, score) => ({ cmd: { id: `sym:${r.symbol}`, group: "Symbols", label: ticker(r.symbol), sub: r.name, hint: r.exchange || r.type || "", sym: r }, score });
  // Symbols rank with the commands: the exact ticker just under an exact page name, the built-in
  // matches next in their own order, the server's extra ones after.
  const symbolRows = (q) => {
    const qs = norm(q).replace(/[^a-z0-9]/g, "");
    return symbols.map((r, i) => symRow(r, ticker(r.symbol).toLowerCase().replace(/[^a-z0-9]/g, "") === qs ? 95 : r.extra ? 50 : Math.max(52, 75 - i * 2)));
  };
  const draw = () => {
    const q = input.value;
    let ranked = rankCommands(q, commands, readRecent());
    if (norm(q)) ranked = [...ranked, ...symbolRows(q)].sort((a, b) => b.score - a.score);
    else ranked = [...ranked, ...recentSymbols().slice(0, 4).map((r) => symRow(r, 0))];
    const groups = groupResults(ranked, { per: 6, max: GROUP_MAX });
    rows = groups.flatMap((g) => g.items.map((r) => r.cmd));
    sel = Math.min(sel, Math.max(0, rows.length - 1));
    let i = 0;
    const html = groups.map((g) => `<div class="pal-h" role="presentation">${esc(loc(g.group))}</div>` + g.items.map(({ cmd: c }) => {
      const n = i++;
      const ic = c.sym ? (logoUrl(c.sym.symbol) ? `<span class="pal-logo logo" data-bg="transparent" data-t="${esc(c.label.slice(0, 1))}">${logoImg(logoUrl(c.sym.symbol))}</span>` : `<span class="pal-logo">${esc(c.label.replace(/^\^/, "").slice(0, 1))}</span>`) : "";
      const chart = c.sym && opts.chartButton ? `<button type="button" class="pal-chart" data-chart title="${esc(loc("Open on the chart"))}">${esc(loc("Chart"))}</button>` : "";
      return `<div class="pal-row${n === sel ? " sel" : ""}${c.on ? " on" : ""}" role="option" id="palO${n}" data-i="${n}" aria-selected="${n === sel}">${ic}<span class="pal-name">${esc(c.label)}</span>${c.sub ? `<span class="pal-sub">${esc(c.sub)}</span>` : ""}<span class="pal-hint">${esc(c.hint || "")}</span>${c.on ? CHECK_ICON : ""}${chart}</div>`;
    }).join("")).join("");
    list.innerHTML = html || `<div class="pal-empty">${loading ? esc(loc("Searching…")) : esc(loc("Nothing found for “{q}”.", { q: q.trim() }))}</div>`;
    input.setAttribute("aria-activedescendant", rows.length ? `palO${sel}` : "");
  };
  const showSel = () => {
    list.querySelectorAll(".pal-row").forEach((el) => {
      const on = Number(el.dataset.i) === sel;
      el.classList.toggle("sel", on);
      el.setAttribute("aria-selected", String(on));
    });
    input.setAttribute("aria-activedescendant", rows.length ? `palO${sel}` : "");
    list.querySelector(".pal-row.sel")?.scrollIntoView({ block: "nearest" });
  };
  // The built-in list at once; the server's search adds rarer symbols a moment later.
  const search = () => {
    clearTimeout(timer);
    const q = input.value.trim();
    symbols = q ? localSearch(q, 8) : [];
    loading = false;
    sel = 0;
    draw();
    if (q.length < 2) return;
    asked = q;
    loading = !rows.length;
    if (loading) draw();
    timer = setTimeout(async () => {
      let r = [];
      try { r = await api.search(q); } catch { r = []; }
      if (!wrap || asked !== input.value.trim()) return;
      const have = new Set(symbols.map((x) => x.symbol));
      symbols = [...symbols, ...r.filter((x) => x && x.symbol && !have.has(x.symbol)).slice(0, 8).map((x) => ({ ...x, extra: true }))];
      loading = false;
      draw();
    }, 250);
  };
  const run = (i, chart = false) => {
    const c = rows[i];
    if (!c) {
      // Nothing matches: the typed text opens on the chart, as in the top bar's search box.
      const q = input.value.trim();
      if (q && !loading) { closePalette(); opts.openSymbol?.(q, { chart: true }); }
      return;
    }
    closePalette();
    if (c.sym) {
      rememberSymbol({ symbol: c.sym.symbol, name: c.sym.name, type: c.sym.type, exchange: c.sym.exchange });
      return opts.openSymbol?.(c.sym.symbol, { chart });
    }
    keepRecent(c.id);
    c.run();
  };
  input.oninput = search;
  input.onkeydown = (e) => {
    // The page's own keys (the chart's letters, Esc and arrows) stay out of it while the box is open.
    e.stopPropagation();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key?.toLowerCase() === "k" || e.code === "KeyK")) { e.preventDefault(); return closePalette(); }
    if (e.key === "Escape") { e.preventDefault(); return closePalette(); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (rows.length) sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + rows.length) % rows.length;
      return showSel();
    }
    if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      return run(sel, e.shiftKey);
    }
    if (e.key === "Tab") e.preventDefault();
  };
  // A press on a row keeps the cursor in the box; the click runs it. A press outside the box closes it.
  list.onmousedown = (e) => e.preventDefault();
  list.onclick = (e) => {
    const row = e.target.closest(".pal-row");
    if (row) run(Number(row.dataset.i), !!e.target.closest("[data-chart]"));
  };
  wrap.onmousedown = (e) => { if (e.target === wrap) closePalette(); };
  input.value = initial;
  if (initial) search();
  else draw();
  input.focus();
}
