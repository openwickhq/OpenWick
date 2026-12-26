// The command palette's matching (public/js/palette-match.js), and its lists of calculators and
// Settings pages against the pages that have them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { norm, matchText, scoreCommand, rankCommands, groupResults, pushRecent } from "../public/js/palette-match.js";

const src = (f) => readFileSync(new URL(`../public/js/${f}`, import.meta.url), "utf8");

test("text is compared in lower case, without accents, one space between words", () => {
  assert.equal(norm("  Réglages   Généraux "), "reglages generaux");
  assert.equal(norm("設定"), "設定");
  assert.equal(norm("グラフ"), "グラフ", "Japanese sound marks stay");
  assert.equal(norm(null), "");
});

test("closer matches score higher", () => {
  const s = (q, t) => matchText(q, t);
  assert.equal(s("news", "News"), 100);
  assert.ok(s("scr", "Screener") > s("een", "Screener"), "the start beats the middle");
  assert.ok(s("chart", "Reset chart view") > s("hart", "Reset chart view"), "a word's start beats the middle of a word");
  assert.ok(s("view reset", "Reset chart view") > 0, "every typed word, in any order");
  assert.equal(s("rcv", "Reset chart view"), 55, "first letters of the words");
  assert.ok(s("calcs", "Calculators") > 0, "letters in order");
  assert.ok(s("calcs", "Calculators") < s("calc", "Calculators"));
  assert.equal(s("xyz", "Calculators"), -1);
  assert.equal(s("ns", "Lock or unlock all drawings xxxxxxxxxxxxxxxxxxxxxxxs"), -1, "letters too far apart don't count");
  assert.ok(s("ein", "Einstellungen") > 80);
  assert.equal(s("réglages", "Reglages"), 100, "accents don't matter");
  assert.ok(s("設定", "チャート設定") > 0, "Chinese and Japanese text inside a label");
  assert.equal(s("", "News"), 0);
  assert.equal(s("x", ""), -1);
});

test("a command is found by its English name and extra words too, a little lower", () => {
  const c = { id: "set:general", label: "Allgemein", en: "General", keys: ["Sprache", "Language"] };
  assert.equal(scoreCommand("allgemein", c), 100);
  assert.equal(scoreCommand("general", c), 95);
  assert.equal(scoreCommand("sprache", c), 85);
  assert.equal(scoreCommand("zzz", c), -1);
});

const CMDS = [
  { id: "page:/", group: "Pages", label: "Home", home: true },
  { id: "page:/news", group: "Pages", label: "News", home: true },
  { id: "page:/notes", group: "Pages", label: "Notes", home: true },
  { id: "calc:sip", group: "Calculators", label: "SIP" },
  { id: "act:theme", group: "Actions", label: "Light / dark", home: true },
  { id: "set:network", group: "Settings", label: "Network" },
];

test("nothing typed: recent commands first, then the usual ones, no repeats", () => {
  const r = rankCommands("", CMDS, ["calc:sip", "page:/news", "gone:id"]);
  assert.deepEqual(r.map((x) => x.cmd.id), ["calc:sip", "page:/news", "page:/", "page:/notes", "act:theme"]);
  assert.deepEqual(r.map((x) => !!x.recent), [true, true, false, false, false]);
  assert.deepEqual(groupResults(r).map((x) => x.group), ["Recent", "Pages", "Actions"]);
});

test("typing ranks the best match first, a recent command wins a tie", () => {
  assert.deepEqual(rankCommands("n", CMDS).map((x) => x.cmd.id), ["page:/news", "page:/notes", "set:network"]);
  const twins = [{ id: "a", label: "Alpha" }, { id: "b", label: "Alpho" }];
  assert.deepEqual(rankCommands("alph", twins).map((x) => x.cmd.id), ["a", "b"]);
  assert.deepEqual(rankCommands("alph", twins, ["b"]).map((x) => x.cmd.id), ["b", "a"]);
  assert.deepEqual(rankCommands("netw", CMDS).map((x) => x.cmd.id), ["set:network"]);
  assert.deepEqual(rankCommands("qqq", CMDS), []);
});

test("groups follow their best result, each one capped", () => {
  const ranked = [
    { cmd: { id: "a", group: "Settings" }, score: 90 },
    { cmd: { id: "b", group: "Pages" }, score: 80 },
    { cmd: { id: "c", group: "Settings" }, score: 70 },
    { cmd: { id: "d", group: "Settings" }, score: 60 },
  ];
  assert.deepEqual(groupResults(ranked, { per: 2 }).map((x) => [x.group, x.items.map((i) => i.cmd.id)]), [["Settings", ["a", "c"]], ["Pages", ["b"]]]);
  assert.equal(groupResults(ranked, { per: 2, max: { Settings: 3 } })[0].items.length, 3);
});

test("recent commands: newest first, no repeats, at most eight", () => {
  assert.deepEqual(pushRecent(["a", "b", "c"], "b"), ["b", "a", "c"]);
  assert.deepEqual(pushRecent(null, "a"), ["a"]);
  const many = pushRecent(["1", "2", "3", "4", "5", "6", "7", "8"], "9");
  assert.equal(many.length, 8);
  assert.equal(many[0], "9");
  assert.ok(!many.includes("8"));
});

test("the palette lists every calculator and every Settings page there is", () => {
  const pal = src("palette.js");
  const list = (name) => [...pal.slice(pal.indexOf(`export const ${name} = [`)).split("];")[0].matchAll(/\["([a-z-]+)", locx/g)].map((m) => m[1]);
  const calcs = [...src("calculators-page.js").matchAll(/^\s+id: "([a-z-]+)", group:/gm)].map((m) => m[1]);
  assert.ok(calcs.length >= 10);
  for (const id of calcs) assert.ok(list("CALCULATORS").includes(id), `calculator ${id}`);
  const app = src("app.js");
  const pages = [...app.slice(app.indexOf("const PAGES = [")).split("];")[0].matchAll(/^\s+\["([a-z]+)", loc\(/gm)].map((m) => m[1]).filter((id) => id !== "h"); // "h": a group heading
  assert.ok(pages.length >= 8);
  for (const id of pages) assert.ok(list("SETTINGS_PAGES").includes(id), `settings page ${id}`);
});
