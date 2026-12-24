// Backups of your own files to a folder you choose (Settings → Backup), and restoring one.
//
// A backup is one .owbackup file: gzip'd JSON with a format name, a version, when it was made and
// the files, each with its text, size and SHA-256. Only your own files go in: the JSON files at the
// top of the data folder (charts, watchlists, drawings, layouts, alerts, journal, notes, portfolio,
// your markets, network, data-feed and phone alert settings, and the like) and the CSV files you
// imported (data/imports/). They're kept exactly as they are. Caches stay out (headlines, any
// *-cache.json, logos, downloaded market data), and so do this page's own setting (backup.json) and
// the list of indicator files you turned on (custom-trust.json), which belongs to the custom
// folder and isn't in the backup.
//
// Restoring checks every name against the same rules, so a backup can only ever write those files,
// inside the data folder. Your files as they are now are backed up first.
//
// The setting is kept in data/backup.json: { folder, auto, keep, last }.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";

export const FORMAT = "openwick-backup";
export const VERSION = 1;
export const EXT = ".owbackup";
export const DEFAULT_KEEP = 10;
export const MAX_KEEP = 100;
const MAX_FILE = 100e6; // a single file bigger than this isn't one of yours: it's skipped
const MAX_UNPACKED = 400e6; // a backup that unpacks to more than this is refused
const DAY = 86400e3;

const SKIP = new Set(["headlines.json", "backup.json", "custom-trust.json"]);
// A file you export without keys and secrets leaves these out: your own data feed keys and the phone
// alert setup, and the webhook address of each alert (which can carry a token).
const SECRET = new Set(["feeds.json", "phone.json"]);
const WEBHOOKS = new Set(["alerts.json", "screen-alerts.json"]);
// What the browser keeps for OpenWick (practice progress, theme, language, home page choices: its
// "ow." keys) travels in an exported file as this entry. It's never a file in the data folder: a
// restore hands it back to the page, which puts it in the browser.
export const BROWSER = "browser.json";
const MAX_BROWSER = 8e6;

// Only "ow." keys with text values, or null when there's nothing usable.
export function cleanBrowser(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  const out = {};
  let size = 0;
  for (const [k, v] of Object.entries(obj)) {
    if (typeof k !== "string" || !k.startsWith("ow.") || k.length > 120 || typeof v !== "string") continue;
    size += k.length + v.length;
    if (size > MAX_BROWSER) break;
    out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}
const CACHE = /-cache\.json$/;
const TOP = /^[a-z0-9][a-z0-9_-]{0,63}\.json$/;
const IMPORT = /^imports\/[A-Z0-9_]{1,40}\.csv$/;
// The file names OpenWick makes: automatic and "Back up now" ones (pruned), and the one made just
// before a restore (kept).
const MADE = /^openwick-\d{4}-\d{2}-\d{2}-\d{6}(-\d{1,3})?\.owbackup$/;
const BEFORE = /^openwick-\d{4}-\d{2}-\d{2}-\d{6}(-\d{1,3})?-before-restore\.owbackup$/;

const bad = (message, key) => Object.assign(new Error(message), { status: 400, key });
const sha = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

// True for a name a backup may hold: a relative path with forward slashes, no tricks.
export function allowedName(name) {
  if (typeof name !== "string" || name.length > 120) return false;
  if (name.includes("\\") || name.includes("\0") || name.split("/").some((p) => p === ".." || p === ".")) return false;
  if (SKIP.has(name) || CACHE.test(name)) return false;
  return TOP.test(name) || IMPORT.test(name);
}

// The full path of a name inside the data folder, or null if it would land anywhere else.
function inside(dataDir, name) {
  if (!allowedName(name)) return null;
  const root = path.resolve(dataDir);
  const full = path.resolve(root, ...name.split("/"));
  const rel = path.relative(root, full);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return null;
  return full;
}

// Your files now: [{ name, full, size }], top-level JSON first, then imported CSVs.
export function userFiles(dataDir) {
  const out = [];
  const add = (name) => {
    if (name === BROWSER) return;
    const full = inside(dataDir, name);
    if (!full) return;
    try {
      const st = fs.lstatSync(full);
      if (st.isFile() && st.size <= MAX_FILE) out.push({ name, full, size: st.size });
    } catch {
      /* gone meanwhile */
    }
  };
  const names = (d) => {
    try {
      return fs.readdirSync(d).sort();
    } catch {
      return [];
    }
  };
  for (const f of names(dataDir)) add(f);
  for (const f of names(path.join(dataDir, "imports"))) add(`imports/${f}`);
  return out;
}

// An alerts file without its webhook addresses, or the same text when it isn't a list.
function withoutWebhooks(text) {
  try {
    const list = JSON.parse(text);
    if (!Array.isArray(list)) return text;
    return JSON.stringify(list.map((a) => {
      if (!a || typeof a !== "object" || !("webhook" in a)) return a;
      const { webhook, ...rest } = a;
      return rest;
    }), null, 2);
  } catch {
    return text;
  }
}

// The backup as bytes, plus what's in it. `noKeys` leaves out keys and secrets (see SECRET);
// `browser` is what the page keeps in the browser (see BROWSER).
export function makeBundle(dataDir, { app = "", now = new Date(), noKeys = false, browser = null } = {}) {
  const files = [];
  for (const f of userFiles(dataDir)) {
    if (noKeys && SECRET.has(f.name)) continue;
    let buf;
    try {
      buf = fs.readFileSync(f.full);
    } catch {
      continue;
    }
    if (noKeys && WEBHOOKS.has(f.name)) buf = Buffer.from(withoutWebhooks(buf.toString("utf8")));
    files.push({ name: f.name, size: buf.length, sha256: sha(buf), text: buf.toString("utf8") });
  }
  const kept = cleanBrowser(browser);
  if (kept) {
    const buf = Buffer.from(JSON.stringify(kept));
    files.push({ name: BROWSER, size: buf.length, sha256: sha(buf), text: buf.toString("utf8") });
  }
  const doc = { format: FORMAT, version: VERSION, app, created: now.toISOString(), ...(noKeys ? { noKeys: true } : {}), files };
  const bytes = zlib.gzipSync(Buffer.from(JSON.stringify(doc)), { level: 9 });
  return { bytes, created: doc.created, files: files.map(({ name, size }) => ({ name, size })) };
}

// Checks a backup file's bytes. Returns { app, created, files: [{ name, size, text }] } or throws
// a message for the person (with a `key` the page translates).
export function readBundle(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 18) throw bad("This isn't an OpenWick backup file.", "not-backup");
  let doc;
  try {
    doc = JSON.parse(zlib.gunzipSync(bytes, { maxOutputLength: MAX_UNPACKED }).toString("utf8"));
  } catch (e) {
    if (e.code === "ERR_BUFFER_TOO_LARGE" || /maxOutputLength|too large/i.test(e.message)) throw bad("This backup is too large to restore.", "too-large");
    throw bad("This isn't an OpenWick backup file.", "not-backup");
  }
  if (!doc || doc.format !== FORMAT || !Array.isArray(doc.files)) throw bad("This isn't an OpenWick backup file.", "not-backup");
  if (!Number.isInteger(doc.version) || doc.version < 1 || doc.version > VERSION)
    throw bad("This backup was made by a newer OpenWick. Update OpenWick first.", "newer");
  const created = typeof doc.created === "string" && Number.isFinite(Date.parse(doc.created)) ? doc.created : null;
  const seen = new Set();
  const files = doc.files.map((f) => {
    if (!f || !allowedName(f.name) || seen.has(f.name)) throw bad(`This backup has a file OpenWick doesn't restore: ${String(f?.name).slice(0, 80)}`, "bad-name");
    seen.add(f.name);
    if (typeof f.text !== "string") throw bad("This backup is damaged.", "damaged");
    const buf = Buffer.from(f.text, "utf8");
    if (typeof f.sha256 !== "string" || f.sha256 !== sha(buf)) throw bad("This backup is damaged.", "damaged");
    if (f.name.endsWith(".json")) {
      try {
        JSON.parse(f.text);
      } catch {
        throw bad("This backup is damaged.", "damaged");
      }
    }
    return { name: f.name, size: buf.length, text: f.text };
  });
  return { app: typeof doc.app === "string" ? doc.app.slice(0, 40) : "", created, noKeys: doc.noKeys === true, files };
}

// For a file saved without keys: each alert that has none takes the webhook of the alert with the
// same id here, so restoring on the same computer keeps them.
function keepWebhooks(full, text) {
  try {
    const now = JSON.parse(fs.readFileSync(full, "utf8"));
    const list = JSON.parse(text);
    if (!Array.isArray(now) || !Array.isArray(list)) return text;
    const hooks = new Map(now.filter((a) => a && a.id && a.webhook).map((a) => [a.id, a.webhook]));
    if (!hooks.size) return text;
    return JSON.stringify(list.map((a) => (a && a.id && !a.webhook && hooks.has(a.id) ? { ...a, webhook: hooks.get(a.id) } : a)), null, 2);
  } catch {
    return text;
  }
}

// Puts a checked backup's files in place. Your own files that the backup doesn't have are removed,
// so the data folder ends up as it was when the backup was made. Nothing else is touched. A file
// saved without keys keeps your keys and secrets as they are.
export function applyBundle(dataDir, parsed) {
  const want = new Map();
  for (const f of parsed.files) {
    if (f.name === BROWSER) continue;
    const full = inside(dataDir, f.name);
    if (!full) throw bad(`This backup has a file OpenWick doesn't restore: ${f.name}`, "bad-name");
    want.set(f.name, { full, text: parsed.noKeys && WEBHOOKS.has(f.name) ? keepWebhooks(full, f.text) : f.text });
  }
  for (const { full, text } of want.values()) {
    fs.mkdirSync(path.dirname(full), { recursive: true });
    try {
      if (fs.lstatSync(full).isSymbolicLink()) fs.rmSync(full);
    } catch {
      /* not there yet */
    }
    const tmp = `${full}.${process.pid}.restore.tmp`;
    fs.writeFileSync(tmp, text);
    try {
      fs.renameSync(tmp, full);
    } catch (e) {
      if (!["EPERM", "EBUSY", "EACCES"].includes(e.code)) throw e;
      fs.writeFileSync(full, text);
      fs.rmSync(tmp, { force: true });
    }
  }
  const removed = [];
  for (const f of userFiles(dataDir)) {
    if (want.has(f.name) || (parsed.noKeys && SECRET.has(f.name))) continue;
    fs.rmSync(f.full, { force: true });
    removed.push(f.name);
  }
  return { written: [...want.keys()], removed };
}

// ---------- the folder ----------

const pad = (n) => String(n).padStart(2, "0");
export const stamp = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;

// Folders a backup must not go into: the system's own, and OpenWick's (an update replaces the app's
// folder; a backup inside the data folder would be in the next backup and lost with the folder).
function systemFolders() {
  if (process.platform === "win32") {
    const e = process.env;
    return [e.SystemRoot || e.windir || "C:\\Windows", e.ProgramFiles, e["ProgramFiles(x86)"], e.ProgramData].filter(Boolean);
  }
  const unix = ["/bin", "/boot", "/dev", "/etc", "/lib", "/lib32", "/lib64", "/libx32", "/proc", "/sbin", "/sys", "/usr", "/var", "/snap", "/srv"];
  if (process.platform === "darwin") unix.push("/System", "/Library", "/Applications", "/private", "/cores");
  return unix;
}
// The real path of p, or of its nearest existing parent with the rest added back.
const real = (p) => {
  let cur = path.resolve(p);
  const rest = [];
  for (;;) {
    try {
      return path.join(fs.realpathSync.native(cur), ...rest.reverse());
    } catch {
      const up = path.dirname(cur);
      if (up === cur) return path.resolve(p);
      rest.push(path.basename(cur));
      cur = up;
    }
  }
};
const within = (child, parent) => {
  const cmp = process.platform === "win32" || process.platform === "darwin" ? (s) => s.toLowerCase() : (s) => s;
  const rel = path.relative(cmp(parent), cmp(child));
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
};

// Checks a typed folder. Returns the cleaned absolute path, or throws a message for the person.
export function checkFolder(raw, { dataDir, appRoot } = {}) {
  let f = String(raw ?? "").trim();
  if (!f) throw bad("Choose a folder for the backups.", "no-folder");
  if (f === "~" || f.startsWith("~/") || f.startsWith("~\\")) f = path.join(os.homedir(), f.slice(1));
  if (!path.isAbsolute(f)) throw bad("Give the folder's full path.", "not-absolute");
  f = path.resolve(f);
  const r = real(f);
  if (path.dirname(r) === r) throw bad("Choose a folder, not the top of a drive.", "root");
  const system = "That's one of the system's own folders. Choose a folder of your own.";
  for (const s of systemFolders()) if (within(r, s) || within(f, s)) throw bad(system, "system");
  // Removable drives on Linux are mounted under /run/media.
  if (r === "/run" || (r.startsWith("/run/") && !r.startsWith("/run/media/"))) throw bad(system, "system");
  if (dataDir && within(r, real(dataDir))) throw bad("That's OpenWick's data folder. Choose a folder outside it.", "data-folder");
  if (appRoot && within(r, real(appRoot))) throw bad("That's inside OpenWick's own folder, which an update replaces. Choose another folder.", "app-folder");
  return f;
}

// Makes the folder if needed and checks OpenWick can write there.
export function prepareFolder(folder) {
  try {
    fs.mkdirSync(folder, { recursive: true });
    if (!fs.statSync(folder).isDirectory()) throw new Error("not a folder");
    const probe = path.join(folder, `.openwick-${process.pid}-${Date.now()}.tmp`);
    fs.writeFileSync(probe, "");
    fs.rmSync(probe, { force: true });
  } catch {
    throw bad("OpenWick can't write to that folder.", "not-writable");
  }
}

// The backups in a folder, newest first: [{ file, size, at, before }].
export function listBackups(folder) {
  let names = [];
  try {
    names = fs.readdirSync(folder);
  } catch {
    return [];
  }
  const out = [];
  for (const file of names) {
    if (!file.endsWith(EXT) || file.startsWith(".")) continue;
    try {
      const st = fs.statSync(path.join(folder, file));
      if (st.isFile()) out.push({ file, size: st.size, at: st.mtime.toISOString(), before: BEFORE.test(file) });
    } catch {
      /* gone meanwhile */
    }
  }
  return out.sort((a, b) => b.at.localeCompare(a.at) || b.file.localeCompare(a.file));
}

const cleanKeep = (k) => Math.max(1, Math.min(MAX_KEEP, Math.round(Number(k)) || DEFAULT_KEEP));

// Keeps the newest `keep` backups OpenWick made in the folder and deletes the older ones. Backups made
// before a restore, and any other file, are left alone. Returns the deleted names.
export function prune(folder, keep) {
  let names = [];
  try {
    names = fs.readdirSync(folder).filter((f) => MADE.test(f));
  } catch {
    return [];
  }
  // The name starts with the date and time, so newest first is reverse name order.
  names.sort((a, b) => (a < b ? 1 : a > b ? -1 : 0));
  const gone = names.slice(cleanKeep(keep));
  for (const f of gone) fs.rmSync(path.join(folder, f), { force: true });
  return gone;
}

// Writes a backup into the folder. Returns { file, size, at, files }.
export function writeBackup(dataDir, folder, { app = "", now = new Date(), before = false } = {}) {
  prepareFolder(folder);
  const b = makeBundle(dataDir, { app, now });
  const base = `openwick-${stamp(now)}`;
  let file;
  for (let i = 1; i < 1000; i++) {
    file = `${base}${i > 1 ? `-${i}` : ""}${before ? "-before-restore" : ""}${EXT}`;
    if (!fs.existsSync(path.join(folder, file))) break;
  }
  const full = path.join(folder, file);
  fs.writeFileSync(`${full}.tmp`, b.bytes);
  fs.renameSync(`${full}.tmp`, full);
  return { file, size: b.bytes.length, at: b.created, files: b.files };
}

// ---------- the running service (server.js) ----------

export function createBackups({ dataDir, appRoot, version = "", onRestored = () => {}, log = () => {} }) {
  const file = path.join(dataDir, "backup.json");
  const read = () => {
    try {
      const s = JSON.parse(fs.readFileSync(file, "utf8"));
      return { folder: typeof s.folder === "string" ? s.folder : "", auto: s.auto === true, keep: cleanKeep(s.keep), last: s.last && typeof s.last === "object" ? s.last : null };
    } catch {
      return { folder: "", auto: false, keep: DEFAULT_KEEP, last: null };
    }
  };
  const save = (s) => {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(s, null, 2));
    fs.renameSync(`${file}.tmp`, file);
  };
  let timer = null;
  let running = false;

  const state = () => {
    const s = read();
    return { ...s, backups: s.folder ? listBackups(s.folder).slice(0, 50) : [] };
  };

  function update(patch = {}) {
    const s = read();
    if ("folder" in patch) {
      const raw = String(patch.folder ?? "").trim();
      if (!raw) s.folder = "";
      else {
        s.folder = checkFolder(raw, { dataDir, appRoot });
        prepareFolder(s.folder);
      }
    }
    if ("auto" in patch) s.auto = patch.auto === true;
    if ("keep" in patch) s.keep = cleanKeep(patch.keep);
    if (s.auto && !s.folder) throw bad("Choose a folder for the backups.", "no-folder");
    save(s);
    schedule();
    return state();
  }

  // One backup now, into the chosen folder, then the old ones beyond `keep` are deleted.
  function runNow({ before = false } = {}) {
    const s = read();
    if (!s.folder) throw bad("Choose a folder for the backups.", "no-folder");
    if (running) throw Object.assign(new Error("A backup is already being made."), { status: 409, key: "busy" });
    running = true;
    try {
      const folder = checkFolder(s.folder, { dataDir, appRoot });
      const r = writeBackup(dataDir, folder, { app: version, before });
      if (!before) prune(folder, s.keep);
      const fresh = read();
      fresh.last = { at: r.at, file: r.file, size: r.size, files: r.files.length };
      save(fresh);
      return r;
    } catch (e) {
      const fresh = read();
      fresh.last = { ...(fresh.last || {}), error: e.message, errorAt: new Date().toISOString() };
      save(fresh);
      throw e;
    } finally {
      running = false;
    }
  }

  // The bytes of a backup: one in the folder by name, or one sent from the page (base64).
  function source({ file: name, data } = {}) {
    if (typeof data === "string" && data) return Buffer.from(data, "base64");
    const s = read();
    if (!s.folder || typeof name !== "string" || path.basename(name) !== name || !name.endsWith(EXT))
      throw bad("Pick a backup file.", "no-file");
    try {
      return fs.readFileSync(path.join(s.folder, name));
    } catch {
      throw bad("That backup isn't in the folder any more.", "missing");
    }
  }

  function inspect(body) {
    const p = readBundle(source(body));
    return { app: p.app, created: p.created, noKeys: p.noKeys, files: p.files.map(({ name, size }) => ({ name, size })) };
  }

  // One file to download, with or without your keys and secrets.
  function exportFile({ keys = false, browser = null } = {}) {
    return makeBundle(dataDir, { app: version, noKeys: !keys, browser });
  }

  // Restores a backup: checked first, then your files now are backed up (into the folder, or the
  // data folder's backup-before-restore.owbackup when there's no folder or it can't be reached),
  // then replaced.
  function restore(body) {
    const p = readBundle(source(body));
    let safety = null;
    if (read().folder) {
      try {
        safety = runNow({ before: true });
      } catch {
        /* the folder can't be reached (a drive unplugged): the data folder has room for one */
      }
    }
    if (!safety) {
      const b = makeBundle(dataDir, { app: version });
      const full = path.join(dataDir, `backup-before-restore${EXT}`);
      fs.writeFileSync(`${full}.tmp`, b.bytes);
      fs.renameSync(`${full}.tmp`, full);
      safety = { file: full, size: b.bytes.length, at: b.created };
    }
    const r = applyBundle(dataDir, p);
    const kept = p.files.find((f) => f.name === BROWSER);
    let browser = null;
    try {
      browser = kept ? cleanBrowser(JSON.parse(kept.text)) : null;
    } catch {
      /* checked as JSON already */
    }
    // backup.json isn't in a backup, so the folder and schedule stay as they are.
    onRestored(r);
    log(`Restored a backup from ${p.created || "an unknown date"} (${r.written.length} files).`);
    return { ...r, created: p.created, before: safety, browser };
  }

  // The daily backup: checked every hour while it's on; runs when the last one is a day old.
  function due() {
    const s = read();
    if (!s.auto || !s.folder || running) return false;
    const last = Date.parse(s.last?.at || "");
    if (Number.isFinite(last) && Date.now() - last < DAY - 5 * 60e3) return false;
    const tried = Date.parse(s.last?.errorAt || "");
    if (Number.isFinite(tried) && Date.now() - tried < 3600e3 - 60e3) return false;
    return true;
  }
  function tick() {
    if (!due()) return;
    try {
      log(`Backed up your data to ${runNow().file}.`);
    } catch (e) {
      log(`The daily backup failed: ${e.message}`);
    }
  }
  function stop() {
    clearTimeout(timer);
    clearInterval(timer);
    timer = null;
  }
  function schedule() {
    stop();
    if (!read().auto) return;
    timer = setTimeout(() => {
      tick();
      timer = setInterval(tick, 3600e3);
      timer.unref?.();
    }, 2 * 60e3);
    timer.unref?.();
  }

  return { state, update, runNow, inspect, restore, exportFile, schedule, stop, tick, due };
}

// The HTTP side, for server.js: answers /api/backup… and returns true, or returns false. Errors
// carry a `key` the page translates.
export async function backupApi(svc, p, req, res, { readBody, send }) {
  if (!p.startsWith("/api/backup")) return false;
  try {
    if (p === "/api/backup" && req.method === "GET") return send(res, 200, svc.state()), true;
    if (p === "/api/backup" && req.method === "PUT") return send(res, 200, svc.update(await readBody(req))), true;
    if (p === "/api/backup/run" && req.method === "POST") {
      const made = svc.runNow();
      return send(res, 200, { ...svc.state(), made }), true;
    }
    if (p === "/api/backup/export" && (req.method === "GET" || req.method === "POST")) {
      const body = req.method === "POST" ? await readBody(req, 20e6) : {};
      const keys = req.method === "POST" ? body.keys === true : new URL(req.url, "http://x").searchParams.get("keys") === "1";
      const b = svc.exportFile({ keys, browser: body.browser });
      return send(res, 200, b.bytes, { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="openwick-${stamp(new Date(b.created)).slice(0, 10)}${EXT}"` }), true;
    }
    if (p === "/api/backup/inspect" && req.method === "POST") return send(res, 200, svc.inspect(await readBody(req, 200e6))), true;
    if (p === "/api/backup/restore" && req.method === "POST") return send(res, 200, svc.restore(await readBody(req, 200e6))), true;
  } catch (e) {
    return send(res, e.status >= 400 && e.status < 600 ? e.status : 500, { error: e.message, key: e.key || "" }), true;
  }
  return false;
}
