// The Practice page's skill rating, one per game (Guess, which the daily challenges also feed, and
// Trading). Each counted chart is a game against a fixed benchmark rated START: a success (a right
// answer, or a traded chart that beat holding) scores 1, anything else 0, and the rating moves by
// K times the gap between that and the expected score. The scale is wide, so a steady 60% lands
// near 1176 and 70% near 1368. The first PLACEMENT charts move it twice as fast and show no rank.
export const START = 1000;
export const PLACEMENT = 10;
const SCALE = 1000, K = 24;
// Rank titles from the lowest; each starts at its floor.
export const RANKS = [
  [-Infinity, "Novice"],
  [950, "Apprentice"],
  [1050, "Analyst"],
  [1150, "Strategist"],
  [1250, "Expert"],
  [1350, "Master"],
];

const fresh = () => ({ r: START, n: 0, peak: START });
export function readRating(raw) {
  const r = Number(raw?.r), n = Number(raw?.n), peak = Number(raw?.peak);
  if (!Number.isFinite(r) || !Number.isInteger(n) || n < 0) return fresh();
  return { r, n, peak: Number.isFinite(peak) ? Math.max(peak, r) : r };
}
export const expected = (r) => 1 / (1 + 10 ** ((START - r) / SCALE));
export const placed = (x) => readRating(x).n >= PLACEMENT;

// One more chart: the new rating and the whole-point change shown to the player.
export function rate(raw, win) {
  const x = readRating(raw);
  const k = x.n < PLACEMENT ? K * 2 : K;
  const r = x.r + k * ((win ? 1 : 0) - expected(x.r));
  const n = x.n + 1;
  return { r, n, peak: n >= PLACEMENT ? Math.max(x.n >= PLACEMENT ? x.peak : r, r) : r, change: Math.round(r) - Math.round(x.r) };
}

// The rank for a rating: its title and place in the list, and the next rank with the points to it.
export function rankOf(r) {
  let i = 0;
  while (i + 1 < RANKS.length && r >= RANKS[i + 1][0]) i++;
  const next = RANKS[i + 1];
  const floor = Number.isFinite(RANKS[i][0]) ? RANKS[i][0] : RANKS[1][0] - 100;
  return {
    index: i,
    name: RANKS[i][1],
    next: next ? next[1] : null,
    toNext: next ? Math.max(1, Math.ceil(next[0] - r)) : 0,
    progress: next ? Math.min(1, Math.max(0, (r - floor) / (next[0] - floor))) : 1,
  };
}
