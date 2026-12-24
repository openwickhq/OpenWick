// The drawn band at the top of the main pages: a small picture made from the page's own data (or,
// on Calculators, from the compound-growth formula), in thin flat marks and the theme's up and down
// colours, drawn in once when it arrives (still with reduced motion; see site.css .art-band). Each
// page has its own picture: Markets sorts today's moves into a barcode, Screener shades its rows as
// tiles, News puts the last day's headlines on a timeline, Journal places closed trades as dots by
// their R, and Calculators traces three growth curves. Purely decorative: aria-hidden, no events.

const f1 = (v) => v.toFixed(1);
// The band goes in front of `before`; draw(fn) hands fn the band's size and puts back its marks.
export function artBand(before, cls = "") {
  const fig = document.createElement("figure");
  fig.className = `art-band ${cls}`.trim();
  fig.setAttribute("aria-hidden", "true");
  fig.hidden = true;
  fig.innerHTML = "<svg></svg><figcaption></figcaption>";
  before.parentNode.insertBefore(fig, before);
  let last = "";
  return {
    el: fig,
    draw(caption, marks) {
      fig.hidden = false;
      const w = Math.max(320, Math.round(fig.clientWidth)), h = Math.max(60, Math.round(fig.clientHeight));
      const body = marks(w, h);
      if (!body) return (fig.hidden = true);
      // The same picture again (a re-sort, a redraw) keeps the one already drawn.
      if (body === last) return;
      last = body;
      fig.querySelector("svg").outerHTML = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${body}</svg>`;
      fig.querySelector("figcaption").textContent = caption;
    },
    hide() {
      fig.hidden = true;
    },
  };
}
// Spreads the delays of n marks over about `total` ms.
const delay = (i, n, total = 900) => `style="--d:${Math.round((i / Math.max(1, n - 1)) * total)}ms"`;

// Markets: today's moves from the largest gain to the largest fall, as bars from a middle line.
export function barcode(values) {
  return (w, h) => {
    const v = values.filter(Number.isFinite).sort((a, b) => b - a);
    if (v.length < 8) return "";
    const n = Math.min(v.length, Math.floor(w / 6)), pick = Array.from({ length: n }, (_, i) => v[Math.floor((i * (v.length - 1)) / Math.max(1, n - 1))]);
    const max = Math.max(...pick.map(Math.abs)) || 1, mid = h / 2 + 6, half = h / 2 - 16, step = w / n;
    return `<line class="ab-mid" x1="0" x2="${w}" y1="${mid}" y2="${mid}" />` + pick.map((x, i) => {
      const len = Math.max(1, (Math.sqrt(Math.abs(x) / max)) * half);
      return `<rect class="ab-bar ${x >= 0 ? "up" : "down"}" ${delay(i, n)} x="${f1(i * step + step * 0.18)}" y="${f1(x >= 0 ? mid - len : mid)}" width="${f1(Math.max(1, step * 0.64))}" height="${f1(len)}" rx="0.8" />`;
    }).join("");
  };
}

// Screener: the rows of the list as tiles, shaded by today's move, from the largest gain down.
export function tiles(values) {
  return (w, h) => {
    const v = values.filter(Number.isFinite).sort((a, b) => b - a);
    if (v.length < 8) return "";
    const gap = 3, rows = Math.max(3, Math.floor((h - 34) / 13)), cols = Math.ceil(v.length / rows);
    const size = Math.max(4, Math.min(16, Math.floor((w - 28) / cols) - gap, Math.floor((h - 38) / rows) - gap));
    const max = Math.max(...v.map(Math.abs)) || 1, x0 = Math.round((w - cols * (size + gap) + gap) / 2), y0 = Math.round(h - 8 - rows * (size + gap) + gap);
    let out = "";
    for (let c = 0; c < cols; c++)
      for (let r = 0; r < rows; r++) {
        const x = v[c * rows + r];
        if (!Number.isFinite(x)) continue;
        const a = 0.18 + 0.82 * Math.min(1, Math.sqrt(Math.abs(x) / max));
        out += `<rect class="ab-tile ${x >= 0 ? "up" : "down"}" ${delay(c + r, cols + rows)} x="${x0 + c * (size + gap)}" y="${y0 + r * (size + gap)}" width="${size}" height="${size}" rx="2" fill-opacity="${a.toFixed(2)}" />`;
      }
    return out;
  };
}

// News: the headlines on a timeline over the hours they span (6 to 24), one stem each, taller where
// the news came thick. `hours` is that span, for the caption.
export const newsHours = (times, now = Date.now()) => {
  const t = times.map(Number).filter((x) => Number.isFinite(x) && x > now - 864e5 && x <= now + 6e5);
  return Math.min(24, Math.max(6, Math.ceil((now - Math.min(now, ...t)) / 36e5)));
};
export function timeline(times, now = Date.now()) {
  return (w, h) => {
    const day = newsHours(times, now) * 36e5, t = times.map(Number).filter((x) => Number.isFinite(x) && x > now - day && x <= now + 6e5);
    if (t.length < 3) return "";
    const base = h - 10, top = 26, x = (s) => 8 + ((s - (now - day)) / day) * (w - 16);
    t.sort((a, b) => a - b);
    const near = t.map((s) => t.filter((o) => Math.abs(o - s) < 45 * 6e4).length), most = Math.max(...near);
    const hours = Array.from({ length: 5 }, (_, i) => `<line class="ab-tick" x1="${f1(8 + (i / 4) * (w - 16))}" x2="${f1(8 + (i / 4) * (w - 16))}" y1="${base}" y2="${base + 4}" />`).join("");
    return `<line class="ab-mid" x1="0" x2="${w}" y1="${base}" y2="${base}" />${hours}` + t.map((s, i) => {
      const y = base - (0.3 + (0.7 * near[i]) / most) * (base - top), px = f1(x(s));
      return `<g class="ab-stem" ${delay(i, t.length)}><line x1="${px}" x2="${px}" y1="${base}" y2="${f1(y)}" /><circle cx="${px}" cy="${f1(y)}" r="${t.length > 60 ? 1.8 : 2.6}" /></g>`;
    }).join("");
  };
}

// Journal: closed trades in order, each a dot as high or low as its R, around a zero line.
export function dots(rs) {
  return (w, h) => {
    const v = rs.filter(Number.isFinite);
    if (!v.length) return "";
    const max = Math.max(1, ...v.map(Math.abs)), mid = h / 2 + 8, half = h / 2 - 18, step = (w - 24) / Math.max(1, v.length - 1);
    return `<line class="ab-mid" x1="0" x2="${w}" y1="${mid}" y2="${mid}" />` + v.map((r, i) => {
      const cx = f1(v.length === 1 ? w / 2 : 12 + i * step), cy = f1(mid - (r / max) * half);
      return `<circle class="ab-dot ${r > 0 ? "up" : r < 0 ? "down" : "flat"}" ${delay(i, v.length)} cx="${cx}" cy="${cy}" r="${v.length > 120 ? 2.5 : 3.6}" />`;
    }).join("");
  };
}

// Calculators: 10,000 growing at 6, 9 and 12% a year for 30 years, each traced from the left.
export function growth(rates = [6, 9, 12], years = 30) {
  return (w, h) => {
    const top = 26, base = h - 10, maxV = (1 + rates.at(-1) / 100) ** years;
    const lines = rates.map((r, k) => {
      const pts = Array.from({ length: years + 1 }, (_, y) => `${f1(8 + (y / years) * (w - 60))},${f1(base - (((1 + r / 100) ** y - 1) / (maxV - 1)) * (base - top))}`);
      const end = pts.at(-1).split(",");
      return `<polyline class="ab-curve c${k}" pathLength="1" style="--d:${k * 220}ms" points="${pts.join(" ")}" /><text class="ab-label" style="--d:${k * 220 + 900}ms" x="${f1(Number(end[0]) + 8)}" y="${f1(Math.max(top + 4, Number(end[1]) + 4))}">${r}%</text>`;
    });
    return `<line class="ab-mid" x1="0" x2="${w}" y1="${base}" y2="${base}" />${lines.join("")}`;
  };
}
