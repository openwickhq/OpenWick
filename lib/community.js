// Community scripts you added from the shared library. They are kept in the data folder
// (community.json), never in the custom folder: the server imports custom indicators to check alerts
// on them, and a script from someone else must never run here, with this computer's access. Only the
// app's sandbox runs them (public/js/sandbox.js).
//
// Each entry: { id, name, kind: "indicator" | "strategy", author, version, sha256, description,
// code, addedAt, updatedAt }. `sha256` is of the code, so an update is a change of hash.

import crypto from "node:crypto";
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
