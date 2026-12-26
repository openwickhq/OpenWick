// Full-screen views of the chart's symbol, picked from the tabs in the middle of the
// top bar: Chart (the normal workspace), Financials, Seasonals, News, Technicals, Options and Notes.
import { loc, locx } from "./i18n.js";

// Each view's code loads the first time its tab is opened, so the chart starts with less to load.
const load = {
  research: () => import("./research.js"),
  technicals: () => import("./technicals-view.js"),
  options: () => import("./options-view.js"),
  notes: () => import("./notes.js"),
};
const PART = { financials: "research", seasonals: "research", news: "research", technicals: "technicals", options: "options", notes: "notes" };

const VIEWS = [
  ["chart", locx("Chart"), '<path d="M4 19h16M7 15V9M11 15V6M15 15v-4M19 15V8"/>'],
  ["financials", locx("Financials"), '<path d="M5 20V10M10 20V4M15 20v-7M20 20V8"/>'],
  ["seasonals", locx("Seasonals"), '<path d="M3 15c3-6 5-6 8-2s5 4 10-4"/><path d="M3 20h18"/>'],
  ["news", locx("News"), '<path d="M5 5h11v14H7a2 2 0 0 1-2-2zM16 9h3v8a2 2 0 0 1-2 2M8 9h5M8 12h5M8 15h3"/>'],
  ["technicals", locx("Technicals"), '<path d="M6.3 18.7A8 8 0 1 1 17.7 18.7"/><path d="M12 5v1.6M5 13h1.6M17.4 13H19M7 8l1.1 1.1M17 8l-1.1 1.1"/><path d="M12 13l3.2-3.6"/><circle cx="12" cy="13" r="1.3"/>'],
  ["options", locx("Options"), '<path d="M4 18l5-5 4 3 7-8"/><path d="M4 6h5M15 18h5"/>'],
  ["notes", locx("Notes"), '<path d="M14 4H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9zM14 4v5h5M8.5 13h7M8.5 16.5h4.5"/>'],
];
const $ = (s) => document.querySelector(s);

export function initViews(app, P) {
  const main = $(".main"),
    host = $("#fullView"),
    tabs = $("#viewTabs");
  let current = "chart";
  let techTf = null;
  // The Notes view (notes.js): trade ideas, theses and the journal, saved as you type.
  let notes = null;
  window.addEventListener("pagehide", () => notes?.flush());

  // The views as tabs in the top bar, one click each.
  tabs.innerHTML = VIEWS.map(([k, label]) => `<button role="tab" data-view="${k}" class="${k === "chart" ? "on" : ""}" aria-selected="${k === "chart"}">${loc(label)}</button>`).join("");
  tabs.onclick = (e) => {
    const b = e.target.closest("[data-view]");
    if (b) setView(b.dataset.view);
  };
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && current !== "chart" && !document.querySelector(".modal:not(.hidden)")) setView("chart");
  });
  // A side panel tab brings the chart back (the side panels belong to it).
  $("#sideTabs").addEventListener("click", (e) => {
    if (current === "chart" || !e.target.closest("button")) return;
    e.stopPropagation();
    setView("chart");
  }, true);

  function setView(v) {
    if (!VIEWS.some(([k]) => k === v)) v = "chart";
    if (notes && v !== "notes") {
      notes.flush();
      notes = null;
    }
    current = v;
    tabs.querySelectorAll("[data-view]").forEach((b) => {
      b.classList.toggle("on", b.dataset.view === v);
      b.setAttribute("aria-selected", String(b.dataset.view === v));
    });
    main.classList.toggle("view-on", v !== "chart");
    host.classList.toggle("hidden", v === "chart");
    host.dataset.view = v;
    if (v === "chart") {
      host.innerHTML = "";
      return;
    }
    draw();
  }

  async function draw() {
    const v = current;
    host.innerHTML = '<div class="fv-inner"></div>';
    const el = host.firstChild;
    let m;
    try {
      m = await load[PART[v]]();
    } catch {
      el.innerHTML = `<p><button type="button" class="btn">${loc("Try again")}</button></p>`;
      el.querySelector("button").onclick = () => current === v && draw();
      return;
    }
    // Another tab was picked, or this one redrawn, while the code was loading.
    if (current !== v || host.firstChild !== el) return;
    if (v === "financials") m.renderFinancials(el, app);
    else if (v === "seasonals") m.renderSeasonals(el, app);
    else if (v === "news") m.renderNews(el, app);
    else if (v === "technicals") renderTechnicals(el, m);
    else if (v === "options") {
      const sym = app.active?.cfg.symbol;
      m.drawOptions(el, sym, { stale: () => current !== "options" || app.active?.cfg.symbol !== sym });
    }
    else if (v === "notes") {
      el.classList.add("fv-notes");
      notes = m.notesPanel(el, app);
      notes.render();
    }
  }

  // ---------- technicals ----------
  function renderTechnicals(el, { drawTechnicals, TECH_TFS }) {
    const chartTf = app.active?.cfg.tf;
    const sym = app.active?.cfg.symbol;
    drawTechnicals(el, sym, {
      tf: techTf || (TECH_TFS.includes(chartTf) ? chartTf : "1D"),
      onTf: (t) => (techTf = t),
      stale: () => app.active?.cfg.symbol !== sym,
    });
  }

  P.setView = setView;
  P.currentView = () => current;
  P.onViewSymbol = () => {
    if (current === "notes") notes?.onSymbol();
    else if (current !== "chart") draw();
  };
}
