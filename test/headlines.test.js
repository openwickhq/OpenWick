import { test } from "node:test";
import assert from "node:assert/strict";
import { keyOf, marketKey, remember, between, reset, PER_KEY, KEEP_DAYS } from "../lib/headlines.js";

const DAY = 86400e3;
const news = (noteKey, items) => ({ noteKey, items });
const h = (title, time, url = `https://example.com/${encodeURIComponent(title)}`) => ({ title, url, source: "Example", time });

test("headlines are kept under the symbol only when they are about it, and under the market for a market feed", () => {
  const one = [h("a", 1)];
  assert.equal(keyOf("us:aapl", news("Headlines about {name}", one)), "US:AAPL");
  assert.equal(keyOf("BINANCE:ETHUSDT", news("Headlines mentioning {name}", one)), "BINANCE:ETHUSDT");
  // a fallback to market headlines says nothing about the stock
  assert.equal(keyOf("US:AAPL", news("No recent headlines about {name}, so these are the latest {place} market headlines", one)), null);
  assert.equal(keyOf("market:US", news("Latest {place} market headlines", one)), "market:us");
  assert.equal(keyOf("india", news("Latest Indian market headlines", one)), "market:india");
  assert.equal(keyOf("crypto", news("Latest crypto headlines", one)), "market:crypto");
  assert.equal(keyOf("US:AAPL", news("Headlines about {name}", [])), null);
  assert.deepEqual(["IN", "US", "GB", "JP", "DE", "HK", "CRYPTO", undefined].map(marketKey),
    ["market:india", "market:us", "market:gb", "market:jp", "market:de", "market:hk", "market:crypto", null]);
});

test("kept headlines have no repeats, stay within the limits and are found by time", () => {
  reset();
  const now = 1000 * DAY;
  remember("US:AAPL", [h("Apple falls", now - 2 * DAY), h("Apple rises", now - DAY), h("Too old", now - (KEEP_DAYS + 1) * DAY), h("No time", NaN), { title: "Bad link", url: "javascript:alert(1)", time: now }], now);
  remember("US:AAPL", [h("Apple Inc. (AAPL) stock historical prices and data", now), h("AAPL Stock Price, Guru Trades & News", now)], now);
  // the same story again, by link or by its opening words
  remember("US:AAPL", [h("Apple falls", now - 2 * DAY), h("Apple rises", now - DAY, "https://other.example/x")], now);
  const all = between("US:AAPL", 0, now + DAY);
  assert.deepEqual(all.map((n) => n.title), ["Bad link", "Apple rises", "Apple falls"]);
  assert.equal(all[0].url, "");
  assert.deepEqual(between("US:AAPL", now - 1.5 * DAY, now - 0.5 * DAY).map((n) => n.title), ["Apple rises"]);
  assert.deepEqual(between("US:MSFT", 0, now), []);
  remember("US:MSFT", Array.from({ length: PER_KEY + 20 }, (_, i) => h(`story ${i}`, now - i * 1000)), now);
  assert.equal(between("US:MSFT", 0, now).length, PER_KEY);
  assert.equal(between("US:MSFT", 0, now)[0].title, "story 0");
});
