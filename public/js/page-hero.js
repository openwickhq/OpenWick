// The small header of the main pages, laid out like the Practice start screen: the page name and one
// line about it on the left, a small animated picture on the right. The picture is the home market's
// main index over its last daily bars, drawn a different way on each page (Markets candles, Screener
// a skyline of volume (or of each day's range) under the price line, News a price line ending in a live dot, Journal open-high-
// low-close bars); Calculators traces three compound-growth curves. Drawn in once, still with reduced
// motion, hidden on narrow screens and from screen readers. See site.css (.ph).
import { api, esc } from "./api.js";
import { HOME, countryCode } from "./country.js";
import { loc } from "./i18n.js";

const W = 360, H = 120, f1 = (v) => v.toFixed(1);
const d = (i, n, total = 900) => `style="--d:${Math.round((i / Math.max(1, n - 1)) * total)}ms"`;

// The header goes in front of `before`; the page's own title there is then hidden (.has-ph).
export function mountHero(before, title, text, kind) {
  const box = document.createElement("section");
  box.className = "ph";
  box.innerHTML = `<div class="ph-text"><h1>${esc(title)}</h1><p>${esc(text)}</p></div><figure class="ph-art" aria-hidden="true"></figure>`;
  before.before(box);
  document.body.classList.add("has-ph");
  drawArt(box.querySelector(".ph-art"), kind);
}

// Fills a figure with the picture of `kind`.
export async function drawArt(fig, kind) {
  if (kind === "growth") return show(fig, growth(), "");
  const [name, symbol] = HOME[countryCode()]?.tiles?.[0] || ["Bitcoin", "BINANCE:BTCUSDT"];
  try {
    const r = await api.candles(symbol, "1D", 120);
    const bars = (r.candles || []).filter((b) => [b.open, b.high, b.low, b.close].every(Number.isFinite)).slice(-70);
    if (bars.length < 20) throw new Error("short");
    show(fig, ({ candles, skyline, line, ohlc })[kind](bars), loc("{name} · daily chart", { name }));
  } catch {
    fig.hidden = true;
  }
}
function show(fig, body, caption) {
  fig.innerHTML = `<svg viewBox="0 0 ${W} ${H}">${body}</svg>${caption ? `<figcaption>${esc(caption)}</figcaption>` : ""}`;
  fig.classList.add("on");
}
// Price to height, with room for the caption on top.
function scale(bars, top = 22, bottom = 6) {
  const lo = Math.min(...bars.map((b) => b.low)), hi = Math.max(...bars.map((b) => b.high));
  return (v) => top + ((hi - v) / (hi - lo || 1)) * (H - top - bottom);
}
const step = (bars) => W / bars.length;

function candles(bars) {
  const y = scale(bars), s = step(bars);
  return bars.map((b, i) => {
    const x = i * s + s / 2, top = y(Math.max(b.open, b.close)), h = Math.max(1, y(Math.min(b.open, b.close)) - top);
    return `<g class="ph-rise ${b.close >= b.open ? "up" : "down"}" ${d(i, bars.length)}><line x1="${f1(x)}" x2="${f1(x)}" y1="${f1(y(b.high))}" y2="${f1(y(b.low))}" /><rect x="${f1(x - s * 0.3)}" y="${f1(top)}" width="${f1(s * 0.6)}" height="${f1(h)}" rx="0.6" /></g>`;
  }).join("");
}
function ohlc(bars) {
  const y = scale(bars), s = step(bars);
  return bars.map((b, i) => {
    const x = i * s + s / 2, t = s * 0.32;
    return `<g class="ph-rise ph-ohlc ${b.close >= b.open ? "up" : "down"}" ${d(i, bars.length)}><line x1="${f1(x)}" x2="${f1(x)}" y1="${f1(y(b.high))}" y2="${f1(y(b.low))}" /><line x1="${f1(x - t)}" x2="${f1(x)}" y1="${f1(y(b.open))}" y2="${f1(y(b.open))}" /><line x1="${f1(x)}" x2="${f1(x + t)}" y1="${f1(y(b.close))}" y2="${f1(y(b.close))}" /></g>`;
  }).join("");
}
const path = (bars, y) => bars.map((b, i) => `${f1(i * step(bars) + step(bars) / 2)},${f1(y(b.close))}`).join(" ");
function line(bars) {
  const y = scale(bars, 26, 14), pts = path(bars, y), [ex, ey] = pts.split(" ").at(-1).split(",");
  return `<polyline class="ph-trace" pathLength="1" points="${pts}" /><circle class="ph-pulse" cx="${ex}" cy="${ey}" r="7" /><circle class="ph-dot" cx="${ex}" cy="${ey}" r="3" />`;
}
function skyline(bars) {
  // Indices often carry no volume; then each day's range stands in for it.
  let vols = bars.map((b) => b.volume ?? 0);
  if (!vols.some((v) => v > 0)) vols = bars.map((b) => b.high - b.low);
  const most = Math.max(...vols), s = step(bars);
  const sky = most > 0 ? bars.map((b, i) => {
    const h = Math.max(1, (vols[i] / most) * 46);
    return `<rect class="ph-rise ph-vol ${b.close >= b.open ? "up" : "down"}" ${d(i, bars.length, 700)} x="${f1(i * s + s * 0.15)}" y="${f1(H - h)}" width="${f1(s * 0.7)}" height="${f1(h)}" rx="0.6" />`;
  }).join("") : "";
  return sky + `<polyline class="ph-trace" pathLength="1" points="${path(bars, scale(bars, 22, 54))}" />`;
}
// 10,000 at 6, 9 and 12% a year for 30 years.
function growth(rates = [6, 9, 12], years = 30) {
  const top = 14, base = H - 8, maxV = (1 + rates.at(-1) / 100) ** years;
  return `<line class="ph-base" x1="0" x2="${W}" y1="${base}" y2="${base}" />` + rates.map((r, k) => {
    const pts = Array.from({ length: years + 1 }, (_, t) => `${f1(4 + (t / years) * (W - 44))},${f1(base - (((1 + r / 100) ** t - 1) / (maxV - 1)) * (base - top))}`);
    const [ex, ey] = pts.at(-1).split(",");
    return `<polyline class="ph-trace c${k}" pathLength="1" style="--d:${k * 220}ms" points="${pts.join(" ")}" /><text class="ph-label" style="--d:${k * 220 + 1000}ms" x="${f1(Number(ex) + 6)}" y="${f1(Number(ey) + 4)}">${r}%</text>`;
  }).join("");
}
