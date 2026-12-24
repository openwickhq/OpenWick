// The command palette on the chart (/chart): the palette of every page (palette.js) plus the chart's
// own actions, each one a button or function the chart already has: add an indicator, a new alert,
// bar replay, chart only, the layout sizes, chart types and drawing tools. Symbols open on the
// active chart; Settings pages open in the Settings window.
import { api, esc } from "./api.js";
import { loc, locx } from "./i18n.js";
import { mountPalette } from "./palette.js";
import { CHART_TYPES } from "./chart.js";
import { GRIDS, syncPickMenus } from "./pick-menus.js";
import { TOOLS } from "./drawings.js";

locx("Actions"); locx("Drawing"); locx("Chart type"); locx("Charts");
// The layout menu's labels in English, so English words find them in every language.
const GRID_EN = { 1: "1 chart", "2v": "2 side by side", "2h": "2 stacked" };
const click = (sel) => () => document.querySelector(sel)?.click();
const mac = () => /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

function chartCommands(app) {
  const p = app.active;
  const act = (id, en, run, more = {}) => ({ id: `chart:${id}`, group: "Actions", label: loc(en), en, run, home: true, ...more });
  const list = [
    act("indicator", locx("Add an indicator"), () => app.openIndicatorPicker(), { hint: "/" }),
    act("alert", locx("Create alert"), () => app.panels.openAlertDialog(), { hint: "Alt + A" }),
    act("symbol", locx("Symbol search"), () => app.openSymbolSearch()),
    act("compare", locx("Compare or add symbol"), click("#compareBtn")),
    act("interval", locx("Change interval"), () => app.openIntervalBox("")),
    act("replay", locx("Bar replay"), click("#replayBtn"), { on: !!p?.replay }),
    act("chart-only", locx("Chart only"), () => app.chartOnly?.(true)),
    act("fullscreen", locx("Fullscreen"), click("#fullBtn")),
    act("reset", locx("Reset chart view"), () => app.resetView(), { hint: "Alt + R" }),
    act("log", locx("Logarithmic price scale"), click("#logBtn"), { on: !!p?.cfg.log, home: false }),
    act("save-layout", locx("Save layout"), () => app.saveLayout(), { hint: mac() ? "⌘ S" : "Ctrl + S", home: false }),
    act("image", locx("Download chart image"), click("#snapBtn"), { hint: "Alt + Shift + S", home: false }),
    act("csv", locx("Export chart data (CSV)"), () => app.exportCsv(), { home: false }),
    act("undo", locx("Undo"), () => app.undo(), { home: false }),
    act("redo", locx("Redo"), () => app.redo(), { home: false }),
    act("hide-drawings", locx("Hide or show all drawings"), () => app.active?.toggleAllDrawings("hidden"), { hint: "Alt + Shift + H", home: false }),
    act("lock-drawings", locx("Lock or unlock all drawings"), () => app.active?.toggleAllDrawings("locked"), { hint: "Alt + Shift + L", home: false }),
    act("shortcuts", locx("Keyboard shortcuts"), () => app.openShortcuts(), { hint: "?" }),
  ];
  // The layout sizes, as in the top bar's layout menu.
  list.push(...GRIDS.map(([v, label]) => ({
    id: `grid:${v}`, group: "Charts", label, en: GRID_EN[v] || `${v} charts`, keys: [loc("Charts"), "Charts", "Layout"], on: String(app.state.layout) === v,
    run: () => { app.setLayout(v); syncPickMenus(app); },
  })));
  // Chart types, as in the top bar's chart type menu.
  list.push(...CHART_TYPES.map(([v, en]) => ({
    id: `type:${v}`, group: "Chart type", label: loc(en), en, keys: [loc("Chart type"), "Chart type"], on: p?.cfg.type === v,
    run: () => {
      if (!app.active) return;
      app.active.cfg.type = v;
      app.active.render(true);
      app.persist();
      syncPickMenus(app);
    },
  })));
  // Drawing tools, as on the left toolbar.
  list.push(...TOOLS.filter((t) => t.id !== "cursor").map((t) => ({
    id: `draw:${t.id}`, group: "Drawing", label: loc(t.label), en: t.label, keys: [loc("Drawing"), "Drawing"], on: app.tool === t.id,
    run: () => app.pickDrawTool(t.id),
  })));
  return list;
}

export function mountChartPalette(app) {
  mountPalette({
    commands: () => chartCommands(app),
    openSettings: (page) => app.openSettings(page),
    // A symbol from the list opens on the active chart; text typed with no match is looked up first.
    openSymbol: async (sym) => {
      if (String(sym).includes(":")) return app.setSymbol(sym);
      try {
        const r = await api.get(`/api/resolve?symbol=${encodeURIComponent(sym)}`);
        app.setSymbol(r.id);
      } catch (e) {
        app.toast(esc(e.message), "err");
      }
    },
  });
}
