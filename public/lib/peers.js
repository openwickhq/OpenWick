// A stock's peers, for the "Why did it move?" card (public/js/move-card.js): the largest companies
// in the same industry or sector on its market's main list (NIFTY 500, S&P 500 + Nasdaq-100,
// FTSE 350, Nikkei 225, DAX and MDAX, Hang Seng), by market value, from that market's screener rows.
import { countryOf } from "./markets.js";

// The screener list a symbol's peers come from: nse, us, gb, jp, de or hk; null for anything else.
export function screenerUniverse(symbol) {
  const s = String(symbol || "");
  if (/^(NSE|BSE):/.test(s)) return "nse";
  const c = countryOf(s);
  if (!c || !c.ex) return null;
  return c.code === "IN" ? "nse" : c.code.toLowerCase();
}

// The id the screener rows use: NSE:RELIANCE, BSE:RELIANCE and YAHOO:RELIANCE.BO are YAHOO:RELIANCE.NS.
export function listId(symbol) {
  const s = String(symbol || "");
  const m = /^(?:NSE|BSE):(.+)$/.exec(s);
  if (m) return `YAHOO:${m[1]}.NS`;
  return s.replace(/\.BO$/, ".NS");
}

// rows: [{ symbol, name, sector, industry?, marketCap }]. The group `symbol` is compared with and up
// to n of its largest other members: its industry when at least MIN_PEERS others share it (Auto
// Manufacturers for Toyota rather than all of Consumer Cyclical), else its sector. { sector: "",
// peers: [] } when the symbol isn't on the list or has no sector.
export const MIN_PEERS = 3;
export function pickPeers(rows, symbol, n = 8) {
  const id = listId(symbol);
  const me = rows.find((r) => r.symbol === id);
  if (!me?.sector) return { sector: "", peers: [] };
  const others = (key) => rows.filter((r) => r[key] && r[key] === me[key] && r.symbol !== id && r.marketCap > 0);
  const byIndustry = me.industry ? others("industry") : [];
  const [group, list] = byIndustry.length >= MIN_PEERS ? [me.industry, byIndustry] : [me.sector, others("sector")];
  const peers = list.sort((a, b) => b.marketCap - a.marketCap).slice(0, n).map((r) => ({ symbol: r.symbol, name: r.name }));
  return { sector: group, peers };
}

// The middle value of a list of numbers (the mean of the two middle ones for an even count), or null.
export function median(xs) {
  const v = xs.filter(Number.isFinite).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}
