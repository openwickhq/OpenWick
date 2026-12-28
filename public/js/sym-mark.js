// OpenWick's own marks for symbols that have no logo of their own: indices (three small candles),
// volatility indices (a wave), currency pairs (the two currencies' signs) and gold or silver (a bar).
// They sit in the same white circle as a company's logo, so a list reads as one set.
import INDEX_NAMES from "./index-names.js";

const SIGN = { INR: "₹", USD: "$", GBP: "£", JPY: "¥", EUR: "€", CNY: "¥" };
// Others (HKD, AED, CHF…) by their first letter, so a mark never holds more than two signs.
const sign = (c) => SIGN[c] || c.slice(0, 1);

const svg = (body) => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const CANDLES = svg(
  '<path d="M5.5 9.5v10M12 6v10M18.5 2.5v10" class="w"/>' +
  '<rect x="3.5" y="12" width="4" height="5.5" rx="0.8"/><rect x="10" y="8.5" width="4" height="5.5" rx="0.8"/><rect x="16.5" y="5" width="4" height="5.5" rx="0.8"/>',
);
const WAVE = svg('<path d="M3 13c1.6-4.5 3.4-4.5 4.5 0s2.9 4.5 4.5 0 2.9-4.5 4.5 0 2.4 3 4.5 1.5" class="w"/>');
const BAR = svg('<path d="M4 17.5 7 9h10l3 8.5z"/><path d="M8.6 11h6.8" class="hl"/>');

// { kind, html } for a symbol with a mark of ours, or null (companies and coins use their logos).
export function symMark(sym) {
  const s = String(sym || "");
  const i = s.indexOf(":");
  const ex = s.slice(0, i), t = s.slice(i + 1).toUpperCase();
  if (ex === "FX") {
    if (/^X(AU|AG|PT|PD)/.test(t)) return { kind: "metal", html: BAR };
    if (/^[A-Z]{6}$/.test(t)) return { kind: "fx", html: `<b>${sign(t.slice(0, 3))}</b><i>${sign(t.slice(3))}</i>` };
    return null;
  }
  if (ex !== "YAHOO" && ex !== "US") return null;
  if (/VIX/.test(t)) return { kind: "vix", html: WAVE };
  if (INDEX_NAMES[t] || t.startsWith("^") || /^(NIFTY|BSE-)/.test(t)) return { kind: "index", html: CANDLES };
  return null;
}

// The whole badge for a symbol that has a mark (extra classes such as "sm" go on it), or "".
export const markBadge = (sym, extra = "") => {
  const m = symMark(sym);
  return m ? `<span class="badge mark ${m.kind}${extra ? ` ${extra}` : ""}" aria-hidden="true">${m.html}</span>` : "";
};
