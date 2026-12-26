// Plain-language tips for finance terms. Where a page shows a known label (a screener column, a key
// stat, a calculator box, a journal figure), the label gets a dotted underline; pointing at it,
// focusing it or tapping it shows one or two plain sentences about what the number is. Tips are on
// until turned off (Settings → Appearance, or the link in a tip); the choice is kept on this
// computer, so the chart and every full page follow it.
//
// A label is found two ways: an element marked data-gloss="<term id>", or the first text of an
// element in SPOTS whose whole text (without a sort arrow or a colon) is one of a term's labels, in
// English or in the language in use. Labels are the app's own wording, so they match what pages show.
import { loc, locx } from "./i18n.js";
import { learnHref } from "./learn-link.js";

// id, the English Wikipedia article on it (the tip links it in Learn), the name shown on top of the
// tip, the explanation, and the labels the app uses for it.
// A label is English as written in the code (loc() keys, or text that stays English like "MAE").
export const TERMS = [
  { id: "pe", wiki: "Price–earnings ratio", name: locx("Price-to-earnings ratio (P/E)"), text: locx("The share price divided by the last 12 months' earnings per share, the same as market cap over net profit. It shows how much the market pays for one unit of yearly profit, and means little when profit is negative."), labels: ["P/E"] },
  { id: "pb", wiki: "P/B ratio", name: locx("Price-to-book ratio (P/B)"), text: locx("The share price divided by book value per share, the shareholders' equity in the company's accounts. Below 1, the market values the company at less than its books do."), labels: ["P/B"] },
  { id: "eps", wiki: "Earnings per share", name: locx("Earnings per share (EPS)"), text: locx("The last 12 months' net profit divided by the number of shares: the part of the profit that belongs to one share."), labels: ["EPS (TTM)", "EPS (12 m)"] },
  { id: "divYield", wiki: "Dividend yield", name: locx("Dividend yield"), text: locx("Dividends paid over the last year as a percentage of the share price. It shows what they would bring if the company paid the same again; dividends can be cut or raised."), labels: ["Dividend yield"] },
  { id: "marketCap", wiki: "Market capitalization", name: locx("Market cap"), text: locx("The share price times the number of shares: what the whole company is worth at today's price. For an index, its member companies' market caps added up."), labels: ["Market cap", "Members' market cap"] },
  { id: "ev", wiki: "Enterprise value", name: locx("Enterprise value (EV)"), text: locx("Market cap plus debt minus cash: roughly what the whole business would cost with its debts. EV/EBITDA compares it with profit before interest, tax, depreciation and amortisation."), labels: ["EV/EBITDA"] },
  { id: "roe", wiki: "Return on equity", name: locx("Return on equity (ROE)"), text: locx("Net profit as a percentage of shareholders' equity: how much the company earns on the money its owners have in it. Heavy borrowing can push it up."), labels: ["ROE"] },
  { id: "opMargin", wiki: "Operating margin", name: locx("Operating margin"), text: locx("Operating profit as a percentage of revenue: what is left of each unit of sales after the costs of running the business, before interest and tax."), labels: ["Operating margin"] },
  { id: "de", wiki: "Debt-to-equity ratio", name: locx("Debt to equity"), text: locx("Total debt divided by shareholders' equity. A higher number means more of the business is paid for with borrowed money."), labels: ["Debt / equity"] },
  { id: "beta", wiki: "Beta (finance)", name: locx("Beta"), text: locx("How much a stock moved compared with its market in the past. 1 means it moved like the market, above 1 more than it, below 1 less."), labels: [] },
  { id: "range52", name: locx("52-week range"), text: locx("The lowest and the highest price of the last 52 weeks (one year), and where the price stands between them now."), labels: ["52-week range", "52-wk high", "52-wk low", "From 52-wk high", "From 52-wk low", "From 52-week high"] },
  { id: "volume", wiki: "Volume (finance)", name: locx("Volume"), text: locx("How many shares or coins changed hands in a period. For crypto it is often the amount traded over the last 24 hours."), labels: ["Volume", "Volume (24h)"] },
  { id: "relVolume", name: locx("Relative volume"), text: locx("Volume compared with its usual level, such as today's volume over the average of the last 20 days. 2 means twice the usual amount."), labels: [] },
  { id: "vwap", wiki: "Volume-weighted average price", name: locx("VWAP"), text: locx("Volume-weighted average price: the average price of the session's trades, each counted by its volume. It starts again with each session."), labels: [] },
  { id: "rsi", wiki: "Relative strength index", name: locx("Relative strength index (RSI)"), text: locx("A 0 to 100 measure of recent rises against recent falls, usually over 14 bars. Above 70 is often called overbought and below 30 oversold; both describe the move so far, not the next one."), labels: ["RSI (14)"] },
  { id: "macd", wiki: "MACD", name: locx("MACD"), text: locx("Moving average convergence divergence: the gap between a 12-bar and a 26-bar exponential moving average, with a 9-bar average of that gap as the signal line. It shows a trend's direction and pace."), labels: [] },
  { id: "ma", wiki: "Moving average", name: locx("Moving average"), text: locx("The average of the last N closing prices, worked out again at every bar, which smooths the price line. The 50-day and 200-day averages are the most quoted."), labels: ["vs 50-day avg", "vs 200-day avg", "Above 50-day", "Above 200-day"] },
  { id: "bollinger", wiki: "Bollinger Bands", name: locx("Bollinger Bands"), text: locx("A moving average (usually 20 bars) with one band two standard deviations above it and another two below. The bands widen when the price swings more and narrow when it calms down."), labels: [] },
  { id: "atr", wiki: "Average true range", name: locx("Average true range (ATR)"), text: locx("The average size of a bar over the last N bars (usually 14), counting any gap from the previous close. It measures how much the price moves, not which way."), labels: [] },
  { id: "sr", wiki: "Support and resistance", name: locx("Support and resistance"), text: locx("Price levels where a falling price has stopped before (support) or a rising price has turned back (resistance). They come from past prices and can break."), labels: [] },
  { id: "gap", wiki: "Gap (chart pattern)", name: locx("Gap"), text: locx("A jump between one bar's close and the next bar's open, leaving prices where nothing traded, often after news outside trading hours."), labels: [] },
  { id: "breadth", wiki: "Breadth of market", name: locx("Market breadth"), text: locx("How many stocks take part in a market's move: how many rose against how many fell, or how many trade above their 50-day or 200-day average."), labels: ["Market breadth"] },
  { id: "ad", wiki: "Advance–decline line", name: locx("Advance / decline"), text: locx("The number of stocks that rose (advances) against the number that fell (declines). The A/D ratio is advances divided by declines; above 1, more rose than fell."), labels: ["Advance / decline", "A/D ratio"] },
  { id: "drawdown", wiki: "Drawdown (economics)", name: locx("Drawdown"), text: locx("A fall from a peak to a later low, as a percentage of the peak. Max drawdown is the largest such fall in the period."), labels: ["Max drawdown"] },
  { id: "volatility", wiki: "Volatility (finance)", name: locx("Volatility"), text: locx("How much the price swings: the standard deviation of daily moves, scaled to a year. Moves up count as much as moves down."), labels: ["Volatility", "Volatility (1 y)"] },
  { id: "sharpe", wiki: "Sharpe ratio", name: locx("Sharpe ratio"), text: locx("The average return divided by how much returns swing (their standard deviation), sometimes after taking off a risk-free rate. Higher means more return for each unit of swing in the period measured."), labels: ["Sharpe"] },
  { id: "cagr", wiki: "Compound annual growth rate", name: locx("CAGR"), text: locx("Compound annual growth rate: the one steady yearly rate that turns the start value into the end value over the period. Real growth is rarely that steady."), labels: ["CAGR", "Revenue 3-yr CAGR"] },
  { id: "xirr", wiki: "Internal rate of return", name: locx("XIRR"), text: locx("The yearly return on money put in and taken out on different dates, each amount counted from its own date. It suits regular investing, where a simple return would mislead."), labels: ["XIRR"] },
  { id: "sip", wiki: "Systematic investment plan", name: locx("SIP"), text: locx("Systematic investment plan: putting the same amount into an investment at regular intervals, usually every month."), labels: ["SIP"] },
  { id: "r", name: locx("R multiple"), text: locx("A trade's result in units of the risk taken, where 1R is the loss if the stop is hit. +2R made twice what was risked; −1R lost the planned amount."), labels: ["R", "1R", "Total R", "Avg R"] },
  { id: "rr", wiki: "Risk return ratio", name: locx("Risk-reward"), text: locx("The possible gain to the target against the possible loss to the stop. 1 : 2 means the target is twice as far from the entry as the stop."), labels: ["Risk-reward"] },
  { id: "maeMfe", name: locx("MAE and MFE"), text: locx("Maximum adverse and maximum favourable excursion: how far a trade went against you and in your favour while it was open, at its worst and its best."), labels: ["MAE", "MFE", "MAE / MFE"] },
  { id: "winRate", name: locx("Win rate"), text: locx("The share of closed trades that made money. On its own it says little: a low win rate with large wins can still come out ahead, and the other way round."), labels: ["Win rate", "Your win rate", "Win rate to break even"] },
  { id: "captured", name: locx("Captured"), text: locx("How much of the trade's best move it kept: the gain at the exit against the most the price went your way while it was open (MFE). 100% means it closed at the best price it reached."), labels: ["Captured"] },
  { id: "mistakesCost", name: locx("Mistakes cost"), text: locx("The R lost on losing trades you tagged with a mistake, added up: what those mistakes cost in units of risk. Winning trades with a mistake tag count as nothing."), labels: ["Mistakes cost"] },
  { id: "profitFactor", name: locx("Profit factor"), text: locx("Everything the winning trades made divided by everything the losing trades lost. Above 1, the wins added up to more than the losses."), labels: ["Profit factor"] },
  { id: "expectancy", name: locx("Expectancy"), text: locx("The average result per trade: the win rate times the average win, minus the loss rate times the average loss. It describes past trades, not future ones."), labels: ["Expectancy"] },
  { id: "stop", wiki: "Order (exchange)", name: locx("Stop-loss"), text: locx("A price set in advance at which a position is closed to limit the loss. In a fast market the order can fill at a worse price than the stop."), labels: ["Stop-loss", "Stop-loss price", "Stop price"] },
  { id: "limit", wiki: "Order (exchange)", name: locx("Limit order"), text: locx("An order to buy or sell only at a set price or better. It may fill in part, or not at all, if the price never gets there."), labels: [] },
  { id: "market", wiki: "Order (exchange)", name: locx("Market order"), text: locx("An order to buy or sell straight away at the best price available. It fills, but the price can differ from the last one shown, more so in thin or fast markets."), labels: [] },
  { id: "short", wiki: "Short (finance)", name: locx("Short selling"), text: locx("Selling borrowed shares or coins to buy them back later. It gains when the price falls and loses when it rises, and the loss has no fixed limit."), labels: [] },
  { id: "spread", wiki: "Bid–ask spread", name: locx("Spread"), text: locx("The gap between the highest price a buyer offers (bid) and the lowest price a seller asks (ask). It is a cost every time you trade, and it is wider for less traded symbols."), labels: ["Spread % (bid to ask)"] },
  { id: "exDiv", wiki: "Ex-dividend date", name: locx("Ex-dividend date"), text: locx("From this date the share trades without its next dividend, which goes to those who bought before that day. The price often drops by about the dividend on the day."), labels: [] },
  { id: "split", wiki: "Stock split", name: locx("Stock split"), text: locx("A company divides each share into several (or joins several into one, a reverse split). The number of shares and the price change, the company's value doesn't; charts adjust past prices to match."), labels: ["Split / bonus"] },
  { id: "pnl", name: locx("Profit and loss (P&L)"), text: locx("What a position or trade gained or lost. Open (unrealised) P&L changes with the price; realised P&L is fixed once the position is sold."), labels: ["P&amp;L", "Total P&amp;L", "Net P&amp;L", "P&amp;L %"] },
  { id: "ltp", name: locx("Last traded price (LTP)"), text: locx("The price of the most recent trade. Stock prices from free sources can be some minutes late."), labels: ["LTP"] },
  { id: "leverage", wiki: "Leverage (finance)", name: locx("Leverage"), text: locx("Holding a position bigger than your own money by borrowing the rest. At 10×, gains and losses are ten times as large, and a smaller move against you can close the position."), labels: ["Leverage"] },
];
export const BY_ID = Object.fromEntries(TERMS.map((t) => [t.id, t]));

// The elements whose own text can be a label: table headers, key stats, calculator boxes and
// figures, journal and portfolio figures, the strategy tester's results. Anything inside a link,
// button or menu is left alone, so a tap there still does what it did.
export const SPOTS = [
  "th", "dt", ".block-head > h2",
  ".fp > b", // screener filters
  "#stats .muted", // symbol page key stats
  ".d-stats > div", ".d-range-top > span:first-child", ".dw-row > span", // chart Overview, data window
  ".cx-l", ".cx-head > span", ".cx-rh > span", // calculators
  ".jn-kpi .jn-label", "#dNums > div > span", ".jn-field .jn-label", // journal
  ".pf-card .lbl", // portfolio
  ".stat > .k", "label.field", // strategy tester
].join(", ");
const SKIP = "a, button, select, option, textarea, input, .gl-pop, [contenteditable]";

// ---------- matching (pure) ----------
const unescapeHtml = (s) => s.replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
// The text as a key: entities read, spaces joined, a trailing sort arrow or colon dropped, any case.
export const normLabel = (s) => unescapeHtml(String(s ?? "")).replace(/\s+/g, " ").replace(/[\s:：]*[↑↓]?\s*$/u, "").trim().toLocaleLowerCase();

// Label → term id, for English and the language `tr` translates to (loc in the page).
export function labelIndex(tr = loc, terms = TERMS) {
  const map = new Map();
  for (const t of terms)
    for (const l of t.labels)
      for (const s of [l, tr(l)]) {
        const k = normLabel(s);
        if (k && !map.has(k)) map.set(k, t.id);
      }
  return map;
}
export const termFor = (text, index) => index.get(normLabel(text)) || null;

// ---------- the setting ----------
const KEY = "ow.glossary";
let INDEX = null, started = false, pop = null, anchor = null, hideTimer = 0, showTimer = 0, touchAt = 0;
export function glossaryOn() {
  try {
    return localStorage.getItem(KEY) !== "off";
  } catch {
    return true;
  }
}
export function setGlossary(on) {
  try {
    if (on) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, "off");
  } catch {
    /* private mode: this page only */
  }
  if (started) on ? markAll() : unmarkAll();
}

// ---------- marking labels ----------
const index = () => (INDEX ||= labelIndex());

// The text node holding an element's label: its first non-empty direct text, when no markup comes
// before it (markup after it, a <small> note or a value, is fine).
function labelNode(el) {
  for (const n of el.childNodes) {
    if (n.nodeType === 3) {
      if (n.nodeValue.trim()) return n;
    } else if (n.nodeType === 1) return null;
  }
  return null;
}

function mark(el) {
  if (el.closest(SKIP) || el.querySelector(".gl-term")) return;
  if (el.dataset.gloss && BY_ID[el.dataset.gloss]) return void decorate(el, el.dataset.gloss);
  const n = labelNode(el);
  const id = n && termFor(n.nodeValue, index());
  if (!id) return;
  // Wrap just the words: a trailing arrow or colon stays outside the underline.
  const m = n.nodeValue.match(/^(\s*)(.*?)([\s:：]*[↑↓]?\s*)$/su);
  const span = document.createElement("span");
  span.textContent = m[2];
  n.replaceWith(...[m[1] && document.createTextNode(m[1]), span, m[3] && document.createTextNode(m[3])].filter(Boolean));
  decorate(span, id, el);
}
function decorate(span, id, owner = span) {
  span.classList.add("gl-term");
  span.dataset.glTerm = id;
  span.tabIndex = 0;
  // A title on the label (or the row it heads) would show its own tooltip over the tip: its text
  // goes into the tip instead, and comes back when tips are turned off.
  for (const el of [owner, owner.parentElement]) {
    if (el?.hasAttribute("title")) {
      span.dataset.glNote = el.getAttribute("title");
      el.dataset.glTitle = el.getAttribute("title");
      el.removeAttribute("title");
      break;
    }
  }
}
function scan(root) {
  if (root.nodeType !== 1) return;
  const sel = `${SPOTS}, [data-gloss]`;
  if (root.matches(sel)) mark(root);
  for (const el of root.querySelectorAll(sel)) mark(el);
}
const markAll = () => scan(document.body);
function unmarkAll() {
  hide();
  for (const s of document.querySelectorAll(".gl-term")) {
    if (s.hasAttribute("data-gloss")) {
      s.classList.remove("gl-term");
      s.removeAttribute("tabindex");
      delete s.dataset.glTerm;
    } else s.replaceWith(document.createTextNode(s.textContent));
  }
  for (const el of document.querySelectorAll("[data-gl-title]")) {
    el.setAttribute("title", el.dataset.glTitle);
    delete el.dataset.glTitle;
  }
  document.body.normalize();
}

// ---------- the tip ----------
const escHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function show(span) {
  clearTimeout(hideTimer);
  const t = BY_ID[span.dataset.glTerm];
  if (!t) return;
  if (!pop) {
    pop = document.createElement("div");
    pop.className = "gl-pop";
    pop.id = "glPop";
    pop.setAttribute("role", "tooltip");
    pop.addEventListener("pointerenter", () => clearTimeout(hideTimer));
    pop.addEventListener("pointerleave", (e) => e.pointerType !== "touch" && hideSoon());
    pop.addEventListener("click", (e) => {
      if (!e.target.closest(".gl-off")) return;
      e.preventDefault();
      setGlossary(false);
    });
    document.body.appendChild(pop);
  }
  const note = span.dataset.glNote;
  const extra = note && [...note].length > 12 && note !== loc("Sort") ? `<p class="gl-here">${escHtml(note)}</p>` : "";
  const more = t.wiki ? `<a class="gl-more" href="${escHtml(learnHref(t.wiki, { en: true }))}">${escHtml(loc("Read more in Learn"))}</a>` : "";
  pop.innerHTML = `<b>${escHtml(loc(t.name))}</b><p>${escHtml(loc(t.text))}</p>${extra}<div class="gl-acts">${more}<button type="button" class="gl-off">${escHtml(loc("Turn these tips off"))}</button></div>`;
  pop.hidden = false;
  anchor?.removeAttribute("aria-describedby");
  anchor = span;
  span.setAttribute("aria-describedby", "glPop");
  const r = span.getBoundingClientRect(), p = pop.getBoundingClientRect();
  const left = Math.min(Math.max(8, r.left), innerWidth - p.width - 8);
  let top = r.bottom + 6;
  if (top + p.height > innerHeight - 8 && r.top - p.height - 6 > 8) top = r.top - p.height - 6;
  pop.style.left = `${Math.max(8, left)}px`;
  pop.style.top = `${Math.max(8, top)}px`;
}
function hide() {
  clearTimeout(hideTimer);
  clearTimeout(showTimer);
  if (pop) pop.hidden = true;
  anchor?.removeAttribute("aria-describedby");
  anchor = null;
}
const hideSoon = () => {
  clearTimeout(hideTimer);
  hideTimer = setTimeout(hide, 180);
};
const shown = (span) => anchor === span && pop && !pop.hidden;

// Starts the tips on this page (once). Labels drawn later (a table redrawn, a calculator opened)
// are marked as they appear.
export function startGlossary() {
  if (started || typeof document === "undefined") return;
  started = true;
  if (glossaryOn()) markAll();
  const pending = new Set();
  let queued = false;
  new MutationObserver((records) => {
    if (anchor && !anchor.isConnected) hide();
    if (!glossaryOn()) return;
    for (const r of records) {
      if (pop && pop.contains(r.target)) continue;
      for (const n of r.addedNodes) pending.add(n.nodeType === 3 ? n.parentElement : n);
    }
    if (!pending.size || queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      for (const n of pending) if (n?.isConnected) scan(n);
      pending.clear();
    });
  }).observe(document.body, { childList: true, subtree: true });

  // Mouse: point at a term. The tip stays while the pointer moves onto it.
  document.addEventListener("pointerover", (e) => {
    if (e.pointerType === "touch") return;
    const s = e.target.closest?.(".gl-term");
    if (!s) return;
    clearTimeout(hideTimer);
    if (shown(s)) return;
    clearTimeout(showTimer);
    showTimer = setTimeout(() => s.isConnected && show(s), 120);
  });
  document.addEventListener("pointerout", (e) => {
    if (e.pointerType === "touch") return;
    const s = e.target.closest?.(".gl-term");
    if (!s || s.contains(e.relatedTarget)) return;
    clearTimeout(showTimer);
    if (!pop?.contains(e.relatedTarget)) hideSoon();
  });
  // Touch: the first tap on a term shows its tip (and does nothing else); a second tap on the same
  // term does what a tap there always did (sort a column, focus a box). A tap elsewhere hides it.
  document.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") touchAt = Date.now();
  }, true);
  document.addEventListener("click", (e) => {
    const s = e.target.closest?.(".gl-term");
    const touch = Date.now() - touchAt < 1000;
    if (s && touch && !shown(s)) {
      e.preventDefault();
      e.stopPropagation();
      return show(s);
    }
    if (!pop?.contains(e.target) && (touch || !s)) hide();
  }, true);
  // Keyboard: Tab onto a term shows its tip; Esc hides it.
  document.addEventListener("focusin", (e) => {
    const s = e.target.closest?.(".gl-term");
    if (s && e.target === s && Date.now() - touchAt > 1000) show(s); // a tap is handled on click
  });
  document.addEventListener("focusout", (e) => {
    if (e.target.closest?.(".gl-term") && !pop?.contains(e.relatedTarget)) hideSoon();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && anchor) hide();
  });
  addEventListener("scroll", () => anchor && hide(), { capture: true, passive: true });
  addEventListener("resize", () => anchor && hide());
  // Another window changed the choice.
  addEventListener("storage", (e) => {
    if (e.key === KEY) glossaryOn() ? markAll() : unmarkAll();
  });
}
