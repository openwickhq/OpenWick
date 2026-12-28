# Local API: drive OpenWick from your own code

Everything the app does goes through a small HTTP API on your own computer, so your scripts can use it too: pull bars and quotes, run backtests with the quant checks, and set alerts that call your webhook. Working examples in [Python](examples/python/openwick.py), [Node.js](examples/node/openwick.mjs) and [Rust](examples/rust) are in [`docs/examples/`](examples).

- **Address:** `http://127.0.0.1:3777` (or the port `npm start` printed). `PORT=4000 npm start` picks one.
- **This computer only.** The server answers requests addressed to `localhost` or `127.0.0.1`.
- **Writes need one header.** Every `POST`, `PUT`, `PATCH` and `DELETE` carries `x-ow: 1`. Reads need nothing.
- **JSON in and out.** Errors come back as `{ "error": "..." }` with a 4xx or 5xx status.
- **Times** are Unix seconds (UTC). Symbols are `EXCHANGE:TICKER` like the app's search (`BINANCE:BTCUSDT`, `US:AAPL`, `FX:EURUSD`, `CME:NQ1!`), and plain tickers (`btc`, `aapl`) are resolved for you.
- **Timeframes:** `1m`, `5m`, `15m`, `1h`, `4h`, `1D`, `1W`, `1M`, and custom ones like `7m`, `2h`, `3D`.

The API reads data and runs research. Placing real orders isn't part of it.

## Market data

| Request | Returns |
|---|---|
| `GET /api/health` | `{ ok, version, providers, feeds, alerts }`: is it running, which sources answer, which of your own keys are set |
| `GET /api/options?symbol=US:AAPL&expiry=` | One expiry's option chain (the nearest, or `expiry` in Unix seconds): `{ source, delayed, rate, currency, underlying, spot, expiry, expiries, asOf, rows: [{ strike, call, put }] }`, each side `{ contract, bid, ask, last, mark, volume, oi, iv, delta, gamma, theta, vega, itm }` (plus `oiChange` from NSE). US symbols and the S&P 500, Nasdaq-100 and Russell 2000 from Yahoo; NSE's indices with options (`YAHOO:^NSEI`, `YAHOO:^NSEBANK`) and stocks (`YAHOO:RELIANCE.NS`) from NSE; Bitcoin and Ether (`BINANCE:BTCUSDT`, `BINANCE:ETHUSDT`) from Deribit |
| `GET /api/resolve?symbol=btc` | `{ id, exchange, ticker }`: what a typed symbol means |
| `GET /api/search?q=apple` | Up to 30 `{ symbol, name, type, exchange }` matches |
| `GET /api/candles?symbol=BTCUSDT&tf=1h&limit=500` | `{ symbol, tf, provider, candles: [{ time, open, high, low, close, volume }], notes }`, oldest first. When supplied by the feed, `quote` carries the upstream UTC Unix time in seconds (or `null`), a `mode` of `delayed` or `unknown`, and optional `delayMinutes`. `stale: true` means cached candles were served after an upstream failure. `limit` is 10 to 20000 (default 1500) |
| `GET /api/quotes?symbols=BTCUSDT,AAPL` | `{ "BINANCE:BTCUSDT": { price, changePct, volume }, ... }`, up to 200 symbols |
| `GET /api/screener?universe=crypto` | Screener rows for `crypto`, `stocks` or `etf` |
| `GET /api/crypto/overview` | The crypto market: `{ marketCap, marketCapChangePct, volume, btcDominance, ethDominance, fearGreed, breadth }`, where `breadth` counts the top 500 coins up and down over 24 hours, 7 days and 30 days |
| `GET /api/crypto/sectors` | Crypto sectors: `[{ id, name, marketCap, changePct, volume, top }]`, biggest first |
| `GET /api/crypto/funding` | Binance perpetual futures funding for the top 500 coins: `[{ ticker, symbol, price, ratePct, hours, yearPct, next }]` |
| `GET /api/calendar` | This week's economic events |
| `GET /api/dividends?symbols=US:AAPL,NSE:RELIANCE` | Each symbol's dividends and splits of the last two years, from Yahoo's chart data, kept for a day |
| `GET /api/company-dates?symbols=US:AAPL,NSE:RELIANCE,YAHOO:7203.T` | Each stock's next earnings date (`from`, `to`, `estimate`, analysts' average `eps` and `revenue`), its last four quarterly `reports` (`date`, `quarter`, `eps`, `estimate`) and `exDividend` date, for all six markets. Coins, indices and forex answer `{ status: "none" }` |
| `GET /api/news?symbol=AAPL` | Headlines. `symbol=market:US` (GB, JP, DE, HK), `india` or `crypto` gives that feed, and each headline that names companies or coins has their symbol ids in `symbols` |
| `GET /api/indicators` | Every indicator id with its inputs (key, type, default) and output keys |
| `GET /api/financials?symbol=AAPL&frequency=annual` | Income statement, balance sheet, cash flow and ratios |

`provider` and `notes` say where the bars came from (and whether they're delayed), the same text the chart shows.

## Backtests

`POST /api/backtest` runs the strategy tester on the server. The strategy is the same JSON the tester's "Edit as JSON" shows (the README's Strategy format section):

```json
{
  "symbol": "BTCUSDT",
  "tf": "1D",
  "limit": 1500,
  "strategy": {
    "indicators": { "fast": { "id": "ema", "params": { "length": 9 } }, "slow": { "id": "ema", "params": { "length": 21 } } },
    "entryLong": [{ "left": "fast", "op": "crossesAbove", "right": "slow" }],
    "exitLong": [{ "left": "fast", "op": "crossesBelow", "right": "slow" }],
    "feePct": 0.1, "slippagePct": 0.05
  },
  "quantChecks": true,
  "equity": false
}
```

It returns `{ symbol, tf, provider, bars, from, to, stats, trades }`:

- `stats`: `netProfitPct`, `buyHoldPct`, `maxDrawdownPct`, `totalTrades`, `winRatePct`, `profitFactor`, `sharpe`, `sortino`, `avgTradePct`, `exposurePct` and more.
- `trades`: `[{ side, entryTime, exitTime, entryPrice, exitPrice, pnlPct, bars, entryReason, exitReason }]`.
- `equity` (when you send `"equity": true`): `[{ time, value }]` per bar.
- `quantChecks` (when you send `"quantChecks": true`): `{ passed, total, gates: [{ label, value, pass }], walkForward, monteCarlo }`. The same walk-forward, overfitting, deflated Sharpe, cost stress, nearby settings and Monte Carlo checks as the tester's gold box.

`POST /api/scan` checks rules on the latest bar of many symbols at once (up to 150 a request): `{ symbols: [...], tf, indicators, rules: [{ left, op, right }], within }` returns `[{ symbol, pass, passes, close }]`. With `within` (1 to 20, default 1) a rule passes when it held on any of the last that many bars.

Indicator ids are the built-in ones (`ema`, `rsi`, `macd`, `bb`...) and your own (`custom:<file name>`). `GET /api/indicators` lists every one with its inputs and outputs.

## Your own data files

| Request | Does |
|---|---|
| `POST /api/import/bars?name=NAME` | Body: an OHLCV CSV. Saves it and returns `{ symbol: "CSV:NAME", bars, tf, from, to }`. Chart or backtest it as `CSV:NAME` on its own timeframe or longer |
| `POST /api/import/signal?name=NAME` | Body: a `time, position` CSV (1, 0, -1). Returns `{ id, strategy }`: send that `strategy` to `/api/backtest` with the bars it was made on |
| `GET /api/imports` | Your imported bar files |

The README's "Your own data files" section has the column and time formats.

## Community scripts

Scripts added from the community library are kept as data (`data/community.json`), never in the custom folder, and the server never runs them: only the app's sandbox does ([community-scripts.md](community-scripts.md)).

| Request | Does |
|---|---|
| `GET /api/community` | The scripts you added: `[{ id, name, kind, author, version, sha256, description, code, addedAt, updatedAt }]` |
| `POST /api/community` | Body `{ id }`: adds a library script, or updates the one you have, with the code the library lists |
| `DELETE /api/community/<id>` | Removes one |
| `GET /api/community/library` | The library's list: `{ scripts, fetchedAt, stale?, error? }`, kept for an hour; `?refresh=1` asks again. While the library can't be reached, the last copy (up to a week old) comes back with `stale` |
| `GET /api/community/library/<id>` | One library script with its `code`, refused when the code doesn't match the list's SHA-256 |

The library is read from `raw.githubusercontent.com`. `OW_COMMUNITY_URL` points the server at another copy laid out the same way (`index.json` and `scripts/<id>.js`): an address on an approved host, or a folder on this computer.

Requests for `/api/...` made as a script or worker load (`Sec-Fetch-Dest: script`, `worker`, `sharedworker` or `serviceworker`) are refused with 403.

## Alerts and webhooks

Alerts run inside the app every 15 seconds, as long as it's running.

| Request | Does |
|---|---|
| `GET /api/alerts` | Lists alerts |
| `POST /api/alerts` | Adds one (body below) and returns it with its `id` |
| `PATCH /api/alerts/<id>` | Changes fields, e.g. `{ "active": false }` |
| `DELETE /api/alerts/<id>` | Deletes it |
| `GET /api/alerts/log` | The last 500 times an alert fired |
| `POST /api/alerts/check` | Checks every alert now instead of waiting |
| `GET /api/events` | A live stream (server-sent events) with an `alert` event each time one fires |

```json
{
  "symbol": "BINANCE:BTCUSDT", "tf": "1h",
  "conditions": [{ "left": "close", "op": "crossesAbove", "right": 100000 }],
  "match": "all",
  "indicators": {},
  "trigger": "oncePerBarClose",
  "webhook": "https://your-server.example/hook",
  "message": "BTC closed above 100k"
}
```

- `op`: `>`, `<`, `>=`, `<=`, `crossesAbove`, `crossesBelow`, `crosses`. Up to 5 conditions; `match` is `all` or `any`.
- Rectangle entry is a standalone alert: `{"symbol":"NASDAQ:AAPL","tf":"15m","left":"close","op":"entersZone","right":{"low":200,"high":205},"trigger":"oncePerBarClose"}`. Use one symbol and finite numbers with `low < high`; omit `watchlist` and `conditions`. The first successful check after creation, restart or a bounds change sets the baseline. Later checks compare the last two completed bars (a bar is confirmed when the next appears). A close outside followed by one inside or on either edge fires once for that bar. The drawing is not linked; replace both bounds with `PATCH` to update them.
- `trigger`: `once` (then it switches off), `oncePerBar` or `oncePerBarClose`.
- `watchlist`: send the name of one of your watchlists instead of `symbol` and the alert checks every symbol on it. `once` then means once per symbol, and each event's `symbol` says which one fired.
- Earnings reminder: `{"kind":"earnings","symbol":"NASDAQ:AAPL","daysBefore":3}` (or a `watchlist` instead of `symbol`). It fires once for each coming earnings report of the stock, or of each stock on the list, when the report is `daysBefore` days away or fewer (0 to 30), and stays on for the next quarter. It needs no `tf`, `conditions` or `trigger`; `message`, `webhook` and `phone` work as for other alerts. The dates are those of `/api/company-dates`, looked at every 30 minutes. The event's `text` reads like `Alert: AAPL reports earnings in 3 days, on 2027-01-28 (expected)`.
- `webhook`: when it fires, the app POSTs JSON to this URL. Discord, Slack and Telegram URLs get their own message format; any other URL gets `{ text, alert, event }`, where `event` is `{ alertId, symbol, tf, text, price, barTime, at }`. That's the hook for your own code: point it at a small server of yours and act on the alert there.

## Your own AI app (MCP)

AI apps that support MCP (the Model Context Protocol) can read OpenWick while it's running: ask about a stock, why it moved on a day, or what the markets did this week, and the app looks it up here. It's read-only: nothing can change your charts, alerts or lists through it, and your journal and portfolio aren't offered.

- **Address:** `http://127.0.0.1:3777/mcp`, the Streamable HTTP transport (one JSON-RPC message per `POST`, answered as JSON, no sessions or streams). In an app's settings, add a server of the HTTP (or "streamable HTTP") kind with that URL.
- **An app that only starts local commands** can reach it through a bridge such as `npx mcp-remote http://127.0.0.1:3777/mcp`, which needs Node.js.
- **Who may connect:** a program on this computer (the address is `localhost` or `127.0.0.1`). A request from a web page on another site is refused, as is anything that isn't JSON.

| Tool | Gives |
|---|---|
| `search_symbols` | Symbols matching a name or ticker, in the six stock markets and crypto |
| `get_quotes` | Price, today's change, name, market and sector for up to 50 symbols |
| `get_candles` | Up to 500 bars: `[date or time, open, high, low, close, volume]`, oldest first |
| `why_did_it_move` | For a symbol's day (`date` as `YYYY-MM-DD`, the latest by default): its move and how unusual it was, its benchmark's move, its sector's median move, the same one-line verdict as the app's card, the other markets that day, and headlines kept from around then |
| `get_world_board` | The six benchmarks and Bitcoin, day by day (up to 60 weekdays), with worldwide rises and falls |
| `get_watchlists` | Your watchlists and their sections |

As in the app, `why_did_it_move` says what moved at the same time, not what caused it, stock prices can be delayed, and nothing is investment advice.
