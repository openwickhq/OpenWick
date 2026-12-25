// Earnings on daily, weekly and monthly stock charts: an "E" under the bar of each of the last four
// quarterly reports (green when earnings per share beat the analysts' average estimate, red when they
// fell short, grey without an estimate), and the next report as an "E" with its date in the space
// after the last bar. Dates from /api/company-dates (lib/company-dates.js, public/js/company-dates.js).
import { nextEarnings, todayYmd } from "./company-dates.js";

export const NOT_IN_TIME = ["renko", "linebreak", "range", "kagi", "pnf"];
const DAY = 86400;
export const dayTime = (ymd) => Date.parse(`${ymd}T00:00:00Z`) / 1000; // daily bars are stamped so

// How many bars after the bar at `lastTime` the bar holding the date `ymd` will be: weekdays on daily
// charts, weeks on weekly, months on monthly (2D, 2W, 3M… divide). Null for any other interval, or
// further out than a year and a half.
export function barsAhead(lastTime, ymd, tf) {
  const m = /^(\d*)([DWM])$/.exec(String(tf));
  if (!m) return null;
  const n = Number(m[1] || 1), t = dayTime(ymd);
  if (!Number.isFinite(t) || !Number.isFinite(lastTime) || t - lastTime > 550 * DAY) return null;
  if (t <= lastTime) return 0;
  if (m[2] === "D") {
    let k = 0;
    for (let d = Math.floor(lastTime / DAY) * DAY + DAY; d <= t; d += DAY) {
      const wd = new Date(d * 1000).getUTCDay();
      if (wd !== 0 && wd !== 6) k++;
    }
    return Math.ceil(k / n);
  }
  if (m[2] === "W") {
    const weekStart = t - ((new Date(t * 1000).getUTCDay() + 6) % 7) * DAY;
    return Math.max(0, Math.ceil(Math.round((weekStart - lastTime) / (7 * DAY)) / n));
  }
  const a = new Date(lastTime * 1000), b = new Date(t * 1000);
  return Math.ceil((b.getUTCFullYear() * 12 + b.getUTCMonth() - (a.getUTCFullYear() * 12 + a.getUTCMonth())) / n);
}

// The index of the last bar starting on or before time t, or -1.
function barAt(bars, t) {
  let lo = 0, hi = bars.length - 1, at = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (bars[mid].time <= t) { at = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return at;
}

const beatOf = (r) => (r.eps == null || r.estimate == null ? null : r.eps >= r.estimate);

// Markers for the reports inside the bars, and for the next report when its bar is already there
// (the report is today). colors: { up, down, flat }.
export function earningsMarkers(dates, bars, colors, today = todayYmd()) {
  if (dates?.status !== "ok" || !bars?.length) return [];
  const out = [];
  for (const r of dates.reports || []) {
    const at = barAt(bars, dayTime(r.date));
    if (at < 0) continue;
    const beat = beatOf(r);
    out.push({ time: bars[at].time, position: "belowBar", shape: "circle", color: beat == null ? colors.flat : beat ? colors.up : colors.down, text: "E", size: 0.6 });
  }
  const next = nextEarnings(dates, today);
  if (next && dayTime(next.from) <= bars.at(-1).time) out.push({ time: bars.at(-1).time, position: "belowBar", shape: "circle", color: colors.flat, text: "E", size: 0.6 });
  return out;
}

// The reports that fall in the bar starting at barTime (up to nextTime), for the data window.
export function reportsIn(dates, barTime, nextTime) {
  if (dates?.status !== "ok") return [];
  return (dates.reports || []).filter((r) => {
    const t = dayTime(r.date);
    return t >= barTime && (nextTime == null || t < nextTime);
  });
}

// The next report's place after the last bar: { index, date, estimate } or null when it isn't ahead of
// the bars or the interval can't place it.
export function nextMark(dates, bars, tf, today = todayYmd()) {
  const next = nextEarnings(dates, today);
  if (!next || !bars?.length) return null;
  const k = barsAhead(bars.at(-1).time, next.from, tf);
  if (!k) return null;
  return { index: bars.length - 1 + k, date: next.from, estimate: next.estimate };
}

// The next report drawn as a series primitive: a ringed "E" near the bottom of the price pane, with
// its date above it. A date beyond the right edge is kept at the edge with an arrow after the date.
export class NextEarningsLayer {
  constructor(pane) {
    this.pane = pane;
    this._view = {
      zOrder: () => "top",
      renderer: () => ({
        draw: (target) => target.useMediaCoordinateSpace(({ context, mediaSize }) => this.draw(context, mediaSize)),
      }),
    };
  }
  attached({ requestUpdate }) {
    this.requestUpdate = requestUpdate;
  }
  detached() {}
  updateAllViews() {}
  paneViews() {
    return [this._view];
  }
  draw(ctx, size) {
    const m = this.pane.nextEarningsMark?.();
    if (!m) return;
    let x = this.pane.chart.timeScale().logicalToCoordinate(m.index);
    if (x == null || x < 10) return;
    // Further out than the chart shows: kept at the right edge, its date pointing on.
    const pinned = x > size.width - 30;
    if (pinned) x = size.width - 30;
    const css = (v, d) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || d;
    const y = size.height - 18, r = 8;
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = css("--bg", "#fff");
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = css("--muted", "#888");
    if (m.estimate) ctx.setLineDash([2, 2]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = css("--text", "#111");
    ctx.font = "600 10px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("E", x, y + 0.5);
    ctx.fillStyle = css("--muted", "#888");
    ctx.font = "11px system-ui, sans-serif";
    ctx.textBaseline = "bottom";
    ctx.fillText(pinned ? `${m.label} →` : m.label, x, y - r - 3);
    ctx.restore();
  }
}
