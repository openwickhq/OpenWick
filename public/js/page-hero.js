// The small header of the main pages, laid out like the Practice start screen: the page name and one
// line about it on the left, a small drawn scene on the right that suits the page: Markets a turning
// globe with its market cities linked, Screener dots falling through a funnel, News a newspaper
// writing itself with a ticker, Journal a notebook filling with ticked entries, Calculators a keypad
// working out 10,000 × 1.12³⁰. Flat lines in the theme's colours, drawn in once with a quiet loop
// after; still with reduced motion, hidden on narrow screens and from screen readers. See site.css (.ph).
import { esc } from "./api.js";
import { lang } from "./i18n.js";

const W = 360, H = 120;
const VIEW = { globe: [178, 0, 144, 120], funnel: [164, 0, 172, 120], paper: [170, 2, 192, 116], notebook: [180, 0, 182, 120], keypad: [184, 0, 178, 120],
  ring: [176, 0, 180, 120], stacks: [176, 0, 180, 120], cards: [178, 0, 180, 120], week: [174, 4, 184, 112], book: [186, 12, 132, 96], sun: [176, 0, 180, 120] };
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
  const scene = { globe, funnel, paper, notebook, keypad, ring, stacks, cards, week, book, sun }[kind];
  if (!scene) return (fig.hidden = true);
  // Each scene is drawn on the right of a 360 by 120 sheet; the view crops to it so it fills its space.
  const [x, y, w, h] = VIEW[kind];
  fig.innerHTML = `<svg viewBox="${x} ${y} ${w} ${h}" style="aspect-ratio:${w} / ${h}" class="ph-${kind}">${scene()}</svg>`;
  fig.classList.add("on");
}

// Today: a sun rising over the horizon, its rays drawn in, and the day's line walking along.
function sun() {
  const cx = 266, hy = 84, r = 26;
  const rays = [-150, -120, -90, -60, -30].map((a, i) => {
    const t = (a * Math.PI) / 180, x1 = cx + Math.cos(t) * (r + 7), y1 = hy + Math.sin(t) * (r + 7), x2 = cx + Math.cos(t) * (r + 17), y2 = hy + Math.sin(t) * (r + 17);
    return `<path class="ph-arc" pathLength="1" ${ms(500 + i * 160)} d="M${x1.toFixed(1)} ${y1.toFixed(1)} L${x2.toFixed(1)} ${y2.toFixed(1)}" />`;
  }).join("");
  const pts = [[186, 104], [204, 100], [220, 106], [238, 98], [256, 102], [274, 94], [292, 99], [310, 90], [328, 95], [350, 86]];
  return `<path class="ph-rim" d="M${cx - r} ${hy} A${r} ${r} 0 0 1 ${cx + r} ${hy}" /><line class="ph-ln" x1="180" x2="356" y1="${hy}" y2="${hy}" />${rays}`
    + `<path class="ph-arc" pathLength="1" ${ms(1400)} d="M${pts.map((p) => p.join(" ")).join(" L")}" />`;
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

// Portfolio: a ring of holdings drawing in slice by slice and turning slowly, beside its legend.
function ring() {
  const cx = 304, cy = 60, r = 42, share = [34, 24, 18, 14, 10], tone = ["up", "t1", "t2", "t3", "t4"];
  let at = 0, out = `<g class="ph-spin">`;
  share.forEach((v, i) => {
    out += `<circle class="ph-seg ${tone[i]}" pathLength="100" cx="${cx}" cy="${cy}" r="${r}" style="stroke-dasharray:${v - 1.5} 100; stroke-dashoffset:${-at}; --d:${200 + i * 260}ms" />`;
    at += v;
  });
  out += `</g><circle class="ph-dot" cx="${cx}" cy="${cy}" r="3" /><circle class="ph-ping" ${ms(1700)} cx="${cx}" cy="${cy}" r="9" />`;
  share.forEach((v, i) => {
    const y = 22 + i * 18;
    out += `<rect class="ph-key-sw ${tone[i]}" ${ms(200 + i * 260)} x="182" y="${y}" width="8" height="8" rx="2" /><rect class="ph-write" ${ms(260 + i * 260)} x="196" y="${y + 2}" width="${v * 1.4}" height="4" rx="2" />`;
  });
  return out;
}

// Net worth: stacks of coins growing left to right, a line tracing over their tops.
function stacks() {
  const n = [2, 3, 3, 5, 6, 8], x0 = 186, gap = 28, base = 108, ch = 9;
  let out = `<line class="ph-ln" x1="${x0 - 6}" x2="${x0 + gap * 5 + 30}" y1="${base + 1}" y2="${base + 1}" />`, t = 150, tops = [];
  n.forEach((c, i) => {
    for (let k = 0; k < c; k++) {
      const top = k === c - 1 && i === n.length - 1;
      out += `<rect class="ph-coin${top ? " up" : ""}" ${ms(t)} x="${x0 + i * gap}" y="${base - (k + 1) * ch}" width="22" height="${ch - 2}" rx="3.5" />`;
      t += 70;
    }
    tops.push([x0 + i * gap + 11, base - c * ch - 8]);
  });
  out += `<path class="ph-arc" pathLength="1" ${ms(t + 100)} d="M${tops.map(([x, y]) => `${x} ${y}`).join(" L")}" />`;
  const [lx, ly] = tops[tops.length - 1];
  return out + `<circle class="ph-dot ph-late" ${ms(t + 900)} cx="${lx}" cy="${ly}" r="3" /><circle class="ph-ping" ${ms(t + 1200)} cx="${lx}" cy="${ly}" r="8" />`;
}

// Notes: index cards land on a pile; the top one is written on, then tagged and pinned.
function cards() {
  const x = 214, y = 14, w = 128, h = 90;
  let out = "";
  [[-7, -10, 6], [5, 8, 2], [0, 0, 0]].forEach(([rot, dx, dy], i) => {
    out += `<rect class="ph-icard" x="${x + dx}" y="${y + dy}" width="${w}" height="${h}" rx="6" style="--r:${rot}deg; --d:${150 + i * 280}ms" />`;
  });
  [0, 1, 2].forEach((k) => {
    const ly = y + 28 + k * 16, len = [92, 78, 54][k];
    let d = `M${x + 14} ${ly}`;
    for (let s = 0; s < len; s += 10) d += ` q2.5 ${s % 20 ? 3.5 : -3.5} 5 0 t5 0`;
    out += `<path class="ph-pen" pathLength="1" ${ms(1100 + k * 520)} d="${d}" />`;
  });
  out += `<g class="ph-tag" ${ms(2800)}><rect x="${x + 14}" y="${y + h - 20}" width="40" height="13" rx="6.5" /><text x="${x + 34}" y="${y + h - 10.5}" text-anchor="middle">#</text></g>`;
  return out + `<circle class="ph-pin" ${ms(3100)} cx="${x + w - 14}" cy="${y + 12}" r="4.5" />`;
}

// Weekly review: seven day boxes fill with the day's move, then the week is underlined to a dot.
function week() {
  const x0 = 180, bw = 22, gap = 3.5, top = 16, bh = 70, move = [0.5, -0.3, 0.8, 0.35, -0.6, 0, 0];
  let out = "";
  move.forEach((m, i) => {
    const bx = x0 + i * (bw + gap), off = i > 4, t = 150 + i * 220;
    out += `<rect class="ph-day${off ? " off" : ""}" ${ms(t)} x="${bx}" y="${top}" width="${bw}" height="${bh}" rx="5" />`;
    if (m) {
      const hh = Math.abs(m) * 34, mid = top + bh / 2;
      out += `<rect class="ph-bar ${m > 0 ? "up" : "down"}" x="${bx + 6}" y="${m > 0 ? mid - hh : mid}" width="${bw - 12}" height="${hh}" rx="2" style="transform-origin: center ${mid}px; --d:${t + 160}ms" />`;
    }
  });
  const end = x0 + 7 * (bw + gap) - gap;
  out += `<line class="ph-ln" x1="${x0}" x2="${end}" y1="${top + bh / 2}" y2="${top + bh / 2}" />`;
  out += `<path class="ph-arc" pathLength="1" ${ms(1900)} d="M${x0} ${top + bh + 14} L${end} ${top + bh + 14}" />`;
  return out + `<circle class="ph-dot ph-late" ${ms(2700)} cx="${end}" cy="${top + bh + 14}" r="3" /><circle class="ph-ping" ${ms(3000)} cx="${end}" cy="${top + bh + 14}" r="8" />`;
}

// Learn: an open book whose lines write themselves in, one line marked, and a ribbon in the page.
function book() {
  const cx = 252, top = 26, bottom = 100, w = 56;
  const page = (s) => `<path class="ph-rim" d="M${cx} ${top + 6} C${cx - s * 16} ${top - 2} ${cx - s * 36} ${top - 3} ${cx - s * w} ${top} L${cx - s * w} ${bottom - 6} C${cx - s * 36} ${bottom - 9} ${cx - s * 16} ${bottom - 8} ${cx} ${bottom} Z" />`;
  const lines = [];
  let k = 0;
  for (const s of [-1, 1])
    for (let i = 0; i < 6; i++) {
      const x = s < 0 ? cx - w + 8 : cx + 8, len = [36, 40, 30, 38, 26, 34][(i + (s > 0 ? 2 : 0)) % 6];
      lines.push(`<rect class="ph-write" ${ms(350 + k++ * 230)} x="${x}" y="${top + 13 + i * 10}" width="${len}" height="2.6" rx="1.3" />`);
    }
  const mark = `<g class="ph-tag" ${ms(350 + k * 230 + 200)}><rect x="${cx + 5}" y="${top + 30}" width="44" height="8.5" rx="2.5" /></g>`;
  const ribbon = `<rect class="ph-pick" ${ms(250)} x="${cx + 36}" y="${top - 4}" width="6" height="22" rx="1" />`;
  return page(1) + page(-1) + mark + lines.join("") + ribbon;
}
