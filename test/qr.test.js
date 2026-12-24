// The QR encoder (public/lib/qr.js): known Reed-Solomon and BCH values from the standard's worked
// examples, the fixed patterns, and a reader that takes each code apart again (format bits, mask,
// codewords, blocks) and gets the text back, for every version and every mask.
import { test } from "node:test";
import assert from "node:assert/strict";
import { qrMatrix, qrSvg, reedSolomon, formatBits, versionBits, capacity, dataOrder, base, maskAt, totalCodewords, dataCodewords, blocksOf, MAX_VERSION } from "../public/lib/qr.js";

test("error correction and format bits match the standard's examples", () => {
  // "HELLO WORLD" at 1-M: its 16 data codewords and their 10 error correction codewords.
  const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  assert.deepEqual(reedSolomon(data, 10), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  assert.equal(formatBits(0).toString(2).padStart(15, "0"), "101010000010010"); // M, mask 0
  assert.equal(formatBits(0, 1).toString(2).padStart(15, "0"), "111011111000100"); // L, mask 0
  assert.equal(versionBits(7).toString(2).padStart(18, "0"), "000111110010010100");
});

// Reads a matrix back into text, the way a scanner would once it has the modules.
function read(modules) {
  const size = modules.length, v = (size - 17) / 4;
  let fmt = 0;
  const pos = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  pos.forEach(([x, y], i) => { if (modules[y][x]) fmt |= 1 << i; });
  const mask = [...Array(8).keys()].find((k) => formatBits(k) === fmt);
  assert.notEqual(mask, undefined, "the format bits name a level M mask");
  const { f } = base(v);
  const bits = dataOrder(size, f).map(([x, y]) => modules[y][x] !== maskAt(mask, x, y));
  const total = totalCodewords(v), cw = [];
  for (let i = 0; i < total; i++) cw.push(bits.slice(i * 8, i * 8 + 8).reduce((a, b) => (a << 1) | (b ? 1 : 0), 0));
  const { count, ec } = blocksOf(v), short = count - (total % count), shortLen = Math.floor(total / count) - ec;
  const blocks = Array.from({ length: count }, (_, i) => ({ d: [], e: [], len: shortLen + (i < short ? 0 : 1) }));
  let k = 0;
  for (let i = 0; i <= shortLen; i++) for (const b of blocks) if (i < b.len) b.d.push(cw[k++]);
  for (let i = 0; i < ec; i++) for (const b of blocks) b.e.push(cw[k++]);
  for (const b of blocks) assert.deepEqual(reedSolomon(b.d, ec), b.e, "each block's error correction checks out");
  const data = blocks.flatMap((b) => b.d);
  assert.equal(data.length, dataCodewords(v));
  const stream = data.flatMap((byte) => [...Array(8)].map((_, i) => (byte >> (7 - i)) & 1));
  const take = (n) => stream.splice(0, n).reduce((a, b) => (a << 1) | b, 0);
  assert.equal(take(4), 0b0100, "byte mode");
  const len = take(v < 10 ? 8 : 16);
  return new TextDecoder().decode(new Uint8Array([...Array(len)].map(() => take(8))));
}

test("every version and every mask reads back as the text it was made from", () => {
  for (let v = 1; v <= MAX_VERSION; v++) {
    const text = `v${v}:`.padEnd(capacity(v), "7"); // as long as the version holds
    for (let mask = 0; mask < 8; mask++) {
      const q = qrMatrix(text, { mask });
      assert.equal(q.version, v);
      assert.equal(read(q.modules), text, `version ${v}, mask ${mask}`);
    }
  }
  assert.equal(read(qrMatrix("é漢字 and text").modules), "é漢字 and text");
});

test("finder and timing patterns sit where scanners look, and long text is refused", () => {
  const { modules: m, size } = qrMatrix("http://192.168.29.103:3778/#12345678");
  for (const [x0, y0] of [[0, 0], [size - 7, 0], [0, size - 7]]) {
    assert.equal(m[y0][x0], true);
    assert.equal(m[y0 + 1][x0 + 1], false);
    assert.equal(m[y0 + 3][x0 + 3], true);
  }
  for (let i = 8; i < size - 8; i++) assert.equal(m[6][i], i % 2 === 0);
  assert.equal(m[size - 8][8], true, "the dark module");
  assert.throws(() => qrMatrix("x".repeat(capacity(MAX_VERSION) + 1)), /Too long/);
  const svg = qrSvg("abc", { label: 'a "b" <c>' });
  assert.match(svg, /^<svg [^>]*aria-label="a &quot;b&quot; &lt;c&gt;"/);
  assert.match(svg, /fill="#fff".*fill="#000"/);
});
