// The text of a notification sent to your phone (lib/phone.js sends it). Pure, so the server can
// write it in the language picked in the app: it passes in `loc`, made from public/locales/<lang>.js
// (the lines here are listed for translation like any other loc() text).
//
//   alertMessage({ symbol: "BINANCE:BTCUSDT", tf: "1h", what: "close crosses above 100000",
//     price: 100120.5, currency: "USDT", day: { pct: 2.41, x: 4.2, today: true } })
//   -> { title: "BTCUSDT · 1h", body: "close crosses above 100000\nPrice 100,120.5 USDT · Today +2.41%\n4.2x its usual daily move" }

const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : s);
const english = (s, vars) => fill(s, vars);

// A move this many times its usual size or more is worth a line (move-facts.js uses the same mark).
export const BIG_X = 1.5;

const num = (v, lang, opts) => {
  try {
    return new Intl.NumberFormat(lang, opts).format(v);
  } catch {
    return new Intl.NumberFormat("en", opts).format(v);
  }
};

export function fmtPrice(v, lang = "en") {
  const a = Math.abs(v);
  return num(v, lang, { maximumFractionDigits: a >= 1000 ? 2 : a >= 1 ? 4 : 8 });
}

// The ticker without its source: "BINANCE:BTCUSDT" -> "BTCUSDT", "YAHOO:SAP.DE" -> "SAP.DE".
export const tickerOf = (symbol) => String(symbol || "").replace(/^[A-Z_]+:/, "");

// day: { pct, x, today } from the daily bars (x may be null), or null when they weren't to hand.
export function alertMessage({ symbol, tf, what, price, currency, day }, loc = english, lang = "en") {
  const title = [tickerOf(symbol), tf].filter(Boolean).join(" · ");
  const lines = [String(what || "")];
  const facts = [];
  if (Number.isFinite(price)) facts.push(loc("Price {price}", { price: `${fmtPrice(price, lang)}${currency ? ` ${currency}` : ""}` }));
  if (day && Number.isFinite(day.pct)) {
    const change = `${num(day.pct, lang, { maximumFractionDigits: 2, signDisplay: "exceptZero" })}%`;
    facts.push(day.today ? loc("Today {change}", { change }) : loc("Last session {change}", { change }));
  }
  if (facts.length) lines.push(facts.join(" · "));
  if (day && Number.isFinite(day.x) && day.x >= BIG_X)
    lines.push(loc("{x}x its usual daily move", { x: num(day.x, lang, { maximumFractionDigits: 1 }) }));
  return { title, body: lines.filter(Boolean).join("\n") };
}

export function testMessage(loc = english) {
  return { title: "OpenWick", body: loc("Test message from OpenWick. Alerts set to go to your phone will arrive like this.") };
}
