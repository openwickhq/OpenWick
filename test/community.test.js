import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "ow-community-"));
process.env.OW_DATA_DIR = dir;
const community = await import("../lib/community.js");
const { scriptProblems, cleanText, cleanId } = await import("../public/lib/script-check.js");
const { workerSource, cleanMeta, cleanResult, questionKey } = await import("../public/js/sandbox.js");
after(() => rmSync(dir, { recursive: true, force: true }));

const GOOD = `// Momentum
export default {
  name: "Momentum",
  overlay: false,
  inputs: [{ key: "length", label: "Length", type: "int", default: 10 }],
  outputs: [{ key: "value", label: "Momentum" }],
  calc(bars, p) { return { value: bars.map((b, i) => (i >= p.length ? b.close - bars[i - p.length].close : NaN)) }; },
};`;

test("the code check keeps community scripts to the plain format", () => {
  assert.deepEqual(scriptProblems(GOOD), []);
  const one = (code) => scriptProblems(code).join(" ");
  assert.match(one('import x from "/js/api.js";\n' + GOOD), /word `import`/);
  assert.match(one(GOOD.replace("calc(bars, p) {", "async calc(bars, p) { await import('/api/portfolio');")), /word `import`/);
  assert.match(one(GOOD + "\nexport const x = 1;"), /Only `export default`/);
  assert.match(one(GOOD + "\nexport default {};"), /exactly one/);
  assert.match(one("const a = 1;"), /exactly one/);
  assert.match(one(GOOD.replace("Momentum\n", "Momentum\nconst __ow_send = 1;\n")), /reserved/);
  assert.match(one(GOOD + " "), /control characters/);
  assert.match(one(GOOD + "//" + "x".repeat(200_001)), /larger than/);
  assert.match(one(""), /empty/);
  // "important" isn't the word import.
  assert.deepEqual(scriptProblems(GOOD.replace("// Momentum", "// An important line")), []);
});

test("shown text is cleaned of markup and kept short", () => {
  assert.equal(cleanText("<img src=x onerror=alert(1)>Trend <b>power</b>"), "Trend power");
  assert.equal(cleanText('a"b`c&d<e'), "abcde");
  assert.equal(cleanText("x".repeat(100), 10), "xxxxxxxxx…");
  assert.equal(cleanText("one\n\n\n\ntwo", 80, { lines: true }), "one\n\ntwo");
  assert.equal(cleanText("one\ntwo"), "one two");
  assert.equal(cleanId("rsi-divergence-2"), "rsi-divergence-2");
  assert.equal(cleanId("../etc/passwd"), null);
  assert.equal(cleanId("Upper"), null);
});

test("added scripts are kept as data, checked and fingerprinted", async () => {
  const e = community.add({ id: "momentum", name: "<b>Momentum</b>", author: "some-one!", version: 3, kind: "indicator", description: "Line one\nLine two" }, GOOD);
  assert.deepEqual([e.id, e.name, e.author, e.version, e.kind, e.description], ["momentum", "Momentum", "some-one", 3, "indicator", "Line one\nLine two"]);
  assert.equal(e.sha256, community.sha256(GOOD));
  assert.equal(community.list().length, 1);
  assert.throws(() => community.add({ id: "x", sha256: "0".repeat(64) }, GOOD), /fingerprint/);
  assert.throws(() => community.add({ id: "Bad Id" }, GOOD), /id/);
  assert.throws(() => community.add({ id: "imp" }, 'import "/x.js";\n' + GOOD), /import/);
  // An update keeps when it was first added.
  const again = community.add({ id: "momentum", name: "Momentum", version: 4, sha256: community.sha256(GOOD + " ") }, GOOD + " ", new Date("2030-01-01"));
  assert.equal(again.addedAt, e.addedAt);
  assert.equal(again.version, 4);
  // A file that came back from a backup is checked again as it's read.
  const store = { scripts: { ok: { id: "ok", name: "<b>Fine</b>", code: GOOD, addedAt: "2030-01-02" }, bad: { id: "bad", name: "x", code: 'import "/x.js";' + GOOD }, "Not An Id": { id: "Not An Id", code: GOOD } } };
  const fs = await import("node:fs");
  fs.writeFileSync(join(dir, "community.json"), JSON.stringify(store));
  assert.deepEqual(community.list().map((x) => [x.id, x.name]), [["ok", "Fine"]]);
  fs.writeFileSync(join(dir, "community.json"), JSON.stringify({ scripts: { momentum: again } }));
  assert.equal(community.remove("momentum"), true);
  assert.equal(community.remove("momentum"), false);
  assert.deepEqual(community.list(), []);
});

test("the worker shuts every door before the script's first line", () => {
  const src = workerSource(GOOD, "http://127.0.0.1:3777/lib/indicators.js");
  const lock = src.indexOf('"fetch"'), body = src.indexOf("const __ow_script =");
  assert.ok(lock > 0 && body > lock, "the lockdown comes before the script");
  for (const n of ["XMLHttpRequest", "WebSocket", "EventSource", "Worker", "indexedDB", "caches", "BroadcastChannel", "FontFace", "navigator", "postMessage", "addEventListener"]) assert.ok(src.slice(0, body).includes(`"${n}"`), n);
  assert.ok(!src.includes("export default"));
  // Our listener and sender are taken before the lockdown removes them from the script's reach.
  assert.ok(src.indexOf("self.postMessage.bind(self)") < lock && src.indexOf('self.addEventListener("message"') < lock);
});

test("what a script says about itself and returns is kept to plain values", () => {
  const meta = cleanMeta({
    name: "<i>Bands</i>",
    overlay: false,
    inputs: [{ key: "len", label: "Length", type: "int", default: "14" }, { key: "bad key", type: "int" }, { key: "src", type: "nope" }],
    outputs: [{ key: "value", label: "Value", color: "javascript:alert(1)" }, { key: "markers" }, { key: "hist", kind: "histogram", color: "#26a69a", lineWidth: 9 }],
    levels: [30, 70, "x"],
    strategy: { initialCapital: 1000, onTrade: () => 1 },
    calc: () => {},
  });
  assert.equal(meta.name, "Bands");
  assert.deepEqual(meta.inputs.map((i) => [i.key, i.default]), [["len", 14]]);
  assert.deepEqual(meta.outputs.map((o) => [o.key, o.kind, o.color, o.lineWidth]), [["value", "line", "#ff9800", undefined], ["hist", "histogram", "#26a69a", 4]]);
  assert.deepEqual(meta.levels, [30, 70]);
  assert.deepEqual(meta.strategy, { initialCapital: 1000 });
  assert.throws(() => cleanMeta({ name: "x", outputs: [] }), /no outputs/);

  const r = cleanResult({
    value: [1, "2", null, "x"],
    hist: [1, 2],
    secret: [9],
    markers: [{ time: 5, text: "<script>x</script>Buy", color: "red", shape: "star", position: "under" }, { text: "no time" }],
    barColors: ["#fff", "url(x)"],
    volumeProfile: {},
  }, meta, 4);
  assert.deepEqual(Object.keys(r).sort(), ["barColors", "hist", "markers", "value"]);
  assert.deepEqual(r.value.slice(0, 3), [1, 2, NaN]);
  assert.ok(Number.isNaN(r.value[3]));
  assert.deepEqual(r.markers, [{ time: 5, position: "aboveBar", shape: "circle", color: "#8c8c8c", text: "xBuy" }]);
  assert.deepEqual(r.barColors, ["#fff", null]);
});

test("a question's key changes with the last bar and the inputs, not with other fields", () => {
  const bars = [{ time: 1, open: 1, high: 2, low: 0, close: 1, volume: 5 }, { time: 2, open: 1, high: 2, low: 0, close: 1.5, volume: 7 }];
  const k = questionKey(bars, { length: 3, fn: () => 1 });
  assert.equal(k, questionKey(bars.map((b) => ({ ...b, extra: 1 })), { length: 3 }));
  assert.notEqual(k, questionKey([bars[0], { ...bars[1], close: 1.6 }], { length: 3 }));
  assert.notEqual(k, questionKey(bars, { length: 4 }));
});

test("the library's list is cleaned, kept for an hour and shown stale when it can't be reached", async () => {
  const sha = community.sha256(GOOD);
  let calls = 0, fail = false;
  const index = { scripts: [
    { id: "momentum", name: "<b>Momentum</b>", kind: "indicator", author: "a b!", version: 2, sha256: sha, likes: 5, tags: ["Trend", "<x>"], created: "2026-12-01", updated: "not a date", stats: { netPct: 12.345, trades: 3, evil: () => 1 } },
    { id: "momentum", name: "dupe", sha256: sha },
    { id: "../x", sha256: sha },
    { id: "no-sha" },
  ] };
  const fetcher = async (url) => {
    calls++;
    if (fail) throw new Error("offline");
    assert.match(url, /\/index\.json$/);
    return JSON.stringify(index);
  };
  const t0 = Date.parse("2030-01-01");
  const a = await community.library({ fetcher, now: t0 });
  assert.equal(a.scripts.length, 1);
  const e = a.scripts[0];
  assert.deepEqual([e.name, e.author, e.version, e.likes, e.created, e.updated], ["Momentum", "ab", 2, 5, "2026-12-01", null]);
  assert.deepEqual(e.tags, ["trend"]);
  assert.deepEqual(e.stats, { data: "", netPct: 12.35, trades: 3, winPct: null, maxDrawdownPct: null, profitFactor: null });
  await community.library({ fetcher, now: t0 + 30 * 60e3 });
  assert.equal(calls, 1, "kept for an hour");
  fail = true;
  const b = await community.library({ fetcher, now: t0 + 2 * 3600e3 });
  assert.deepEqual([b.stale, b.error, b.scripts.length], [true, "offline", 1]);
  const c = await community.library({ fetcher, now: t0 + 8 * 86400e3 });
  assert.deepEqual([c.stale, c.error, c.scripts.length], [undefined, "offline", 0]);
});

test("a library script is used only when its code matches the index", async () => {
  const good = GOOD.replace("Momentum", "Momentum two");
  const lib = { scripts: [community.cleanEntry({ id: "two", name: "Two", sha256: community.sha256(good) }), community.cleanEntry({ id: "bad", sha256: community.sha256("x") })] };
  const files = { "two.js": good, "bad.js": GOOD };
  const fetcher = async (url) => files[url.split("/").pop()];
  const { code } = await community.libraryCode("two", { fetcher, lib });
  assert.equal(code, good);
  await assert.rejects(community.libraryCode("bad", { fetcher, lib }), /fingerprint/);
  await assert.rejects(community.libraryCode("nope", { fetcher, lib }), /isn't in the community library/);
  const added = await community.install("two", { fetcher, lib });
  assert.equal(added.sha256, community.sha256(good));
  assert.ok(community.list().some((x) => x.id === "two"));
  community.remove("two");
});

test("an update's changes are shown line by line", async () => {
  const { lineDiff, diffHunks } = await import("../public/lib/line-diff.js");
  const d = lineDiff("a\nb\nc\nd", "a\nB\nc\nd\ne");
  assert.deepEqual(d.map((x) => x.t + x.s), [" a", "-b", "+B", " c", " d", "+e"]);
  const long = Array.from({ length: 40 }, (_, i) => `line ${i}`);
  const changed = long.slice();
  changed[20] = "changed";
  const h = diffHunks(lineDiff(long.join("\n"), changed.join("\n")), 2);
  assert.deepEqual(h.map((x) => (x.t === "…" ? `…${x.n}` : x.t)), ["…18", " ", " ", "-", "+", " ", " ", "…17"]);
  assert.deepEqual(lineDiff("same", "same"), [{ t: " ", s: "same" }]);
});

test("publishing fills GitHub's form, and long code goes on the clipboard instead", async () => {
  const { publishUrl, leadingComment, freeFile, likeUrl, reportUrl, LIB_REPO } = await import("../public/lib/community-links.js");
  const short = publishUrl({ name: "Momentum", description: "Line one\nLine two", tags: "trend", code: GOOD });
  const u = new URL(short.url);
  assert.equal(short.codeIncluded, true);
  assert.equal(`${u.origin}${u.pathname}`, `${LIB_REPO}/issues/new`);
  assert.deepEqual(Object.fromEntries(u.searchParams), { template: "publish.yml", title: "Publish Momentum", name: "Momentum", description: "Line one\nLine two", tags: "trend", code: GOOD });
  const long = publishUrl({ name: "Big", description: "", tags: "", code: GOOD + "//".padEnd(9000, "x") });
  assert.equal(long.codeIncluded, false);
  assert.ok(long.url.length < 7000 && !new URL(long.url).searchParams.has("code"));
  assert.equal(leadingComment("// One\n//  Two\nexport default {}"), "One\n Two");
  assert.equal(leadingComment("export default {} // not this"), "");
  assert.equal(freeFile("mom", ["other.js"]), "mom.js");
  assert.equal(freeFile("mom", ["mom.js", "mom-2.js"]), "mom-3.js");
  assert.equal(likeUrl(15), `${LIB_REPO}/issues/15`);
  assert.equal(likeUrl(null), null);
  assert.deepEqual(Object.fromEntries(new URL(reportUrl("mom")).searchParams), { template: "report.yml", title: "Report mom", script: "mom" });
});
