// Community scripts you added from the shared library. They are kept in the data folder
// (community.json), never in the custom folder: the server imports custom indicators to check alerts
// on them, and a script from someone else must never run here, with this computer's access. Only the
// app's sandbox runs them (public/js/sandbox.js).
//
// Each entry: { id, name, kind: "indicator" | "strategy", author, version, sha256, description,
// code, addedAt, updatedAt }. `sha256` is of the code, so an update is a change of hash.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import * as store from "./store.js";
import { scriptProblems, cleanText, cleanId } from "../public/lib/script-check.js";

const FILE = "community";
const bad = (message, status = 400) => Object.assign(new Error(message), { status });
export const sha256 = (code) => crypto.createHash("sha256").update(code, "utf8").digest("hex");

const read = () => {
  const v = store.read(FILE, { scripts: {} });
  return v && typeof v.scripts === "object" && v.scripts ? v : { scripts: {} };
};

// Every script you added, newest first. Entries are checked again as they are read: the file can
// also come back from a backup, which doesn't pass through add().
export function list() {
  return Object.values(read().scripts)
    .filter((e) => e && cleanId(e.id) && !scriptProblems(e.code).length)
    .map((e) => ({
      ...e,
      name: cleanText(e.name, 60) || e.id,
      kind: e.kind === "strategy" ? "strategy" : "indicator",
      author: cleanText(e.author, 39).replace(/[^A-Za-z0-9-]/g, ""),
      description: cleanText(e.description, 600, { lines: true }),
      sha256: sha256(e.code),
    }))
    .sort((a, b) => String(b.addedAt).localeCompare(String(a.addedAt)));
}
export const get = (id) => read().scripts[id] || null;

// Adds a script, or replaces the one with its id (an update). `entry` is the library's description of
// it; the code must hash to entry.sha256 when that is given, and pass the sandbox's checks.
export function add(entry, code, now = new Date()) {
  const id = cleanId(entry?.id);
  if (!id) throw bad("A community script needs an id of lowercase letters, digits and dashes");
  code = String(code ?? "");
  const problems = scriptProblems(code);
  if (problems.length) throw bad(problems.join(" "));
  const hash = sha256(code);
  if (entry.sha256 && entry.sha256 !== hash) throw bad("The script's code doesn't match the library's fingerprint, so it wasn't added");
  const data = read();
  const old = data.scripts[id];
  data.scripts[id] = {
    id,
    name: cleanText(entry.name, 60) || id,
    kind: entry.kind === "strategy" ? "strategy" : "indicator",
    author: cleanText(entry.author, 39).replace(/[^A-Za-z0-9-]/g, "") || "",
    version: Number.isInteger(entry.version) && entry.version > 0 ? entry.version : 1,
    sha256: hash,
    description: cleanText(entry.description, 600, { lines: true }),
    code,
    addedAt: old?.addedAt || now.toISOString(),
    updatedAt: now.toISOString(),
  };
  store.write(FILE, data);
  return data.scripts[id];
}

export function remove(id) {
  const data = read();
  if (!data.scripts[id]) return false;
  delete data.scripts[id];
  store.write(FILE, data);
  return true;
}

// ---------- the library ----------
// The community library is a public GitHub repository: index.json lists the scripts, scripts/<id>.js
// holds each one. OW_COMMUNITY_URL points elsewhere: another address on an approved host (a fork), or a
// folder on this computer laid out the same way (for testing a copy of the library).
const DEFAULT_BASE = "https://raw.githubusercontent.com/openwickhq/community-scripts/main";
export const libraryBase = () => (process.env.OW_COMMUNITY_URL || DEFAULT_BASE).replace(/\/+$/, "");
const INDEX_FRESH = 60 * 60e3; // asked again after an hour
const INDEX_KEEP = 7 * 86400e3; // an older copy is shown (marked) while the library can't be reached
const CACHE = "community-index-cache";

async function getText(url) {
  if (path.isAbsolute(url)) return fs.promises.readFile(url, "utf8");
  const res = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { "User-Agent": "OpenWick" } });
  if (!res.ok) throw new Error(`The community library answered HTTP ${res.status}`);
  return res.text();
}

const ISO = /^\d{4}-\d{2}-\d{2}(T[\d:.]+Z)?$/;
const int = (v, max = 1e9) => (Number.isInteger(v) && v >= 0 && v <= max ? v : 0);
const pct = (v) => (Number.isFinite(v) && Math.abs(v) < 1e6 ? Math.round(v * 100) / 100 : null);

// One script as the library lists it, kept to plain values.
export function cleanEntry(e) {
  const id = cleanId(e?.id);
  if (!id || !/^[0-9a-f]{64}$/.test(String(e.sha256 || ""))) return null;
  const s = e.stats && typeof e.stats === "object" ? e.stats : null;
  return {
    id,
    name: cleanText(e.name, 60) || id,
    kind: e.kind === "strategy" ? "strategy" : "indicator",
    author: cleanText(e.author, 39).replace(/[^A-Za-z0-9-]/g, ""),
    version: int(e.version, 1e6) || 1,
    sha256: e.sha256,
    description: cleanText(e.description, 600, { lines: true }),
    tags: (Array.isArray(e.tags) ? e.tags : []).slice(0, 6).map((t) => cleanText(t, 20).toLowerCase()).filter(Boolean),
    created: ISO.test(e.created || "") ? e.created : null,
    updated: ISO.test(e.updated || "") ? e.updated : null,
    likes: int(e.likes),
    issue: int(e.issue) || null,
    lines: int(e.lines, 1e5) || null,
    // A strategy's results on the library's fixed test data, worked out when it was published.
    stats: s ? {
      data: cleanText(s.data, 60),
      netPct: pct(s.netPct),
      trades: int(s.trades, 1e7),
      winPct: pct(s.winPct),
      maxDrawdownPct: pct(s.maxDrawdownPct),
      profitFactor: pct(s.profitFactor),
    } : null,
  };
}

// The library's list: { scripts, fetchedAt, stale?, error?, base }. Kept for an hour; while the library
// can't be reached, the last copy (up to a week old) is shown with `stale` and the error.
export async function library({ fetcher = getText, now = Date.now(), force = false } = {}) {
  const base = libraryBase();
  const cached = store.read(CACHE, null);
  const usable = cached && cached.base === base && Array.isArray(cached.scripts);
  if (usable && !force && now - cached.at < INDEX_FRESH) return { scripts: cached.scripts, fetchedAt: cached.at, base };
  try {
    const raw = JSON.parse(await fetcher(`${base}/index.json`));
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.scripts) ? raw.scripts : null;
    if (!list) throw new Error("The community library's index isn't in the expected form");
    const seen = new Set();
    const scripts = list.map(cleanEntry).filter((e) => e && !seen.has(e.id) && seen.add(e.id)).slice(0, 5000);
    store.write(CACHE, { base, at: now, scripts });
    return { scripts, fetchedAt: now, base };
  } catch (e) {
    if (usable && now - cached.at < INDEX_KEEP) return { scripts: cached.scripts, fetchedAt: cached.at, stale: true, error: e.message, base };
    return { scripts: [], fetchedAt: null, error: e.message, base };
  }
}

// A library script's code, checked against its fingerprint in the index (kept in memory by hash).
const codeCache = new Map();
export async function libraryCode(id, { fetcher = getText, lib = null } = {}) {
  const entry = (lib || (await library({ fetcher }))).scripts.find((e) => e.id === id);
  if (!entry) throw bad("That script isn't in the community library", 404);
  if (codeCache.has(entry.sha256)) return { entry, code: codeCache.get(entry.sha256) };
  const code = await fetcher(`${libraryBase()}/scripts/${id}.js`);
  if (sha256(code) !== entry.sha256) throw bad("The script's code doesn't match the library's fingerprint, so it wasn't used", 502);
  const problems = scriptProblems(code);
  if (problems.length) throw bad(problems.join(" "), 502);
  codeCache.set(entry.sha256, code);
  while (codeCache.size > 50) codeCache.delete(codeCache.keys().next().value);
  return { entry, code };
}

// Adds a library script (or updates the one you have) with the code the library lists.
export async function install(id, opts = {}) {
  const { entry, code } = await libraryCode(id, opts);
  return add(entry, code);
}
