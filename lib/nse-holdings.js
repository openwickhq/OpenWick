// Who owns NIFTY 500 companies, from NSE's shareholding filings: the promoters' share of the company,
// how it moved since the quarter before, and how much of the promoters' holding is pledged.
// Fetched by scripts/update-lists.js (and so by the weekly refresh, lib/refresh.js) and saved with
// each company's figures in nse-fundamentals.json as prom, promChg, pledge and shp.

import { nseJson } from "./options.js";

const num = (s) => {
  const v = Number(String(s ?? "").trim());
  return s != null && String(s).trim() !== "" && Number.isFinite(v) ? v : null;
};
const MON = { JAN: "01", FEB: "02", MAR: "03", APR: "04", MAY: "05", JUN: "06", JUL: "07", AUG: "08", SEP: "09", OCT: "10", NOV: "11", DEC: "12" };
// "30-SEP-2026" -> "2026-09"
const month = (s) => {
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(String(s || "").trim());
  return m && MON[m[2].toUpperCase()] ? `${m[3]}-${MON[m[2].toUpperCase()]}` : null;
};

// corporate-share-holdings-master: one row per filing, newest first. -> { prom, promChg, shp } or null
export function parseHoldings(list) {
  const rows = (Array.isArray(list) ? list : [])
    .map((x) => ({ shp: month(x?.date), prom: num(x?.pr_and_prgrp) }))
    .filter((x) => x.shp && x.prom != null && x.prom >= 0 && x.prom <= 100)
    .sort((a, b) => b.shp.localeCompare(a.shp));
  if (!rows.length) return null;
  const prev = rows.find((x) => x.shp < rows[0].shp);
  return { prom: rows[0].prom, promChg: prev ? Math.round((rows[0].prom - prev.prom) * 100) / 100 : null, shp: rows[0].shp };
}

// corporate-pledgedata: the share of the promoters' holding that is pledged, in %, from the newest
// filing; 0 when NSE has no pledge filings for it at all; null when the answer isn't readable.
export function parsePledge(j) {
  if (!Array.isArray(j?.data)) return null;
  if (!j.data.length) return 0;
  const rows = (Array.isArray(j?.data) ? j.data : []).map((x) => ({ shp: month(x?.shp), p: num(x?.percPromoterShares) })).filter((x) => x.p != null && x.p >= 0 && x.p <= 100);
  if (!rows.length) return null;
  rows.sort((a, b) => String(b.shp).localeCompare(String(a.shp)));
  return rows[0].p;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Adds prom, promChg, pledge and shp to figs (keyed by NSE symbol), two requests per company, two
// companies at a time. A company NSE doesn't answer for keeps what old had. Returns how many were found.
export async function addHoldings(figs, old = {}, log = () => {}) {
  const symbols = Object.keys(figs);
  let next = 0, done = 0, found = 0, failed = 0;
  const worker = async () => {
    while (next < symbols.length) {
      const s = symbols[next++];
      const f = figs[s];
      let h = null, pledge = null;
      try {
        const q = encodeURIComponent(s);
        h = parseHoldings(await nseJson(`/api/corporate-share-holdings-master?index=equities&symbol=${q}`));
        if (h && h.prom > 0) pledge = parsePledge(await nseJson(`/api/corporate-pledgedata?index=equities&symbol=${q}`));
      } catch {
        failed++;
      }
      const was = old[s] || {};
      if (h) {
        Object.assign(f, { prom: h.prom, shp: h.shp });
        if (h.promChg != null) f.promChg = h.promChg;
        if (h.prom === 0) f.pledge = 0;
        else if (pledge != null) f.pledge = pledge;
        else if (was.pledge != null) f.pledge = was.pledge;
        found++;
      } else {
        for (const k of ["prom", "promChg", "pledge", "shp"]) if (was[k] != null) f[k] = was[k];
      }
      if (++done % 100 === 0) log(`  shareholding: ${done} of ${symbols.length} checked`);
      // Stop early when NSE turns every request away, and keep the old figures.
      if (failed >= 20 && found === 0) {
        next = symbols.length;
        for (const k of symbols) for (const key of ["prom", "promChg", "pledge", "shp"]) if (figs[k][key] == null && old[k]?.[key] != null) figs[k][key] = old[k][key];
      }
      await sleep(150);
    }
  };
  await Promise.all([worker(), worker()]);
  return found;
}
