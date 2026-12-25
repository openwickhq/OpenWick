// Drawing tools, rendered as a Lightweight Charts series primitive. Points are stored as
// { time (UTC seconds), price } so drawings stay put when you change timeframe.

import { loc, locx } from "./i18n.js";
import { cleanSizing, positionSize, qtyDigits, moneyOf, fmtQty, fmtMoney } from "./position-size.js";
export const TOOLS = [
  { id: "cursor", label: locx("Cursor"), icon: '<path d="M5 3l14 7-6 2-2 6z"/>' },
  {
    id: "trend",
    label: locx("Trend line"),
    points: 2,
    icon: '<path d="M4 19L20 5"/><circle cx="4" cy="19" r="1.6"/><circle cx="20" cy="5" r="1.6"/>',
  },
  {
    id: "ray",
    label: locx("Ray"),
    points: 2,
    icon: '<path d="M4 19L21 4"/><circle cx="4" cy="19" r="1.6"/><circle cx="11" cy="13" r="1.6"/>',
  },
  {
    id: "extended",
    label: locx("Extended line"),
    points: 2,
    icon: '<path d="M2 21L22 3"/><circle cx="8" cy="16" r="1.6"/><circle cx="16" cy="9" r="1.6"/>',
  },
  {
    id: "hline",
    label: locx("Horizontal line"),
    points: 1,
    icon: '<path d="M3 12h18"/><circle cx="12" cy="12" r="1.6"/>',
  },
  {
    id: "hray",
    label: locx("Horizontal ray"),
    points: 1,
    icon: '<path d="M8 12h13"/><circle cx="8" cy="12" r="1.6"/>',
  },
  {
    id: "vline",
    label: locx("Vertical line"),
    points: 1,
    icon: '<path d="M12 3v18"/><circle cx="12" cy="12" r="1.6"/>',
  },
  {
    id: "channel",
    label: locx("Parallel channel"),
    points: 3,
    icon: '<path d="M3 15L15 5M9 21l12-10"/>',
  },
  {
    id: "rect",
    label: locx("Rectangle"),
    points: 2,
    icon: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
  },
  {
    id: "fib",
    label: locx("Fib retracement"),
    points: 2,
    icon: '<path d="M3 5h18M3 10h18M3 14h18M3 19h18" stroke-dasharray="2 2"/>',
  },
  {
    id: "measure",
    label: locx("Measure"),
    points: 2,
    icon: '<path d="M3.5 15.5l12-12 5 5-12 12z"/><path d="M7 12l2 2M10 9l1.5 1.5M13 6l2 2"/>',
  },
  {
    id: "long",
    label: locx("Long position"),
    points: 2,
    icon: '<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M4 14h16M12 11V6.5M9.5 9l2.5-2.5 2.5 2.5"/>',
  },
  {
    id: "short",
    label: locx("Short position"),
    points: 2,
    icon: '<rect x="4" y="4" width="16" height="16" rx="1.5"/><path d="M4 10h16M12 13v4.5M9.5 15l2.5 2.5 2.5-2.5"/>',
  },
  {
    id: "text",
    label: locx("Text note"),
    points: 1,
    icon: '<path d="M5 6h14M12 6v13"/>',
  },
  {
    id: "crossline",
    label: locx("Cross line"),
    points: 1,
    icon: '<path d="M3 12h18M12 3v18"/><circle cx="12" cy="12" r="1.6"/>',
  },
  {
    id: "arrow",
    label: locx("Arrow"),
    points: 2,
    icon: '<path d="M4 20L19 5"/><path d="M11 5h8v8"/>',
  },
  {
    id: "fibext",
    label: locx("Trend-based fib extension"),
    points: 3,
    icon: '<path d="M3 20l4-8 4 5" stroke-dasharray="2 2"/><path d="M12 5h9M12 9h9M12 13h9M12 17h9"/>',
  },
  {
    id: "pitchfork",
    label: locx("Pitchfork"),
    points: 3,
    icon: '<path d="M3 13h18M9 6h12M9 20h12M9 6v14"/><circle cx="3" cy="13" r="1.6"/>',
  },
  {
    id: "ellipse",
    label: locx("Ellipse"),
    points: 2,
    icon: '<ellipse cx="12" cy="12" rx="9" ry="6"/>',
  },
  {
    id: "triangle",
    label: locx("Triangle"),
    points: 3,
    icon: '<path d="M12 4L21 19H3z"/>',
  },
  {
    id: "brush",
    label: locx("Brush (press and drag)"),
    freehand: true,
    icon: '<path d="M3 17c3-6 6 2 9-3s4-7 9-8"/>',
  },
  {
    id: "arrowup",
    label: locx("Arrow mark up"),
    points: 1,
    icon: '<path d="M12 4l6 7h-4v9h-4v-9H6z"/>',
  },
  {
    id: "arrowdown",
    label: locx("Arrow mark down"),
    points: 1,
    icon: '<path d="M12 20l6-7h-4V4h-4v9H6z"/>',
  },
  {
    id: "pricerange",
    label: locx("Price range"),
    points: 2,
    icon: '<path d="M5 4h14M5 20h14M12 7v10M9 10l3-3 3 3M9 14l3 3 3-3"/>',
  },
  {
    id: "daterange",
    label: locx("Date range"),
    points: 2,
    icon: '<path d="M4 5v14M20 5v14M7 12h10M10 9l-3 3 3 3M14 9l3 3-3 3"/>',
  },
  {
    id: "avwap",
    label: locx("Anchored VWAP (click the start bar)"),
    points: 1,
    indicator: "avwap",
    icon: '<path d="M4 18c4-1 5-8 9-9s5 2 7 1"/><circle cx="4" cy="18" r="1.8"/>',
  },
];
export const TOOL_BY_ID = Object.fromEntries(TOOLS.map((t) => [t.id, t]));
// How the tools are grouped on the left toolbar: each group is one button that shows the tool
// last used from it, with a menu of the rest.
export const TOOL_GROUPS = [
  { id: "cursor", label: locx("Cursor"), tools: ["cursor"] },
  { id: "lines", label: locx("Lines"), tools: ["trend", "ray", "extended", "hline", "hray", "vline", "crossline", "arrow", "channel"] },
  { id: "fib", label: locx("Fibonacci and pitchfork"), tools: ["fib", "fibext", "pitchfork"] },
  { id: "shapes", label: locx("Shapes"), tools: ["rect", "ellipse", "triangle", "brush"] },
  { id: "notes", label: locx("Notes and arrow marks"), tools: ["text", "arrowup", "arrowdown"] },
  { id: "measure", label: locx("Positions and ranges"), tools: ["long", "short", "pricerange", "daterange", "avwap"] },
  // Its own button, below the groups, next to zoom in and zoom out.
  { id: "ruler", label: locx("Measure"), tools: ["measure"], own: true },
];
export const FIBEXT_LEVELS = [0, 0.382, 0.618, 1, 1.272, 1.618, 2, 2.618];

// Trend-based fib extension: the move from a to b, repeated from c, at `lv` of its size.
export const fibExtPrice = (a, b, c, lv) => c + (b - a) * lv;

// Pitchfork from three screen points: the median line runs from `a` through the middle of b–c,
// and the two outer lines run from b and c parallel to it. Each line is [start, far end].
export function pitchforkLines(a, b, c, far = 1e5) {
  const m = { x: (b.x + c.x) / 2, y: (b.y + c.y) / 2 };
  const dx = m.x - a.x,
    dy = m.y - a.y,
    len = Math.hypot(dx, dy) || 1;
  const go = (p) => ({ x: p.x + (dx / len) * far, y: p.y + (dy / len) * far });
  return { median: [a, go(a)], upper: [b, go(b)], lower: [c, go(c)], base: [b, c], mid: m };
}

// Is (x, y) inside the triangle a, b, c?
export function inTriangle(x, y, a, b, c) {
  const s = (p, q) => (x - q.x) * (p.y - q.y) - (p.x - q.x) * (y - q.y);
  const d1 = s(a, b), d2 = s(b, c), d3 = s(c, a);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}

// A length of time as "45m", "6h 30m", "12d" or "3d 4h", for the date range tool.
export function fmtSpan(sec) {
  sec = Math.abs(Math.round(sec));
  const d = Math.floor(sec / 86400),
    h = Math.floor((sec % 86400) / 3600),
    m = Math.floor((sec % 3600) / 60);
  if (d >= 10) return `${d}d`;
  if (d) return h ? `${d}d ${h}h` : `${d}d`;
  if (h) return m ? `${h}h ${m}m` : `${h}h`;
  return `${m}m`;
}
export const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618];
// Fibonacci drawings can have their own levels (d.levels, set from the drawing's toolbar or a style).
export const LEVEL_TOOLS = new Set(["fib", "fibext"]);
export const standardLevels = (type) => (type === "fibext" ? FIBEXT_LEVELS : FIB_LEVELS);
export const levelsOf = (d) => (Array.isArray(d.levels) && d.levels.length ? d.levels : standardLevels(d.type));
// Key by numeric ratio, not position: reordering/inserting levels must not move their colors.
export function cleanLevelColors(colors) {
  const result = {};
  if (!colors || typeof colors !== "object" || Array.isArray(colors)) return result;
  for (const [key, value] of Object.entries(colors)) {
    const level = Number(key);
    if (key.trim() && Number.isFinite(level) && level >= -10 && level <= 10 &&
        typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value))
      result[String(Math.round(level * 1e6) / 1e6)] = value.toLowerCase();
  }
  return result;
}
export const levelColorOf = (d, level) => cleanLevelColors(d.levelColors)[String(Math.round(level * 1e6) / 1e6)] || colorOf(d);
// Line styles a drawing can have (set from the toolbar that shows on a selected drawing).
export const DASHES = { solid: [], dashed: [6, 4], dotted: [1.5, 3] };

// Visible Rectangle bounds, computed from the current plot, never written to its anchors.
// A one-sided zone pointing away from the viewport can still be entirely off screen.
export function rectangleBounds(a, b, d, width) {
  const left = d.extendLeft === true ? 0 : Math.max(0, Math.min(a.x, b.x));
  const right = d.extendRight === true ? width : Math.min(width, Math.max(a.x, b.x));
  return right < left ? null : { left, right, top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y) };
}

// Long and short position tools: the first point is the entry, the second sets the stop (its price)
// and the width (its time). The target is `rr` times the risk beyond the entry (2 when unset); it has
// a handle of its own, given index TARGET_HANDLE (past the two stored points).
export const POSITION_TOOLS = new Set(["long", "short"]);
export const TARGET_HANDLE = 2;
export const WIDTH_HANDLE = 3;
// A position's handles on screen, in handle order: 0 the entry, 1 the stop, TARGET_HANDLE the
// target, all on the left edge, and WIDTH_HANDLE on the right end of the entry line.
const positionHandles = (x1, w, yEntry, yStop, yTarget) => [
  { x: x1, y: yEntry }, { x: x1, y: yStop }, { x: x1, y: yTarget }, { x: x1 + w, y: yEntry },
];
export function positionLevels(d) {
  const dir = d.type === "short" ? -1 : 1;
  const entry = d.points[0].price;
  const risk = Math.abs(entry - d.points[1].price) || Math.abs(entry) * 0.01;
  const rr = Number(d.rr) > 0 ? Number(d.rr) : 2;
  return { dir, entry, risk, rr, stop: entry - dir * risk, target: entry + dir * risk * rr };
}
// The reward-to-risk ratio for a target dragged to `price`: at least 0.1, in steps of 0.01.
export function rrForTarget(d, price) {
  const { dir, entry, risk } = positionLevels(d);
  return Math.max(0.1, Math.round(((dir * (price - entry)) / risk) * 100) / 100);
}
// Position sizing (position-size.js) for a long or short drawing with an account size and risk on
// it: the quantity, the money at the stop and at the target, in `currency` (the chart's, as shown),
// with `code` and `digits` for showing them. null when the drawing has no sizing.
// The account (and a fixed-amount risk) are in the currency they were typed in, d.accountCurrency
// (none on older drawings: the symbol's own). moneyRate(code, time) turns that into the shown
// currency (chart.js); it's used at the entry's rate, so the quantity is the same in any currency.
export function drawingSizing(d, symbol, currency, moneyRate = null) {
  if (!POSITION_TOOLS.has(d?.type) || !(d.points?.length >= 2)) return null;
  const s = cleanSizing(d);
  if (!s) return null;
  const k = moneyRate ? moneyRate(d.accountCurrency || null, d.points[0].time) : 1;
  if (!Number.isFinite(k) || k <= 0) return null; // rates still loading
  const { entry, stop, target } = positionLevels(d);
  const { code, unit } = moneyOf(currency);
  const digits = qtyDigits(symbol, entry);
  const r = positionSize({ entry, stop, target, account: s.account * k, risk: s.riskUnit === "amount" ? s.risk * k : s.risk, riskUnit: s.riskUnit, digits, unit });
  return r && { ...r, code, digits };
}
// Where a position drawing's tags go: the y of each tag's middle, for the entry line and the
// target and stop lines at yEntry, yTarget and yStop. Tags are 18 px tall. The entry tag sits on its
// line; the target and stop tags sit just outside the box, past their lines, and never closer to
// the entry tag than one tag's height.
export const LABEL_H = 18;
export function positionLabelYs(yEntry, yTarget, yStop) {
  // The target and stop are on opposite sides of the entry, even when a zone is too thin to see.
  const tSide = Math.sign(yTarget - yEntry) || -Math.sign(yStop - yEntry) || -1;
  const out = (y, side) => (side < 0 ? Math.min(y - 11, yEntry - LABEL_H - 2) : Math.max(y + 11, yEntry + LABEL_H + 2));
  return { entry: yEntry, target: out(yTarget, tSide), stop: out(yStop, -tSide) };
}
// What the price did after a position's entry, from `bars` (time order): walking the bars after the
// entry bar up to the box's right edge, the first to reach the stop ("stop") or the target
// ("target") ends it; a bar reaching both counts as the stop. Otherwise it is still "open" at the
// last bar's close. null when no bar has closed after the entry yet.
export function positionOutcome(d, bars) {
  if (!POSITION_TOOLS.has(d?.type) || !(d.points?.length >= 2) || !bars?.length) return null;
  const { dir, stop, target } = positionLevels(d);
  const t0 = d.points[0].time, t1 = Math.max(d.points[0].time, d.points[1].time);
  let lo = 0, hi = bars.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (bars[m].time <= t0) lo = m + 1; else hi = m; }
  let last = null;
  for (let i = lo; i < bars.length && bars[i].time <= t1; i++) {
    const b = bars[i];
    if (dir > 0 ? b.low <= stop : b.high >= stop) return { state: "stop", time: b.time, price: stop };
    if (dir > 0 ? b.high >= target : b.low <= target) return { state: "target", time: b.time, price: target };
    last = b;
  }
  return last && { state: "open", time: last.time, price: last.close };
}
// 2 shows as "2.0", 2.37 as "2.37".
export const fmtRR = (rr) => (Math.round(rr * 10) === rr * 10 ? rr.toFixed(1) : rr.toFixed(2));

// Shift: the end point `b` locked to the nearest 45° step from `a` (pixels). axis says when the
// result is flat ("h") or upright ("v"), so callers can copy the anchor's price or time exactly.
export function constrain45(a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    r = Math.hypot(dx, dy);
  if (!r) return { x: b.x, y: b.y, axis: null };
  const k = ((Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) % 8) + 8) % 8;
  const ang = (k * Math.PI) / 4;
  return {
    x: a.x + r * Math.cos(ang),
    y: a.y + r * Math.sin(ang),
    axis: k % 4 === 0 ? "h" : k % 4 === 2 ? "v" : null,
  };
}

// Points every `step` pixels from a to b (b included, a not), so a fast middle-button sweep doesn't
// jump over a drawing between two mouse events.
export function sweepPoints(a, b, step = 4) {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step));
  return Array.from({ length: n }, (_, i) => ({ x: a.x + ((b.x - a.x) * (i + 1)) / n, y: a.y + ((b.y - a.y) * (i + 1)) / n }));
}

// Ctrl (Cmd on Mac): the bar's open, high, low or close nearest to `price`.
export function snapToOHLC(bar, price) {
  return [bar.open, bar.high, bar.low, bar.close].reduce((best, v) =>
    Math.abs(v - price) < Math.abs(best - price) ? v : best,
  );
}

// The magnet (left toolbar): where a drawing's point goes for the bar under the pointer, or null to
// leave it where the pointer is. "strong" always takes the bar's nearest open, high, low or close;
// "weak" takes it only within `weakPx` pixels on screen (toY turns a price into a y coordinate).
// Holding Ctrl (Cmd on Mac) acts as strong whatever the setting.
export const MAGNET_MODES = ["off", "weak", "strong"];
export function magnetPrice(bar, price, mode, toY, weakPx = 12) {
  if (!bar || (mode !== "weak" && mode !== "strong")) return null;
  const best = snapToOHLC(bar, price);
  if (mode === "strong") return best;
  const y0 = toY(price), y1 = toY(best);
  return y0 != null && y1 != null && Math.abs(y1 - y0) <= weakPx ? best : null;
}

// A drawing's default colour: a deep charcoal blue, lightened on dark themes so it stays visible.
export const DEFAULT_LINE = { light: "#2c3e50", dark: "#9fb3c8" };
const darkTheme = () => typeof document !== "undefined" && document.documentElement?.dataset?.theme === "dark";
const COLORS = {
  get line() {
    return darkTheme() ? DEFAULT_LINE.dark : DEFAULT_LINE.light;
  },
  fib: "#787b86",
  up: "rgba(8,153,129,",
  down: "rgba(242,54,69,",
  warn: "#a86b00",
};
// The colour a drawing is shown in when it has none of its own.
export const colorOf = (d) =>
  d.color || { fib: COLORS.fib, fibext: COLORS.fib, arrowup: "#089981", arrowdown: "#f23645" }[d.type] || COLORS.line;

// The price pane has one layer (the chart's `drawings`), and each indicator pane one of its own
// (`owner` set to the price pane's layer). They share one list of drawings and one selection: a
// drawing with `pane: "rsi"` belongs to the pane of that kind of indicator, drawn in its values, and
// leaves with it (and comes back when it is added again). Points and boxes are in the layer's own
// pane coordinates; `top()` is where that pane starts in the chart.
export class DrawingLayer {
  constructor(pane, { owner = null, paneKey = null, paneIndex = 0 } = {}) {
    this.pane = pane;
    this.owner = owner;
    this.paneKey = paneKey;
    this.paneIndex = paneIndex;
    if (owner) {
      for (const k of ["items", "temp", "selected", "marked"])
        Object.defineProperty(this, k, { get: () => owner[k], set: (v) => (owner[k] = v) });
    } else {
      this.items = [];
      this.temp = null;
      this.selected = null;
      this.subs = []; // the indicator panes' layers
    }
    this._view = {
      zOrder: () => "top",
      renderer: () => ({
        draw: (target) =>
          target.useMediaCoordinateSpace(({ context, mediaSize }) =>
            this.draw(context, mediaSize),
          ),
      }),
    };
  }

  // --- ISeriesPrimitive ---
  attached({ series, requestUpdate }) {
    this.series = series;
    this.requestUpdate = requestUpdate;
  }
  detached() {
    this.series = null;
  }
  updateAllViews() {}
  paneViews() {
    return [this._view];
  }
  // A long or short position's target and stop are tagged in the price scale (TP in green, SL in
  // red), and its entry too while it is selected, so the box itself can stay free of text.
  priceAxisViews() {
    const views = [];
    const tag = (price, text, back) => {
      const y = this.y(price);
      if (y != null) views.push({ coordinate: () => y, text: () => text, textColor: () => "#fff", backColor: () => back, visible: () => true, tickVisible: () => true });
    };
    for (const d of [...this.items, ...(this.temp ? [this.temp] : [])]) {
      if (d.hidden || !this.owns(d) || !POSITION_TOOLS.has(d.type) || !(d.points?.length >= 2)) continue;
      const { entry, stop, target } = positionLevels(d);
      const price = (v) => this.fmt(v, entry);
      tag(target, loc("TP: {price}", { price: price(target) }), COLORS.up + "1)");
      tag(stop, loc("SL: {price}", { price: price(stop) }), COLORS.down + "1)");
      if (d === this.selected || d === this.temp) tag(entry, price(entry), "rgba(92, 98, 112, 1)");
    }
    return views;
  }
  update() {
    if (this.owner) return this.owner.update();
    this.requestUpdate?.();
    for (const l of this.subs) l.requestUpdate?.();
  }

  // Whether the drawing is on this layer's pane.
  owns(d) {
    return (d?.pane ?? null) === this.paneKey;
  }
  // Where this pane starts in the chart, and its height (CSS pixels).
  // Live charts rebuild the indicator panes (and their layers) every second or so: a drag that
  // started on a replaced layer goes on with the current one of the same pane.
  live() {
    if (this.series || !this.owner) return this;
    return this.owner.subs.find((l) => l.paneKey === this.paneKey) || this;
  }
  top() {
    const l = this.live();
    if (!l.paneIndex) return 0;
    const el = l.pane.chart.panes()[l.paneIndex]?.getHTMLElement();
    return el ? el.getBoundingClientRect().top - l.pane.chartEl.getBoundingClientRect().top : 0;
  }
  height() {
    const l = this.live();
    return l.pane.chart.panes()[l.paneIndex]?.getHeight() ?? 0;
  }
  // A value on this pane's scale at a y in the pane, and back.
  toPrice(y) {
    return this.live().series?.coordinateToPrice(y) ?? null;
  }
  toY(p) {
    return this.live().series?.priceToCoordinate(p) ?? null;
  }
  // Labels: prices on the price pane, the indicator's own format on its pane.
  fmt(v, ref) {
    if (!this.owner) return this.pane.formatPrice(v, ref);
    try {
      return this.series.priceFormatter().format(v);
    } catch {
      return String(Math.round(v * 100) / 100);
    }
  }

  x(t) {
    return this.pane.timeToX(t);
  }
  y(p) {
    return this.toY(p);
  }

  setItems(items) {
    this.items = items || [];
    this.selected = null;
    this.update();
  }

  draw(ctx, size) {
    ctx.save();
    ctx.font = "11px -apple-system, Segoe UI, Roboto, sans-serif";
    for (const d of [...this.items, ...(this.temp ? [this.temp] : [])]) {
      if (d.hidden || !this.owns(d)) continue;
      // Drawings a middle-button sweep is about to remove are shown faint until the button is let go.
      ctx.filter = this.marked?.has(d) ? "opacity(25%)" : "none";
      try {
        this.drawOne(ctx, size, d, d === this.selected || d === this.temp);
      } catch {
        /* off-screen */
      }
    }
    ctx.restore();
    if (!this.owner) this.onDraw?.(size);
  }

  drawOne(ctx, size, d, active) {
    const pts = d.points.map((p) => ({
      x: this.x(p.time),
      y: this.y(p.price),
      ...p,
    }));
    if (pts.some((p) => p.x == null || p.y == null)) return;
    const color = colorOf(d);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = (d.width || 1.5) + (active ? 0.5 : 0);
    const dash = DASHES[d.dash] || [];
    ctx.setLineDash(dash);
    const [a, b, c] = pts;
    const line = (x1, y1, x2, y2) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    };
    // x null: centred on the position box, kept inside the pane (set by the long and short case).
    let centred = null;
    const label = (txt, x, y, align = "left", bg = null) => {
      if (x == null) x = centred(txt);
      ctx.textAlign = align;
      ctx.textBaseline = "middle";
      if (bg) {
        const w = ctx.measureText(txt).width + 10;
        ctx.fillStyle = bg;
        ctx.fillRect(
          align === "center" ? x - w / 2 : align === "right" ? x - w : x,
          y - 9,
          w,
          18,
        );
        ctx.fillStyle = "#fff";
        ctx.fillText(
          txt,
          align === "center" ? x : align === "right" ? x - 5 : x + 5,
          y,
        );
        ctx.fillStyle = color;
      } else ctx.fillText(txt, x, y);
    };
    const extend = (p, q, both) => {
      const dx = q.x - p.x,
        dy = q.y - p.y;
      if (dx === 0 && dy === 0) return [p, q];
      const far = 1e5;
      const len = Math.hypot(dx, dy);
      const e2 = { x: p.x + (dx / len) * far, y: p.y + (dy / len) * far };
      const e1 = both
        ? { x: p.x - (dx / len) * far, y: p.y - (dy / len) * far }
        : p;
      return [e1, e2];
    };
    const price = (v, ref) => this.fmt(v, ref);

    switch (d.type) {
      case "trend":
        line(a.x, a.y, b.x, b.y);
        break;
      case "ray": {
        const [p, q] = extend(a, b, false);
        line(p.x, p.y, q.x, q.y);
        break;
      }
      case "extended": {
        const [p, q] = extend(a, b, true);
        line(p.x, p.y, q.x, q.y);
        break;
      }
      case "hline":
        line(0, a.y, size.width, a.y);
        label(price(a.price), size.width - 4, a.y - 10, "right");
        break;
      case "hray":
        line(a.x, a.y, size.width, a.y);
        label(price(a.price), size.width - 4, a.y - 10, "right");
        break;
      case "vline":
        line(a.x, 0, a.x, size.height);
        break;
      case "channel": {
        line(a.x, a.y, b.x, b.y);
        if (c) {
          const off =
            c.y - (a.y + ((b.y - a.y) * (c.x - a.x)) / (b.x - a.x || 1));
          line(a.x, a.y + off, b.x, b.y + off);
          ctx.globalAlpha = 0.08;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(b.x, b.y + off);
          ctx.lineTo(a.x, a.y + off);
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        break;
      }
      case "rect": {
        const box = rectangleBounds(a, b, d, size.width);
        if (!box) break;
        const { left, right, top, bottom } = box;
        ctx.globalAlpha = 0.12;
        ctx.fillRect(left, top, right - left, bottom - top);
        ctx.globalAlpha = 1;
        line(left, top, right, top);
        line(left, bottom, right, bottom);
        // Only real, unextended sides get a vertical border, not viewport clipping edges.
        const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x);
        if (d.extendLeft !== true && x1 >= 0 && x1 <= size.width) line(x1, top, x1, bottom);
        if (d.extendRight !== true && x2 >= 0 && x2 <= size.width) line(x2, top, x2, bottom);
        break;
      }
      case "fib": {
        const x1 = Math.min(a.x, b.x),
          x2 = Math.max(a.x, b.x);
        ctx.strokeStyle = d.color || COLORS.fib;
        for (const lv of levelsOf(d)) {
          ctx.strokeStyle = levelColorOf(d, lv);
          const p = b.price + (a.price - b.price) * lv;
          const y = this.y(p);
          if (y == null) continue;
          ctx.globalAlpha = lv === 0.5 || lv === 0.618 ? 1 : 0.7;
          line(x1, y, x2, y);
          ctx.globalAlpha = 1;
          ctx.fillStyle = levelColorOf(d, lv);
          label(`${lv} (${price(p)})`, x1 + 2, y - 8);
        }
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = color;
        line(a.x, a.y, b.x, b.y);
        ctx.setLineDash(dash);
        break;
      }
      case "measure": {
        const up = b.price >= a.price;
        ctx.fillStyle = (up ? COLORS.up : COLORS.down) + "0.15)";
        ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
        ctx.strokeStyle = (up ? COLORS.up : COLORS.down) + "1)";
        line((a.x + b.x) / 2, a.y, (a.x + b.x) / 2, b.y);
        const bars = Math.round(
          this.pane.logicalOf(b.time) - this.pane.logicalOf(a.time),
        );
        const diff = b.price - a.price,
          pct = (diff / a.price) * 100;
        ctx.fillStyle = (up ? COLORS.up : COLORS.down) + "1)";
        label(
          `${diff >= 0 ? "+" : ""}${price(diff, a.price)} (${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%)  ${bars} bars`,
          (a.x + b.x) / 2,
          b.y + (up ? -14 : 14),
          "center",
          (up ? COLORS.up : COLORS.down) + "0.9)",
        );
        break;
      }
      case "long":
      case "short": {
        // See positionLevels: first point = entry and left edge, second = stop and right edge,
        // target = rr × risk. The zones are shaded; after the entry, the part the price actually
        // covered (positionOutcome) is shaded darker, to its exit or the last bar.
        const { dir, stop, target, rr } = positionLevels(d);
        const ys = this.y(stop),
          yt = this.y(target);
        const x1 = Math.min(a.x, b.x),
          w = Math.max(Math.abs(b.x - a.x), 40);
        ctx.fillStyle = COLORS.up + "0.16)";
        ctx.fillRect(x1, a.y, w, yt - a.y);
        ctx.fillStyle = COLORS.down + "0.16)";
        ctx.fillRect(x1, a.y, w, ys - a.y);
        const out = positionOutcome(d, this.pane.tradeBars?.());
        const xo = out && this.x(out.time), yo = out && this.y(out.price);
        const won = out && dir * (out.price - a.price) >= 0;
        if (xo != null && yo != null && xo > a.x) {
          ctx.fillStyle = (won ? COLORS.up : COLORS.down) + "0.28)";
          ctx.fillRect(a.x, a.y, Math.min(xo, x1 + w) - a.x, yo - a.y);
          ctx.strokeStyle = (won ? COLORS.up : COLORS.down) + "0.9)";
          ctx.setLineDash([4, 3]);
          line(a.x, a.y, Math.min(xo, x1 + w), yo);
          ctx.setLineDash([]);
        }
        ctx.strokeStyle = COLORS.up + "0.7)";
        line(x1, yt, x1 + w, yt);
        ctx.strokeStyle = COLORS.down + "0.7)";
        line(x1, ys, x1 + w, ys);
        ctx.strokeStyle = "rgba(140, 146, 160, 0.95)";
        line(x1, a.y, x1 + w, a.y);
        // Their prices are in the price scale (priceAxisViews), and the entry line stays clear for
        // its handles. Only a selected position (or one being placed) shows tags, just past the
        // target and the stop: the move to each and the R:R, and with sizing on (drawingSizing) the
        // money at each and the quantity.
        if (active) {
          const sz = drawingSizing(d, this.pane.cfg?.symbol, this.pane.shownCurrency?.(), this.pane.moneyRate ? (c, t) => this.pane.moneyRate(c, t) : null);
          const money = (v, sign) => (v > 0 ? sign : "") + fmtMoney(v, sz.code);
          const tPct = (((target - a.price) / a.price) * 100 * dir).toFixed(2),
            sPct = (((a.price - stop) / a.price) * 100 * dir).toFixed(2);
          const at = positionLabelYs(a.y, yt, ys), mid = x1 + w / 2;
          // Tags stay inside the pane when the box runs off its edge.
          const inPane = (x, width) => Math.max(2, Math.min(x, size.width - width - 2));
          centred = (txt) => { const tw = ctx.measureText(txt).width + 10; return inPane(mid - tw / 2, tw) + tw / 2; };
          const vars = { ratio: fmtRR(rr), qty: sz ? fmtQty(sz.qty, sz.digits) : "" };
          label(`+${tPct}%` + (sz ? `  ${money(sz.atTarget, "+")}` : "") + `  ${loc("R:R {ratio}", vars)}`, null, at.target, "center", COLORS.up + "0.92)");
          // A position that would cost more than the account is still shown, its stop tag in amber.
          label(`\u2212${sPct}%` + (sz ? `  ${money(sz.atStop, "-")}  ${sz.exceeds ? loc("Qty {qty} (exceeds account)", vars) : loc("Qty {qty}", vars)}` : ""),
            null, at.stop, "center", sz?.exceeds ? COLORS.warn : COLORS.down + "0.92)");
        }
        // Handles (positionHandles): entry, stop and target on the left edge, the width on the right.
        if (active) pts.splice(0, pts.length, ...positionHandles(x1, w, a.y, ys, yt));
        break;
      }
      case "text": {
        ctx.font = "13px -apple-system, Segoe UI, Roboto, sans-serif";
        label(d.text || "Note", a.x, a.y, "left", d.color || COLORS.line);
        break;
      }
      case "crossline":
        line(0, a.y, size.width, a.y);
        line(a.x, 0, a.x, size.height);
        label(price(a.price), size.width - 4, a.y - 10, "right");
        break;
      case "arrow": {
        line(a.x, a.y, b.x, b.y);
        const ang = Math.atan2(b.y - a.y, b.x - a.x),
          L = 10 + (d.width || 1.5) * 2;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - L * Math.cos(ang - 0.42), b.y - L * Math.sin(ang - 0.42));
        ctx.lineTo(b.x - L * Math.cos(ang + 0.42), b.y - L * Math.sin(ang + 0.42));
        ctx.closePath();
        ctx.fill();
        ctx.setLineDash(dash);
        break;
      }
      case "fibext": {
        ctx.setLineDash([3, 3]);
        line(a.x, a.y, b.x, b.y);
        if (c) line(b.x, b.y, c.x, c.y);
        ctx.setLineDash(dash);
        if (!c) break;
        const x1 = c.x,
          x2 = c.x + Math.max(Math.abs(b.x - a.x), 80);
        for (const lv of levelsOf(d)) {
          ctx.strokeStyle = ctx.fillStyle = levelColorOf(d, lv);
          const p = fibExtPrice(a.price, b.price, c.price, lv);
          const y = this.y(p);
          if (y == null) continue;
          ctx.globalAlpha = lv === 1 || lv === 1.618 ? 1 : 0.7;
          line(x1, y, x2, y);
          ctx.globalAlpha = 1;
          label(`${lv} (${price(p)})`, x2 + 4, y);
        }
        break;
      }
      case "pitchfork": {
        if (!c) {
          line(a.x, a.y, b.x, b.y);
          break;
        }
        const f = pitchforkLines(a, b, c);
        ctx.globalAlpha = 0.07;
        ctx.beginPath();
        ctx.moveTo(f.upper[0].x, f.upper[0].y);
        ctx.lineTo(f.upper[1].x, f.upper[1].y);
        ctx.lineTo(f.lower[1].x, f.lower[1].y);
        ctx.lineTo(f.lower[0].x, f.lower[0].y);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
        for (const k of ["median", "upper", "lower", "base"]) line(f[k][0].x, f[k][0].y, f[k][1].x, f[k][1].y);
        break;
      }
      case "ellipse": {
        ctx.beginPath();
        ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2);
        ctx.globalAlpha = 0.12;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.stroke();
        break;
      }
      case "triangle": {
        if (!c) {
          line(a.x, a.y, b.x, b.y);
          break;
        }
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.closePath();
        ctx.globalAlpha = 0.12;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.stroke();
        break;
      }
      case "brush": {
        // A smooth curve: each point is a control point, and the line passes through the midpoints
        // between them, so the stroke has no corners however few points were kept.
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        if (pts.length === 2) ctx.lineTo(pts[1].x, pts[1].y);
        for (let i = 1; i < pts.length - 1; i++) {
          const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
        }
        if (pts.length > 2) ctx.lineTo(pts.at(-1).x, pts.at(-1).y);
        ctx.stroke();
        break;
      }
      case "arrowup":
      case "arrowdown": {
        // The arrow's tip sits on the clicked price: below the bar pointing up, or above pointing down.
        const s = d.type === "arrowup" ? 1 : -1;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(a.x + 8, a.y + s * 9);
        ctx.lineTo(a.x + 3, a.y + s * 9);
        ctx.lineTo(a.x + 3, a.y + s * 22);
        ctx.lineTo(a.x - 3, a.y + s * 22);
        ctx.lineTo(a.x - 3, a.y + s * 9);
        ctx.lineTo(a.x - 8, a.y + s * 9);
        ctx.closePath();
        ctx.fill();
        if (d.text) label(d.text, a.x, a.y + s * 32, "center");
        break;
      }
      case "pricerange":
      case "daterange": {
        ctx.globalAlpha = 0.12;
        ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
        ctx.globalAlpha = 1;
        const mx = (a.x + b.x) / 2,
          my = (a.y + b.y) / 2;
        const head = (x, y, ang) => {
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - 7 * Math.cos(ang - 0.5), y - 7 * Math.sin(ang - 0.5));
          ctx.lineTo(x - 7 * Math.cos(ang + 0.5), y - 7 * Math.sin(ang + 0.5));
          ctx.closePath();
          ctx.fill();
          ctx.setLineDash(dash);
        };
        let txt;
        if (d.type === "pricerange") {
          line(a.x, a.y, b.x, a.y);
          line(a.x, b.y, b.x, b.y);
          line(mx, a.y, mx, b.y);
          head(mx, b.y, b.y > a.y ? Math.PI / 2 : -Math.PI / 2);
          const diff = b.price - a.price,
            pct = (diff / a.price) * 100;
          txt = `${diff >= 0 ? "+" : ""}${price(diff, a.price)} (${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%)`;
          label(txt, mx, b.y + (b.y > a.y ? 14 : -14), "center", color);
        } else {
          line(a.x, a.y, a.x, b.y);
          line(b.x, a.y, b.x, b.y);
          line(a.x, my, b.x, my);
          head(b.x, my, b.x >= a.x ? 0 : Math.PI);
          const bars = Math.round(this.pane.logicalOf(b.time) - this.pane.logicalOf(a.time));
          txt = `${bars} bars, ${fmtSpan(b.time - a.time)}`;
          label(txt, mx, Math.max(a.y, b.y) + 14, "center", color);
        }
        break;
      }
      default:
        break;
    }
    if (active && d.type !== "brush") {
      ctx.setLineDash([]);
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      for (const p of pts) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  }

  // The drawing's points on screen as { left, right, top, bottom }, or null when it isn't on the chart.
  boxOf(d) {
    const pts = d.points.map((p) => ({ x: this.x(p.time), y: this.y(p.price) }));
    if (!pts.length || pts.some((p) => p.x == null || p.y == null)) return null;
    if (d.type === "rect" && pts.length === 2)
      return rectangleBounds(pts[0], pts[1], d, this.pane.chart.timeScale().width());
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    // A position runs from its stop to its target, with their tags just past them (positionLabelYs),
    // so the drawing toolbar sits clear of the whole box.
    if (POSITION_TOOLS.has(d.type) && pts.length >= 2) {
      const { stop, target } = positionLevels(d);
      const yt = this.y(target), ys2 = this.y(stop);
      if (yt == null || ys2 == null) return null;
      const at = positionLabelYs(pts[0].y, yt, ys2);
      const x1 = Math.min(...xs);
      return { left: x1, right: x1 + Math.max(Math.abs(xs[1] - xs[0]), 40), top: Math.min(at.target, at.stop) - LABEL_H / 2, bottom: Math.max(at.target, at.stop) + LABEL_H / 2 };
    }
    return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  }

  // Index of the drawing's point under (x, y), or -1, for resizing by its handles.
  handleAt(d, x, y) {
    if (d.type === "brush") return -1;
    if (POSITION_TOOLS.has(d.type) && d.points.length >= 2) {
      const ax = this.x(d.points[0].time), bx = this.x(d.points[1].time), ay = this.y(d.points[0].price);
      const { stop, target } = positionLevels(d);
      const ys = this.y(stop), yt = this.y(target);
      if ([ax, bx, ay, ys, yt].some((v) => v == null)) return -1;
      const x1 = Math.min(ax, bx), w = Math.max(Math.abs(bx - ax), 40);
      return positionHandles(x1, w, ay, ys, yt).findIndex((p) => Math.hypot(p.x - x, p.y - y) <= 7);
    }
    return d.points.findIndex((p) => Math.hypot(this.x(p.time) - x, this.y(p.price) - y) <= 7);
  }

  // Middle button (chart.js startSweep): adds to `marked` the drawing under (x, y), or with `all`
  // every drawing there, leaving locked ones alone. Returns true when a locked drawing was there.
  collect(x, y, marked, all = false) {
    do {
      const hit = this.hitTest(x, y, (d) => d.locked || marked.has(d));
      if (!hit) break;
      marked.add(hit);
    } while (all);
    return !!this.hitTest(x, y, (d) => !d.locked);
  }

  // Nearest drawing within a few pixels of (x, y), for selecting. `skip(d)` leaves drawings out.
  hitTest(x, y, skip = null) {
    let best = null,
      bestD = 7;
    const segDist = (p, q) => {
      const dx = q.x - p.x,
        dy = q.y - p.y,
        l2 = dx * dx + dy * dy;
      const t = l2
        ? Math.max(0, Math.min(1, ((x - p.x) * dx + (y - p.y) * dy) / l2))
        : 0;
      return Math.hypot(x - (p.x + t * dx), y - (p.y + t * dy));
    };
    for (const d of this.items) {
      if (d.hidden || !this.owns(d) || skip?.(d)) continue;
      const pts = d.points.map((p) => ({
        x: this.x(p.time),
        y: this.y(p.price),
      }));
      if (pts.some((p) => p.x == null || p.y == null)) continue;
      const [a, b, c] = pts;
      let dist = Infinity;
      const near = (list) => Math.min(...list.map(([p, q]) => segDist(p, q)));
      if (d.type === "crossline") dist = Math.min(Math.abs(y - a.y), Math.abs(x - a.x));
      else if (d.type === "brush") dist = near(pts.slice(1).map((q, i) => [pts[i], q]));
      else if (d.type === "arrowup" || d.type === "arrowdown") {
        const s = d.type === "arrowup" ? 1 : -1;
        dist = Math.abs(x - a.x) <= 9 && (y - a.y) * s >= -3 && (y - a.y) * s <= 25 ? 0 : Infinity;
      } else if (d.type === "ellipse" && b) {
        const rx = Math.abs(b.x - a.x) / 2 || 1,
          ry = Math.abs(b.y - a.y) / 2 || 1;
        dist = ((x - (a.x + b.x) / 2) / rx) ** 2 + ((y - (a.y + b.y) / 2) / ry) ** 2 <= 1.15 ? 3 : Infinity;
      } else if (d.type === "triangle" && c) dist = inTriangle(x, y, a, b, c) ? 3 : near([[a, b], [b, c], [c, a]]);
      else if (d.type === "pitchfork" && c) {
        const f = pitchforkLines(a, b, c);
        dist = near([f.median, f.upper, f.lower, f.base]);
      } else if (d.type === "fibext" && c) {
        const ys = levelsOf(d).map((lv) => this.y(fibExtPrice(d.points[0].price, d.points[1].price, d.points[2].price, lv))).filter((v) => v != null);
        const x2 = c.x + Math.max(Math.abs(b.x - a.x), 80);
        const inside = x >= c.x - 4 && x <= x2 + 4 && y >= Math.min(...ys) - 4 && y <= Math.max(...ys) + 4;
        dist = inside ? 3 : near([[a, b], [b, c]]);
      } else if (d.type === "hline") dist = Math.abs(y - a.y);
      else if (d.type === "hray")
        dist = x >= a.x - 4 ? Math.abs(y - a.y) : Infinity;
      else if (d.type === "vline") dist = Math.abs(x - a.x);
      else if (d.type === "text")
        dist =
          x >= a.x - 4 && x <= a.x + 120 && Math.abs(y - a.y) < 12
            ? 0
            : Infinity;
      else if (d.type === "rect" && b) {
        const width = this.pane.chart.timeScale().width();
        const box = rectangleBounds(a, b, d, width);
        dist = box && x >= 0 && x <= width && x >= box.left - 4 && x <= box.right + 4 &&
          y >= box.top - 4 && y <= box.bottom + 4 ? 3 : Infinity;
      } else if (POSITION_TOOLS.has(d.type) && b) {
        // The whole box, from the stop to the target, and its tags just outside it (positionLabelYs).
        const yt = this.y(positionLevels(d).target), ys = this.y(positionLevels(d).stop);
        const x1 = Math.min(a.x, b.x), x2 = x1 + Math.max(Math.abs(b.x - a.x), 40);
        const at = yt != null && ys != null ? Object.values(positionLabelYs(a.y, yt, ys)) : [];
        const inside = at.length && x >= x1 - 4 && x <= x2 + 4 &&
          y >= Math.min(a.y - 20, ys - 20, yt - 20, ...at.map((v) => v - 10)) &&
          y <= Math.max(a.y + 20, ys + 20, yt + 20, ...at.map((v) => v + 10));
        dist = inside ? 3 : Infinity;
      } else if (["fib", "measure", "pricerange", "daterange"].includes(d.type)) {
        const inside =
          x >= Math.min(a.x, b.x) - 4 &&
          x <= Math.max(a.x, b.x, a.x + 40) + 4 &&
          y >= Math.min(a.y, b.y) - 40 &&
          y <= Math.max(a.y, b.y) + 40;
        dist = inside ? 3 : Infinity;
      } else if (b) {
        const far = (p, q, both) => {
          const dx = q.x - p.x,
            dy = q.y - p.y,
            len = Math.hypot(dx, dy) || 1;
          return [
            both ? { x: p.x - (dx / len) * 1e5, y: p.y - (dy / len) * 1e5 } : p,
            { x: p.x + (dx / len) * 1e5, y: p.y + (dy / len) * 1e5 },
          ];
        };
        const [p, q] =
          d.type === "ray"
            ? far(a, b, false)
            : d.type === "extended"
              ? far(a, b, true)
              : [a, b];
        dist = segDist(p, q);
      }
      if (dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    return best;
  }
}
