// Drawings in the chart's currency. A chart can be shown in another currency (fx.js), with its
// candles converted bar by bar at each day's rate. Drawings are saved in the symbol's own currency
// (state.drawings) and converted only at the edges: to the shown currency when a chart loads them,
// and back when it saves them. Each point converts at the rate of its own time, the rate its candle
// uses, so a point on a candle's high stays on that high whatever the currency. The long and short
// position tools are the exception: all their prices convert at the entry's rate, since the stop
// and target are levels measured from the entry, not points on other candles.
//
// `fx` is a chart's { from, to } (USD rate series of the symbol's own currency and of the shown one),
// or null when the chart shows its own currency; then nothing changes.
//
// A converted point remembers the own-currency price it came from (`_own`), so a point that hasn't
// moved saves back exactly as it was (1246, not 1246.0000000000002). The marker travels with copies
// of the point and is dropped when the drawing is saved.
import { crossRate } from "./fx.js";

const POSITION = new Set(["long", "short"]);

// The time whose rate converts point i of drawing d.
export const rateTime = (d, i) => (POSITION.has(d.type) ? d.points[0]?.time : d.points[i]?.time);

// Shown-currency units per own-currency unit at time t: 1 without conversion, and 1 when the rate
// can't be read (then the price is left as it is both ways, so nothing drifts).
export function factorAt(fx, t) {
  if (!fx) return 1;
  const k = crossRate(fx.from, fx.to, t);
  return Number.isFinite(k) && k > 0 ? k : 1;
}

// Drawings in the symbol's own currency, as shown with `fx`: new objects; the input is untouched.
export function drawingsToShown(items, fx) {
  return (items || []).map((d) => {
    // Drawings on an indicator pane are in its values, not in a currency.
    if (!fx || d.pane || !Array.isArray(d.points)) return { ...d, points: (d.points || []).map(({ _own, ...p }) => p) };
    return {
      ...d,
      points: d.points.map(({ _own, ...p }, i) => {
        if (!Number.isFinite(p.price)) return p;
        const t = rateTime(d, i);
        const price = p.price * factorAt(fx, t);
        return { ...p, price, _own: [t, price, p.price] };
      }),
    };
  });
}

// One shown point back in the symbol's own currency: the remembered price when the point hasn't
// moved, else the shown price at its rate.
export function ownPoint(d, i, fx) {
  const { _own, ...p } = d.points[i];
  if (!fx || d.pane || !Number.isFinite(p.price)) return p;
  const t = rateTime(d, i);
  if (Array.isArray(_own) && _own[0] === t && _own[1] === p.price) return { ...p, price: _own[2] };
  return { ...p, price: p.price / factorAt(fx, t) };
}

// Drawings as shown with `fx`, back in the symbol's own currency: new objects without markers.
export const drawingsToOwn = (items, fx) =>
  (items || []).map((d) => ({ ...d, points: Array.isArray(d.points) ? d.points.map((_, i) => ownPoint(d, i, fx)) : d.points }));

// One shown price at time t, in the symbol's own currency (for alerts made from the chart).
export const ownPrice = (price, t, fx) => (fx && Number.isFinite(price) ? price / factorAt(fx, t) : price);
