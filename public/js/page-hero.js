// The small header of the main pages, laid out like the Practice start screen: the page name and one
// line about it on the left, a small drawn scene on the right that suits the page: Markets a turning
// globe with its market cities linked, Screener dots falling through a funnel, News a newspaper
// writing itself with a ticker, Journal a notebook filling with ticked entries, Calculators a keypad
// working out 10,000 × 1.12³⁰. Flat lines in the theme's colours, drawn in once with a quiet loop
// after; still with reduced motion, hidden on narrow screens and from screen readers. See site.css (.ph).
import { esc } from "./api.js";
import { lang } from "./i18n.js";

const W = 360, H = 120;
const VIEW = { globe: [178, 0, 144, 120], funnel: [164, 0, 172, 120], paper: [170, 2, 192, 116], notebook: [180, 0, 182, 120], keypad: [184, 0, 178, 120] };
const ms = (v) => `style="--d:${Math.round(v)}ms"`;

// The header goes in front of `before`; the page's own title there is then hidden (.has-ph).
export function mountHero(before, title, text, kind) {
  const box = document.createElement("section");
  box.className = "ph";
  box.innerHTML = `<div class="ph-text"><h1>${esc(title)}</h1><p>${esc(text)}</p></div><figure class="ph-art" aria-hidden="true"></figure>`;
  before.before(box);
  document.body.classList.add("has-ph");
  drawArt(box.querySelector(".ph-art"), kind);
}
export function drawArt(fig, kind) {
  const scene = { globe, funnel, paper, notebook, keypad }[kind];
  if (!scene) return (fig.hidden = true);
  // Each scene is drawn on the right of a 360 by 120 sheet; the view crops to it so it fills its space.
  const [x, y, w, h] = VIEW[kind];
  fig.innerHTML = `<svg viewBox="${x} ${y} ${w} ${h}" style="aspect-ratio:${w} / ${h}" class="ph-${kind}">${scene()}</svg>`;
  fig.classList.add("on");
}

// Markets: a globe turning slowly, six market cities pulsing on it and arcs drawn between them.
function globe() {
  const cx = 250, cy = 60, r = 54;
  const lat = [-0.62, -0.3, 0, 0.3, 0.62].map((k) => `<ellipse class="ph-ln" cx="${cx}" cy="${cy + k * r}" rx="${(r * Math.sqrt(1 - k * k)).toFixed(1)}" ry="${(r * 0.16 * Math.sqrt(1 - k * k)).toFixed(1)}" />`).join("");
  const lon = [0, 1, 2, 3].map((k) => `<ellipse class="ph-ln ph-turn" ${ms(k * -1500)} cx="${cx}" cy="${cy}" rx="${r}" ry="${r}" />`).join("");
  // New York, London, Frankfurt, Mumbai, Hong Kong, Tokyo, roughly where they sit on this face.
  const city = [[206, 44], [236, 34], [246, 38], [268, 62], [289, 58], [298, 46]];
  const dots = city.map(([x, y], i) => `<circle class="ph-city" ${ms(300 + i * 160)} cx="${x}" cy="${y}" r="2.6" /><circle class="ph-ping" ${ms(1400 + i * 520)} cx="${x}" cy="${y}" r="7" />`).join("");
  const arc = (a, b, i) => {
    const [x1, y1] = city[a], [x2, y2] = city[b], mx = (x1 + x2) / 2, my = Math.min(y1, y2) - 16 - Math.abs(x2 - x1) * 0.25;
    return `<path class="ph-arc" pathLength="1" ${ms(700 + i * 260)} d="M${x1} ${y1} Q${mx.toFixed(1)} ${my.toFixed(1)} ${x2} ${y2}" />`;
  };
  return `<circle class="ph-rim" cx="${cx}" cy="${cy}" r="${r}" />${lat}${lon}${[[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [0, 5]].map(([a, b], i) => arc(a, b, i)).join("")}${dots}`;
}

// Screener: many dots fall into a funnel; most fade on the way, a few come out as picks.
function funnel() {
  const cx = 250, top = 22, neck = 78;
  const shape = `<path class="ph-ln" d="M${cx - 78} ${top} L${cx - 10} ${neck} L${cx - 10} ${neck + 12} M${cx + 78} ${top} L${cx + 10} ${neck} L${cx + 10} ${neck + 12}" />`;
  const xs = [-66, -40, -18, 6, 30, 54, 70, -54, -28, 18, 44, -8, 62, -72];
  const dots = xs.map((x, i) => {
    const pass = i % 4 === 1;
    return `<circle class="${pass ? "ph-pass" : "ph-drop"}" style="--x0:${cx + x}px; --xm:${cx + x * 0.45}px; --x1:${cx}px; --d:${i * 340}ms" r="3" />`;
  }).join("");
  const picks = Array.from({ length: 5 }, (_, i) => `<rect class="ph-pick" ${ms(1600 + i * 1360)} x="${cx - 44 + i * 18}" y="${H - 12}" width="12" height="6" rx="2" />`).join("");
  return shape + dots + picks;
}

// News: a page whose headline and lines write themselves in, a live dot, and a ticker underneath.
function paper() {
  const x = 176, y = 8, w = 180;
  let out = `<rect class="ph-sheet" x="${x}" y="${y}" width="${w}" height="88" rx="6" /><circle class="ph-dot" cx="${x + 12}" cy="${y + 12}" r="3" /><circle class="ph-ping" ${ms(900)} cx="${x + 12}" cy="${y + 12}" r="7" />`;
  out += `<rect class="ph-write ph-mast" ${ms(150)} x="${x + 22}" y="${y + 9}" width="70" height="6" rx="3" />`;
  out += `<rect class="ph-write ph-head" ${ms(380)} x="${x + 12}" y="${y + 24}" width="${w - 24}" height="8" rx="3" />`;
  const col = (cx, from) => [0, 1, 2, 3, 4].map((k) => `<rect class="ph-write" ${ms(from + k * 110)} x="${cx}" y="${y + 42 + k * 9}" width="${k === 4 ? 44 : 74}" height="3.5" rx="1.75" />`).join("");
  out += col(x + 12, 620) + col(x + 94, 1100);
  const tape = Array.from({ length: 16 }, (_, k) => `<rect class="ph-tick ${k % 3 === 1 ? "down" : "up"}" x="${k * 46}" y="0" width="${18 + (k * 7) % 14}" height="5" rx="2.5" />`).join("");
  return out + `<svg x="${x}" y="${H - 14}" width="${w}" height="6" viewBox="0 0 ${w} 6"><g class="ph-tape">${tape}</g></svg>`;
}

// Journal: a ruled page where entries are written one by one, each ticked or crossed.
function notebook() {
  const x = 186, y = 6, w = 170, rows = 5, gap = 19;
  let out = `<rect class="ph-sheet" x="${x}" y="${y}" width="${w}" height="${H - 12}" rx="6" /><line class="ph-margin" x1="${x + 26}" x2="${x + 26}" y1="${y + 4}" y2="${y + H - 16}" />`;
  for (let k = 0; k < rows; k++) {
    const ly = y + 22 + k * gap, win = k !== 2, t = 250 + k * 520;
    out += `<line class="ph-ln" x1="${x + 6}" x2="${x + w - 6}" y1="${ly}" y2="${ly}" />`;
    out += win
      ? `<path class="ph-mark up" pathLength="1" ${ms(t + 360)} d="M${x + 9} ${ly - 7} l4 4 l7 -8" />`
      : `<path class="ph-mark down" pathLength="1" ${ms(t + 360)} d="M${x + 10} ${ly - 11} l8 8 M${x + 18} ${ly - 11} l-8 8" />`;
    const len = 70 + ((k * 37) % 50);
    let d = `M${x + 34} ${ly - 5}`;
    for (let s = 0; s < len; s += 10) d += ` q2.5 ${s % 20 ? 4 : -4} 5 0 t5 0`;
    out += `<path class="ph-pen" pathLength="1" ${ms(t)} d="${d}" />`;
  }
  return out;
}

// Calculators: keys pressed in turn type 10,000 × 1.12³⁰, then the answer shows.
function keypad() {
  const nf = new Intl.NumberFormat(lang, { maximumFractionDigits: 0 });
  const typed = `${nf.format(10000)} × 1.12³⁰`, answer = `= ${nf.format(10000 * 1.12 ** 30)}`;
  const x = 190, keys = ["7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", ".", "^", "="];
  const press = { "1": [0, 9], "0": [1, 2, 3, 4], "×": [5], ".": [7], "2": [8], "^": [10], "3": [11], "=": [13] };
  let out = `<rect class="ph-sheet" x="${x}" y="2" width="166" height="36" rx="6" />`;
  let cx = x + 10;
  [...typed].forEach((ch, i) => {
    out += `<text class="ph-ch" ${ms(200 + i * 150)} x="${cx.toFixed(1)}" y="15">${esc(ch)}</text>`;
    cx += "³⁰".includes(ch) ? 4.6 : 6.6;
  });
  out += `<text class="ph-ans" ${ms(200 + typed.length * 150 + 300)} x="${x + 156}" y="32" text-anchor="end">${esc(answer)}</text>`;
  keys.forEach((k, i) => {
    const kx = x + (i % 4) * 42, ky = 43 + Math.floor(i / 4) * 19, at = press[k];
    out += `<g class="ph-key${k === "=" ? " eq" : ""}${at ? " hit" : ""}"${at ? ` ${ms(200 + at[0] * 150)}` : ""}><rect x="${kx}" y="${ky}" width="38" height="15" rx="4" /><text x="${kx + 19}" y="${ky + 11}" text-anchor="middle">${esc(k)}</text></g>`;
  });
  return out;
}
