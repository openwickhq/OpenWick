// Big moves: bars that moved far more than usual for their symbol on that timeframe. A bar's move is
// its change from the previous close; "usual" is the average size of the moves of the bars before
// it (up to LOOKBACK of them). A big move is one at least PRICE_X times the usual size, or at least
// VOL_PRICE_X times on a volume at least VOL_X times the average of the VOL_BARS bars before.
// The chart marks them (chart.js bigMoveMarkers) and its status line says how big they were.

export const LOOKBACK = 60;
export const MIN_BARS = 20; // fewer bars before it than this, and a bar is never marked
export const PRICE_X = 4;
export const VOL_X = 4;
export const VOL_PRICE_X = 2.5;
export const VOL_BARS = 20;

// bars: { time, close, volume? } in time order. Returns a Map from bar time to
// { pct: the move in percent, x: times the usual move, vol: times the average volume or null }.
export function bigMoves(bars) {
  const out = new Map();
  const n = bars?.length || 0;
  if (n <= MIN_BARS) return out;
  const size = new Array(n).fill(null); // |move| as a fraction of the previous close
  for (let i = 1; i < n; i++) {
    const prev = bars[i - 1].close, c = bars[i].close;
    if (prev > 0 && Number.isFinite(c)) size[i] = Math.abs(c / prev - 1);
  }
  let sum = 0, count = 0, vSum = 0, vCount = 0;
  if (bars[0].volume > 0) { vSum = bars[0].volume; vCount = 1; }
  for (let i = 1; i < n; i++) {
    // the window: the moves of bars i-LOOKBACK .. i-1, and the volumes of bars i-VOL_BARS .. i-1
    if (count >= MIN_BARS && size[i] != null && sum > 0) {
      const x = size[i] / (sum / count);
      const v = bars[i].volume, avgV = vCount ? vSum / vCount : 0;
      const vol = v > 0 && avgV > 0 ? v / avgV : null;
      if (x >= PRICE_X || (vol != null && vol >= VOL_X && x >= VOL_PRICE_X))
        out.set(bars[i].time, { pct: (bars[i].close / bars[i - 1].close - 1) * 100, x, vol });
    }
    if (size[i] != null) { sum += size[i]; count++; }
    const old = i - LOOKBACK;
    if (old >= 1 && size[old] != null) { sum -= size[old]; count--; }
    if (bars[i].volume > 0) { vSum += bars[i].volume; vCount++; }
    const oldV = i - VOL_BARS;
    if (oldV >= 0 && bars[oldV].volume > 0) { vSum -= bars[oldV].volume; vCount--; }
  }
  return out;
}

// Any one bar's move, for the "Why did it move?" card (move-card.js): bars[i]'s change from the
// previous close in percent, how many times the usual move of the bars before it that was (null with
// fewer than MIN_BARS of them), and its volume against the VOL_BARS before (null without volume).
export function moveAt(bars, i) {
  const b = bars?.[i], prev = bars?.[i - 1];
  if (!b || !(prev?.close > 0) || !Number.isFinite(b.close)) return null;
  const pct = (b.close / prev.close - 1) * 100;
  let sum = 0, count = 0;
  for (let k = Math.max(1, i - LOOKBACK); k < i; k++) {
    const p = bars[k - 1].close, c = bars[k].close;
    if (p > 0 && Number.isFinite(c)) { sum += Math.abs(c / p - 1); count++; }
  }
  const x = count >= MIN_BARS && sum > 0 ? Math.abs(pct / 100) / (sum / count) : null;
  let vSum = 0, vCount = 0;
  for (let k = Math.max(0, i - VOL_BARS); k < i; k++) if (bars[k].volume > 0) { vSum += bars[k].volume; vCount++; }
  const vol = b.volume > 0 && vCount ? b.volume / (vSum / vCount) : null;
  return { pct, x, vol };
}

// "Since you were last here" (home.js): each symbol's biggest move of at least NOTABLE_X times its
// usual one among the bars that hadn't ended by `since` (seconds; a bar ends tfSec after it starts),
// biggest first. barsBySymbol: { symbol: bars in time order }.
export const NOTABLE_X = 2.5;
export function movesSince(barsBySymbol, since, tfSec = 86400) {
  const out = [];
  for (const [symbol, bars] of Object.entries(barsBySymbol || {})) {
    let best = null;
    for (let i = (bars?.length || 0) - 1; i >= 1 && bars[i].time + tfSec > since; i--) {
      const m = moveAt(bars, i);
      if (m?.x >= NOTABLE_X && !(best?.x >= m.x)) best = { symbol, time: bars[i].time, ...m };
    }
    if (best) out.push(best);
  }
  return out.sort((a, b) => b.x - a.x);
}
