// The lower part of the chart's details card (panels.js drawDetails): everything OpenWick knows
// about the chart's symbol. For stocks on OpenWick's lists: 52-week range, performance,
// technicals, valuation, profit and growth, revenue and profit by year, balance sheet, peers and
// the indices it is in. For indices: range, performance and technicals. For anything: headlines.
// Figures come from /api/company and /api/company/live, kept for five minutes per symbol.
import { api, esc, fmtPrice, fmtPct } from "./api.js";
import { loc } from "./i18n.js";
import "./bar-tip.js";
import { bigMoney, currencySign } from "../lib/markets.js";
import { sectorName, capName } from "./sector-names.js";

const TTL = 5 * 60e3;
const cache = {};
// Stocks and indices on OpenWick's lists have company pages; forex and crypto don't.
const companyLike = (s) => /^(YAHOO|US|NSE|BSE):/.test(s) && !/=X$|-USD$/.test(s);
const ok = (v) => v != null && Number.isFinite(v);
const num = (v, d = 2) => (ok(v) ? v.toFixed(d) : "—");
const pct = (v) => (ok(v) ? fmtPct(v) : "—");
const tone = (v) => (!ok(v) ? "" : v >= 0 ? "up" : "down");

// Loads what isn't cached yet, then calls redraw. `news` says whether the symbol has headlines.
export function loadStockCard(s, { news = true, redraw }) {
  const c = cache[s];
  if (c && (c.loading || Date.now() - c.at < TTL)) return;
  const next = (cache[s] = { ...(c || {}), loading: true });
  const jobs = [];
  if (companyLike(s)) {
    if (!next.info) jobs.push(api.get(`/api/company?id=${encodeURIComponent(s)}`).then((r) => (next.info = r)).catch(() => (next.info = { none: true })));
    jobs.push(api.get(`/api/company/live?id=${encodeURIComponent(s)}`).then((r) => (next.live = r)).catch(() => {}));
  }
  if (news) jobs.push(api.get(`/api/news?symbol=${encodeURIComponent(s)}`).then((r) => (next.news = r.items || [])).catch(() => (next.news = [])));
  Promise.all(jobs).finally(() => {
    next.loading = false;
    next.at = Date.now();
    redraw();
  });
}

// The size line under the name ("Large cap #1") and the money format, for the card's top part.
export function cardInfo(s) {
  const c = cache[s] || {};
  const st = c.live?.stats || {};
  return {
    kind: c.info?.kind,
    cap: c.info?.kind === "stock" && st.capClass ? `${capName(st.capClass)}${st.capRank ? ` #${st.capRank}` : ""}` : "",
    sector: c.info?.kind === "stock" ? sectorName(c.info.sector) : "",
    marketCap: c.info?.kind === "stock" && ok(st.marketCap) ? bigMoney(st.marketCap, c.info.currency || "INR") : null,
  };
}

// A section with nothing in it (no figures for that stock) isn't shown.
const section = (title, body, extra = "") => (body ? `<section class="d-sec"><h4>${esc(title)}${extra}</h4>${body}</section>` : "");
// Label and value rows; the ones without a figure are left out.
function rows(list) {
  const shown = list.filter((r) => r && r[1] !== "—");
  return shown.length ? `<table class="d-kv"><tbody>${shown.map(([k, v, cls = ""]) => `<tr><th scope="row">${esc(k)}</th><td class="${cls}">${v}</td></tr>`).join("")}</tbody></table>` : "";
}
function rangeBar(label, lo, hi, px, note = "") {
  if (!ok(lo) || !ok(hi) || !ok(px) || hi <= lo) return "";
  const p = Math.max(0, Math.min(100, ((px - lo) / (hi - lo)) * 100));
  return `<div class="d-range"><div class="d-range-top"><span>${esc(label)}</span><span>${esc(note)}</span></div><div class="d-bar"><i style="left:${p}%"></i></div><div class="d-range-ends"><span>${fmtPrice(lo)}</span><span>${fmtPrice(hi)}</span></div></div>`;
}
// Four years of one figure as small bars, each scaled to the largest; losses drawn in the down colour.
function yearBars(title, values, labels, money) {
  const vs = values.slice(-4), ls = labels.slice(-4);
  if (!vs.some(ok)) return "";
  const max = Math.max(...vs.map((v) => (ok(v) ? Math.abs(v) : 0))) || 1;
  return `<div class="d-yb"><div class="d-yb-top"><span>${esc(title)}</span><b>${money(vs.at(-1))}</b></div><div class="d-yb-bars">${vs.map((v, i) => `<span data-tip="${esc(`${ls[i]}: ${money(v)}`)}"><i class="${ok(v) && v < 0 ? "neg" : ""}" style="height:${ok(v) ? Math.max(3, (Math.abs(v) / max) * 100) : 0}%"></i><small>${esc(ls[i])}</small></span>`).join("")}</div></div>`;
}
function yearLabel(d, cur) {
  const [y, m] = d.split("-").map(Number);
  if (cur === "INR") return `FY${String(m <= 3 ? y : y + 1).slice(2)}`;
  return String(y);
}

// The sections below the card's price, day range and day figures. A peer is a button with
// data-peer (its symbol): panels.js opens it on the chart.
export function stockCardHtml(s, price) {
  const c = cache[s];
  if (!c) return "";
  const info = c.info?.none ? null : c.info;
  const st = c.live?.stats || {};
  const px = ok(price) ? price : st.price;
  const out = [];
  if (info && c.live) {
    const isStock = info.kind === "stock";
    const cur = info.currency || "INR";
    const money = (v) => (ok(v) ? bigMoney(v, cur).replace(/^-/, "−") : "—");
    const perShare = (v) => (!ok(v) ? "—" : info.pence ? `${v.toFixed(2)}p` : `${currencySign(cur)}${v.toFixed(2)}`);
    out.push(rangeBar(loc("52-week range"), st.low52, st.high52, px, ok(st.fromHigh) ? `${loc("From 52-week high")} ${pct(st.fromHigh)}` : ""));
    const P = [[loc("1 week"), st.perfW], [loc("1 month"), st.perfM], [loc("3 months"), st.perf3M], [loc("6 months"), st.perf6M], ["YTD", st.perfYTD], [loc("1 year"), st.perfY]];
    if (P.some(([, v]) => ok(v))) out.push(section(loc("Performance"), `<div class="d-perf">${P.map(([l, v]) => `<div class="${tone(v)}"><span>${esc(l)}</span><b>${pct(v)}</b></div>`).join("")}</div>`));
    const rsi = ok(st.rsi) ? `<div class="d-rsi"><div class="d-range-top"><span>${loc("RSI (14)")}</span><b>${num(st.rsi, 1)}</b></div><div class="d-rsi-bar"><i style="left:${Math.max(0, Math.min(100, st.rsi))}%"></i></div><div class="d-rsi-scale"><span>0</span><span>30</span><span>70</span><span>100</span></div></div>` : "";
    out.push(section(loc("Technicals"), rsi + rows([
      [loc("vs 50-day avg"), pct(st.vsSma50), tone(st.vsSma50)],
      [loc("vs 200-day avg"), pct(st.vsSma200), tone(st.vsSma200)],
      [loc("Volatility (1 y)"), ok(st.volatility) ? `${st.volatility.toFixed(1)}%` : "—"],
    ])));
    if (isStock) {
      out.push(section(loc("Valuation"), rows([
        [loc("P/E"), num(st.pe, 1)],
        [loc("P/B"), num(st.pb)],
        [loc("P/S"), num(st.ps)],
        ok(st.evEbitda) && [loc("EV/EBITDA"), num(st.evEbitda, 1)],
        [loc("EPS (12 m)"), perShare(st.eps)],
        [loc("Book value per share"), perShare(st.bvps)],
        [loc("Dividend yield"), pct(st.divYield).replace(/^\+/, "")],
        [loc("Payout ratio"), pct(st.payout).replace(/^\+/, "")],
      ])));
      out.push(section(loc("Profit and growth"), rows([
        [loc("ROE"), pct(st.roe).replace(/^\+/, "")],
        [loc("ROA"), pct(st.roa).replace(/^\+/, "")],
        [loc("Operating margin"), pct(st.opMargin).replace(/^\+/, "")],
        [loc("Net margin"), pct(st.netMargin).replace(/^\+/, "")],
        [loc("Revenue growth"), pct(st.revGrowth), tone(st.revGrowth)],
        [loc("Revenue growth, quarter"), pct(st.revGrowthQ), tone(st.revGrowthQ)],
        [loc("Profit growth"), pct(st.profitGrowth), tone(st.profitGrowth)],
        [loc("Profit growth, quarter"), pct(st.profitGrowthQ), tone(st.profitGrowthQ)],
      ])));
      const ann = info.fin?.ann;
      if (ann?.dates?.length) {
        const labels = ann.dates.map((d) => yearLabel(d, cur));
        const bars = yearBars(loc("Revenue"), ann.rev || [], labels, money) + yearBars(loc("Net profit"), ann.ni || [], labels, money);
        if (bars) out.push(section(loc("By year"), `<div class="d-years">${bars}</div>`));
        const i = ann.dates.length - 1;
        out.push(section(loc("Balance sheet"), rows([
          [loc("Debt / equity"), num(st.de)],
          [loc("Current ratio"), num(st.currentRatio)],
          [loc("Total debt"), money(ann.debt?.[i])],
          [loc("Cash"), money(ann.cash?.[i])],
          [loc("Free cash flow"), money(ann.fcf?.[i])],
          [loc("Dividends paid"), money(ann.div?.[i])],
        ]), ` <small>${esc(labels[i])}</small>`));
      }
      const peers = (c.live.peers || []).slice(0, 5);
      if (peers.length)
        out.push(section(loc("Peers"), `<div class="d-peers">${peers.map((p) => `<button data-peer="${esc(p.symbol)}" title="${esc(p.name || p.ticker)}"><b>${esc(p.ticker)}</b><span>${ok(p.price) ? fmtPrice(p.price) : "—"}</span><span class="${tone(p.changePct)}">${pct(p.changePct)}</span></button>`).join("")}</div>`,
          c.live.sectorCount ? ` <small>${esc(loc("{n} in the sector", { n: c.live.sectorCount }))}</small>` : ""));
      if (info.indices?.length)
        out.push(section(loc("In these indices"), `<div class="d-chips">${info.indices.map((x) => `<a href="/symbol/${encodeURIComponent(x.slug)}">${esc(x.name)}</a>`).join("")}</div>`));
    }
  } else if (c.loading && companyLike(s)) {
    out.push(`<div class="d-loading">${loc("Loading…")}</div>`);
  }
  const news = (c.news || []).filter((n) => n.title).slice(0, 3);
  if (news.length)
    out.push(section(loc("News"), news.map((n) => `<a class="d-news" href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.title)}<span>${esc(n.source || "")}</span></a>`).join("")));
  if (info?.slug) out.push(`<a class="d-page" href="/symbol/${encodeURIComponent(info.slug)}">${info.kind === "stock" ? loc("Open the full stock page") : loc("Open the full index page")}</a>`);
  return out.join("");
}
