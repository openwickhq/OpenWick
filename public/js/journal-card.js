// Share cards for the journal: one trade (its result, prices and its own chart) or one month (its
// calendar in green and red). Drawn on a canvas in the theme's colours, wide (1600 × 900) or square
// (1200 × 1200), with money amounts left out unless you tick them in: R and % say how a trade went
// without saying how big it was. The page hands over what to show (journal-page.js); this file only
// draws it and runs the preview dialog, which looks like the chart's share card (share-card.js).
import { loc } from "./i18n.js";

// Saves a blob as a file.
function download(name, blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const KEY = "ow.journalCard";
const DEFAULTS = { size: "wide", mark: true, money: false };
const SIZES = { wide: { w: 1600, h: 900 }, square: { w: 1200, h: 1200 } };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const toBlob = (cv) => new Promise((r) => cv.toBlob(r, "image/png"));
const canCopy = () => !!(navigator.clipboard?.write && typeof ClipboardItem !== "undefined");
function loadOpts() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return { ...DEFAULTS };
  }
}
const saveOpts = (o) => {
  try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* fine */ }
};

// ---------- drawing helpers ----------
// The theme's colours as plain rgb() strings, and the page's fonts.
function theme() {
  const probe = document.createElement("span");
  probe.style.display = "none";
  document.body.appendChild(probe);
  const get = (v, fb) => {
    probe.style.color = fb;
    probe.style.color = `var(${v}, ${fb})`;
    return getComputedStyle(probe).color;
  };
  const c = {
    bg: get("--bg", "#ffffff"), panel: get("--panel", "#ffffff"), text: get("--text", "#111111"), muted: get("--muted", "#777777"),
    border: get("--border", "#dddddd"), up: get("--up", "#0f9d6f"), down: get("--down", "#e5414f"),
    sans: getComputedStyle(document.body).fontFamily || "sans-serif",
    mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
  };
  probe.remove();
  return c;
}
// Fills or strokes the current path in `color` at opacity `a` (the theme's colours can come back in
// any CSS colour syntax, so opacity goes through globalAlpha rather than the colour string).
function paint(ctx, color, a, how = "fill") {
  ctx.save();
  ctx.globalAlpha = a;
  if (how === "fill") {
    ctx.fillStyle = color;
    ctx.fill();
  } else {
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  ctx.restore();
}
const tone = (c, v) => (v > 0 ? c.up : v < 0 ? c.down : c.muted);

let logo = null;
function loadLogo() {
  logo ||= new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "/img/logo.svg";
  });
  return logo;
}
function fit(ctx, text, max) {
  if (!text || ctx.measureText(text).width <= max) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}
// The largest font size up to `size` at which `text` fits `max` pixels.
function fitSize(ctx, text, font, size, max, min = 12) {
  let s = size;
  ctx.font = font(s);
  while (s > min && ctx.measureText(text).width > max) ctx.font = font(--s);
  return s;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function canvasOf(size) {
  const { w, h } = SIZES[size] || SIZES.wide;
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const ctx = cv.getContext("2d");
  return { cv, ctx, w, h };
}
// The OpenWick mark, right-aligned at (right, y): the logo and the name.
async function drawMark(ctx, c, right, y) {
  const img = await loadLogo();
  ctx.font = `700 30px ${c.sans}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "right";
  ctx.fillStyle = c.text;
  ctx.fillText("OpenWick", right, y);
  const tw = ctx.measureText("OpenWick").width;
  if (img) ctx.drawImage(img, right - tw - 54, y - 21, 42, 42);
  ctx.textAlign = "left";
}
// A rounded label (LONG, SHORT) at (x, y top); returns its width.
function pill(ctx, c, text, x, y, color) {
  ctx.font = `700 24px ${c.sans}`;
  const w = ctx.measureText(text).width + 32;
  roundRect(ctx, x, y, w, 42, 10);
  paint(ctx, color, 0.14);
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + 16, y + 22);
  return w;
}
// Small caps label and its value under it.
function stat(ctx, c, label, value, x, y, w, color = c.text, size = 34) {
  ctx.textBaseline = "alphabetic";
  ctx.font = `600 20px ${c.sans}`;
  ctx.fillStyle = c.muted;
  ctx.fillText(fit(ctx, label.toUpperCase(), w), x, y);
  ctx.font = `600 ${size}px ${c.mono}`;
  ctx.fillStyle = color;
  ctx.fillText(fit(ctx, value, w), x, y + size + 12);
}

// The trade's candles in a box, the time in the trade shaded, the entry and exit marked.
function drawCandles(ctx, c, t, box) {
  const bars = t.bars;
  if (!bars?.length) {
    ctx.strokeStyle = c.border;
    ctx.lineWidth = 2;
    roundRect(ctx, box.x, box.y, box.w, box.h, 18);
    ctx.stroke();
    return;
  }
  const prices = [...bars.flatMap((b) => [b.high, b.low]), t.entryPx, ...(t.exitPx ? [t.exitPx] : [])];
  let hi = Math.max(...prices), lo = Math.min(...prices);
  const pad = (hi - lo || hi * 0.01) * 0.08;
  hi += pad;
  lo -= pad;
  const plotW = box.w - 120; // room for the price labels on the right
  const step = plotW / bars.length, bw = Math.max(2, Math.min(16, step * 0.62));
  const X = (i) => box.x + step * (i + 0.5), Y = (p) => box.y + ((hi - p) / (hi - lo)) * box.h;
  const color = tone(c, t.sign);
  // the time in the trade
  const ex = t.exitIdx ?? bars.length - 1;
  ctx.beginPath();
  ctx.rect(X(t.entryIdx) - step / 2, box.y, (ex - t.entryIdx + 1) * step, box.h);
  paint(ctx, color, 0.08);
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i], up = b.close >= b.open, col = up ? c.up : c.down;
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = Math.max(1.5, bw / 6);
    ctx.beginPath();
    ctx.moveTo(X(i), Y(b.high));
    ctx.lineTo(X(i), Y(b.low));
    ctx.stroke();
    const top = Y(Math.max(b.open, b.close)), h = Math.max(2, Math.abs(Y(b.open) - Y(b.close)));
    ctx.fillRect(X(i) - bw / 2, top, bw, h);
  }
  const level = (p, col, label, dash) => {
    const y = Y(p);
    ctx.setLineDash(dash);
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(box.x, y);
    ctx.lineTo(box.x + plotW + 8, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = `600 20px ${c.mono}`;
    const w = Math.min(112, ctx.measureText(label).width + 16);
    roundRect(ctx, box.x + plotW + 10, y - 16, w, 32, 7);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.textBaseline = "middle";
    ctx.fillText(fit(ctx, label, w - 12), box.x + plotW + 18, y + 1);
  };
  level(t.entryPx, c.muted, t.entryText, [8, 6]);
  if (t.exitPx) level(t.exitPx, color, t.exitText, []);
  // entry and exit dots
  const dot = (i, p, col) => {
    ctx.beginPath();
    ctx.arc(X(i), Y(p), 9, 0, Math.PI * 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = c.bg;
    ctx.stroke();
  };
  dot(t.entryIdx, t.entryPx, c.text);
  if (t.exitPx) dot(ex, t.exitPx, color);
}

// t: { symbol, name, sideText, sideColor (1 long / -1 short), sign, big, second, money, facts: [[label, value]],
//      bars, entryIdx, exitIdx, entryPx, exitPx, entryText, exitText, foot }
export async function drawTradeCard(t, opts) {
  const c = theme(), { cv, ctx, w, h } = canvasOf(opts.size);
  const P = 72, wide = opts.size !== "square";
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, w, h);
  // header: symbol, side, name
  ctx.textBaseline = "alphabetic";
  ctx.font = `800 64px ${c.sans}`;
  ctx.fillStyle = c.text;
  const sym = fit(ctx, t.symbol, w * 0.45);
  ctx.fillText(sym, P, P + 56);
  const sx = P + ctx.measureText(sym).width + 22;
  pill(ctx, c, t.sideText, sx, P + 14, t.side > 0 ? c.up : c.down);
  ctx.font = `400 28px ${c.sans}`;
  ctx.fillStyle = c.muted;
  ctx.fillText(fit(ctx, t.name, w - 2 * P - 300), P, P + 102);
  if (opts.mark) await drawMark(ctx, c, w - P, P + 36);
  const color = tone(c, t.sign);
  const bigFont = (s) => `800 ${s}px ${c.mono}`;
  const second = [t.second, opts.money ? t.money : ""].filter(Boolean).join("   ");
  if (wide) {
    const colW = 560;
    // the result
    fitSize(ctx, t.big, bigFont, 140, colW);
    const base = 236 + ctx.measureText(t.big).actualBoundingBoxAscent;
    ctx.fillStyle = color;
    ctx.fillText(t.big, P, base);
    ctx.font = `700 44px ${c.mono}`;
    ctx.fillText(fit(ctx, second, colW), P, base + 76);
    // facts, two by two
    t.facts.slice(0, 4).forEach(([k, v], i) => stat(ctx, c, k, v, P + (i % 2) * (colW / 2), 540 + Math.floor(i / 2) * 120, colW / 2 - 24));
    drawCandles(ctx, c, t, { x: P + colW + 40, y: 190, w: w - P - (P + colW + 40), h: h - 190 - P - 40 });
  } else {
    fitSize(ctx, t.big, bigFont, 140, w - 2 * P);
    const base = 220 + ctx.measureText(t.big).actualBoundingBoxAscent;
    ctx.fillStyle = color;
    ctx.fillText(t.big, P, base);
    ctx.font = `700 44px ${c.mono}`;
    ctx.fillText(fit(ctx, second, w - 2 * P), P, base + 72);
    drawCandles(ctx, c, t, { x: P, y: 440, w: w - 2 * P, h: 480 });
    t.facts.slice(0, 4).forEach(([k, v], i) => stat(ctx, c, k, v, P + i * ((w - 2 * P) / 4), 1000, (w - 2 * P) / 4 - 20, c.text, 30));
  }
  if (t.foot) {
    ctx.font = `400 22px ${c.sans}`;
    ctx.fillStyle = c.muted;
    ctx.textBaseline = "alphabetic";
    ctx.fillText(fit(ctx, t.foot, w - 2 * P), P, h - P / 2 - 4);
  }
  return cv;
}

// m: { title, total, totalMoney, rSign, mSign, sub, dayNames: [7], cells: [{ day, out, r, money, rSign, mSign }] } (weeks from Monday)
export async function drawMonthCard(m, opts) {
  const c = theme(), { cv, ctx, w, h } = canvasOf(opts.size);
  const P = 72, wide = opts.size !== "square";
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = "alphabetic";
  ctx.font = `800 56px ${c.sans}`;
  ctx.fillStyle = c.text;
  ctx.fillText(fit(ctx, m.title, w - 2 * P - 300), P, P + 50);
  if (opts.mark) await drawMark(ctx, c, w - P, P + 32);
  const useMoney = !!(opts.money && m.totalMoney);
  const total = useMoney ? m.totalMoney : m.total;
  const color = tone(c, useMoney ? m.mSign : m.rSign);
  const bigFont = (s) => `800 ${s}px ${c.mono}`;
  let grid;
  if (wide) {
    const colW = 420;
    fitSize(ctx, total, bigFont, 110, colW);
    ctx.fillStyle = color;
    ctx.fillText(total, P, 300);
    m.sub.forEach(([k, v], i) => stat(ctx, c, k, v, P, 400 + i * 110, colW, c.text, 34));
    grid = { x: P + colW + 50, y: 160, w: w - P - (P + colW + 50), h: h - 160 - P };
  } else {
    fitSize(ctx, total, bigFont, 110, w - 2 * P);
    ctx.fillStyle = color;
    ctx.fillText(total, P, 250);
    m.sub.forEach(([k, v], i) => stat(ctx, c, k, v, P + i * ((w - 2 * P) / m.sub.length), 330, (w - 2 * P) / m.sub.length - 20, c.text, 32));
    grid = { x: P, y: 470, w: w - 2 * P, h: h - 470 - P };
  }
  // the calendar: one block, solid green or red days, parted by clear dark lines as on the page
  const dark = document.documentElement.dataset.theme === "dark";
  const rows = Math.ceil(m.cells.length / 7), gap = 3, headH = 40;
  const cw = (grid.w - gap * 8) / 7, ch = Math.min(140, (grid.h - headH - gap * (rows + 1)) / rows);
  ctx.font = `600 18px ${c.sans}`;
  ctx.fillStyle = c.muted;
  ctx.textAlign = "center";
  m.dayNames.forEach((d, i) => ctx.fillText(d.toUpperCase(), grid.x + gap + i * (cw + gap) + cw / 2, grid.y + 22));
  ctx.textAlign = "left";
  const bx = grid.x, by = grid.y + headH, bw = grid.w, bh = rows * ch + (rows + 1) * gap;
  ctx.save();
  roundRect(ctx, bx, by, bw, bh, 18);
  ctx.clip();
  ctx.fillStyle = dark ? c.bg : c.text;
  ctx.fillRect(bx, by, bw, bh);
  if (!dark) {
    // light themes: the text colour softened a little, as on the page
    ctx.fillStyle = c.panel;
    ctx.globalAlpha = 0.18;
    ctx.fillRect(bx, by, bw, bh);
    ctx.globalAlpha = 1;
  }
  m.cells.forEach((d, i) => {
    const x = bx + gap + (i % 7) * (cw + gap), y = by + gap + Math.floor(i / 7) * (ch + gap);
    const v = opts.money && d.money ? d.money : d.r, sign = d.out ? 0 : opts.money && d.money ? d.mSign : d.rSign;
    ctx.beginPath();
    ctx.rect(x, y, cw, ch);
    if (sign) {
      ctx.fillStyle = tone(c, sign);
      ctx.fill();
    } else {
      ctx.fillStyle = c.panel;
      ctx.fill();
      if (dark) paint(ctx, c.text, 0.07);
    }
    if (d.out) return;
    ctx.textBaseline = "alphabetic";
    ctx.font = `700 20px ${c.sans}`;
    ctx.fillStyle = sign ? "#ffffff" : c.muted;
    ctx.fillText(String(d.day), x + 14, y + 32);
    if (v && sign) {
      fitSize(ctx, v, (s) => `800 ${s}px ${c.mono}`, Math.min(32, ch * 0.3), cw - 24);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(v, x + 12, y + ch - 18);
    }
  });
  ctx.restore();
  return cv;
}

// ---------- the preview dialog ----------
let current = null;
// { title, file (name without .png), draw: (opts) => canvas, toast: (text, kind) }
export async function openJournalCard({ title, file, draw, toast, moneyNote }) {
  current?.close();
  const opts = loadOpts();
  const before = document.activeElement;
  const wrap = document.createElement("div");
  wrap.className = "ow-dlg-wrap";
  wrap.innerHTML = `<div class="sc-dlg" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="sc-head"><span>${esc(title)}</span><button type="button" class="sc-x" data-a="close" aria-label="${esc(loc("Close"))}" title="${esc(loc("Close"))}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="sc-prev"><img alt="" hidden><span class="sc-wait">${esc(loc("Making the card…"))}</span></div>
    <div class="sc-opts">
      <div class="sc-seg" role="group">
        <button type="button" data-size="wide">${esc(loc("Wide"))} <small>1600 × 900</small></button><button type="button" data-size="square">${esc(loc("Square"))} <small>1200 × 1200</small></button>
      </div>
      <label class="sc-check"><input type="checkbox" data-o="money"><span>${esc(moneyNote || loc("Show money amounts"))}</span></label>
      <label class="sc-check"><input type="checkbox" data-o="mark"><span>${esc(loc("OpenWick mark in the corner"))}</span></label>
    </div>
    <div class="sc-btns">${canCopy() ? `<button type="button" class="sc-btn" data-a="copy">${esc(loc("Copy"))}</button>` : ""}<button type="button" class="sc-btn main" data-a="download">${esc(loc("Download"))}</button></div>
  </div>`;
  document.body.appendChild(wrap);
  const $ = (s) => wrap.querySelector(s);
  const img = $(".sc-prev img"), wait = $(".sc-wait");
  const state = { blob: null, url: null, closed: false, token: 0 };
  const sync = () => {
    for (const b of wrap.querySelectorAll("[data-size]")) b.classList.toggle("on", b.dataset.size === opts.size);
    $('[data-o="money"]').checked = !!opts.money;
    $('[data-o="mark"]').checked = !!opts.mark;
    $(".sc-prev").classList.toggle("square", opts.size === "square");
  };
  const render = async () => {
    const token = ++state.token;
    try {
      const blob = await toBlob(await draw(opts));
      if (state.closed || token !== state.token || !blob) return;
      if (state.url) URL.revokeObjectURL(state.url);
      state.url = URL.createObjectURL(blob);
      state.blob = blob;
      img.src = state.url;
      img.hidden = false;
      wait.hidden = true;
    } catch (e) {
      if (state.closed) return;
      wait.hidden = false;
      wait.textContent = loc("Couldn't make the card: {error}", { error: e.message });
    }
  };
  const act = async (a) => {
    if (a === "close") return close();
    if (!state.blob) return;
    if (a === "download") {
      download(`${file}-${opts.size}.png`, state.blob);
      return close();
    }
    if (a === "copy") {
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": state.blob })]);
        toast?.(esc(loc("Card copied. Paste it into a post or a message.")), "ok");
        close();
      } catch {
        toast?.(esc(loc("The clipboard isn't available here.")), "bad");
      }
    }
  };
  wrap.addEventListener("click", (e) => {
    const s = e.target.closest("[data-size]");
    if (s && s.dataset.size !== opts.size) {
      opts.size = s.dataset.size;
      saveOpts(opts);
      sync();
      return render();
    }
    const a = e.target.closest("[data-a]")?.dataset.a;
    if (a) act(a);
  });
  wrap.addEventListener("change", (e) => {
    const o = e.target.dataset?.o;
    if (!o) return;
    opts[o] = e.target.checked;
    saveOpts(opts);
    render();
  });
  wrap.addEventListener("mousedown", (e) => e.target === wrap && close());
  const onKey = (e) => {
    e.stopPropagation();
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") {
      const els = [...wrap.querySelectorAll("button, input")];
      const k = els.indexOf(document.activeElement);
      e.preventDefault();
      els[(k + (e.shiftKey ? -1 : 1) + els.length) % els.length]?.focus();
    }
  };
  document.addEventListener("keydown", onKey, true);
  function close() {
    if (state.closed) return;
    state.closed = true;
    current = null;
    document.removeEventListener("keydown", onKey, true);
    if (state.url) setTimeout(() => URL.revokeObjectURL(state.url), 1000);
    wrap.remove();
    if (before?.focus && document.contains(before)) before.focus({ preventScroll: true });
  }
  current = { close };
  sync();
  requestAnimationFrame(() => $('[data-a="download"]')?.focus());
  await render();
}
