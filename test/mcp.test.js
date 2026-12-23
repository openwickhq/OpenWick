// Read-only access for your own AI app (lib/mcp.js): the JSON-RPC messages and the tools, with
// stand-ins for the data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { handle, TOOLS, PROTOCOL_VERSIONS } from "../lib/mcp.js";

// Daily bars from 2026-09-01: calm ±1% weekdays, then the given moves on the last weekdays.
const start = Date.UTC(2026, 8, 1) / 1000;
const barsOf = (last = []) => {
  const days = [];
  for (let t = start; t < start + 100 * 86400; t += 86400) if (![0, 6].includes(new Date(t * 1000).getUTCDay())) days.push(t);
  let close = 100;
  return days.map((t, i) => {
    const k = i - (days.length - last.length);
    if (i) close *= 1 + (k >= 0 ? last[k] : i % 2 ? 1 : -1) / 100;
    return { time: t, open: close, high: close, low: close, close, volume: 1000 };
  });
};
const deps = (over = {}) => ({
  search: async (q) => [{ symbol: "YAHOO:7203.T", name: `found ${q}` }],
  quotes: async (s) => Object.fromEntries(s.map((x) => [x, { price: 10, changePct: 1.23456, title: "Name", market: "Tokyo" }])),
  candles: async (s) => (s === "YAHOO:^N225" ? barsOf([0.5]) : s.startsWith("PEER") ? barsOf([-5]) : barsOf([-6])),
  headlines: async () => ({ own: [{ title: "A headline", source: "Wire", time: Date.UTC(2026, 11, 1), url: "https://example.com/a" }], market: [] }),
  peers: async () => ({ sector: "Autos", peers: ["PEER1", "PEER2", "PEER3"].map((symbol) => ({ symbol })) }),
  state: () => ({ watchlists: { Main: ["###Japan", "YAHOO:7203.T"] } }),
  ...over,
});
const call = async (name, args, d = deps()) => (await handle({ jsonrpc: "2.0", id: 9, method: "tools/call", params: { name, arguments: args } }, d)).result;

test("mcp: initialize, ping, notifications and unknown methods", async () => {
  const init = await handle({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, deps(), "1.2.3");
  assert.equal(init.id, 1);
  assert.equal(init.result.protocolVersion, "2025-06-18");
  assert.deepEqual(init.result.serverInfo, { name: "openwick", title: "OpenWick", version: "1.2.3" });
  assert.ok(init.result.capabilities.tools);
  const newer = await handle({ jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "2099-01-01" } }, deps());
  assert.equal(newer.result.protocolVersion, PROTOCOL_VERSIONS[0], "an unknown version gets ours");
  assert.deepEqual((await handle({ jsonrpc: "2.0", id: 3, method: "ping" }, deps())).result, {});
  assert.equal(await handle({ jsonrpc: "2.0", method: "notifications/initialized" }, deps()), null);
  assert.equal((await handle({ jsonrpc: "2.0", id: 4, method: "resources/list" }, deps())).error.code, -32601);
  assert.equal((await handle({ id: 5, method: "ping" }, deps())).error.code, -32600);
  assert.equal((await handle({}, deps())).error.code, -32600);
});

test("mcp: every tool is listed as read-only, and a failing tool says why", async () => {
  const { tools } = (await handle({ jsonrpc: "2.0", id: 1, method: "tools/list" }, deps())).result;
  assert.deepEqual(tools.map((t) => t.name), TOOLS.map((t) => t.name));
  assert.ok(tools.every((t) => t.annotations.readOnlyHint && t.inputSchema.type === "object" && t.description));
  assert.equal((await handle({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "place_order" } }, deps())).error.code, -32602);
  const bad = await call("get_quotes", { symbols: ["X"] }, deps({ quotes: async () => { throw new Error("prices are down"); } }));
  assert.equal(bad.isError, true);
  assert.equal(bad.content[0].text, "prices are down");
});

test("mcp: quotes, bars, search and watchlists", async () => {
  const q = await call("get_quotes", { symbols: ["YAHOO:7203.T"] });
  assert.deepEqual(q.structuredContent, { "YAHOO:7203.T": { price: 10, changePct: 1.23, name: "Name", market: "Tokyo", sector: undefined } });
  assert.deepEqual(JSON.parse(q.content[0].text), JSON.parse(JSON.stringify(q.structuredContent)));
  const c = (await call("get_candles", { symbol: "YAHOO:7203.T", limit: 2 })).structuredContent;
  assert.equal(c.bars.length, 2);
  assert.match(c.bars[0][0], /^\d{4}-\d\d-\d\d$/);
  assert.equal((await call("search_symbols", { query: "toyota" })).structuredContent.results[0].name, "found toyota");
  assert.deepEqual((await call("get_watchlists", {})).structuredContent, { Main: [{ section: "Japan" }, "YAHOO:7203.T"] });
});

test("mcp: why did it move, with its market, sector and other markets", async () => {
  const r = (await call("why_did_it_move", { symbol: "YAHOO:7203.T" })).structuredContent;
  assert.equal(r.move.changePct, -6);
  assert.ok(r.move.timesUsual > 4);
  assert.equal(r.benchmark.name, "Nikkei 225");
  assert.equal(r.benchmark.move.changePct, 0.5);
  assert.deepEqual(r.sector, { name: "Autos", medianChangePct: -5, companies: 3 });
  assert.equal(r.verdict, "It moved with its sector: its largest peers made most of the same move.");
  assert.equal(r.otherMarkets.length, 6);
  assert.equal(r.headlines[0].title, "A headline");
  assert.match(r.note, /not what caused it/);
  const sat = await call("why_did_it_move", { symbol: "YAHOO:7203.T", date: "2026-12-05" });
  assert.equal(sat.isError, true, "no bar on a Saturday");
});

test("mcp: the world board", async () => {
  const r = (await call("get_world_board", { days: 3 })).structuredContent;
  assert.equal(r.days.length, 3);
  assert.deepEqual(Object.keys(r.days[0].markets), ["Nikkei 225", "Hang Seng", "NIFTY 50", "DAX", "FTSE 100", "S&P 500", "Bitcoin"]);
  assert.equal(r.days[0].worldwide, "fall", "every other market fell 6% at once");
});
