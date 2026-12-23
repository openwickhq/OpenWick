// Read-only access for your own AI app: an MCP server (the Model Context Protocol) at /mcp on this
// computer, over its Streamable HTTP transport without sessions or streams (each POST is one
// JSON-RPC message, answered as JSON; the protocol has no batches since its 2025-06-18 version). An AI app that supports MCP can then look up
// prices, bars, the why-it-moved facts, the world board and your watchlists. Nothing here changes
// anything, and the journal and portfolio aren't offered. server.js checks who may connect.
import { benchmarkOf, barCovering, verdictOf, otherMarkets, worldMove, worldBoard, DAY_ORDER, BENCHMARKS } from "../public/js/move-facts.js";
import { moveAt } from "../public/js/big-moves.js";
import { holidayOn } from "../public/lib/markets.js";
import { median } from "../public/lib/peers.js";

export const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const DAY = 86400;
const iso = (t) => new Date(t * 1000).toISOString().slice(0, 10);
const round = (v, d = 2) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : null);
const move = (m) => (m ? { changePct: round(m.pct), timesUsual: round(m.x, 1), volumeTimesAverage: round(m.vol, 1) } : null);
const VERDICT = {
  normal: "A normal-sized move for this symbol.",
  market: "It moved with its market: the benchmark made most of the same move.",
  sector: "It moved with its sector: its largest peers made most of the same move.",
  partly: "Partly with its market and its sector.",
  "partly-market": "Partly with its market.",
  "partly-sector": "Partly with its sector.",
  own: "Mostly its own move: its market moved much less.",
  against: "Against its market: the benchmark moved the other way.",
};

// The tools. Each takes its arguments and `d`, what server.js gives: { search, quotes, candles,
// headlines, peers, state }.
export const TOOLS = [
  {
    name: "search_symbols",
    description: "Find stocks, indices, coins and currency pairs by name or ticker, in OpenWick's six stock markets (India, United States, United Kingdom, Japan, Germany, Hong Kong) and crypto. Returns the symbols the other tools take, such as YAHOO:RELIANCE.NS, US:AAPL, YAHOO:7203.T or BINANCE:BTCUSDT.",
    inputSchema: { type: "object", properties: { query: { type: "string", description: "A name or ticker, such as Toyota or AAPL" } }, required: ["query"] },
    run: async ({ query }, d) => (await d.search(String(query || "").slice(0, 80))).slice(0, 20),
  },
  {
    name: "get_quotes",
    description: "The latest price and today's change in percent for up to 50 symbols (from search_symbols). Stock prices can be delayed.",
    inputSchema: { type: "object", properties: { symbols: { type: "array", items: { type: "string" }, maxItems: 50 } }, required: ["symbols"] },
    run: async ({ symbols }, d) => {
      const q = await d.quotes((Array.isArray(symbols) ? symbols : [symbols]).map(String).slice(0, 50));
      return Object.fromEntries(Object.entries(q).map(([s, v]) => [s, { price: v.price, changePct: round(v.changePct), name: v.title || v.label, market: v.market, sector: v.sector }]));
    },
  },
  {
    name: "get_candles",
    description: "Price bars for a symbol, oldest first: [date or time (UTC), open, high, low, close, volume].",
    inputSchema: { type: "object", properties: {
      symbol: { type: "string" },
      timeframe: { type: "string", description: "1m, 5m, 15m, 1h, 4h, 1D, 1W or 1M", default: "1D" },
      limit: { type: "integer", minimum: 1, maximum: 500, default: 100 },
    }, required: ["symbol"] },
    run: async ({ symbol, timeframe = "1D", limit = 100 }, d) => {
      const n = Math.max(1, Math.min(500, Number(limit) || 100));
      const bars = (await d.candles(String(symbol), String(timeframe), n)).slice(-n);
      const daily = /^\d*[DWM]$/i.test(timeframe);
      return { symbol, timeframe, bars: bars.map((b) => [daily ? iso(b.time) : new Date(b.time * 1000).toISOString(), b.open, b.high, b.low, b.close, b.volume || 0]) };
    },
  },
  {
    name: "why_did_it_move",
    description: "For a symbol's day (the latest when no date is given): its move and how many times its usual daily move that was, its market benchmark's move the same day, the median move of its largest same-industry peers (stocks), a one-line verdict, the other markets that day, and headlines kept from around then. It says what moved at the same time, not what caused the move.",
    inputSchema: { type: "object", properties: { symbol: { type: "string" }, date: { type: "string", description: "YYYY-MM-DD" } }, required: ["symbol"] },
    run: async ({ symbol, date }, d) => {
      const sym = String(symbol);
      const bars = await d.candles(sym, "1D", 400);
      const i = date ? barCovering(bars, Date.parse(`${date}T00:00:00Z`) / 1000, DAY) : bars.length - 1;
      if (!(i >= 1)) throw new Error(date ? `No daily bar for ${sym} on ${date}: a weekend, a holiday, or a day not in the data.` : `No daily bars for ${sym}.`);
      const t = bars[i].time, stock = moveAt(bars, i);
      const bench = benchmarkOf(sym);
      const at = async (s) => { const l = await d.candles(s, "1D", 400).catch(() => []); const j = barCovering(l, t, DAY); return j > 0 ? moveAt(l, j) : null; };
      const market = bench && bench.symbol !== sym ? await at(bench.symbol) : null;
      // The sector as the card has it: the median move of up to 8 of the largest peers, given 3 or more.
      const sector = await d.peers(sym).then(async (r) => {
        if (!r?.peers?.length) return null;
        const pcts = (await Promise.all(r.peers.map((p) => at(p.symbol)))).filter(Boolean).map((m) => m.pct);
        return pcts.length >= 3 ? { name: r.sector, pct: median(pcts), n: pcts.length } : null;
      }).catch(() => null);
      const others = await Promise.all(otherMarkets(bench).map(async (b) => ({ b, m: await at(b.symbol) })));
      const verdict = bench?.symbol === sym ? null : verdictOf(stock, market, sector);
      const news = await d.headlines(sym, (t - DAY / 2) * 1000, (t + DAY * 1.5) * 1000).catch(() => ({ own: [], market: [] }));
      const day = new Date(t * 1000).getUTCDay();
      return {
        symbol: sym, date: iso(t), move: move(stock),
        benchmark: bench && bench.symbol !== sym ? { name: bench.name, symbol: bench.symbol, move: move(market) } : null,
        sector: sector ? { name: sector.name, medianChangePct: round(sector.pct), companies: sector.n } : null,
        verdict: verdict ? VERDICT[verdict] : null,
        worldwide: worldMove(stock, others.map((o) => o.m)) ? (stock.pct > 0 ? "part of a worldwide rise" : "part of a worldwide fall") : null,
        otherMarkets: others.map(({ b, m }) => ({ name: b.name, changePct: m ? round(m.pct) : null, ...(m ? {} : { note: day === 0 || day === 6 ? "closed" : holidayOn(b.exchange, iso(t)) ? `closed (${holidayOn(b.exchange, iso(t))})` : "no bar" }) })),
        headlines: [...news.own, ...news.market].slice(0, 8).map((n) => ({ title: n.title, source: n.source, time: new Date(n.time).toISOString(), url: n.url })),
        note: "What moved at the same time, not what caused it. Not investment advice.",
      };
    },
  },
  {
    name: "get_world_board",
    description: "The six stock markets' benchmarks (Nikkei 225, Hang Seng, NIFTY 50, DAX, FTSE 100, S&P 500) and Bitcoin: their daily moves over recent weekdays, newest first, each with how many times its usual move it was, and the days that were a worldwide rise or fall.",
    inputSchema: { type: "object", properties: { days: { type: "integer", minimum: 1, maximum: 60, default: 15 } } },
    run: async ({ days = 15 }, d) => {
      const n = Math.max(1, Math.min(60, Number(days) || 15));
      const series = await Promise.all(DAY_ORDER.map((code) => d.candles(BENCHMARKS[code].symbol, "1D", 160).then((bars) => ({ code, bars }), () => ({ code, bars: [] }))));
      const b = worldBoard(series, n);
      return {
        days: b.dates.map((date) => ({ date, worldwide: b.world[date] || null,
          markets: Object.fromEntries(b.rows.map((r) => { const m = r.cells.get(date); return [BENCHMARKS[r.code].name, m ? { changePct: round(m.pct), timesUsual: round(m.x, 1) } : null]; })) })),
      };
    },
  },
  {
    name: "get_watchlists",
    description: "Your OpenWick watchlists: each list's name and its symbols, with section titles as they appear in the app.",
    inputSchema: { type: "object", properties: {} },
    run: async (_, d) => {
      const lists = d.state().watchlists || {};
      return Object.fromEntries(Object.entries(lists).map(([name, l]) => [name, (l || []).map((s) => (String(s).startsWith("###") ? { section: String(s).slice(3) } : s))]));
    },
  },
];

const INSTRUCTIONS = "OpenWick is a charting app on this computer. These tools read its market data (six stock markets and crypto) and your watchlists; none of them changes anything. Stock prices can be delayed. why_did_it_move shows what moved at the same time, not what caused a move. Nothing here is investment advice.";

// One JSON-RPC message in, its reply out (null for a notification, which gets none).
export async function handle(msg, d, version = "0") {
  const id = msg?.id;
  const reply = (result) => ({ jsonrpc: "2.0", id, result });
  const fail = (code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") return fail(-32600, "Not a JSON-RPC 2.0 request");
  if (id === undefined) return null; // notifications: initialized, cancelled
  switch (msg.method) {
    case "initialize": {
      const asked = msg.params?.protocolVersion;
      return reply({
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "openwick", title: "OpenWick", version },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema, annotations: { readOnlyHint: true, openWorldHint: false } })) });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === msg.params?.name);
      if (!tool) return fail(-32602, `No tool called ${msg.params?.name}`);
      try {
        const out = await tool.run(msg.params.arguments || {}, d);
        return reply({ content: [{ type: "text", text: JSON.stringify(out) }], structuredContent: Array.isArray(out) ? { results: out } : out });
      } catch (e) {
        return reply({ content: [{ type: "text", text: String(e.message || e) }], isError: true });
      }
    }
    default:
      return fail(-32601, `No method ${msg.method}`);
  }
}

