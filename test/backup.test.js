// Backups to a folder you choose, and restoring one (lib/backup.js).
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { allowedName, cleanBrowser, makeBundle, readBundle, applyBundle, userFiles, prune, writeBackup, checkFolder, listBackups, createBackups, stamp } from "../lib/backup.js";

// macOS keeps its temp folder in /private/var, which checkFolder rightly refuses, so the folders
// there go under the home folder. All of them are removed at the end.
const ROOT = fs.mkdtempSync(path.join(process.platform === "darwin" ? os.homedir() : os.tmpdir(), ".ow-backup-test-"));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
const tmp = (p) => fs.mkdtempSync(path.join(ROOT, `${p}-`));
const put = (dir, name, text) => {
  fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
  fs.writeFileSync(path.join(dir, name), text);
};
const sha = (t) => crypto.createHash("sha256").update(Buffer.from(t, "utf8")).digest("hex");
// A hand-made backup file, for the checks a real one would never fail.
const pack = (doc) => zlib.gzipSync(Buffer.from(JSON.stringify(doc)));
const entry = (name, text) => ({ name, size: Buffer.byteLength(text), sha256: sha(text), text });
const doc = (files, extra = {}) => ({ format: "openwick-backup", version: 1, app: "0.5.1", created: "2026-12-24T10:00:00.000Z", files, ...extra });
const PHONE = JSON.stringify({ topic: "secret-topic-123", token: "abc" }, null, 2);

function dataFolder({ withSetting = false } = {}) {
  const d = tmp("data");
  put(d, "state.json", JSON.stringify({ watchlists: { Main: ["AAPL", "BTCUSDT"] } }));
  put(d, "journal.json", JSON.stringify({ fills: [1, 2, 3] }));
  put(d, "notes.json", JSON.stringify({ notes: [{ id: "a", text: "x" }] }));
  put(d, "ledger.json", JSON.stringify({ rows: [] }));
  put(d, "networth.json", JSON.stringify({ items: [] }));
  put(d, "phone.json", PHONE);
  put(d, "imports/MY_DATA.csv", "time,open,high,low,close\n1,1,1,1,1\n");
  // Not yours, or not for a backup:
  put(d, "headlines.json", "{}");
  put(d, "dividends-cache.json", "{}");
  put(d, "custom-trust.json", JSON.stringify({ files: [] }));
  put(d, "server.log", "log");
  put(d, "state.json.123.tmp", "{}");
  put(d, "logos/index.json", "{}");
  put(d, "markets/used.json", "{}");
  if (withSetting) put(d, "backup.json", JSON.stringify({ folder: "/x" }));
  return d;
}
const MINE = ["journal.json", "ledger.json", "networth.json", "notes.json", "phone.json", "state.json", "imports/MY_DATA.csv"];

test("only your own files go into a backup, exactly as they are", () => {
  const d = dataFolder({ withSetting: true });
  assert.deepEqual(userFiles(d).map((f) => f.name), MINE);
  const b = makeBundle(d, { app: "0.5.1", now: new Date("2026-12-24T10:00:00Z") });
  const back = readBundle(b.bytes);
  assert.equal(back.app, "0.5.1");
  assert.equal(back.created, "2026-12-24T10:00:00.000Z");
  assert.deepEqual(back.files.map((f) => f.name), MINE);
  assert.equal(back.files.find((f) => f.name === "phone.json").text, PHONE, "alert secrets kept as they are");
});

test("names with path tricks or unknown kinds are refused", () => {
  for (const n of ["state.json", "alert-log.json", "screen-alerts.json", "phone.json", "imports/ABC_1.csv"]) assert.ok(allowedName(n), n);
  for (const n of ["../state.json", "imports/../state.json", "/etc/passwd", "C:\\x.json", "imports\\A.csv", "logos/index.json", "markets/used.json",
    "headlines.json", "dividends-cache.json", "backup.json", "custom-trust.json", "state.js", "State.JSON", ".hidden.json", "imports/a.csv",
    "imports/A.csv/../../x.json", "sub/dir/state.json", "./state.json", "state.json\0", "", null, 7, "a".repeat(200) + ".json"])
    assert.ok(!allowedName(n), String(n));
});

test("a backup with a path trick, a changed file or the wrong format is refused", () => {
  const ok = entry("state.json", '{"a":1}');
  assert.equal(readBundle(pack(doc([ok]))).files.length, 1);
  assert.throws(() => readBundle(pack(doc([ok, entry("../../outside.json", "{}")]))), (e) => e.key === "bad-name");
  assert.throws(() => readBundle(pack(doc([entry("imports/../../x.csv", "a")]))), (e) => e.key === "bad-name");
  assert.throws(() => readBundle(pack(doc([entry("/tmp/abs.json", "{}")]))), (e) => e.key === "bad-name");
  assert.throws(() => readBundle(pack(doc([ok, ok]))), (e) => e.key === "bad-name", "the same name twice");
  assert.throws(() => readBundle(pack(doc([{ ...ok, text: '{"a":2}' }]))), (e) => e.key === "damaged", "text doesn't match its hash");
  assert.throws(() => readBundle(pack(doc([entry("notes.json", "not json")]))), (e) => e.key === "damaged");
  assert.throws(() => readBundle(pack(doc([ok], { version: 2 }))), (e) => e.key === "newer");
  assert.throws(() => readBundle(pack(doc([ok], { format: "other" }))), (e) => e.key === "not-backup");
  assert.throws(() => readBundle(Buffer.from("plain text, not gzip at all")), (e) => e.key === "not-backup");
  assert.throws(() => readBundle(pack({ hello: 1 })), (e) => e.key === "not-backup");
});

test("restore writes only inside the data folder and puts the folder back as it was", () => {
  const d = dataFolder({ withSetting: true });
  const saved = readBundle(makeBundle(d).bytes);
  // Things change after the backup: a file edited, one added, one removed.
  put(d, "state.json", JSON.stringify({ watchlists: { Main: [] } }));
  put(d, "portfolio.json", JSON.stringify({ holdings: [] }));
  put(d, "phone.json", "{}");
  put(d, "imports/OTHER.csv", "x");
  fs.rmSync(path.join(d, "notes.json"));
  const r = applyBundle(d, saved);
  assert.deepEqual(r.removed.sort(), ["imports/OTHER.csv", "portfolio.json"]);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, "state.json"), "utf8")).watchlists.Main, ["AAPL", "BTCUSDT"]);
  assert.equal(fs.readFileSync(path.join(d, "phone.json"), "utf8"), PHONE);
  assert.ok(fs.existsSync(path.join(d, "notes.json")));
  // Caches and this page's own setting are left alone.
  for (const f of ["headlines.json", "dividends-cache.json", "backup.json", "custom-trust.json", "logos/index.json", "server.log"])
    assert.ok(fs.existsSync(path.join(d, f)), f);
  // A forged parsed bundle that skipped readBundle still can't leave the folder.
  const outside = path.join(path.dirname(d), `escape-${process.pid}.json`);
  assert.throws(() => applyBundle(d, { files: [{ name: `../${path.basename(outside)}`, text: "{}" }] }), (e) => e.key === "bad-name");
  assert.ok(!fs.existsSync(outside));
});

test("pruning keeps the newest backups OpenWick made and nothing else is touched", () => {
  const f = tmp("folder");
  const names = [];
  for (let i = 1; i <= 7; i++) names.push(`openwick-2026-12-${String(i).padStart(2, "0")}-120000.owbackup`);
  for (const n of names) put(f, n, "x");
  put(f, "openwick-2026-11-01-120000-before-restore.owbackup", "x");
  put(f, "my-notes.txt", "keep me");
  put(f, "holiday.owbackup", "someone else's");
  assert.deepEqual(prune(f, 3).sort(), names.slice(0, 4));
  assert.deepEqual(fs.readdirSync(f).sort(), ["holiday.owbackup", "my-notes.txt", "openwick-2026-11-01-120000-before-restore.owbackup", ...names.slice(4)].sort());
  assert.equal(prune(f, 0).length, 0, "keep 0 means the default, never none");
});

test("two backups in the same second get different names", () => {
  const d = dataFolder(), f = tmp("folder");
  const now = new Date(2026, 11, 24, 9, 5, 7);
  const a = writeBackup(d, f, { now });
  const b = writeBackup(d, f, { now });
  assert.equal(a.file, `openwick-${stamp(now)}.owbackup`);
  assert.equal(a.file, "openwick-2026-12-24-090507.owbackup");
  assert.equal(b.file, "openwick-2026-12-24-090507-2.owbackup");
  assert.equal(listBackups(f).length, 2);
  assert.ok(readBundle(fs.readFileSync(path.join(f, b.file))).files.length > 0);
});

test("the folder must be a full path of your own, outside OpenWick's folders", () => {
  const d = dataFolder(), app = tmp("app");
  const ok = path.join(tmp("home"), "Dropbox", "OpenWick");
  assert.equal(checkFolder(ok, { dataDir: d, appRoot: app }), ok);
  const key = (f) => {
    try {
      checkFolder(f, { dataDir: d, appRoot: app });
      return "ok";
    } catch (e) {
      return e.key;
    }
  };
  assert.equal(key(""), "no-folder");
  assert.equal(key("backups"), "not-absolute");
  assert.equal(key("./backups"), "not-absolute");
  assert.equal(key(d), "data-folder");
  assert.equal(key(path.join(d, "imports")), "data-folder");
  assert.equal(key(path.join(d, "..", path.basename(d), "x")), "data-folder");
  assert.equal(key(path.join(app, "backups")), "app-folder");
  if (process.platform !== "win32") {
    assert.equal(key("/"), "root");
    assert.equal(key("/etc/openwick"), "system");
    assert.equal(key("/usr"), "system");
    assert.equal(key("/proc/self"), "system");
    assert.equal(key("/run/user/1000"), "system");
    assert.equal(key("/run/media/me/USB/OpenWick"), "ok");
  }
  assert.equal(checkFolder("~/OpenWick backups", { dataDir: d, appRoot: app }), path.join(os.homedir(), "OpenWick backups"));
});

test("the service backs up, keeps the newest, and restores after a safety backup", () => {
  const d = dataFolder(), app = tmp("app"), f = path.join(tmp("folder"), "made-for-me");
  let restored = 0;
  const svc = createBackups({ dataDir: d, appRoot: app, version: "0.5.1", onRestored: () => restored++ });
  assert.throws(() => svc.update({ auto: true }), (e) => e.key === "no-folder");
  assert.throws(() => svc.update({ folder: d }), (e) => e.key === "data-folder");
  const st = svc.update({ folder: f, auto: true, keep: 2 });
  assert.ok(fs.statSync(f).isDirectory(), "the folder is made");
  assert.equal(st.keep, 2);
  assert.ok(svc.due(), "no backup yet, so one is due");
  const first = svc.runNow();
  assert.ok(!svc.due(), "not due again within the day");
  assert.equal(svc.state().last.file, first.file);
  put(d, "state.json", JSON.stringify({ watchlists: { Main: ["CHANGED"] } }));
  assert.ok(svc.inspect({ file: first.file }).files.some((x) => x.name === "state.json"));
  const r = svc.restore({ file: first.file });
  assert.equal(restored, 1);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d, "state.json"), "utf8")).watchlists.Main, ["AAPL", "BTCUSDT"]);
  // The data as it was just before is in the folder, and it's never pruned.
  assert.match(r.before.file, /-before-restore\.owbackup$/);
  assert.match(readBundle(fs.readFileSync(path.join(f, r.before.file))).files.find((x) => x.name === "state.json").text, /CHANGED/);
  svc.runNow();
  svc.runNow();
  svc.runNow();
  const names = fs.readdirSync(f);
  assert.equal(names.filter((n) => !n.includes("before-restore")).length, 2);
  assert.equal(names.filter((n) => n.includes("before-restore")).length, 1);
  assert.equal(svc.state().folder, f, "the setting isn't part of a restore");
  assert.throws(() => svc.inspect({ file: "../state.json" }), (e) => e.key === "no-file");
  assert.throws(() => svc.inspect({ file: "nope.owbackup" }), (e) => e.key === "missing");
  const bytes = fs.readFileSync(path.join(f, first.file));
  assert.ok(svc.inspect({ data: bytes.toString("base64") }).files.length > 0, "a file sent from the page");
  svc.stop();
});

test("without a folder, or when it can't be reached, the safety backup goes in the data folder", () => {
  for (const unreachable of [false, true]) {
    const d = dataFolder();
    if (unreachable) {
      // A folder under a plain file can't be made, by anyone.
      const plain = path.join(tmp("plain"), "a-file");
      put(path.dirname(plain), "a-file", "x");
      put(d, "backup.json", JSON.stringify({ folder: path.join(plain, "sub") }));
    }
    const svc = createBackups({ dataDir: d, appRoot: tmp("app") });
    const r = svc.restore({ data: makeBundle(d).bytes.toString("base64") });
    assert.equal(r.before.file, path.join(d, "backup-before-restore.owbackup"));
    assert.ok(fs.existsSync(r.before.file));
    assert.ok(!userFiles(d).some((x) => x.name.endsWith(".owbackup")), "a backup isn't part of the next backup");
  }
});

test("a file exported without keys leaves out secrets, and importing it keeps yours", () => {
  const d = tmp("nokeys");
  put(d, "state.json", '{"charts":[1]}');
  put(d, "feeds.json", '{"polygon":{"apiKey":"K1"}}');
  put(d, "phone.json", '{"service":"telegram","token":"T1"}');
  put(d, "alerts.json", JSON.stringify([{ id: "a1", symbol: "BTCUSDT", webhook: "https://discord.com/api/webhooks/secret" }, { id: "a2", symbol: "AAPL" }]));
  const svc = createBackups({ dataDir: d, appRoot: tmp("app"), version: "0.6.1" });

  const lean = readBundle(svc.exportFile().bytes);
  assert.equal(lean.noKeys, true);
  const names = lean.files.map((f) => f.name);
  assert.ok(names.includes("state.json") && names.includes("alerts.json"));
  assert.ok(!names.includes("feeds.json") && !names.includes("phone.json"));
  const text = lean.files.map((f) => f.text).join("\n");
  assert.ok(!/secret|K1|T1/.test(text), "no key, token or webhook in the file");

  const full = readBundle(svc.exportFile({ keys: true }).bytes);
  assert.equal(full.noKeys, false);
  assert.ok(full.files.some((f) => f.name === "feeds.json"));

  // Importing the lean file: data replaced, keys, phone setup and webhooks kept.
  put(d, "state.json", '{"charts":[2]}');
  applyBundle(d, lean);
  assert.equal(fs.readFileSync(path.join(d, "state.json"), "utf8"), '{"charts":[1]}');
  assert.equal(fs.readFileSync(path.join(d, "feeds.json"), "utf8"), '{"polygon":{"apiKey":"K1"}}');
  assert.ok(fs.existsSync(path.join(d, "phone.json")));
  const alerts = JSON.parse(fs.readFileSync(path.join(d, "alerts.json"), "utf8"));
  assert.equal(alerts.find((a) => a.id === "a1").webhook, "https://discord.com/api/webhooks/secret");
  assert.equal(alerts.find((a) => a.id === "a2").webhook, undefined);
});

test("an exported file carries what the browser keeps, and a restore hands it back without writing it", () => {
  const d = tmp("browser");
  put(d, "state.json", '{"charts":[1]}');
  const svc = createBackups({ dataDir: d, appRoot: tmp("app"), version: "0.6.1" });
  const browser = { "ow.practice.rating": '{"r":1500}', "ow.theme": "dark", "other.key": "x", "ow.bad": 5 };
  const p = readBundle(svc.exportFile({ browser }).bytes);
  const entry = p.files.find((f) => f.name === "browser.json");
  assert.deepEqual(JSON.parse(entry.text), { "ow.practice.rating": '{"r":1500}', "ow.theme": "dark" });
  assert.deepEqual(cleanBrowser({ x: "1" }), null);

  put(d, "state.json", '{"charts":[2]}');
  const r = svc.restore({ data: svc.exportFile({ browser }).bytes.toString("base64") });
  assert.deepEqual(r.browser, { "ow.practice.rating": '{"r":1500}', "ow.theme": "dark" });
  assert.ok(!fs.existsSync(path.join(d, "browser.json")), "never a file in the data folder");
  assert.ok(!userFiles(d).some((f) => f.name === "browser.json"));

  // A folder backup has no browser part, and restoring it hands nothing back.
  assert.equal(svc.restore({ data: makeBundle(d).bytes.toString("base64") }).browser, null);
});
