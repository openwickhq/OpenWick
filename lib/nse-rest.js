// India beyond the NIFTY 500: the screener's "All NSE stocks" list.
//
// The list (every NSE main-board stock, with its sector and share count) ships in
// lib/universe/nse-all.json, built by `node scripts/update-lists.js --nse-all`; its first entries are
// the NIFTY 500, whose figures the app already has. Company figures for the rest (about 2,000) are
// Yahoo's data, so they aren't shipped: they download in the background the first time the list is
// opened, with promoter holding and pledges from NSE, into data/markets/in-rest-fundamentals.json,
// and refresh when the list is opened a week or more later.
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./store.js";
import { listPath } from "./list-files.js";
import { fetchFundamentals, lacksRevenue } from "./fund-fetch.js";
import { addHoldings } from "./nse-holdings.js";

const FILE = path.join(DATA_DIR, "markets", "in-rest-fundamentals.json");
const REFRESH_DAYS = 7;

const readJson = (f, fallback) => {
  try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return fallback; }
};
const writeJson = (f, v) => {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(`${f}.tmp`, JSON.stringify(v));
  fs.renameSync(`${f}.tmp`, f);
};

let list = null;
// { updated, nifty, items: [{ s, n, i, sh }], rest: the items after the NIFTY 500 }
export function allList() {
  // Read again while it's missing or empty (the list builder may have just written it).
  if (!list?.items.length) {
    const j = readJson(listPath("nse-all.json"), { items: [] });
    list = { ...j, rest: j.items.slice(j.nifty || 0) };
  }
  return list;
}

let figs = null;
export function fundamentals() {
  if (!figs) figs = readJson(FILE, { updated: null, items: {} });
  return figs;
}
const ageDays = () => {
  const f = fundamentals();
  if (!Object.keys(f.items).length || lacksRevenue(f.items)) return Infinity;
  const d = Date.parse(f.updated || "");
  return Number.isFinite(d) ? (Date.now() - d) / 86400e3 : Infinity;
};

export const status = { running: false, done: 0, total: 0, stage: "", lastError: null };
let log = () => {};
export const setLog = (f) => (log = f);

// Yahoo's figures, 4 at a time, shown as they come (every 20 seconds); then NSE's shareholding.
async function download() {
  if (status.running) return;
  const rest = allList().rest;
  if (!rest.length) return;
  Object.assign(status, { running: true, done: 0, total: rest.length, stage: "figures", lastError: null });
  log(`All NSE stocks: downloading company figures for ${rest.length} companies in the background…`);
  const old = fundamentals().items;
  const out = {};
  let next = 0, found = 0, lastShow = Date.now();
  try {
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (next < rest.length) {
        const x = rest[next++];
        const f = await fetchFundamentals(`${x.s}.NS`).catch(() => null);
        // Figures reported in another currency are left out rather than shown wrong.
        if (f && (!f.cur || f.cur === "INR")) { out[x.s] = f; found++; } else if (old[x.s]) out[x.s] = old[x.s];
        status.done++;
        if (Date.now() - lastShow > 20e3) {
          lastShow = Date.now();
          figs = { updated: fundamentals().updated, partial: true, items: { ...old, ...out } };
        }
      }
    }));
    figs = { updated: fundamentals().updated, partial: true, items: { ...old, ...out } };
    status.stage = "shareholding";
    try {
      await addHoldings(out, old);
    } catch (e) {
      log(`All NSE stocks: shareholding not updated (${e.message}).`);
    }
    const saved = { updated: new Date().toISOString().slice(0, 10), source: "Yahoo fundamentals-timeseries, NSE shareholding filings", items: out };
    writeJson(FILE, saved);
    figs = saved;
    log(`All NSE stocks: company figures saved for ${found} of ${rest.length} companies.`);
  } catch (e) {
    status.lastError = e.message;
    log(`All NSE stocks: company figures not downloaded (${e.message}).`);
  } finally {
    Object.assign(status, { running: false, stage: "" });
  }
}

// Called whenever the list is opened.
export function touch() {
  if (process.env.OW_OFFLINE === "1") return;
  if (ageDays() >= REFRESH_DAYS) download();
}
