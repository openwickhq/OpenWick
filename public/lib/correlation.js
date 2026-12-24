// How a set of symbols move together (the portfolio page's diversification check): daily closes
// lined up across markets, returns over the dates every symbol traded, a correlation matrix,
// simple groups from average-linkage clustering, and the numbers the page shows. Pure: no DOM,
// no fetching; tested in test/correlation.test.js.
//
// Dates: the server gives each daily bar its trading date at 00:00 UTC, for every market and for
// crypto, so a bar's date is its UTC date. Markets keep different holidays, and crypto trades every
// day, so returns are taken only between dates on which every symbol has a close: a return can
// then span a holiday or a weekend, the same span for every symbol.

export const DAY = 86400;
export const dateOf = (t) => new Date(t * 1000).toISOString().slice(0, 10);

// Daily bars -> Map(date -> close), oldest first. Bars without a usable close are skipped; when two
// bars share a date (a live bar beside the day's), the later one wins.
export function closesByDate(bars) {
  const m = new Map();
  for (const b of bars || []) if (b && Number.isFinite(b.close) && b.close > 0) m.set(dateOf(b.time), b.close);
  return new Map([...m].sort((a, b) => (a[0] < b[0] ? -1 : 1)));
}

// Closes in another currency: rates is a Map(date -> units of the target currency per unit of the
// symbol's own), from the exchange-rate series. Each date uses the last rate on or before it (the
// first rate before the series starts); with no rates at all the closes stay as they were.
export function convertCloses(closes, rates) {
  if (!rates || !rates.size) return closes;
  const R = [...rates].filter(([, v]) => Number.isFinite(v) && v > 0).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (!R.length) return closes;
  const out = new Map();
  let i = 0;
  for (const [d, c] of closes) {
    while (i + 1 < R.length && R[i + 1][0] <= d) i++;
    out.set(d, c * R[i][1]);
  }
  return out;
}

// Units of `to` per unit of `from` on each date, from two Map(date -> units per US dollar) series
// (null for the dollar itself). Dates are those of either series; each side carries its last value.
export function crossRates(fromUsd, toUsd) {
  if (!fromUsd && !toUsd) return null;
  const dates = [...new Set([...(fromUsd?.keys() || []), ...(toUsd?.keys() || [])])].sort();
  const out = new Map();
  let f = fromUsd ? NaN : 1, t = toUsd ? NaN : 1;
  for (const d of dates) {
    if (fromUsd?.has(d)) f = fromUsd.get(d);
    if (toUsd?.has(d)) t = toUsd.get(d);
    if (Number.isFinite(f) && Number.isFinite(t) && f > 0) out.set(d, t / f);
  }
  return out;
}

// Lines up the symbols and takes log returns between the dates they all have a close for.
// series: [{ id, closes: Map(date -> close) }]; from: the first date to use (YYYY-MM-DD), or null.
// A symbol with under `minShare` of the median symbol's closes in the window is left out (too
// little history), so one new listing doesn't shorten everyone's window; so is one with no closes.
// Returns { ids, dates (the common dates), returns: one array per id, left: [{ id, why }] }.
export function alignReturns(series, { from = null, minShare = 0.8 } = {}) {
  const left = [];
  const inWin = series.map((s) => ({ id: s.id, closes: new Map([...(s.closes || [])].filter(([d]) => !from || d >= from)) }));
  const sizes = inWin.map((s) => s.closes.size).filter((n) => n > 0).sort((a, b) => a - b);
  const median = sizes.length ? sizes[Math.floor((sizes.length - 1) / 2)] : 0;
  const kept = [];
  for (const s of inWin) {
    if (!s.closes.size) left.push({ id: s.id, why: "none" });
    else if (s.closes.size < Math.max(3, minShare * median)) left.push({ id: s.id, why: "short" });
    else kept.push(s);
  }
  let dates = kept.length ? [...kept[0].closes.keys()] : [];
  for (const s of kept.slice(1)) dates = dates.filter((d) => s.closes.has(d));
  dates.sort();
  const returns = kept.map((s) => {
    const r = [];
    for (let i = 1; i < dates.length; i++) r.push(Math.log(s.closes.get(dates[i]) / s.closes.get(dates[i - 1])));
    return r;
  });
  return { ids: kept.map((s) => s.id), dates, returns, left };
}

// Pearson correlation of two equal-length arrays, or null when either doesn't vary or there are
// fewer than 3 values.
export function pearson(a, b) {
  const n = Math.min(a.length, b.length);
  if (n < 3) return null;
  let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i] - ma, y = b[i] - mb;
    sab += x * y; saa += x * x; sbb += y * y;
  }
  if (saa <= 1e-18 || sbb <= 1e-18) return null;
  return Math.max(-1, Math.min(1, sab / Math.sqrt(saa * sbb)));
}

export function correlationMatrix(returns) {
  const n = returns.length;
  const m = Array.from({ length: n }, () => new Array(n).fill(null));
  for (let i = 0; i < n; i++) {
    m[i][i] = 1;
    for (let j = i + 1; j < n; j++) m[i][j] = m[j][i] = pearson(returns[i], returns[j]);
  }
  return m;
}

// Average-linkage clustering on correlation: the two groups whose members' average correlation with
// each other is highest are joined, again and again, while that average is at least `threshold`.
// Returns the groups (arrays of indices, each in the order the joins built it, biggest weight
// first) and `order`, every index group by group, for laying out the matrix.
export function clusters(m, threshold = 0.4, weights = null) {
  const n = m.length;
  const w = weights || new Array(n).fill(1);
  let groups = Array.from({ length: n }, (_, i) => [i]);
  const sim = (A, B) => {
    let s = 0, k = 0;
    for (const i of A) for (const j of B) if (m[i][j] != null) { s += m[i][j]; k++; }
    return k ? s / k : -Infinity;
  };
  for (;;) {
    let best = -Infinity, bi = -1, bj = -1;
    for (let i = 0; i < groups.length; i++)
      for (let j = i + 1; j < groups.length; j++) {
        const s = sim(groups[i], groups[j]);
        if (s > best + 1e-12) { best = s; bi = i; bj = j; }
      }
    if (bi < 0 || best < threshold) break;
    // The heavier side first, so each group reads from its biggest member.
    const [a, b] = groups[bi].reduce((t, i) => t + w[i], 0) >= groups[bj].reduce((t, i) => t + w[i], 0) ? [groups[bi], groups[bj]] : [groups[bj], groups[bi]];
    groups = groups.filter((_, k) => k !== bi && k !== bj).concat([[...a, ...b]]);
  }
  const wt = (g) => g.reduce((t, i) => t + w[i], 0);
  groups.sort((a, b) => wt(b) - wt(a) || b.length - a.length || a[0] - b[0]);
  return { groups, order: groups.flat() };
}

// Average of the correlations between different symbols, each pair weighted by the product of
// the two weights (equal weights give the plain average). null with fewer than two symbols.
export function averageCorrelation(m, weights = null) {
  const n = m.length;
  const w = weights || new Array(n).fill(1);
  let s = 0, k = 0;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      if (m[i][j] == null) continue;
      const p = w[i] * w[j];
      s += p * m[i][j]; k += p;
    }
  return k > 0 ? s / k : null;
}

// The most and least alike pairs: { i, j, r } each, or null.
export function extremes(m) {
  let most = null, least = null;
  for (let i = 0; i < m.length; i++)
    for (let j = i + 1; j < m.length; j++) {
      const r = m[i][j];
      if (r == null) continue;
      if (!most || r > most.r) most = { i, j, r };
      if (!least || r < least.r) least = { i, j, r };
    }
  return { most, least };
}

// Everything the page shows, from each symbol's closes. series: [{ id, closes, weight? }] (weight:
// the holding's value; missing or zero weights count as equal when no symbol has one).
// Symbols whose price didn't change over the common dates are left out (why "flat"). Returns
// { ok, why?, ids, weights, dates, matrix, groups, order, average, most, least, left }; ok is false
// with why "few" (fewer than two symbols left) or "days" (under `minDays` common returns).
export function analyse(series, { from = null, threshold = 0.4, minDays = 20, minShare = 0.8 } = {}) {
  const a = alignReturns(series, { from, minShare });
  const left = [...a.left];
  const keep = [];
  a.returns.forEach((r, k) => {
    const v = r.length > 1 && r.some((x) => Math.abs(x - r[0]) > 1e-12);
    if (v) keep.push(k);
    else left.push({ id: a.ids[k], why: "flat" });
  });
  const ids = keep.map((k) => a.ids[k]);
  const returns = keep.map((k) => a.returns[k]);
  const byId = new Map(series.map((s) => [s.id, s]));
  const raw = ids.map((id) => Number(byId.get(id)?.weight) || 0);
  const weighted = raw.some((x) => x > 0);
  const weights = weighted ? raw.map((x) => Math.max(0, x)) : ids.map(() => 1);
  const base = { ids, weights, weighted, dates: a.dates, left, days: Math.max(0, a.dates.length - 1) };
  if (ids.length < 2) return { ...base, ok: false, why: "few" };
  if (base.days < minDays) return { ...base, ok: false, why: "days" };
  const matrix = correlationMatrix(returns);
  const { groups, order } = clusters(matrix, threshold, weights);
  const { most, least } = extremes(matrix);
  return { ...base, ok: true, threshold, matrix, groups, order, average: averageCorrelation(matrix, weights), most, least };
}

// Runs fn over items with at most `limit` running at once; onEach(done, total) after each one.
// Results keep the items' order; a failure gives { error } in its place.
export async function mapLimit(items, limit, fn, onEach = () => {}) {
  const out = new Array(items.length);
  let next = 0, done = 0;
  const worker = async () => {
    while (next < items.length) {
      const k = next++;
      try { out[k] = await fn(items[k], k); } catch (e) { out[k] = { error: e?.message || String(e) }; }
      onEach(++done, items.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
