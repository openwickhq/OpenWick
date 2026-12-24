// The command palette's matching (public/js/palette.js): how well a typed text fits a command, the
// order of the results, their groups, and the list of recent commands. No page or language code
// here, so the tests run it in Node.

// Lower case, without accents (é → e; Chinese, Japanese and Korean text is left as it is), one space
// between words.
export const norm = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();

const isWordChar = (c) => /[\p{L}\p{N}]/u.test(c);
const wordStarts = (t) => {
  const at = [];
  for (let i = 0; i < t.length; i++) if (isWordChar(t[i]) && (i === 0 || !isWordChar(t[i - 1]))) at.push(i);
  return at;
};

// How well the typed text `q` fits `text`, from 100 (the same) down to just above 0, or -1 for no
// match. In order: the same text, the start of it, the start of a word in it, every typed word found
// in it, anywhere in it, the first letters of its words ("rcv" for Reset chart view), and the letters
// in order close together ("calcs" for Calculators).
export function matchText(q, text) {
  q = norm(q);
  const t = norm(text);
  if (!q) return 0;
  if (!t) return -1;
  if (t === q) return 100;
  if (t.startsWith(q)) return 90 - Math.min(8, (t.length - q.length) / 4);
  const starts = wordStarts(t);
  const at = starts.find((i) => t.startsWith(q, i));
  if (at !== undefined) return 80 - Math.min(8, at / 4);
  const words = q.split(" ").filter(Boolean);
  if (words.length > 1 && words.every((w) => t.includes(w))) return 70 - (words.every((w) => starts.some((i) => t.startsWith(w, i))) ? 0 : 5);
  const sub = t.indexOf(q);
  if (sub >= 0) return 60 - Math.min(8, sub / 4);
  const squashed = q.replace(/ /g, "");
  if (squashed.length >= 2) {
    const initials = starts.map((i) => t[i]).join("");
    if (initials.startsWith(squashed)) return 55;
    // Letters in order, not spread too far: a gap of a few letters between each at most.
    let pos = -1, run = 0, best = 0, first = -1;
    for (const c of squashed) {
      const j = t.indexOf(c, pos + 1);
      if (j < 0) return -1;
      if (first < 0) first = j;
      run = j === pos + 1 ? run + 1 : 1;
      best = Math.max(best, run);
      pos = j;
    }
    const span = pos - first + 1;
    if (span > Math.max(squashed.length * 3, squashed.length + 6)) return -1;
    return 20 + Math.round((25 * best) / squashed.length) - Math.min(10, span - squashed.length);
  }
  return -1;
}

// A command's score: its label counts in full, the English label (so English words work in every
// language) and the extra search words a little less.
export function scoreCommand(q, cmd) {
  const part = (text, weight) => { const s = matchText(q, text); return s > 0 ? s * weight : s; };
  let best = part(cmd.label, 1);
  if (cmd.en && cmd.en !== cmd.label) best = Math.max(best, part(cmd.en, 0.95));
  for (const k of cmd.keys || []) best = Math.max(best, part(k, 0.85));
  return best;
}

// The commands that fit `q`, best first ({ cmd, score }). A tie goes to the more recent command, then
// to the list's own order. With nothing typed: the recent commands, then the ones marked `home`.
export function rankCommands(q, commands, recent = []) {
  const recentAt = new Map(recent.map((id, i) => [id, i]));
  if (!norm(q)) {
    const byId = new Map(commands.map((c) => [c.id, c]));
    const first = recent.map((id) => byId.get(id)).filter(Boolean).map((cmd) => ({ cmd, score: 0, recent: true }));
    const seen = new Set(first.map((r) => r.cmd.id));
    return [...first, ...commands.filter((c) => c.home && !seen.has(c.id)).map((cmd) => ({ cmd, score: 0 }))];
  }
  return commands
    .map((cmd, i) => ({ cmd, score: scoreCommand(q, cmd), i }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || (recentAt.get(a.cmd.id) ?? 1e9) - (recentAt.get(b.cmd.id) ?? 1e9) || a.i - b.i)
    .map(({ cmd, score }) => ({ cmd, score }));
}

// Ranked results in groups ({ group, items }), each group placed by its best result. Recent commands
// (nothing typed) form their own group, first. At most `per` results in a group (`max` for any
// group named there).
export function groupResults(ranked, { recentGroup = "Recent", per = 6, max = {} } = {}) {
  const groups = new Map();
  for (const r of ranked) {
    const g = r.recent ? recentGroup : r.cmd.group;
    if (!groups.has(g)) groups.set(g, { group: g, items: [] });
    const box = groups.get(g);
    if (box.items.length < (max[g] ?? per)) box.items.push(r);
  }
  return [...groups.values()];
}

// The recent commands with `id` added first, without repeats, at most `max`.
export const pushRecent = (list, id, max = 8) => [id, ...(Array.isArray(list) ? list : []).filter((x) => x !== id)].slice(0, max);
