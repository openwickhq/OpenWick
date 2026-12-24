// "Why did your portfolio move today?" on the portfolio page: the day's change in the home currency,
// split by each holding's value into its market (its home benchmark: NIFTY 50, S&P 500, FTSE 100,
// Nikkei 225, DAX, Hang Seng, Bitcoin for coins), its sector beyond that (the median of its largest
// same-industry peers, as the Why did it move? card works it out), its own part (the rest) and its
// currency against the home one. Each holding uses its own market's latest daily bar; a market that
// hasn't traded today is shown as closed or not open yet and counts as unchanged. The maths is in
// public/lib/portfolio-move.js. It says what moved at the same time, never what caused it.
import { api, esc } from "./api.js";
import { lang, loc } from "./i18n.js";
import { moveAt } from "./big-moves.js";
import { benchmarkOf, barCovering, currencySplit, verdictOf } from "./move-facts.js";
import { barsOf, sectorMoveAt, openDailyMoveCard } from "./move-card.js";
import { currencyOf } from "./currency.js";
import { fiatOf, canConvert } from "./fx.js";
import { exchangeOf, EXCHANGES, localTime, sessionNow, holidayOn } from "../lib/markets.js";
import { attribute, movers, verdictInputs, mostlyCurrency } from "../lib/portfolio-move.js";

const TTL = 5 * 60e3;
// Sector medians take a peer's bars each, so only the largest holdings get one; the others' sector
// part stays in their own part.
const SECTOR_MAX = 20;
const D = 86400;
const iso = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const pct = (v) => (!Number.isFinite(v) ? "—" : Math.abs(v) < 0.005 ? "0.00%" : `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}%`);
const cls = (v) => (v > 0 ? "up" : v < 0 ? "down" : "");
const dayText = (date) => new Date(`${date}T00:00:00Z`).toLocaleDateString(lang, { day: "numeric", month: "short", timeZone: "UTC" });

// Daily units of a currency per US dollar ({ times, closes }), null for the dollar (fx.js crossRate).
const rates = new Map();
function usdRates(code) {
  if (code === "USD") return Promise.resolve(null);
  const hit = rates.get(code);
  if (hit && Date.now() - hit.at < 3600e3) return hit.p;
  const p = api.candles(`FX:USD${code}`, "1D", 400).then((r) => {
    const c = (r.candles || []).filter((b) => b.close > 0);
    if (!c.length) throw new Error(`no ${code} rates`);
    return { times: c.map((b) => b.time), closes: c.map((b) => b.close) };
  });
  rates.set(code, { at: Date.now(), p });
  p.catch(() => rates.delete(code));
  return p;
}

// Whether a symbol's market trades today: its date now, open now, opens later today, a holiday.
function marketNow(id) {
  const ex = exchangeOf(id);
  if (!ex || !EXCHANGES[ex]) return { today: new Date().toISOString().slice(0, 10), open: true };
  const today = localTime(EXCHANGES[ex].tz).date, s = sessionNow(ex);
  return { today, open: !!s.open, opensToday: !s.open && !s.opensDate, holiday: holidayOn(ex, today) };
}

// One holding's facts for its latest daily bar: its move in its own currency, its benchmark's over
// the same bar, its currency's move against the home one, and the bar's date.
async function holdingFacts(id, base) {
  const bars = await barsOf(id, "1D", 400);
  const i = bars.length - 1;
  const m = moveAt(bars, i);
  if (!m) return null;
  const time = bars[i].time, bench = benchmarkOf(id);
  let market = null;
  if (bench && !bench.self) {
    const list = await barsOf(bench.symbol, "1D", 300).catch(() => []);
    const j = barCovering(list, time, D);
    market = j > 0 ? moveAt(list, j)?.pct ?? null : null;
  }
  const c = currencyOf(id), native = c === "GBX" ? "GBP" : fiatOf(c || "");
  let rate = 0;
  if (native && native !== base && canConvert(native)) {
    const [from, to] = await Promise.all([usdRates(native), usdRates(base)]).catch(() => [undefined, undefined]);
    rate = from !== undefined && to !== undefined ? currencySplit(bars, i, { from, to })?.rate ?? 0 : 0;
  }
  return { time, date: iso(time), own: m.pct, market, rate, bench, self: !!bench?.self };
}

// symbol -> { at, base, p, v (the facts once in) }; "symbol|time" -> sector median or null.
const facts = new Map(), sectors = new Map();
let last = null; // { el, rows, opts }: the latest call, drawn again as facts come in
const queued = [];
let running = 0;
function pump() {
  while (running < 3 && queued.length) {
    const { id, time } = queued.shift();
    running++;
    sectorMoveAt(id, "1D", time, 120).catch(() => null).then((s) => {
      sectors.set(`${id}|${time}`, s);
      running--;
      pump();
      redraw();
    });
  }
}
let redrawTimer = 0;
function redraw() {
  clearTimeout(redrawTimer);
  redrawTimer = setTimeout(() => last && render(), 120);
}

// rows: the page's holdings ({ symbol (the app's id), label, name, value in the home currency });
// opts: { base: home currency, signed: (v, decimals) → "+₹1,234" }.
export function drawWhy(el, rows, opts) {
  if (!el) return;
  last = { el, rows, opts };
  for (const r of rows) {
    const hit = facts.get(r.symbol);
    if (hit && Date.now() - hit.at < TTL && hit.base === opts.base) continue;
    const p = holdingFacts(r.symbol, opts.base).catch(() => null);
    facts.set(r.symbol, { at: Date.now(), base: opts.base, p, v: hit?.v });
    p.then((v) => {
      const f = facts.get(r.symbol);
      if (f?.p === p) f.v = v;
      redraw();
    });
  }
  render();
}

function render() {
  const { el, rows, opts } = last;
  const pending = rows.some((r) => facts.get(r.symbol)?.v === undefined);
  if ((pending && !rows.some((r) => facts.get(r.symbol)?.v)) || !rows.some((r) => r.value > 0)) {
    el.innerHTML = `<div class="panel pw"><h3>${esc(loc("Why did your portfolio move today?"))}</h3><p class="pw-say muted">${esc(loc("Loading…"))}</p></div>`;
    return;
  }
  // Sector medians for the largest stock holdings, a few at a time.
  let asked = 0;
  for (const r of [...rows].filter((x) => x.value > 0).sort((a, b) => b.value - a.value)) {
    const f = facts.get(r.symbol)?.v;
    if (!f || f.self || !f.bench || f.market == null || asked >= SECTOR_MAX) continue;
    asked++;
    const k = `${r.symbol}|${f.time}`;
    if (!sectors.has(k)) {
      sectors.set(k, undefined);
      queued.push({ id: r.symbol, time: f.time });
    }
  }
  pump();
  const list = rows.map((r) => {
    const f = facts.get(r.symbol)?.v;
    if (!f) return { key: r.symbol, row: r, value: r.value, own: null };
    const now = marketNow(r.symbol);
    const sec = sectors.get(`${r.symbol}|${f.time}`);
    return { key: r.symbol, row: r, f, value: r.value, own: f.own, rate: f.rate, market: f.market, sector: sec?.pct ?? null, self: f.self, date: f.date, ...now };
  });
  el.innerHTML = `<div class="panel pw">${body(attribute(list), opts, pending)}</div>`;
  el.querySelectorAll("[data-why]").forEach((b) => (b.onclick = () => {
    const r = b.getBoundingClientRect();
    openDailyMoveCard({ symbol: b.dataset.why, label: b.dataset.label }, Number(b.dataset.t), r.left - 14, r.bottom + 24);
  }));
}

function body(res, { base, signed }, pending) {
  const money = (v) => signed(v, Math.abs(v) < 100 ? 2 : 0);
  const head = `<div class="pw-head"><h3>${esc(loc("Why did your portfolio move today?"))}</h3>${pending ? `<small class="muted">${esc(loc("Loading…"))}</small>` : ""}</div>`;
  if (!res.rows.length && !res.closed.length) return `${head}<p class="pw-say muted">${esc(loc("No daily prices for your holdings yet."))}</p>`;
  const P = res.pcts;
  const hasSector = res.rows.some((r) => Number.isFinite(r.sector));
  // One sentence, by the same rule as a single stock's card (move-facts.js verdictOf).
  const vi = verdictInputs(res, { hasSector });
  const v = !vi ? null : vi.flat ? "flat" : verdictOf(vi.stock, vi.market, vi.sector);
  const vars = { pct: pct(P.market), spct: pct(P.market + P.sector), own: pct(vi?.stock.pct) };
  const say = v === "flat" ? loc("Your holdings' prices moved little ({own}) while their home indices moved {pct} (by weight).", vars)
    : v === "market" ? loc("It moved with its markets: the home indices of your holdings moved {pct} (by weight) at the same time.", vars)
    : v === "sector" ? loc("It moved with its sectors: same-sector companies moved {spct} (median, by weight) while the home indices moved {pct}.", vars)
    : v?.startsWith("partly") && hasSector ? loc("Partly with its markets and sectors: the home indices moved {pct} and same-sector companies {spct} (by weight) at the same time.", vars)
    : v === "partly-market" ? loc("Partly with its markets: the home indices of your holdings moved {pct} (by weight) at the same time.", vars)
    : v === "own" ? loc("Mostly your holdings' own moves: the home indices moved only {pct} (by weight) at the same time.", vars)
    : v === "against" ? loc("Against its markets: the home indices of your holdings moved {pct} (by weight) at the same time.", vars)
    : "";
  const fxSay = mostlyCurrency(res) ? loc("Most of the move in {cur} came from exchange rates: {pct}.", { cur: base, pct: pct(P.currency) }) : "";
  const total = `<div class="pw-total"><b class="${cls(res.change)}">${res.rows.length ? money(res.change) : "—"}</b><span class="${cls(res.pct)}">${res.rows.length ? pct(res.pct) : ""}</span></div>`;
  const when = res.mode === "latest" ? `<p class="pw-note">${esc(loc("No market you hold has traded today yet, so this is each one's latest session."))}</p>` : "";
  // The parts as rows, each with a bar either side of zero.
  const show = [["market", loc("Market"), loc("each holding's home index (Bitcoin for coins)")],
    ["sector", loc("Sector"), loc("median of its largest same-industry companies, less the index")],
    ["own", loc("Own moves"), loc("the rest of each holding's move")],
    ["currency", loc("Currency"), loc("its currency against {cur}", { cur: base })],
    ["unsplit", loc("Not split"), loc("no index bar for the same day to compare with")]]
    .filter(([k]) => (k !== "unsplit" || Math.abs(res.parts.unsplit) > 1e-9) && (k !== "sector" || hasSector));
  const max = Math.max(1e-9, ...show.map(([k]) => Math.abs(P[k])));
  const parts = res.rows.length ? `<div class="pw-parts">${show.map(([k, name, what]) => {
    const w = (Math.abs(P[k]) / max) * 50;
    return `<div class="pw-part"><span class="pw-nm"><b>${esc(name)}</b><small>${esc(what)}</small></span><span class="pw-bar"><i class="${cls(P[k])}" style="${P[k] < 0 ? "right:50%" : "left:50%"};width:${w.toFixed(2)}%"></i></span><span class="pw-v ${cls(res.parts[k])}">${money(res.parts[k])}</span><span class="pw-p ${cls(P[k])}">${pct(P[k])}</span></div>`;
  }).join("")}</div>` : "";
  return head + total + when + (say ? `<p class="pw-say">${esc(say)}</p>` : "") + (fxSay ? `<p class="pw-say">${esc(fxSay)}</p>` : "") +
    parts + marketsLine(res) + moversHtml(res, money) + foot(res);
}

// Each benchmark behind the holdings, with its move over the session counted, or closed / not open
// yet today (its last session on hover).
function marketsLine(res) {
  const seen = new Map();
  for (const r of [...res.rows, ...res.closed]) if (r.f?.bench && !seen.has(r.f.bench.symbol)) seen.set(r.f.bench.symbol, r);
  if (!seen.size) return "";
  const items = [...seen.values()].map((r) => {
    const b = r.f.bench, m = r.self ? r.own : r.market;
    if (r.state === "today" || res.mode === "latest")
      return `<span class="pw-m"><span>${esc(b.name)}</span><b class="${cls(m)}">${pct(m)}</b>${res.mode === "latest" ? `<small>${esc(dayText(r.date))}</small>` : ""}</span>`;
    const last = loc("Last session {date}: {pct}", { date: dayText(r.date), pct: pct(m) });
    const word = r.state === "later" ? loc("not open yet") : loc("closed");
    return `<span class="pw-m"><span>${esc(b.name)}</span><b class="pw-closed" title="${esc([r.holiday, last].filter(Boolean).join(" · "))}">${esc(word)}</b></span>`;
  });
  return `<div class="pw-sub">${esc(loc("Their markets"))}</div><div class="pw-mkts">${items.join("")}</div>`;
}

function moversHtml(res, money) {
  if (!res.rows.length) return "";
  const { up, down } = movers(res);
  const item = (r) => `<button class="pw-h" data-why="${esc(r.key)}" data-label="${esc(r.row.label)}" data-t="${r.f.time}" title="${esc(loc("Why did it move?"))}"><span class="pw-hn"><b>${esc(r.row.label)}</b><small>${esc([r.row.name !== r.key ? r.row.name : "", res.mode === "latest" ? dayText(r.date) : ""].filter(Boolean).join(" · "))}</small></span><span class="pw-hv ${cls(r.change)}">${money(r.change)}</span><span class="pw-hp ${cls(r.pct)}">${pct(r.pct)}</span></button>`;
  const col = (title, list, none) => `<div class="pw-col"><div class="pw-sub">${esc(title)}</div>${list.length ? list.map(item).join("") : `<p class="pw-none">${esc(none)}</p>`}</div>`;
  return `<div class="pw-movers">${col(loc("Added the most"), up, loc("None of them rose."))}${col(loc("Took away the most"), down, loc("None of them fell."))}</div>`;
}

function foot(res) {
  const notes = [];
  if (res.closed.length) notes.push(loc("Holdings on markets that haven't traded today count as unchanged here; the Today card adds their latest session."));
  if (res.missing.length) notes.push(loc("No daily prices for {symbols}, so they count as unchanged.", { symbols: res.missing.map((h) => h.row.label).join(", ") }));
  if (res.rows.filter((r) => !r.self && r.f?.bench && r.market != null).length > SECTOR_MAX) notes.push(loc("Sector parts for the {n} largest holdings; the others' sector part is in their own moves.", { n: SECTOR_MAX }));
  notes.push(loc("What moved at the same time, not what caused it."));
  return `<div class="pw-foot">${notes.map((n) => `<p>${esc(n)}</p>`).join("")}</div>`;
}
