// Instant tooltips for bar charts: any element with data-tip shows its text beside the pointer the
// moment the pointer is over it (the browser's own title tooltips wait about a second). Lines in
// the text are separated by "\n". Installed once per page, on first import.
let tip = null;
const hide = () => tip && (tip.hidden = true);
function show(el, x, y) {
  if (!tip) {
    tip = document.createElement("div");
    tip.className = "bar-tip";
    tip.setAttribute("role", "tooltip");
    document.body.appendChild(tip);
  }
  const text = el.getAttribute("data-tip");
  if (tip.textContent !== text) tip.textContent = text;
  tip.hidden = false;
  const r = tip.getBoundingClientRect();
  let left = x + 14, top = y + 14;
  if (left + r.width > innerWidth - 6) left = x - r.width - 14;
  if (top + r.height > innerHeight - 6) top = y - r.height - 14;
  tip.style.left = `${Math.max(6, left)}px`;
  tip.style.top = `${Math.max(6, top)}px`;
}
if (typeof document !== "undefined" && !window.__owBarTips) {
  window.__owBarTips = true;
  document.addEventListener("pointermove", (e) => {
    const el = e.target.closest?.("[data-tip]");
    if (el && e.pointerType !== "touch") show(el, e.clientX, e.clientY);
    else hide();
  }, { passive: true });
  document.addEventListener("pointerdown", (e) => {
    const el = e.target.closest?.("[data-tip]");
    if (el && e.pointerType === "touch") show(el, e.clientX, e.clientY);
    else hide();
  }, { passive: true });
  document.addEventListener("scroll", hide, { capture: true, passive: true });
  document.addEventListener("pointerleave", hide);
}
