// Headlines kept on this computer, so the "Why did it move?" card can show what was in the news
// around a bar after the live feeds have moved on (they reach back days or weeks). Every headline
// list OpenWick fetches about one symbol, or about one market, is added to headlines.json in the
// data folder: up to PER_KEY headlines per symbol or market, for up to KEEP_DAYS days.
import * as store from "./store.js";

export const PER_KEY = 300;
export const KEEP_DAYS = 3 * 365;
const MAX_KEYS = 3000;
const FILE = "headlines";
const DAY = 86400e3;

// The news notes (lib/market-info.js) of a list about the symbol itself, and of a market's list.
const ABOUT = new Set(["Headlines about {name}", "Headlines mentioning {name}", "Headlines for {name} from Nasdaq"]);
const MARKET = new Set(["Latest Indian market headlines", "Latest crypto headlines", "Latest {place} market headlines"]);

// The key a news request's headlines are kept under, or null when the list was a fallback (a
// market's headlines shown for a symbol with none of its own) and says nothing about the symbol.
export function keyOf(symbol, result) {
  const s = String(symbol || "").trim();
  if (!s || !result?.items?.length) return null;
  const market = /^(?:market:)?(india|crypto)$/i.exec(s)?.[1] || /^market:([a-z]{2})$/i.exec(s)?.[1];
  if (market && MARKET.has(result.noteKey)) return `market:${market.toLowerCase()}`;
  if (!market && ABOUT.has(result.noteKey)) return s.toUpperCase();
  return null;
}

// The market key a symbol's market headlines are kept under (see keyOf).
export const marketKey = (code) => (code ? `market:${code === "IN" ? "india" : code.toLowerCase()}` : null);

let all = null;
let timer = null;
let memoryOnly = false;
const load = () => (all ??= store.read(FILE, {}) || {});
const save = () => {
  clearTimeout(timer);
  if (memoryOnly) return;
  timer = setTimeout(() => store.write(FILE, all), 2000);
  timer.unref?.();
};

const clean = (n) => ({
  title: String(n.title || "").slice(0, 300),
  url: /^https?:\/\//.test(n.url || "") ? String(n.url).slice(0, 1000) : "",
  source: String(n.source || "").slice(0, 80),
  time: Number(n.time),
});

// Quote and price-history pages that news searches return among the stories.
const NOT_NEWS = /\b(historical (prices|data)|stock price(s)?,? (quote|news|history|&|and)|price & news|guru trades|share price (today|live))\b/i;

// Adds a fetched list to what's kept, without repeats (same link or same opening words).
export function remember(key, items, now = Date.now()) {
  if (!key) return;
  const db = load();
  const old = db[key] || [];
  const seen = new Set(old.flatMap((n) => [n.url, n.title.toLowerCase().slice(0, 60)].filter(Boolean)));
  const add = items.map(clean).filter((n) => n.title && !NOT_NEWS.test(n.title) && Number.isFinite(n.time) && n.time <= now + DAY &&
    !seen.has(n.url) && !seen.has(n.title.toLowerCase().slice(0, 60)));
  if (!add.length) return;
  db[key] = [...old, ...add].filter((n) => n.time >= now - KEEP_DAYS * DAY).sort((a, b) => b.time - a.time).slice(0, PER_KEY);
  // Past MAX_KEYS symbols, drop the ones with the oldest news.
  const keys = Object.keys(db);
  if (keys.length > MAX_KEYS)
    for (const k of keys.sort((a, b) => (db[a][0]?.time || 0) - (db[b][0]?.time || 0)).slice(0, keys.length - MAX_KEYS)) delete db[k];
  save();
}

// The kept headlines of a key between two times (ms), newest first.
export const between = (key, from, to) => (load()[key] || []).filter((n) => n.time >= from && n.time <= to);

// For tests: start from an empty store that isn't written to disk.
export function reset() {
  all = {};
  memoryOnly = true;
  clearTimeout(timer);
}
