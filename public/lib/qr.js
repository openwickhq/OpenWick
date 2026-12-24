// A small QR code encoder with no dependencies, for the phone address in Settings → Phone on Wi-Fi.
// It makes byte-mode codes at error correction level M, versions 1 to 10 (up to 213 bytes, far more
// than an address needs), and picks the mask with the lowest penalty, as the QR standard (ISO/IEC
// 18004) describes. Pure: the same text always gives the same code. test/qr.test.js reads codes back.
//
//   qrMatrix("http://192.168.1.5:3778/#12345678")  -> { version, size, mask, modules: [[true, ...], ...] }
//   qrSvg(text)                                    -> an <svg> string, black on white

// Level M, versions 1 to 10: error correction codewords per block, and the number of blocks.
const EC_PER_BLOCK = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
// Where the alignment patterns' centres are, by version.
const ALIGN = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
export const MAX_VERSION = 10;

// ---------- Reed-Solomon over GF(256), polynomial x^8 + x^4 + x^3 + x^2 + 1 ----------
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 0x100) x ^= 0x11d;
}
for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

// The generator polynomial (x - a^0)(x - a^1)...(x - a^(n-1)), highest power first, without its
// leading 1.
function generator(n) {
  let g = [1];
  for (let i = 0; i < n; i++) {
    const next = new Array(g.length + 1).fill(0);
    for (let j = 0; j < g.length; j++) {
      next[j] ^= g[j];
      next[j + 1] ^= mul(g[j], EXP[i]);
    }
    g = next;
  }
  return g.slice(1);
}

// The n error correction codewords for a block of data codewords.
export function reedSolomon(data, n) {
  const g = generator(n);
  const rem = new Array(n).fill(0);
  for (const b of data) {
    const f = b ^ rem.shift();
    rem.push(0);
    for (let i = 0; i < n; i++) rem[i] ^= mul(g[i], f);
  }
  return rem;
}

// ---------- sizes ----------
// Modules left for data and error correction once the fixed patterns are drawn.
function rawModules(v) {
  let n = (16 * v + 128) * v + 64;
  if (v >= 2) {
    const a = Math.floor(v / 7) + 2;
    n -= (25 * a - 10) * a - 55;
    if (v >= 7) n -= 36;
  }
  return n;
}
export const totalCodewords = (v) => Math.floor(rawModules(v) / 8);
export const dataCodewords = (v) => totalCodewords(v) - EC_PER_BLOCK[v] * BLOCKS[v];
// Bytes a version holds in byte mode: 4 bits of mode, the length (8 bits up to version 9, 16 from 10).
export const capacity = (v) => Math.floor((dataCodewords(v) * 8 - 4 - (v < 10 ? 8 : 16)) / 8);
export const blocksOf = (v) => ({ count: BLOCKS[v], ec: EC_PER_BLOCK[v] });

// ---------- format and version bits (BCH codes) ----------
// 15 bits: level M (00) and the mask, with 10 check bits, XORed with 101010000010010.
export function formatBits(mask, level = 0) {
  const d = (level << 3) | mask;
  let r = d;
  for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >> 9) * 0x537);
  return ((d << 10) | r) ^ 0x5412;
}
// 18 bits for versions 7 and up: the version and 12 check bits.
export function versionBits(v) {
  let r = v;
  for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >> 11) * 0x1f25);
  return (v << 12) | r;
}

// ---------- the codewords ----------
function codewords(bytes, v) {
  const bits = [];
  const put = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  put(0b0100, 4); // byte mode
  put(bytes.length, v < 10 ? 8 : 16);
  for (const b of bytes) put(b, 8);
  const cap = dataCodewords(v) * 8;
  put(0, Math.min(4, cap - bits.length)); // terminator
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
  for (let pad = 0xec; data.length < dataCodewords(v); pad ^= 0xec ^ 0x11) data.push(pad);
  // Split into blocks (the last ones one codeword longer), add each block's error correction, interleave.
  const nb = BLOCKS[v], ec = EC_PER_BLOCK[v], total = totalCodewords(v);
  const short = nb - (total % nb), shortLen = Math.floor(total / nb) - ec;
  const blocks = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const len = shortLen + (i < short ? 0 : 1);
    const d = data.slice(k, k + len);
    k += len;
    blocks.push({ d, e: reedSolomon(d, ec) });
  }
  const out = [];
  for (let i = 0; i <= shortLen; i++) for (const b of blocks) if (i < b.d.length) out.push(b.d[i]);
  for (let i = 0; i < ec; i++) for (const b of blocks) out.push(b.e[i]);
  return out;
}

// ---------- the matrix ----------
const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];
export const maskAt = (mask, x, y) => MASKS[mask](x, y);

// The fixed patterns: finders, separators, timing, alignment, the dark module, and the places kept
// for format and version bits. Returns { size, m: modules, f: which modules are fixed }.
export function base(v) {
  const size = v * 4 + 17;
  const m = Array.from({ length: size }, () => new Array(size).fill(false));
  const f = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, dark) => {
    m[y][x] = dark;
    f[y][x] = true;
  };
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]])
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
      }
  const a = ALIGN[v];
  for (const ay of a)
    for (const ax of a) {
      if ((ax === 6 && ay === 6) || (ax === 6 && ay === a.at(-1)) || (ax === a.at(-1) && ay === 6)) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  drawFormat(m, 0, set);
  if (v >= 7) {
    const bits = versionBits(v);
    for (let i = 0; i < 18; i++) {
      const dark = ((bits >> i) & 1) === 1, p = size - 11 + (i % 3), q = Math.floor(i / 3);
      set(p, q, dark);
      set(q, p, dark);
    }
  }
  return { size, m, f };
}

function drawFormat(m, mask, set = (x, y, dark) => (m[y][x] = dark)) {
  const size = m.length, bits = formatBits(mask);
  const bit = (i) => ((bits >> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) set(8, i, bit(i));
  set(8, 7, bit(6));
  set(8, 8, bit(7));
  set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
  for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
  for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
  set(8, size - 8, true); // the dark module
}

// The order data modules are filled in: two columns at a time from the right, up then down,
// skipping the vertical timing column. Shared with the test, which reads codes back the same way.
export function dataOrder(size, fixed) {
  const out = [];
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const up = ((right + 1) & 2) === 0;
    for (let k = 0; k < size; k++)
      for (let j = 0; j < 2; j++) {
        const x = right - j, y = up ? size - 1 - k : k;
        if (!fixed[y][x]) out.push([x, y]);
      }
  }
  return out;
}

// The standard's penalty for a finished matrix: long runs, 2×2 blocks, finder-like patterns, and
// how far the dark share is from half.
function penalty(m) {
  const n = m.length;
  let score = 0;
  const line = (get) => {
    for (let i = 0; i < n; i++) {
      let run = 1;
      for (let j = 1; j <= n; j++) {
        if (j < n && get(i, j) === get(i, j - 1)) run++;
        else {
          if (run >= 5) score += 3 + run - 5;
          run = 1;
        }
      }
      const at = (k) => (k < 0 || k >= n ? false : get(i, k));
      for (let j = 0; j + 7 <= n; j++) {
        const core = at(j) && !at(j + 1) && at(j + 2) && at(j + 3) && at(j + 4) && !at(j + 5) && at(j + 6);
        if (!core) continue;
        const light = (from) => [0, 1, 2, 3].every((k) => !at(from + k));
        if (light(j - 4) || light(j + 7)) score += 40;
      }
    }
  };
  line((r, c) => m[r][c]);
  line((c, r) => m[r][c]);
  for (let y = 0; y + 1 < n; y++)
    for (let x = 0; x + 1 < n; x++) {
      const c = m[y][x];
      if (c === m[y][x + 1] && c === m[y + 1][x] && c === m[y + 1][x + 1]) score += 3;
    }
  const dark = m.reduce((a, row) => a + row.filter(Boolean).length, 0);
  score += Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
  return score;
}

// opts.mask: use this mask (0 to 7) instead of the one with the lowest penalty (for tests).
export function qrMatrix(text, opts = {}) {
  const bytes = [...new TextEncoder().encode(String(text))];
  let v = 1;
  while (v <= MAX_VERSION && capacity(v) < bytes.length) v++;
  if (v > MAX_VERSION) throw new Error(`Too long for a QR code here (${bytes.length} bytes, at most ${capacity(MAX_VERSION)})`);
  const cw = codewords(bytes, v);
  const { size, m, f } = base(v);
  const order = dataOrder(size, f);
  order.forEach(([x, y], i) => {
    m[y][x] = i < cw.length * 8 && ((cw[i >> 3] >> (7 - (i & 7))) & 1) === 1;
  });
  let best = null;
  for (let mask = 0; mask < 8; mask++) {
    if (opts.mask != null && mask !== opts.mask) continue;
    const t = m.map((row) => row.slice());
    for (const [x, y] of order) if (maskAt(mask, x, y)) t[y][x] = !t[y][x];
    drawFormat(t, mask);
    const p = penalty(t);
    if (!best || p < best.p) best = { p, mask, t };
  }
  return { version: v, size, mask: best.mask, modules: best.t };
}

// The code as an SVG: black squares on white with a quiet zone of `quiet` modules around it, in
// every theme (phone cameras read dark-on-light codes most reliably).
export function qrSvg(text, { quiet = 4, label = "QR code" } = {}) {
  const { size, modules } = qrMatrix(text);
  const n = size + quiet * 2;
  let d = "";
  modules.forEach((row, y) => row.forEach((dark, x) => { if (dark) d += `M${x + quiet} ${y + quiet}h1v1h-1z`; }));
  const safe = String(label).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="${safe}"><rect width="${n}" height="${n}" fill="#fff"/><path fill="#000" d="${d}"/></svg>`;
}
