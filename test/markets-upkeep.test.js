// The weekly upkeep of other countries' data (lib/markets-data.js): a country you hold or watch keeps
// its logos and gets them filled in, even when its pages haven't been opened for a month.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ow-upkeep-"));
process.env.OW_DATA_DIR = dir;
process.env.OW_NO_AUTO_REFRESH = "1";
const M = await import("../lib/markets-data.js");
process.on("exit", () => fs.rmSync(dir, { recursive: true, force: true }));

test("held countries keep their logos; the others lose them after a month unopened", () => {
  const got = { logos: [], forgot: [] };
  M.setHooks({ logos: (c) => got.logos.push(c), forgetLogos: (c) => got.forgot.push(c), held: () => new Set(["US", "JP"]), log: () => {} });
  M.upkeep();
  assert.deepEqual(got.logos.sort(), ["JP", "US"]);
  assert.deepEqual(got.forgot.sort(), ["DE", "GB", "HK"]);
});

test("a broken held list doesn't stop the upkeep", () => {
  const got = [];
  M.setHooks({ logos: () => {}, forgetLogos: (c) => got.push(c), held: () => { throw new Error("bad file"); } });
  M.upkeep();
  assert.deepEqual(got.sort(), ["DE", "GB", "HK", "JP", "US"]);
});
