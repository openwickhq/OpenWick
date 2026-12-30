<p align="center">
  <img src="public/img/logo.svg" width="72" height="72" alt="OpenWick logo" />
</p>

<h1 align="center">OpenWick</h1>

<p align="center">
  <b>Charts, screeners, options and a trade journal for six stock markets and crypto.</b><br />
  Free and open source. It runs on your own computer: no account, no API keys, no ads, no paid plan.
</p>

<p align="center">
  <a href="https://github.com/openwickhq/OpenWick/releases/latest"><img src="https://img.shields.io/github/v/release/openwickhq/OpenWick?label=version&color=18a57b&style=flat-square" alt="Latest version" /></a>
  <a href="https://github.com/openwickhq/OpenWick/releases"><img src="https://img.shields.io/github/downloads/openwickhq/OpenWick/total?label=downloads&color=333333&style=flat-square" alt="Downloads" /></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-333333?style=flat-square" alt="Windows, macOS and Linux" />
  <img src="https://img.shields.io/badge/languages-10-333333?style=flat-square" alt="10 languages" />
  <img src="https://img.shields.io/badge/licence-MIT-333333?style=flat-square" alt="MIT licence" />
</p>

<p align="center">
  <a href="#download"><b>Download for Windows, macOS or Linux</b></a> ·
  <a href="https://openwick.netlify.app/demo/">Try the journal in your browser</a> ·
  <a href="https://openwick.netlify.app">Website</a> ·
  <a href="CHANGELOG.md">What's new</a>
</p>

<p align="center">
  <b>English</b> · <a href="docs/README.zh-CN.md">简体中文</a> · <a href="docs/README.zh-TW.md">繁體中文</a> · <a href="docs/README.ja.md">日本語</a> · <a href="docs/README.ko.md">한국어</a> · <a href="docs/README.es.md">Español</a> · <a href="docs/README.pt-BR.md">Português</a> · <a href="docs/README.de.md">Deutsch</a> · <a href="docs/README.fr.md">Français</a> · <a href="docs/README.it.md">Italiano</a>
</p>

![OpenWick in use: four markets on synced charts, one chart with its indicators, an option chain and its volatility smile, a market heatmap, a screener and the trade journal](docs/screenshots/demo.gif)

## Everything is in the free download

There is no paid version and nothing is locked. What you get:

| | |
|---|---|
| **Markets** | US, UK, Germany, Japan, Hong Kong and India, each with its own screener, heatmap, movers, trading hours and holidays. Plus live crypto and forex |
| **Screener** | Filter by any figure, or write the screen as a query in plain words. Technical scans of the whole list, and alerts on new matches |
| **Charts in one layout** | Up to 16, sharing a symbol and a crosshair |
| **Indicators** | 96, with no limit per chart. Write your own in JavaScript |
| **Drawing tools** | 25, on the price chart and on indicator panes |
| **Bar replay** | On any timeframe, with paper trading in a practice account |
| **Options** | Chains with implied volatility and Greeks, and a strategy's payoff |
| **Alerts** | On price, indicators or your trend lines, to a pop-up, your phone, Discord, Slack or Telegram |
| **Trade journal** | Import from 11 brokers or any CSV, with a calendar of green and red days |
| **Backtesting** | Strategies with fees, slippage, stops and targets |
| **Practice game** | Real charts with the names and dates hidden: call the next move or trade them bar by bar |
| **Account needed** | None. Your data stays on your computer |

## Download

| Your computer | File from [the latest release](https://github.com/openwickhq/OpenWick/releases/latest) |
|---|---|
| **Windows 10 or 11** | `OpenWick-x.y.z-win-x64-setup.exe` (installs and updates itself), or `OpenWick-x.y.z-win-x64-portable.exe` (no install: run it from any folder or a USB drive) |
| **Mac with an Apple chip** (M1 and later) | `OpenWick-x.y.z-mac-arm64.dmg` |
| **Mac with an Intel chip** | `OpenWick-x.y.z-mac-x64.dmg` |
| **Linux** | `OpenWick-x.y.z-linux-x86_64.AppImage` (any distribution, updates itself) or `OpenWick-x.y.z-linux-amd64.deb` (Debian, Ubuntu) |

Open the file and you're done. It needs no admin rights, and new versions keep all your charts and settings.

<details>
<summary><b>The first launch asks whether you trust the app</b> (the downloads aren't code-signed yet)</summary>

- **Windows:** "Windows protected your PC". Click **More info**, then **Run anyway**.
- **Mac:** when macOS says it can't check the app, click **Done** (not Move to Trash), then open **System Settings → Privacy & Security**, scroll down and click **Open Anyway**.
- **Linux:** make the AppImage runnable first: `chmod +x OpenWick-*.AppImage`.

Not sure which Mac you have? Apple menu → **About This Mac**: "Chip: Apple M…" is an Apple chip.

The installer and the AppImage update themselves after a restart. The portable app and the .deb tell you when a new version is out and link to it.
</details>

## What you can do

### Chart any market

15 chart types, from candles and Heikin Ashi to Renko and point & figure, on any timeframe, including ones you type in. 96 indicators, 25 drawing tools, layouts of up to 16 charts, and bar replay to practise on past days. Earnings reports and unusually big moves are marked on the chart.

| | |
|---|---|
| ![A daily chart of Apple with its 50 and 200-day averages, volume, the RSI and the watchlist](docs/screenshots/chart.png) | ![Four markets side by side: Eli Lilly, Bitcoin, Toyota and Shell](docs/screenshots/layout.png) |
| **One chart** with as many indicators as you like | **Up to 16 charts,** any mix of markets and timeframes |

### Find what to trade

For each market: a screener with ready-made screens, a heatmap, today's gainers, losers, most active stocks and volume shockers, sectors, market breadth, news, an economic calendar, and a page for every company with its financials, peers and next earnings date.

Write a screen the way you'd say it, one condition per line, such as `Market cap > 50000 AND Return on capital employed > 25 AND Debt to equity < 0.5`, with 3-year averages, PEG, the sector's median P/E and, for Indian stocks, promoter holding and pledges. Then scan everything that passes with technical rules such as a golden cross or a 20-day breakout. India's screener also covers every NSE main-board stock, about 2,600.

| | |
|---|---|
| ![The screener with a written query: US stocks over $50 billion with a return on capital above 25%, low debt and sales growing more than 10% a year](docs/screenshots/screener.png) | ![Heatmap](docs/screenshots/heatmap.png) |
| **Screener:** filter any market by value, growth, dividends or technicals, or write a query (here the S&P 500 and Nasdaq-100) | **Heatmap:** a whole market at a glance |
| ![A company page](docs/screenshots/symbol.png) | ![Markets](docs/screenshots/markets.png) |
| **Company pages:** price, key stats, financials, peers and news (here Toyota) | **Markets:** today's gainers, losers, most active stocks, volume shockers and sectors (here the DAX and MDAX) |

### Trade options

One expiry's chain at a time with open interest, volume, implied volatility and Greeks, the move the market prices in, the put/call ratio and max pain. Click a bid or an ask to build a strategy and see what it pays at expiry. For US stocks and indices, NSE indices and stocks, and Bitcoin and Ether.

![The NIFTY 50 option chain with open interest by strike, max pain and the put/call ratio](docs/screenshots/options.png)

### Learn from your own trades

Drop in your broker's trade file, or add trades by hand. See every trade on its own chart, a calendar of green and red days, your win rate, expectancy and R, which setups work, what each mistake you tag has cost, and share cards for a trade or a month. [Try it in your browser with sample trades →](https://openwick.netlify.app/demo/)

![A winning trade on its own chart, with its entry, exit, stop, R and setup](docs/screenshots/journal-trade.png)

| | |
|---|---|
| ![The journal calendar, with each day's profit or loss](docs/screenshots/journal.png) | ![Journal stats: win rate, expectancy, the equity curve in R and results by setup](docs/screenshots/journal-stats.png) |
| **Calendar:** every day's result, and each month at a glance | **Stats:** win rate, expectancy, your equity in R, and what works by setup, symbol and time of day |

### Practise reading charts

A chart game on real charts from all six markets and the top 100 coins, with the names, dates and prices hidden. **Quick practice:** say whether the price is higher or lower a few bars later, then see what it was. **Simulation:** trade a hidden chart bar by bar with a stop and a target, and try to beat holding. **Daily challenge:** the same charts for everyone each day, with a streak to keep. It's practice for reading charts, not a way to predict prices.

![The practice game: pick Quick practice, call Up on a hidden chart, and see the move and the company revealed](docs/screenshots/practice.gif)

### Never miss a move

Alerts with up to five price or indicator conditions, or a trend line being crossed, on one symbol or a whole watchlist. As a pop-up and sound, or a message to your phone (ntfy), Discord, Slack or Telegram. Earnings reminders too, and a morning brief before your market opens and an evening recap after it closes: the other markets, your holdings' day, the biggest moves on your lists and the alerts that fired.

### Build and share your own tools

Write indicators and strategies in JavaScript in the built-in editor, backtest them, and publish them to the [community library](https://github.com/openwickhq/community-scripts), where others add them with one click. Community scripts run in a sandbox with no internet and no access to your data.

### And more

A portfolio page in your home currency, a weekly review of your portfolio, watchlist and trades against the market, notes, technical ratings, and articles on money and markets to read inside the app. [See everything OpenWick does →](docs/features.md)

## Your data stays yours

- **No account and no OpenWick server.** Watchlists, drawings, layouts, alerts, trades and notes are plain files in a folder on your computer. Settings → Backup copies them anywhere you like.
- **No analytics or tracking.** OpenWick contacts only the services listed in [`lib/hosts.js`](lib/hosts.js), each with what it's for, and refuses every other one. The only exceptions are webhooks you set up for alerts.
- **Free public data.** Crypto is live from Binance, with Coinbase, Kraken and others as backups. Stocks come from Yahoo and Nasdaq and can be delayed, by up to about 20 minutes on some exchanges. [All sources and their limits →](docs/features.md#where-the-data-comes-from)

## Questions

<details>
<summary><b>Is it really free? What's the catch?</b></summary>

It's free and open source under the MIT licence, with no paid plan, ads or account. OpenWick has no server of its own to pay for: your copy fetches free public market data itself, over your own connection.
</details>

<details>
<summary><b>Can it place real trades?</b></summary>

No. OpenWick isn't a broker. Paper trading and bar replay use a practice account, and the journal reads trades you already made. Nothing in OpenWick is investment advice.
</details>

<details>
<summary><b>Are prices live?</b></summary>

Crypto is live. Stock prices come from free sources and can be delayed, by up to about 20 minutes on some exchanges. Settings → Labels → Data source and delay shows under the chart's symbol where its price came from and how fresh it is.
</details>

<details>
<summary><b>Some data sources are blocked where I live</b></summary>

Settings → Network sends OpenWick's connections through your system proxy, or an HTTP or SOCKS5 proxy you set. Test connection on that page shows which sources work.
</details>

<details>
<summary><b>Is there a phone app?</b></summary>

Not yet, and no cloud sync. With Settings → Phone on Wi-Fi turned on, a phone on your home Wi-Fi can see your watchlists, a small chart and your alerts in its browser. Alerts can also reach your phone through ntfy or Telegram, but only while OpenWick is open on your computer.
</details>

<details>
<summary><b>Does it know each market's holidays?</b></summary>

Market status and bar countdowns know the holidays and early closes of the US and London exchanges for 2026 and 2027, and of NSE and BSE for 2026. Tokyo, Frankfurt and Hong Kong show as open on their holidays for now.
</details>

## For developers

OpenWick is one small Node.js app with no dependencies (Node.js 20 or later).

```bash
git clone https://github.com/openwickhq/OpenWick.git
cd OpenWick
npm start          # opens at http://localhost:3777
```

- **Local API:** quotes, candles, watchlists and more over HTTP on your own computer, for Python, Rust or anything else.
- **MCP server:** AI apps on your computer can read quotes, candles and "why did it move" facts through `http://127.0.0.1:3777/mcp` (read-only).
- **Scripts:** the indicator and strategy API, with examples.

[Read the developer guide →](docs/developers.md)

## Contributing

Bug reports, ideas and pull requests are welcome: see [CONTRIBUTING.md](.github/CONTRIBUTING.md). The easiest way to add something for everyone is a script in the [community library](https://github.com/openwickhq/community-scripts).

## Credits

Made by **Sourav Chakraborty** and the [contributors](AUTHORS). Built on Quant Terminal by Lewis Jackson (MIT). Charts are drawn with [Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache 2.0). The paintings on the home page are in the public domain. Details are in [`NOTICE`](NOTICE) and [`LICENSE`](LICENSE).

**If OpenWick is useful to you, a star on GitHub helps other people find it.**
