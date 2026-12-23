// Your transactions, saved in data/ledger.json: accounts (one per broker, or as you like), every buy,
// sell, dividend, split, fee, deposit and withdrawal, the splits found in the price data, and the
// files imported. The portfolio page can work from these instead of a holdings snapshot
// (data/portfolio.json `mode: "transactions"`): /api/portfolio then gives the holdings worked out from
// them, in the same shape as a snapshot's, so everything that reads the portfolio keeps working.

import * as store from "./store.js";
import { SIDES, holdingsOf, splitList, splitFactor } from "../public/lib/ledger.js";

const EMPTY = { accounts: [], txns: [], splits: {}, settings: { autoSplits: true }, imports: [] };
const str = (v, n) => String(v ?? "").slice(0, n);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[A-Za-z0-9_-]{1,24}$/;
const bad = (message) => Object.assign(new Error(message), { status: 400 });

export function load() {
  const d = store.read("ledger", null);
  return d ? { ...EMPTY, ...d, settings: { ...EMPTY.settings, ...(d.settings || {}) } } : structuredClone(EMPTY);
}

// Keeps only the fields the ledger uses, with sane types and sizes.
export function clean(doc) {
  if (!doc || !Array.isArray(doc.txns)) throw bad("Send { accounts: [...], txns: [...] }");
  const accounts = (Array.isArray(doc.accounts) ? doc.accounts : []).slice(0, 200).filter((a) => a && ID.test(String(a.id)))
    .map((a) => ({ id: String(a.id), name: str(a.name, 60).trim() || String(a.id), broker: str(a.broker, 12) }));
  const ids = new Set(accounts.map((a) => a.id));
  let n = 0;
  const txns = doc.txns.slice(0, 100000).map((t) => {
    const side = SIDES.includes(t?.side) ? t.side : null;
    if (!side || !DATE.test(String(t.date))) return null;
    const out = {
      id: ID.test(String(t.id || "")) ? String(t.id) : `t${Date.now().toString(36)}${(n++).toString(36)}`,
      date: String(t.date),
      account: ids.has(String(t.account)) ? String(t.account) : accounts[0]?.id || "",
      symbol: str(t.symbol, 40).toUpperCase().trim(),
      side,
      currency: str(t.currency, 5).toUpperCase().replace(/[^A-Z]/g, ""),
    };
    if (side === "buy" || side === "sell") {
      out.qty = Math.abs(num(t.qty));
      out.price = Math.abs(num(t.price));
      if (!(out.qty > 0 && out.price > 0) || !out.symbol) return null;
    } else if (side === "split") {
      if (!splitFactor(t.ratio) || !out.symbol) return null;
      out.ratio = str(t.ratio, 20).replace(/\s+/g, "");
    } else {
      out.amount = Math.abs(num(t.amount));
      if (!(out.amount > 0) || (side === "dividend" && !out.symbol)) return null;
    }
    const fees = Math.abs(num(t.fees));
    if (fees) out.fees = fees;
    if (t.note) out.note = str(t.note, 500);
    if (t.ref) out.ref = str(t.ref, 60);
    if (t.imp) out.imp = str(t.imp, 24);
    return out;
  }).filter(Boolean);
  const splits = {};
  for (const [sym, list] of Object.entries(doc.splits && typeof doc.splits === "object" ? doc.splits : {}).slice(0, 5000)) {
    const l = (Array.isArray(list) ? list : []).filter((s) => s && DATE.test(String(s.date)) && splitFactor(s.ratio)).slice(0, 50).map((s) => ({ date: String(s.date), ratio: str(s.ratio, 20) }));
    if (l.length) splits[str(sym, 40).toUpperCase()] = l;
  }
  const s = doc.settings || {};
  const imports = (Array.isArray(doc.imports) ? doc.imports : []).slice(-100).map((x) => ({
    id: str(x.id, 24), name: str(x.name, 120), broker: str(x.broker, 12), account: str(x.account, 24), added: num(x.added), at: str(x.at, 30),
  }));
  return { accounts, txns, splits, settings: { autoSplits: s.autoSplits !== false }, imports, updated: new Date().toISOString() };
}

export function save(doc) {
  const out = clean(doc);
  store.write("ledger", out);
  return out;
}

// The splits to apply: split rows, and the price data's unless turned off (a broker file that
// already shows quantities after each split).
export const splitsOf = (doc) => splitList(doc.txns, doc.settings?.autoSplits === false ? {} : doc.splits);

// What /api/portfolio gives: the saved snapshot, or in transactions mode the holdings worked out from
// the ledger in the snapshot's shape ({ symbol, qty, avg }). The snapshot stays saved underneath, so
// switching back shows it again.
export function portfolioView(saved, doc = null) {
  const pf = saved || { holdings: [], source: null };
  if (pf.mode !== "transactions") return pf;
  const d = doc || load();
  return {
    ...pf,
    holdings: holdingsOf(d.txns, { splits: splitsOf(d) }),
    source: "transactions",
    realised: 0,
    snapshotCount: (pf.holdings || []).length,
    updated: d.updated || pf.updated,
  };
}

// Saves the snapshot (from a PUT /api/portfolio) and keeps the chosen mode.
export function saveSnapshot(b) {
  if (!Array.isArray(b?.holdings)) throw bad("Send { holdings: [...] }");
  const prev = store.read("portfolio", {});
  const holdings = b.holdings.slice(0, 2000).map((h) => ({
    symbol: String(h.symbol || "").toUpperCase().slice(0, 40),
    qty: Number(h.qty) || 0,
    avg: Number(h.avg) || 0,
    ...(h.sector ? { sector: String(h.sector).slice(0, 80) } : {}),
  })).filter((h) => h.symbol && h.qty);
  const out = { holdings, source: b.source ? String(b.source).slice(0, 200) : null, realised: Number(b.realised) || 0, updated: new Date().toISOString(), ...(prev.mode ? { mode: prev.mode } : {}) };
  store.write("portfolio", out);
  return portfolioView(out);
}

// "snapshot" (the imported or typed-in holdings) or "transactions" (worked out from the ledger).
export function setMode(mode) {
  if (!["snapshot", "transactions"].includes(mode)) throw bad('Use "snapshot" or "transactions"');
  const prev = store.read("portfolio", { holdings: [], source: null });
  const out = { ...prev, mode };
  if (mode === "snapshot") delete out.mode;
  store.write("portfolio", out);
  return portfolioView(out);
}
