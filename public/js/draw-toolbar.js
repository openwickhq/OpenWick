// The small toolbar that floats above a selected drawing: colour, line thickness, line style,
// Fibonacci levels, position size (long and short), style templates (draw-styles.js), edit text (notes), alert
// (lines and rectangles), lock, clone and delete. One per chart; it follows the drawing
// as the chart scrolls and hides while a drawing is being made or dragged.
import { colorOf, DEFAULT_LINE, DASHES, TOOL_BY_ID, levelColorOf, cleanLevelColors, POSITION_TOOLS, drawingSizing, positionLevels } from "./drawings.js";
import { cleanSizing, readSizing, moneyOf, fmtQty, fmtMoney, paperTicket } from "./position-size.js";
import { LEVEL_TOOLS, levelsOf, levelsText, parseLevels, styleOf, applyStyle, resetStyle, sameStyle, templatesFor, saveTemplate, deleteTemplate, defaultFor, setDefault } from "./draw-styles.js";
import { askText } from "./dialog.js";
import { esc } from "./api.js";
import { loc, locx } from "./i18n.js";

const PALETTE = [
  "#f23645", "#ff9800", "#ffeb3b", "#4caf50", "#089981", "#00bcd4", "#2962ff", "#2c3e50", "#9c27b0", "#e91e63",
  "#ffffff", "#d1d1d1", "#9e9e9e", "#787b86", "#5d606b", "#434651", "#2a2e39", "#1e1e1e", "#000000", "#8d6e63",
];
const WIDTHS = [1, 2, 3, 4];
const STYLES = [
  ["solid", locx("Solid")],
  ["dashed", locx("Dashed")],
  ["dotted", locx("Dotted")],
];
const LINE_TYPES = new Set(["trend", "ray", "extended", "hline", "hray", "channel", "arrow", "crossline"]);
const NO_STROKE = new Set(["text", "arrowup", "arrowdown"]);

const svg = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
const ICONS = {
  text: svg('<path d="M5 6h14M12 6v13"/>'),
  alert: svg('<path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 20h4"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  unlock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>'),
  clone: svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'),
  del: svg('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  levels: svg('<path d="M4 5h16M4 10h16M4 14h16M4 19h16" stroke-dasharray="2 2"/><path d="M8 3v18"/>'),
  style: svg('<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.3-1-1.6-1-2.8 0-1 .8-1.6 1.8-1.6h2.2a3.7 3.7 0 0 0 3.7-3.7C20.5 6.6 16.7 3.5 12 3.5z"/><circle cx="7.5" cy="11" r="1.1"/><circle cx="10" cy="7.3" r="1.1"/><circle cx="14.5" cy="7.3" r="1.1"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  extendLeft: svg('<path d="M21 6H3m0 12h18M7 2L3 6l4 4M7 14l-4 4 4 4"/>'),
  extendRight: svg('<path d="M3 6h18M3 18h18M17 2l4 4-4 4M17 14l4 4-4 4"/>'),
  paper: svg('<rect x="3.5" y="6" width="17" height="13" rx="2"/><path d="M3.5 10h17M15 14.5h2.5M7 3.5h10"/>'),
  size: svg('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8.5 11.5h0M12 11.5h0M15.5 11.5h0M8.5 15h0M12 15h0M15.5 15h0M8.5 18h0M12 18h0M15.5 18h0"/>'),
};
const lineIcon = (w, dash) =>
  `<svg viewBox="0 0 24 24" class="dtb-line"><path d="M3 12h18" style="stroke-width:${w}" stroke-dasharray="${(DASHES[dash] || []).map((v) => v * 1.3).join(" ")}" stroke-linecap="butt"/></svg>`;

export class DrawToolbar {
  constructor(pane) {
    this.pane = pane;
    this.el = document.createElement("div");
    this.el.className = "dtb hidden";
    this.bar = document.createElement("div");
    this.bar.className = "dtb-bar";
    this.el.appendChild(this.bar);
    pane.el.appendChild(this.el);
    this.item = null;
    this.key = "";
    // Clicks on the toolbar stay off the chart underneath.
    for (const ev of ["mousedown", "click", "dblclick", "wheel"]) this.el.addEventListener(ev, (e) => e.stopPropagation());
    this.el.addEventListener("click", (e) => this.onClick(e));
    pane.drawings.onDraw = () => this.place();
  }

  hide() {
    this.el.classList.add("hidden");
    this.closePop();
    this.item = null;
    this.key = "";
  }

  // Called after every repaint of the drawings: show, refresh and move the toolbar as needed.
  place() {
    const p = this.pane,
      d = p.drawings.selected;
    if (!d || d.hidden || p.drawings.temp || p.dragging || p.app.tool !== "cursor" || !p.drawings.items.includes(d)) return this.hide();
    // The drawing may be on an indicator pane: its box is in that pane's coordinates.
    const L = p.layerOf(d);
    const inPane = L?.boxOf(d);
    if (!inPane) return this.hide();
    const paneTop = L.top(), paneH = L.height();
    const box = { ...inPane, top: inPane.top + paneTop, bottom: inPane.bottom + paneTop };
    const key = `${d.id}|${colorOf(d)}|${d.width || ""}|${d.dash || ""}|${d.levels || ""}|${d.locked ? 1 : 0}|${d.extendLeft === true}|${d.extendRight === true}|${d.account ?? ""}|${d.risk ?? ""}|${d.riskUnit ?? ""}|${d.accountCurrency ?? ""}`;
    if (key !== this.key || this.item !== d) {
      this.item = d;
      this.key = key;
      this.render(d);
    }
    this.el.classList.remove("hidden");
    const chartW = p.chart.timeScale().width();
    const w = this.el.offsetWidth,
      h = this.el.offsetHeight;
    const cx = Math.max(0, Math.min(chartW, (box.left + box.right) / 2));
    // Above the drawing; below it when there's no room above in its pane.
    let top = Math.max(box.top, paneTop) - h - 14;
    if (top < paneTop + 6) top = Math.min(paneTop + paneH - h - 6, Math.min(box.bottom, paneTop + paneH) + 14);
    const left = Math.max(6, Math.min(chartW - w - 6, cx - w / 2));
    this.el.style.transform = `translate(${Math.round(left)}px, ${Math.round(Math.max(6, top))}px)`;
  }

  render(d) {
    const stroke = !NO_STROKE.has(d.type);
    const btn = (act, inner, title, cls = "") => `<button data-act="${act}" class="${cls}" title="${title}">${inner}</button>`;
    this.bar.innerHTML =
      btn("color", `<span class="dtb-swatch" style="background:${colorOf(d)}"></span>`, loc("Colour")) +
      (stroke ? btn("width", lineIcon(d.width || 1.5, "solid"), loc("Line thickness")) + btn("dash", lineIcon(2, d.dash || "solid"), loc("Line style")) : "") +
      (LEVEL_TOOLS.has(d.type) ? btn("levels", ICONS.levels, loc("Fibonacci levels")) : "") +
      (POSITION_TOOLS.has(d.type) ? btn("size", ICONS.size, loc("Position size"), cleanSizing(d) ? "on" : "") + btn("paper", ICONS.paper, loc("Paper trade this plan")) : "") +
      (d.type === "rect" ? [["extendLeft", loc("Extend left")], ["extendRight", loc("Extend right")]].map(([key, label]) =>
        `<button data-act="${key}" class="${d[key] === true ? "on" : ""}" title="${esc(label)}" aria-label="${esc(label)}" aria-pressed="${d[key] === true}">${ICONS[key]}</button>`).join("") : "") +
      btn("style", ICONS.style, loc("Style templates")) +
      (d.type === "text" ? btn("text", ICONS.text, loc("Edit text")) : "") +
      (d.type === "rect" ? (d.pane ? "" : btn("alert", ICONS.alert, loc("Add price zone alert"))) :
        LINE_TYPES.has(d.type) ? btn("alert", ICONS.alert, loc("Add alert on this line")) : "") +
      '<span class="dtb-sep"></span>' +
      btn("lock", d.locked ? ICONS.lock : ICONS.unlock, d.locked ? loc("Unlock (allow moving)") : loc("Lock (stop it moving)"), d.locked ? "on" : "") +
      btn("clone", ICONS.clone, loc("Clone")) +
      btn("delete", ICONS.del, loc("Remove (Delete key)"));
  }

  save() {
    const p = this.pane;
    p.app.saveDrawings(p.cfg.symbol, p.drawings.items);
    p.drawings.update();
  }

  async onClick(e) {
    const d = this.item;
    if (!d) return;
    const p = this.pane;
    if (e.target.closest(".dtb-pop[data-kind=style]")) return this.onStyleClick(e);
    if (e.target.closest(".dtb-pop[data-kind=levels]")) return this.onLevelsClick(e);
    if (e.target.closest(".dtb-pop[data-kind=size]")) return this.onSizeClick(e);
    const b = e.target.closest("[data-act],[data-set]");
    if (!b) return;
    if (b.dataset.set) {
      const [k, v] = b.dataset.set.split(":");
      if (k === "color") d.color = v;
      if (k === "width") d.width = Number(v);
      if (k === "dash") d.dash = v === "solid" ? undefined : v;
      this.closePop();
      return this.save();
    }
    const act = b.dataset.act;
    if (["color", "width", "dash", "levels", "size", "style"].includes(act)) return this.togglePop(act, b);
    this.closePop();
    if (d.type === "rect" && ["extendLeft", "extendRight"].includes(act)) {
      d[act] = d[act] !== true;
      return this.save();
    }
    if (act === "text") {
      const t = await askText(loc("Note text:"), d.text || "", { ok: loc("Done") });
      if (t != null && t.trim()) {
        d.text = t.trim();
        this.save();
      }
    }
    if (act === "alert") return p.app.alertOnSelectedDrawing(p);
    if (act === "paper" && POSITION_TOOLS.has(d.type)) return this.paperTrade(d);
    if (act === "lock") {
      d.locked = !d.locked;
      this.save();
    }
    if (act === "clone") {
      const copy = structuredClone(d);
      copy.id = Math.random().toString(36).slice(2, 10);
      delete copy.locked;
      copy.points = d.points.map((pt) => p.shiftPoint(pt, 24, 24));
      p.drawings.items.push(copy);
      p.drawings.selected = copy;
      this.save();
    }
    if (act === "delete") p.deleteSelectedDrawing();
  }

  // Fill the paper order ticket from a long or short plan. Paper trading is in the symbol's own
  // currency, so the plan's prices are taken from its own-currency copy; the sized quantity is the same
  // in any currency. "Now" is the replayed bar in replay, else the latest price.
  paperTrade(d) {
    const p = this.pane;
    if (p.app.active !== p) p.app.setActive(p);
    const own = p.ownCopy ? p.ownCopy(d) : d;
    const { dir, entry, stop, target } = positionLevels(own);
    const sz = drawingSizing(d, p.cfg?.symbol, p.shownCurrency?.(), p.moneyRate ? (c, t) => p.moneyRate(c, t) : null);
    const current = p.replay ? p.bars?.[p.replay.index]?.close : p.app.prices?.[p.cfg.symbol] ?? p.bars?.at(-1)?.close;
    const t = paperTicket({ dir, entry, stop, target, current, qty: sz?.qty });
    if (!t) return;
    p.app.panels?.fillPaperTicket(t);
  }

  togglePop(kind, anchor) {
    if (this.pop?.dataset.kind === kind) return this.closePop();
    this.closePop();
    const d = this.item;
    const pop = document.createElement("div");
    pop.className = "dtb-pop";
    pop.dataset.kind = kind;
    if (kind === "color")
      pop.innerHTML =
        `<div class="dtb-pal">${PALETTE.map((c) => `<button data-set="color:${c}" class="${c === colorOf(d) ? "on" : ""}" style="background:${c}" title="${c}"></button>`).join("")}</div>` +
        `<label class="dtb-custom">${loc("Custom")} <input type="color" value="${/^#[0-9a-f]{6}$/i.test(colorOf(d)) ? colorOf(d) : DEFAULT_LINE.light}" /></label>`;
    if (kind === "width")
      pop.innerHTML = WIDTHS.map((w) => `<button data-set="width:${w}" class="row ${Math.round(d.width || 1.5) === w ? "on" : ""}">${lineIcon(w, "solid")}<span>${w}px</span></button>`).join("");
    if (kind === "dash")
      pop.innerHTML = STYLES.map(([v, l]) => `<button data-set="dash:${v}" class="row ${(d.dash || "solid") === v ? "on" : ""}">${lineIcon(2, v)}<span>${loc(l)}</span></button>`).join("");
    if (kind === "levels")
      pop.innerHTML = `<div class="dtb-h">${esc(loc("Fibonacci levels"))}</div>` +
        `<input class="dtb-lv" value="${esc(levelsText(levelsOf(d)))}" spellcheck="false" aria-label="${esc(loc("Fibonacci levels"))}">` +
        `<div class="dtb-hint">${esc(loc("Numbers separated by commas, like 0, 0.5, 0.618, 1. Up to 24."))}</div><div class="dtb-err"></div>` +
        `<div class="dtb-level-colors">${levelsOf(d).map((level) => {
          const color = levelColorOf(d, level);
          const hex = /^#[0-9a-f]{6}$/i.test(color) ? color : "#787b86";
          return `<label class="dtb-custom"><span>${level}</span><input type="color" data-level-color="${level}" value="${hex}" aria-label="${esc(loc("Colour"))} ${level}"></label>`;
        }).join("")}</div>` +
        `<div class="dtb-btns"><button data-lv="std">${esc(loc("Standard levels"))}</button><button data-lv="ok" class="primary">${esc(loc("Apply"))}</button></div>`;
    if (kind === "style") pop.innerHTML = this.styleMenu(d);
    if (kind === "size") pop.innerHTML = this.sizeMenu(d);
    this.el.appendChild(pop);
    pop.style.left = `${anchor.offsetLeft}px`;
    this.pop = pop; // before initSizeMenu, which shows the result for the values already in it
    if (kind === "size") this.initSizeMenu(pop);
    const lv = pop.querySelector(".dtb-lv");
    if (lv) {
      lv.focus();
      lv.select();
      lv.onkeydown = (ev) => {
        if (ev.key === "Enter") pop.querySelector('[data-lv="ok"]').click();
        if (ev.key === "Escape") this.closePop();
        ev.stopPropagation();
      };
    }
    for (const input of pop.querySelectorAll('[data-level-color]')) input.oninput = () => {
      d.levelColors = { ...cleanLevelColors(d.levelColors), [input.dataset.levelColor]: input.value };
      this.save();
    };
    const input = pop.querySelector('input[type="color"]:not([data-level-color])');
    if (input)
      input.oninput = (e) => {
        d.color = e.target.value;
        this.save();
      };
    this.pop = pop;
    this.offPop = (ev) => {
      if (!this.el.contains(ev.target)) this.closePop();
    };
    setTimeout(() => document.addEventListener("mousedown", this.offPop), 0);
  }

  // The style templates menu: this tool's saved styles, then save, default and reset.
  styleMenu(d) {
    const book = this.pane.app.drawStyles();
    const list = templatesFor(book, d.type);
    this.tplNames = list.map(([n]) => n);
    const mine = styleOf(d), def = defaultFor(book, d.type);
    const hasDefault = Object.keys(def).length > 0;
    const row = (attr, label, on = false) => `<button ${attr} class="row ${on ? "on" : ""}"><span>${esc(label)}</span>${on ? ICONS.check : ""}</button>`;
    return `<div class="dtb-h">${esc(loc("Styles for {tool}", { tool: loc(TOOL_BY_ID[d.type]?.label || d.type) }))}</div>` +
      (list.length
        ? list.map(([name, st], i) => `<div class="dtb-tpl">${row(`data-tpl="${i}"`, name, sameStyle(st, mine))}<button data-tpl-del="${i}" class="dtb-x" title="${esc(loc("Delete this style"))}">${svg('<path d="M7 7l10 10M17 7L7 17"/>')}</button></div>`).join("")
        : `<div class="dtb-empty">${esc(loc("No saved styles for this tool yet."))}</div>`) +
      '<div class="dtb-hr"></div>' +
      row('data-sty="save"', loc("Save this style…")) +
      row('data-sty="default"', loc("Use this style for new drawings"), hasDefault && sameStyle(def, mine)) +
      row('data-sty="reset"', loc("Reset to the standard look")) +
      (hasDefault ? row('data-sty="nodefault"', loc("New drawings: back to the standard look")) : "");
  }

  async onStyleClick(e) {
    const d = this.item, app = this.pane.app, book = app.drawStyles();
    const tpl = e.target.closest("[data-tpl]"), del = e.target.closest("[data-tpl-del]"), act = e.target.closest("[data-sty]")?.dataset.sty;
    const nameAt = (el, k) => this.tplNames?.[Number(el.dataset[k])];
    if (del) {
      deleteTemplate(book, d.type, nameAt(del, "tplDel"));
      app.persist();
      this.pop.innerHTML = this.styleMenu(d);
      return;
    }
    if (tpl) {
      const st = book[d.type]?.templates?.[nameAt(tpl, "tpl")];
      this.closePop();
      if (st) applyStyle(d, st);
      return this.save();
    }
    if (!act) return;
    this.closePop();
    if (act === "save") {
      const name = await askText(loc("Name for this style:"), "", { ok: loc("Save"), field: { max: 60, placeholder: loc("For example: Support, thick red") } });
      if (!name?.trim()) return;
      saveTemplate(book, d.type, name, styleOf(d));
      app.persist();
      return app.toast(loc("Style saved. Pick it from this menu on any drawing made with this tool."));
    }
    if (act === "default") {
      setDefault(book, d.type, styleOf(d));
      app.persist();
      return app.toast(loc("New drawings with this tool will start with this style."));
    }
    if (act === "nodefault") {
      setDefault(book, d.type, null);
      app.persist();
      return app.toast(loc("New drawings with this tool will start with the standard look."));
    }
    if (act === "reset") {
      resetStyle(d);
      return this.save();
    }
  }

  // The position size menu (long and short): account size and risk per trade, as a percentage of the
  // account or a fixed amount, with the result worked out as you type. Nothing is saved until Apply,
  // and only when both numbers are good; an empty account size turns sizing off.
  sizeMenu(d) {
    // A drawing without sizing offers the last values entered in the chart's currency, or 1% risk.
    // A sized one keeps the currency its account was typed in (the symbol's own on older drawings),
    // whatever the chart shows now; the labels show its amounts converted.
    const cur = this.pane.shownCurrency?.();
    const on = cleanSizing(d);
    const s = on || this.pane.app.rememberedSizing?.(cur);
    this.sizeCode = on ? d.accountCurrency || this.pane.ownMoneyCode?.() || moneyOf(cur).code : moneyOf(cur).code;
    const code = this.sizeCode;
    this.sizeUnit = s?.riskUnit || "percent";
    const input = (key, value, label) =>
      `<input class="dtb-num" data-sz="${key}" inputmode="decimal" autocomplete="off" spellcheck="false" value="${esc(value)}" aria-label="${esc(label)}">`;
    const unitBtn = (unit, text, title) =>
      `<button data-unit="${unit}" class="${this.sizeUnit === unit ? "on" : ""}" title="${esc(title)}" aria-pressed="${this.sizeUnit === unit}">${esc(text)}</button>`;
    return `<div class="dtb-h">${esc(loc("Position size"))}</div>` +
      `<div class="dtb-size">` +
      `<span>${esc(loc("Account size"))}</span><span class="dtb-in">${input("account", s ? String(s.account) : "", loc("Account size"))}${code ? `<span class="dtb-cur">${esc(code)}</span>` : ""}</span>` +
      `<span>${esc(loc("Risk per trade"))}</span><span class="dtb-in">${input("risk", s ? String(s.risk) : "1", loc("Risk per trade"))}` +
      `<span class="dtb-seg">${unitBtn("percent", "%", loc("Percentage of the account"))}${unitBtn("amount", code || loc("Fixed amount"), loc("Fixed amount"))}</span></span>` +
      `</div>` +
      `<div class="dtb-hint">${esc(loc("Clear the account size to turn sizing off."))}</div><div class="dtb-err"></div>` +
      `<div class="dtb-sz-out"></div>` +
      `<div class="dtb-btns">${cleanSizing(d) ? `<button data-szact="off">${esc(loc("Turn off"))}</button>` : ""}<button data-szact="ok" class="primary">${esc(loc("Apply"))}</button></div>`;
  }

  initSizeMenu(pop) {
    const first = pop.querySelector('[data-sz="account"]');
    first.focus();
    first.select();
    for (const el of pop.querySelectorAll(".dtb-num")) {
      el.oninput = () => {
        el.classList.remove("bad");
        pop.querySelector(".dtb-err").textContent = "";
        this.showSize();
      };
      el.onkeydown = (ev) => {
        if (ev.key === "Enter") this.applySize();
        if (ev.key === "Escape") this.closePop();
        ev.stopPropagation(); // keeps letters and Delete away from the chart's shortcuts
      };
    }
    this.showSize();
  }

  sizeInputs() {
    const v = (k) => this.pop.querySelector(`[data-sz="${k}"]`).value;
    return { account: v("account"), risk: v("risk"), riskUnit: this.sizeUnit };
  }

  // The result for what's typed so far, under the inputs (empty until both numbers are good).
  showSize() {
    const out = this.pop?.querySelector(".dtb-sz-out");
    if (!out) return;
    const r = readSizing(this.sizeInputs());
    const sz = r.sizing && drawingSizing({ ...this.item, ...r.sizing, accountCurrency: this.sizeCode || undefined }, this.pane.cfg?.symbol,
      this.pane.shownCurrency?.(), this.pane.moneyRate ? (c, t) => this.pane.moneyRate(c, t) : null);
    if (!sz) return (out.innerHTML = "");
    const row = (label, value) => `<span>${esc(label)}</span><b>${esc(value)}</b>`;
    out.innerHTML = `<div class="dtb-sz-grid">` +
      row(loc("Quantity"), fmtQty(sz.qty, sz.digits)) +
      row(loc("Loss at stop"), fmtMoney(sz.atStop, sz.code)) +
      row(loc("Profit at target"), fmtMoney(sz.atTarget, sz.code)) +
      row(loc("Position value"), fmtMoney(sz.cost, sz.code)) +
      `</div>` +
      (sz.exceeds ? `<div class="dtb-warn">${esc(loc("The position costs more than the account."))}</div>` : "");
  }

  applySize() {
    const d = this.item, pop = this.pop;
    if (!d || !pop) return;
    const r = readSizing(this.sizeInputs());
    if (r.error) {
      const el = pop.querySelector(`[data-sz="${r.error}"]`);
      el.classList.add("bad");
      el.focus();
      pop.querySelector(".dtb-err").textContent = r.error === "account"
        ? loc("Type the account size as a positive number, like 10000.")
        : this.sizeUnit === "percent"
          ? loc("Type the risk as a percentage above 0 and up to 100, like 1.")
          : loc("Type the risk as a positive amount, no larger than the account.");
      return;
    }
    if (r.off) return this.sizeOff();
    Object.assign(d, r.sizing);
    if (this.sizeCode) d.accountCurrency = this.sizeCode;
    else delete d.accountCurrency;
    this.pane.app.rememberSizing(r.sizing, this.sizeCode);
    this.closePop();
    this.save();
  }

  sizeOff() {
    const d = this.item;
    delete d.account;
    delete d.risk;
    delete d.riskUnit;
    delete d.accountCurrency;
    this.pane.app.rememberSizing(null, this.sizeCode);
    this.closePop();
    this.save();
  }

  onSizeClick(e) {
    const unit = e.target.closest("[data-unit]")?.dataset.unit;
    if (unit) {
      this.sizeUnit = unit;
      for (const b of this.pop.querySelectorAll("[data-unit]")) {
        b.classList.toggle("on", b.dataset.unit === unit);
        b.setAttribute("aria-pressed", String(b.dataset.unit === unit));
      }
      this.pop.querySelector('[data-sz="risk"]').focus();
      return this.showSize();
    }
    const act = e.target.closest("[data-szact]")?.dataset.szact;
    if (act === "ok") return this.applySize();
    if (act === "off") return this.sizeOff();
  }

  onLevelsClick(e) {
    const d = this.item, pop = this.pop;
    const b = e.target.closest("[data-lv]");
    if (!b) return;
    if (b.dataset.lv === "std") {
      delete d.levels;
      delete d.levelColors;
      this.closePop();
      return this.save();
    }
    const lv = parseLevels(pop.querySelector(".dtb-lv").value);
    if (!lv) {
      pop.querySelector(".dtb-err").textContent = loc("Use numbers separated by commas, like 0, 0.5, 1.");
      return;
    }
    d.levels = lv;
    this.closePop();
    this.save();
  }

  closePop() {
    this.pop?.remove();
    this.pop = null;
    if (this.offPop) document.removeEventListener("mousedown", this.offPop);
    this.offPop = null;
  }
}
