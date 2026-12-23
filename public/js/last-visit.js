// When you were last here, for "Since you were last here" on the home page (home.js). Every page
// (site.js mountSite, the chart's app.js) touches it: `seen` is the last time a page was open, and a
// page opened after more than GAP away starts a new visit, whose `from` is the `seen` before it.
// Kept in this browser only (localStorage).
const KEY = "ow.visit";
export const GAP = 2 * 3600; // seconds away that start a new visit
export const MAX_BACK = 14 * 86400; // looking back no further than this

// Records a page open at `now` (seconds) and returns { from, seen }: `from` is null on a first visit.
export function touchVisit(now = Date.now() / 1000, store = globalThis.localStorage) {
  const t = Math.floor(now);
  let v = null;
  try { v = JSON.parse(store?.getItem(KEY)); } catch { /* none, or unreadable */ }
  if (!(v?.seen > 0) || v.seen > t) v = { from: null, seen: t };
  else if (t - v.seen > GAP) v = { from: v.seen, seen: t };
  else v = { from: v.from ?? null, seen: t };
  try { store?.setItem(KEY, JSON.stringify(v)); } catch { /* private mode: no memory */ }
  return v;
}

// The start of this visit's look back (seconds), at most MAX_BACK ago; null on a first visit.
export const visitFrom = (v, now = Date.now() / 1000) => (v?.from > 0 ? Math.max(v.from, Math.floor(now) - MAX_BACK) : null);

// Touches now, and again every five minutes while the page is in view. Returns this page's visit
// (the same one however often it's called).
let visit = null;
export function trackVisit() {
  if (visit) return visit;
  visit = touchVisit();
  setInterval(() => !document.hidden && touchVisit(), 300e3);
  document.addEventListener("visibilitychange", () => !document.hidden && touchVisit());
  return visit;
}
