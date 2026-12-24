// Finance term tips (public/js/glossary.js): every term is explained in every language, its labels are
// the app's own wording, and the matcher finds those labels as pages show them, in each language.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TERMS, BY_ID, labelIndex, termFor, normLabel } from "../public/js/glossary.js";
import { LANG_FILES, used, pageText, loadLang } from "../scripts/i18n-keys.js";

const pub = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const sources = [
  ...fs.readdirSync(path.join(pub, "js")).filter((f) => f.endsWith(".js") && f !== "glossary.js").map((f) => path.join(pub, "js", f)),
  ...fs.readdirSync(pub).filter((f) => f.endsWith(".html")).map((f) => path.join(pub, f)),
].map((f) => fs.readFileSync(f, "utf8")).join("\n");

test("terms: about forty, each with a name, a short explanation and a unique id", () => {
  assert.ok(TERMS.length >= 40, `only ${TERMS.length} terms`);
  assert.equal(Object.keys(BY_ID).length, TERMS.length, "duplicate ids");
  for (const t of TERMS) {
    assert.ok(t.name && t.text && Array.isArray(t.labels), t.id);
    const sentences = t.text.split(/(?<=[.;])\s+(?=[A-Z+−0-9])/).length;
    assert.ok(sentences <= 3, `${t.id}: ${sentences} sentences`);
    assert.doesNotMatch(t.text, /\b(buy now|sell now|should buy|should sell|you should|recommend)\b/i, t.id);
  }
});

test("labels are the app's own wording", () => {
  for (const t of TERMS)
    for (const l of t.labels) {
      const inApp = used.has(l) || pageText.has(l) || sources.includes(`"${l}"`) || sources.includes(`>${l}<`);
      assert.ok(inApp, `${t.id}: "${l}" isn't a label the app shows`);
    }
  assert.ok(TERMS.filter((t) => t.labels.length).length >= 30, "most terms have a label somewhere");
});

for (const code of LANG_FILES) {
  test(`${code}: every term is translated, and its labels are found in that language`, async () => {
    const dict = await loadLang(code);
    for (const t of TERMS) {
      assert.ok(dict[t.name]?.trim(), `${code} has no name for ${t.id}`);
      assert.ok(dict[t.text]?.trim(), `${code} has no explanation for ${t.id}`);
      assert.notEqual(dict[t.text], t.text, `${code}: ${t.id} explanation is still English`);
    }
    const tr = (s) => dict[s] ?? s;
    const index = labelIndex(tr);
    const seen = new Map();
    for (const t of TERMS)
      for (const l of t.labels) {
        assert.equal(termFor(tr(l), index), t.id, `${code}: "${tr(l)}" (${l})`);
        assert.equal(termFor(l, index), t.id, `${code}: English "${l}"`);
        // No label of one term reads the same as another term's in this language.
        const k = normLabel(tr(l));
        if (seen.has(k)) assert.equal(seen.get(k), t.id, `${code}: "${k}" belongs to ${seen.get(k)} and ${t.id}`);
        seen.set(k, t.id);
      }
  });
}

test("the matcher reads labels as pages show them", () => {
  const index = labelIndex((s) => s);
  assert.equal(termFor("P/E", index), "pe");
  assert.equal(termFor("P/E ↓", index), "pe"); // a sorted screener column
  assert.equal(termFor(" RSI (14) ↑ ", index), "rsi");
  assert.equal(termFor("Total P&L", index), "pnl"); // the page shows & where the key has &amp;
  assert.equal(termFor("Stop price ", index), "stop"); // the journal's label before its <small>
  assert.equal(termFor("Win rate:", index), "winRate");
  assert.equal(termFor("market CAP", index), "marketCap");
  assert.equal(termFor("Price", index), null);
  assert.equal(termFor("P/E ratio of something else", index), null);
  assert.equal(termFor("", index), null);
});
