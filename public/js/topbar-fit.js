// Keeps the chart page's top bar on one line at any window width, with no scrolling. When it
// doesn't fit, it folds in steps, least-used first, until it does: some labels become icons, then
// buttons move into the "More" (⋯) menu at the right end. Widening the window unfolds them again.
import { loc } from "./i18n.js";

const STEPS = [
  { more: ["#fullBtn", "#snapBtn", "#shareBtn", "#csvBtn", "#themeBtn"] },
  { more: ["#compareBtn"] },
  { more: ["#undoBtn", "#redoBtn"] },
  { fold: ["#tbQuote .tq-chg"] },
  { fold: [":scope > .sep"], tight: true },
  // Still too wide: the view tabs scroll sideways instead of pushing the buttons off the window, and
  // on the narrowest windows Settings joins the More menu, so it can always be reached.
  { cls: "tabs-scroll" },
  { more: ["#settingsBtn"] },
];
// The toolbar on the chart folds labels into icons, least-used first; if it still doesn't fit it
// wraps onto a second line, so every button stays in view.
const CHART_STEPS = [["#typeLabel", "#gridLabel"], ["#alertBtn > span", "#replayBtn > span"], ["#layoutName"], ["#indicatorsBtn > span", "#syncLabel > span"]];
// What each button is called in the More menu.
const LABEL = {
  fullBtn: loc("Fullscreen"), snapBtn: loc("Download chart image"), shareBtn: loc("Share card"), csvBtn: loc("Export chart data (CSV)"), themeBtn: loc("Light / dark theme"),
  syncLabel: loc("Same symbol on every chart"), tplBtn: loc("Chart templates"), compareBtn: loc("Compare or add symbol"),
  undoBtn: loc("Undo"), redoBtn: loc("Redo"), settingsBtn: loc("Settings"), replayBtn: loc("Bar replay"), alertBtn: loc("Create alert"),
};
const SYNC_IC = '<svg viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>';
const KEYS = { undoBtn: "Ctrl+Z", redoBtn: "Ctrl+Y", alertBtn: "Alt+A" };

export function initTopbarFit() {
  const bar = document.querySelector(".topbar");
  const moreDd = document.querySelector("#moreDd"), moreBtn = document.querySelector("#moreBtn"), menu = document.querySelector("#moreMenu");
  if (!bar || !moreDd) return;
  const all = (sels) => sels.flatMap((s) => [...bar.querySelectorAll(s)]);

  const fits = () => bar.scrollWidth <= bar.clientWidth + 1;
  let busy = false;
  function fit() {
    if (busy) return;
    busy = true;
    for (const el of bar.querySelectorAll(".tb-fold, .tb-more")) el.classList.remove("tb-fold", "tb-more");
    bar.classList.remove("tight", "tabs-scroll");
    moreDd.hidden = true;
    for (const step of STEPS) {
      if (fits()) break;
      for (const el of all(step.fold || [])) el.classList.add("tb-fold");
      for (const el of all(step.more || [])) el.classList.add("tb-more");
      if (step.more) moreDd.hidden = false;
      if (step.tight) bar.classList.add("tight");
      if (step.cls) bar.classList.add(step.cls);
    }
    if (moreDd.hidden) close();
    busy = false;
  }
  let raf = 0;
  const later = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(fit);
  };
  new ResizeObserver(later).observe(bar);
  const cbar = document.querySelector("#chartbar");
  if (cbar) {
    const cfits = () => cbar.scrollWidth <= cbar.clientWidth + 1;
    let craf = 0;
    const cfit = () => {
      for (const el of cbar.querySelectorAll(".tb-fold")) el.classList.remove("tb-fold");
      cbar.classList.remove("wrap");
      for (const sels of CHART_STEPS) {
        if (cfits()) break;
        for (const s of sels) for (const el of cbar.querySelectorAll(s)) el.classList.add("tb-fold");
      }
      if (!cfits()) cbar.classList.add("wrap");
    };
    const clater = () => {
      cancelAnimationFrame(craf);
      craf = requestAnimationFrame(cfit);
    };
    new ResizeObserver(clater).observe(cbar);
    new MutationObserver(clater).observe(cbar, { childList: true, characterData: true, subtree: true });
    document.fonts?.ready.then(clater);
  }
  // A longer symbol or layout name needs room too.
  new MutationObserver(later).observe(bar, { childList: true, characterData: true, subtree: true });
  document.fonts?.ready.then(later);
  fit();

  // ----- the More menu -----
  function draw() {
    menu.innerHTML = [...bar.querySelectorAll(".tb-more")].map((el) => {
      const id = el.id, ic = el.querySelector("svg")?.outerHTML || "";
      if (id === "syncLabel") {
        const on = el.querySelector("input").checked;
        return `<button role="menuitemcheckbox" aria-checked="${on}" data-for="${id}">${SYNC_IC}<span class="cm-l">${LABEL[id]}</span><span class="n">${on ? loc("On") : loc("Off")}</span></button>`;
      }
      return `<button role="menuitem" data-for="${id}" ${el.disabled ? "disabled" : ""}>${ic}<span class="cm-l">${LABEL[id] || el.title}</span><span class="n">${KEYS[id] || ""}</span></button>`;
    }).join("");
  }
  function open() {
    draw();
    moreDd.classList.add("open");
    moreBtn.setAttribute("aria-expanded", "true");
    const r = moreBtn.getBoundingClientRect();
    menu.style.top = `${r.bottom + 4}px`;
    menu.style.left = `${Math.max(6, r.right - menu.offsetWidth)}px`;
  }
  function close() {
    moreDd.classList.remove("open");
    moreBtn.setAttribute("aria-expanded", "false");
  }
  moreBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    moreDd.classList.contains("open") ? close() : open();
  });
  menu.addEventListener("click", (e) => {
    e.stopPropagation();
    const b = e.target.closest("[data-for]");
    if (!b || b.disabled) return;
    const el = document.getElementById(b.dataset.for);
    close();
    if (el.id === "syncLabel") {
      const box = el.querySelector("input");
      box.checked = !box.checked;
      box.dispatchEvent(new Event("change", { bubbles: true }));
    } else el.click();
  });
  document.addEventListener("click", close);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && moreDd.classList.contains("open")) {
      close();
      moreBtn.focus();
    }
  });
}
