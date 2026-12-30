# Changelog

What changed in each version of OpenWick. The section for a version is also the text of its
release on GitHub.

## v0.8.0

### Added

- The weekly review opens with a sentence or two summing up the week, compares your portfolio with your market's benchmark and names the holdings that moved it most, counts the watchlist symbols that beat their market, and shows the journal's green days, best and worst setup, mistakes cost, day notes and how win rate, P&L and total R compare with last week and the four-week average.
- Share cards in the Journal: a picture of one trade (its result in R and %, entry, exit and its chart) or of a month's calendar, wide or square, to copy or download. Money amounts stay off unless you tick them in.
- The Journal is split into three tabs: Calendar, Trades and Stats, so each part has the page to itself. The summary numbers sit at the top of Stats, and the filters sit on the tab bar and apply to all three. Share buttons are labelled, and the whole page has a calmer look: plain headings, numbers in the page's own font, roomier rows and an open grid of trade figures.
- Trades can be added to the Journal by hand, for brokers without a supported file: symbol, long or short, quantity, entry and exit, with an optional stop and fees. They can be edited or deleted later.
- **Learn.** A new page in the menu (☰) for reading Wikipedia's articles on money and markets inside OpenWick: search any term, or start from a reading list of about 80 articles in 11 sections, from saving and inflation to charts, options, crypto and famous crashes. Articles open in the app's language where Wikipedia has them, in a clean layout with their contents beside them, and the ones you read stay on your computer to read again without internet. The home page ends with a few first articles, and the finance tips link to them. The reading list ticks off the articles you've opened, and an article shows its reading time and how far along you are.
- **Earnings and dividend dates on stock pages.** A stock's page shows its next earnings date, marked expected until the company confirms it, and its next or last ex-dividend date, for all six markets.
- **Earnings on the chart.** Daily, weekly and monthly stock charts mark the last four quarterly reports with an E, green when earnings per share beat the analysts' estimate and red when they fell short, and show the next report's date after the last bar. Turn it off under Settings, Marks.
- **Earnings in the screener and the watchlist.** The screener has an Earnings view with each stock's next report date, the analysts' EPS estimate, the last EPS and its surprise, and Next earnings works as a filter, such as 0 to 7 days. In the watchlist, a stock reporting within 14 days shows E and the date before its name.
- **Earnings this week on the home page.** Under your watchlist, the reports due in the next 7 days among the stocks in all your watchlists and your holdings, soonest first.
- **Coming up on the portfolio page.** Each holding's next earnings report and next ex-dividend date within 90 days, in one list, soonest first.
- **Earnings reminders.** A new kind of alert reminds you a chosen number of days before each earnings report of a stock, or of every stock on a watchlist.
- **Drawing on indicator panes.** Trend lines, levels, channels, shapes, text and the brush work on the RSI, the MACD and any indicator with a pane of its own, in its values. An alert can follow a line drawn there, such as the RSI crossing a trend line.
- **Community scripts.** Indicators → Community lists indicators and strategies other people published, sorted by likes, newest or recently updated and included in search. Each has a page with a preview on your chart, a strategy's results, the code and, for an update, what changed since your version. Added scripts run sealed off from your data and the internet, and a strategy opens in the Strategy tester.
- **Options.** A new Options view shows a symbol's option chain one expiry at a time, with implied volatility and Greeks, a summary of the price, the at-the-money volatility, the expected move, the put/call ratio and max pain, and open interest by strike. US stocks, ETFs and the S&P 500, Nasdaq-100 and Russell 2000 come from Yahoo, delayed about 15 minutes; NIFTY 50, NIFTY Bank and NSE stocks with options come from NSE, updated every few minutes; Bitcoin and Ether come from Deribit, live.
- **Option strategies.** Click an ask in the chain to buy or a bid to sell, and the Options view shows the strategy's cost, maximum profit and loss, breakevens and profit or loss across prices; a volatility smile chart shows implied volatility by strike.
- **Paintings for the home page.** Settings → Appearance → Home page picture now offers ten more public-domain paintings beside the tulips, from Hokusai's Great Wave to Van Gogh's Starry Night, each with a short card, or a photo of your own.
- **Volume in the screener.** A Volume view shows each stock's shares traded today, its average over the 20 sessions before, relative volume and value traded, for all six markets. Relative volume works as a filter and in screener alerts, and a Volume shockers screen finds stocks trading 3 times their usual volume or more.
- **Most active and volume shockers.** Markets → Movers has Most active (by value traded today) and Volume shockers tabs, for the whole list or any index, and the home page's Movers card has a Volume tab with both.
- **Daily briefs on your phone.** Settings → Notifications sends a morning brief before your home market opens and an evening recap after it closes to Telegram, Discord or ntfy: the other markets, your holdings' day, the biggest moves on your lists, earnings and events due, alerts close to firing and the alerts that fired. On Telegram the figures sit in neat columns, and connecting takes one press of Start in your own bot.
- **Write a screen as a query.** Screener → Write a query takes conditions in plain words, one per line, such as `Market cap > 500 AND Return on equity > 15 AND Debt to equity < 0.5`, with OR, NOT, brackets and sums between figures. It filters the table as you type and runs the conditions that read even when one doesn't, listing the skipped lines with the field you probably meant. It knows the wording of Indian screening sites (Market Capitalization, Price to earning, DMA 200, Net profit latest quarter, Pledged percentage…), reads 5-year figures as the 3-year ones and says so, has a list of fields to click in and a few examples, and works with Alert on new matches.
- **More figures in the screener.** ROCE, ROCE and ROE averaged over 3 years, profit growth a year over 3 years, PEG, the sector's median P/E, earnings yield, the Graham number, the 50- and 200-day averages as prices, and the latest and previous quarter's revenue and profit, for all six markets. Yahoo's free figures go back 4 years, so 3 years is the longest span.
- **Technical scans of the whole list.** The screener's Technical rule checks every row that passes the filters, not only the 100 largest, with progress, matches showing as they're found and a Stop button. It takes several conditions, matched all or any, can look back over the last 3 to 20 bars, so a golden cross a few days ago still counts, and has ready-made setups: RSI oversold and overbought, golden and death cross, MACD crossing up, 20-day and Bollinger breakouts, and a strong uptrend.
- **All NSE stocks in the screener.** Beside the NIFTY 500, a list of every NSE main-board stock, about 2,600, with the same views, queries, technical scans and alerts. Figures for the companies outside the NIFTY 500 download from Yahoo the first time you open it, with promoter holding and pledges from NSE, and refresh weekly; small companies' figures can be incomplete.
- **Numbered rows and pages in the screener.** Each row shows its place in the list, and long lists come in pages of 100 (1–100, 101–200…) instead of one long scroll. CSV export still takes the whole list.
- **Promoter holding and pledges.** For NIFTY 500 stocks, the screener's Balance sheet view shows the promoters' share, how it changed since the quarter before, and how much of it is pledged, from NSE's shareholding filings, refreshed with the weekly figures.
- **Marks for symbols without a logo.** Indices, volatility indices, currency pairs, gold and silver get a small drawing in the watchlist, search and home lists, in the same circle as company logos.
- **Sharing scripts.** Publish in the Script editor checks a script and opens GitHub with the community library's form filled in. Make it mine copies a library script into your own scripts, where it can be changed and used in alerts.

### Changed

- Coins in the Binance pairs list now have their logos too, not only the top 500, and futures quoted per 1,000 coins (1000PEPE) use the coin's logo.
- Pages load faster, most of all on the phone over Wi-Fi: the app's files are sent compressed, files that haven't changed aren't sent again, and the chart page loads the code for its tabs, the script editor, the indicator picker and the share card only when you first open them.
- The Journal shows a month calendar right under the summary, each day green or red by its result, with the month's best, worst and average day beside it and the year as 12 months above it. Click a day for its trades, how it went and a note. Captured and Mistakes cost now have plain explanations too. Each day with a result is tinted one shade of green or red with its figure in strong green or red, and the Journal's sample data (/journal?demo=1) keeps the app's own menu bar.
- **A new home page layout.** The market ticker runs across the top, recently viewed holds up to two lines, a World indices box sits under the side column, and news lists show five headlines. The paintings are recropped to the frame, with one chosen to suit light or dark themes.
- **The Paper theme is lighter**, a softer cream for the page, panels and chart.
- **Light mode by default.** OpenWick now starts in the Chalk theme until you pick another, instead of following the computer's light or dark setting. A theme you already picked stays as it is, and Settings → Appearance or the moon button in the top bar switch to Dark or any other theme.
- **A simpler first chart.** A new install's first chart opens with Volume and a 21-period EMA, without the RSI pane. Indicators adds it back.
- **Slimmer page headers.** The title at the top of Markets, Screener, News, Journal and the other main pages takes about half the space, so what you came for starts higher.
- **Settings in two groups.** Chart settings (Candles, Labels, Scales, Background and Marks) and app settings (Appearance, Network, Backup, Phone on Wi-Fi and General) are listed separately.
- **Pick your broker in the journal.** Before your first import, choose your broker to see only where it keeps its trade file.

### Fixed

- Logos for companies in your holdings and watchlists from the US, UK, Japan, Germany and Hong Kong are now downloaded even if you never open that market's pages, and are kept while you hold or watch them.
- **Return on assets for fast-growing companies.** Total assets now come from the same report as equity, the newest quarter when there is one, instead of the last yearly report. Before, a company whose equity had grown since its last annual report could show a return on assets above its return on equity. Figures already saved correct themselves at the weekly refresh.
- **Pane resizing under dialogs.** The strip for resizing indicator panes showed through Settings and other dialogs and could be dragged there. It now stays under them.
- **The chart after a share card.** Making a share card left the chart at the card's height, empty below it, until the window was resized, and a window made bigger later could cut the chart off. The chart now keeps its size.

## v0.7.0

### Added

- **Opening Range indicator.** Draws the high and low of the first 30 minutes of the day on intraday charts, or any length from 1 to 240 minutes, for the latest day only or for every day.
- **Dividends on the portfolio page.** For each holding, what it paid in the last 12 months with today's quantity, its yield on cost and current yield, and the months its ex-dates usually fall in, with a month-by-month chart of the year ahead if each payment came again, and the total in your home currency and in each currency paid. It is an estimate from past payments, not a forecast.
- **Find similar past moments.** Right-click any bar to see the 10 stretches of that symbol's own history whose price path looked most like the bars leading up to it, and what followed each one, with the best, median and worst outcome and how many went up; these are past patterns, not predictions.
- **Portfolio from transactions.** The portfolio page can now work from your transactions instead of a snapshot: import a broker file the journal reads or a CSV with dividends, splits, fees and cash, or add rows by hand, in one account per broker, and see holdings by average cost, realised and unrealised gain, dividends, XIRR, time-weighted return and a chart of value against the money put in, all in your home currency and each holding in its own. Splits from the price data are applied, and a snapshot stays as it was.
- **What happens next?** A second tab beside the Strategy tester shows what the price did 1, 5 and 20 bars after each past time a condition held (a big fall, a gap, RSI under 30, a new 52-week high or your own conditions), for one symbol, a watchlist or an index, next to every bar of the same symbols. Past results don't predict what comes next.
- **Why did your portfolio move today?** The portfolio page splits the day's change into what each holding's own market did, what its sector did beyond that, its own part and the exchange rate against your currency, weighted by value, and lists the holdings that added and took away the most, each opening its Why did it move? card. Markets that haven't traded today are shown as closed or not open yet. It shows what moved at the same time, not what caused it.
- **How your holdings move together.** The portfolio page shows how closely your holdings, or the symbols on any watchlist, moved together over 3 months, 1 year or 3 years: a correlation matrix, the average correlation, the most and least alike pairs and roughly how many groups they move in. It works across markets and crypto, in your home currency or each symbol's own, and describes the past, not what comes next.
- **Net worth page with goals.** A Net worth page in the ☰ menu adds up what you type in (cash, deposits, property, gold, pensions, loans and cards) with your Portfolio holdings in your home currency, saves a snapshot each month for a history chart, and shows whether a goal's monthly saving, at the yearly return you assume, reaches its target by its date. Nothing connects to a bank.
- **Weekly review.** A new page in the ☰ menu sums up a week from Monday to Sunday: your portfolio's value change, your watchlist's moves with their Why did it move? cards, the six markets' benchmarks and Bitcoin day by day, your journal's trades and mistake tags, the notes you wrote and the next week's calendar for your markets. Save it as an image or copy it. From Saturday to Monday the home page links to it.
- **Alerts on your phone.** Set up ntfy, a Telegram bot or a Discord webhook once under Phone notifications in the Alerts tab, then tick "Also send to my phone" on any alert or screener alert. The message gives the symbol, what fired, the price, the day's change and, on a big day, how many times its usual daily move it was. Send test shows the service's own answer, and the details stay in the data folder on this computer.
- **Share card.** The new button beside the chart image download makes a picture of the chart to post: the chart as shown, with the symbol, last price, the change today and over the bars in view, and optionally the facts of the last bar's move, as a wide or square PNG to copy or download.
- **Chart-reading practice.** A Practice page in the top bar shows an unnamed chart from one of the six markets or the top coins, with dates and prices hidden; say whether the price is higher or lower some bars later, watch the bars play in and see what it was, then go straight on to the next chart. Today's answers are listed under the game. A Quick practice comes first, a Simulation mode replays a hidden chart bar by bar to trade long or short with a stop and a target that stay at their prices (set them by percent or by clicking the chart, and move the stop to your entry), pauses on each exit to show the result and your winning streak, then reviews your trades against holding, and daily challenges give everyone the same ten charts each day at 5, 10, 20 and 30 days ahead, a skill rating with ranks follows each game, with a result to copy or save as an image and a streak of days played, all behind a start screen and in a full-window game view under the site's top bar, with the interval and number of bars in view. Your results stay on this computer. It is practice for reading charts, not a way to predict prices.
- **Backups.** Settings → Backup copies your charts, watchlists, journal and other files to a folder you choose, once a day or when you ask, and restores one after saving what you have now.
- **Export and import in one file.** Settings → Backup can export all your data, including practice progress and settings, as one file to keep or move to another computer, with data feed keys and alert secrets left out unless you include them, and import it again.
- **Command palette.** Press Ctrl+K (Cmd+K on a Mac) on any page, or pick Command palette in the ☰ menu, to type your way to a page, a calculator, a Settings page, an action such as light or dark, the language or the market (on the chart also indicators, alerts, replay, layouts, chart types and drawing tools) or a symbol.
- **Tips on finance terms.** Labels such as P/E, RSI, drawdown, CAGR and R in the screener, stock pages, the chart's Overview, calculators, journal and portfolio have a dotted underline; point at one, focus it or tap it for a plain explanation in your language. Settings → Appearance turns them off.
- **Phone on Wi-Fi.** Turn it on in Settings to see your watchlists, alerts and portfolio on your phone over your own network, read-only and paired with a one-time code.
- **Your own home page picture.** Settings → Appearance lets you hang a photo of your own in the frame beside the home page headline, in place of the tulip painting.
- **Read-only access for your own AI app.** AI apps that support MCP can connect to `http://127.0.0.1:3777/mcp` while OpenWick runs and look up quotes, bars, why a symbol moved on a day, the World view and your watchlists. Nothing can be changed through it, and the journal and portfolio aren't offered. See the local API guide.
- **World view on the Markets page.** A World tab shows the six markets' benchmarks and Bitcoin side by side, day by day over the last 15 weekdays, each day shaded by how big the move was for that market, with worldwide rises and falls marked. Click a day for its Why did it move? card.
- **Since you were last here.** The home page lists the unusual daily moves of the symbols in your watchlists since your last visit (up to two weeks back), biggest first, each with a Why? button for its card. It stays hidden when nothing moved much.
- **Calculators.** A new Calculators page (in the top bar) lists eleven calculators, and each one opens on its own with its inputs beside the answer. Position size works with a lot size, fees and leverage and shows targets at 1R to 3R. Risk-reward takes up to four targets and your win rate and shows what the plan makes on average. Average price follows buys and sells with the profit so far. The liquidation price comes with the margin, a return at an exit and a table for other leverage. SIP and lump sum can work back from a goal and show inflation and a year-by-year table and chart. SWP shows how long monthly withdrawals last or the most a sum can pay, and XIRR gives the yearly return of money put in and taken out on different dates. CAGR works from two dates, and the return in your currency splits the price and exchange-rate parts, also in money. Trading charges for each market show the buy and the sale side by side with the price to break even. What you type is kept on this computer.
- **Why did it move?** Right-click any bar (or click a big-move dot) for a card with that bar's move and how unusual it was for the symbol, next to what its market did over the same bar: NIFTY 50, the S&P 500, FTSE 100, Nikkei 225, DAX or Hang Seng for stocks, and Bitcoin for crypto. For stocks it adds the median move of the largest companies in the same industry (or sector) on that market's list. One sentence sums it up: a normal-sized move, with its market, with its sector, partly with either, mostly its own, or against its market. It shows what moved at the same time, not what caused it. Below that, headlines about the symbol and its market from around that bar. OpenWick now keeps the headlines it fetches on your computer (up to 300 per symbol or market, for three years), so older bars get them too as time goes on. On a chart shown in another currency, it also gives the move in that currency and how much of it came from the exchange rate. For a daily bar, it also shows what the other markets did that day (Nikkei 225, Hang Seng, NIFTY 50, DAX, FTSE 100, S&P 500 and Bitcoin), and says when the move was part of a worldwide rise or fall. The same card opens for a stock's latest day from the watchlist (right-click a row), from Why? on the Markets gainers and losers lists, from a fired alert in the Alerts tab, and from a trade in the journal (the day it closed).
- **Big moves on the chart.** A small dot marks a bar that rose (above it) or fell (below it) far more than usual for that symbol: at least 4 times the average move of the 60 bars before it, or 2.5 times on 4 times the average volume. With the cursor on it, the status line says how many times the usual move it was. It works the same in every market and on crypto, on any timeframe. Hide these dots, on the card a dot opens, turns them off, and Settings → Events turns them back on.
- **A 10-minute interval** in the chart's interval list, for stocks, indices and crypto.
- **Position size on the long and short position tools.** Enter your account size and the risk per trade, as a percentage or a fixed amount, and the drawing shows how many shares or coins to trade and what you would lose at the stop and make at the target, in the chart's currency, with the same quantity whichever currency the chart is shown in.
- **Paper trade a position plan.** The wallet button on a selected long or short drawing opens paper trading with the order ticket filled in from it: a limit, stop or market order at the entry, the stop and target, and the amount for the sized quantity. Check it and press Buy or Sell; nothing is sent until you do.
- **Recently viewed on the home page.** The last 8 stocks, indices and coins you opened, on their own page or on the chart, with today's prices. Clear empties it.
- **Pick an index for the home page's gainers and losers.** Show the day's top movers of any broad-market index, such as NIFTY 50, NIFTY MIDCAP 100, the Nasdaq-100 or the FTSE 100, instead of only the main list. The choice is remembered, See all opens the Movers page on the same index, and the lists update every minute.
- **Everything about the symbol in the chart's details card.** The Overview tab in the chart's side panel shows the 52-week range, performance from one week to one year, RSI and moving-average distance, valuation, profit and growth, four years of revenue and profit, the balance sheet, the five biggest peers (click one to open it), the indices the stock is in, three headlines and a link to its full page. Indices show their range, performance and technicals.

### Changed

- **A simpler top bar.** The heatmap is now a tab on the Markets page, next to World. A ☰ menu before the OpenWick logo holds Portfolio, Notes, the language and Settings, and the light or dark switch stays in the top bar.
- **Clearer links to more.** Links such as See all, All movers and Open full chart are now outlined buttons with an arrow.
- **Currency signs on prices.** Prices on the home page, in the chart page's watchlist and in your portfolio show their currency (₹, $, £ or pence, ¥, €, HK$), so prices from different markets are easy to tell apart. Indices stay in points.
- **Drawings default to deep charcoal blue.** New drawings, and drawings never given a colour, are deep charcoal blue in light themes and a lighter shade of it in dark themes, so they stay visible. It replaces violet in the colour swatches too.
- **Light mode uses the Chalk theme.** The light and dark button now switches between Chalk and Dark, and a new install follows the system with them. If you used the Light theme without changing its colours, light mode moves to Chalk; Light is still in Settings, Appearance.
- **Global markets on the home page.** The home page heading reads "Global markets. On your machine.", with a line under it: "No account. No tracking. Your data stays on this computer."
- **A fresh look for the main pages.** Markets, Screener, News, Journal, Calculators, Portfolio, Net worth, Notes and Weekly review each open with their own small animated scene, and their tables, cards and panels have a flatter, cleaner look.
- **Screener filters in one panel.** The screener's filters sit together in one panel, and wide tables stay inside their frame, with long sector names wrapping.
- **The day at a glance on the Movers page.** Cards above the list show the top gainer, the top loser, the biggest company and how many stocks are up, down and unchanged.
- **Home page lists, news and calendar.** The lists show each symbol's logo, each news panel leads with its latest story, and the calendar shows each event's date as a block with how far away it is.
- **Buttons rounded like the panels.** Buttons in the chart window have the same corner radius as the panels around them.
- **The watchlist uses the whole side panel.** The resizable details card under it is gone; the same details are in the Overview tab.
- **Remove a recent from search.** Each recent result in a search box (on the site pages and the chart) has a × that takes it out of the list. The Clear button on the home page's Recently viewed section is gone.
- **One top bar on every page.** The home page's bar now matches the others, the page links are bolder, the current page is marked with an underline instead of a grey pill, the search box is outlined, and the bar no longer shifts between pages that scroll and pages that don't.
- **Long and short positions, reworked.** One click places a ready position (stop 1.5 average bar ranges away, target at 2:1). Separate handles move the entry, the stop, the target and the width, each keeping the others where they are. The target and stop prices are tagged in the price scale (TP: and SL:). The box shows no text until it is selected, and the entry line never does, so its handles stay easy to grab: selected, the target's tag shows the move and the R:R, and the stop's the move (with sizing, the money at each and the quantity). After the entry, the box shades what the price did, and the drawing toolbar sits above the whole box.
- **Figures on financial bar charts show at once.** Pointing at a year or quarter in the Financials view, on a stock's page or in the Overview panel shows its figures straight away, every series of that period together.
- **A new look for the chart window.** The top bar, drawing tools, chart, side panel and strategy tester are now separate rounded panels with a gap between them, and the drawing tools sit in a compact bar in a bar that runs the full height of the window. The side panels open from named tabs along the top of the panel (Watchlist, Overview, Alerts, Calendar and Objects, on one line; the panel opens on Watchlist, and in languages with longer names the tabs scroll sideways) instead of the icon strip on the right; the arrow at the end of the tabs hides the panel. The Overview tab shows everything about the chart's symbol at full height.
- **Two toolbars on the chart window.** The top bar holds the symbol with its price and day's change, market hours, the Chart, Financials, Seasonals, News, Technicals and Notes views as tabs, and undo, redo, image, CSV, fullscreen, theme and settings. The interval, chart type, indicators, templates, alert, replay, layouts, chart count and sync sit in a toolbar on top of the chart. On a narrow window labels shorten to icons before anything moves into More.
- **Chart only.** The button in the chart's top-right corner, beside the price scale, hides the top bar, side panel and bottom panels and makes the window full screen. The drawing tools stay, with a short toolbar for the interval, chart type, indicators and alerts; the arrow in that toolbar folds them away too, and Show tools brings them back. Exit chart only, or Esc, returns to the full window.
- **Notes as a view.** Notes open from the Notes tab in the top bar, at full width, instead of from the side panel. News is in the top bar too, so both are gone from the side panel.
- **A quieter info line on the chart.** The symbol, interval and market sit in a small outlined chip, the open, high, low and close are in the text colour, and only the bar's change is coloured, as a tinted pill.
- **A cleaner watchlist on the chart.** Each row shows the ticker over the company or index name, the price with today's change under it, and the percentage change as a coloured pill. The chart's symbol is marked by a line at its left, and the column headings still sort the list.
- **A movable target on the long and short position tools.** Drag the target's handle, above the entry on a long and below it on a short, to set the reward-to-risk ratio, which used to stay at 2. Double-clicking the drawing lets you type the target price, and clicking anywhere on the target zone now selects the drawing.
- **Position tool labels stay apart on tight stops.** When the stop or target is very close to the entry, their labels move just outside the drawing instead of covering each other.
- **Drawings are saved in the symbol's own currency.** Drawings made on a chart shown in another currency with an older version were saved at the converted prices, so they are now read as prices in the symbol's own currency and may need to be moved.

### Fixed

- **The top bar stays in view while scrolling.** On the site's pages, the top bar and other parts meant to stay in view scrolled away with the page.
- The chart's Settings button stays in reach on narrow windows, where the top bar used to push it off the edge.
- Bar replay's controls sit in a strip under the chart instead of over its bottom, so they no longer cover the volume bars.
- **Index charts ending a day early.** When Yahoo leaves the latest daily bar of an index unfinished, the bar is now completed from its current price.
- **Panning a chart shown in another currency.** A live chart shown in another currency (Bitcoin in rupees, say) kept jumping back to the latest bar while it was being panned. Heikin Ashi, Renko and the other redrawn chart types had the same problem.
- **Panning during a replay.** A playing bar replay, on the chart or of a trade in the journal, pulled the view back to its latest bar at every step. It now follows only while that bar is in view, so earlier bars can be looked at as it plays.
- **The collapsed side panel on the chart.** Hiding the panel left its content squeezed into the narrow strip. The strip now shows only the arrow that opens it, and the whole strip opens it.
- **Search results open on the first click.** A result clicked slowly, or while more matches were arriving, could fail to open in the search on the home page and the site's top bar.
- **Positions and ranges.** Price changes on the price range and measure tools show the same decimals as the price (72.01, not 72.0067), the entry line of a long or short position has a readable tag, long and short positions have their own icons, and the tool names in the menu stay on one line.
- **Drawings on a chart shown in another currency.** Drawings now convert with the candles, each point at its own bar's rate, so they stay on the candles they were drawn on in any currency.
- **Alerts made on a chart shown in another currency.** Alerts from a drawing, a zone or the chart's menu now use prices in the symbol's own currency, which alerts are checked in, and the alert dialog and the alerts list say which currency that is.
- **The symbol details under the watchlist on a chart shown in another currency.** The open, previous close and day's range were partly converted while the price was not. They are now all in the symbol's own currency, like the price and the watchlist, and they no longer read Heikin Ashi or Renko bars as prices.
- **Your home market is saved for the whole computer again.** Switching it from the globe in the top bar only changed the browser it was made in; the desktop app and other browsers on the same computer kept the old one.
- **Top gainers and losers on the home page.** On a day when fewer than 8 stocks rose, the gainers list filled up with falling stocks, and the losers list did the same on a rising day. Each list now shows only stocks that moved its way.

## v0.6.1

### Added

- **The Kaufman Adaptive Moving Average (KAMA),** under Moving averages. It follows price closely in a steady trend and flattens when the market chops.
- **The Schaff Trend Cycle (STC),** under Momentum. It shows trend turns in its own pane from 0 to 100, with lines at 25 and 75. OpenWick now has 95 built-in indicators.
- **US market holidays and early closes.** The market status knows the NYSE and Nasdaq holidays for 2026 and 2027 and the 13:00 closes on the day after Thanksgiving and on Christmas Eve, when after-hours runs from 13:00 to 17:00.

### Changed

- **Running from the code needs Node.js 20 or newer.** Node.js 18 no longer gets security updates. The desktop apps bring their own Node.js, and the one-command install downloads a current one when it finds an older version, so neither needs anything from you.

### Fixed

- **Portfolio symbols without an exchange.** A symbol written without its exchange, such as AAPL or SHEL, was always taken as an NSE stock. It now counts as a stock of the market picked at the top of the page, unless only another market lists it, and a file with an Exchange column uses it for each row. Zerodha's files are NSE as before.
- **Hourly charts of recently listed stocks load again.** Yahoo refuses a two-year hourly history for some stocks that listed about two years ago (Swiggy, for one), so their 1h, 2h and 4h charts failed. The chart now asks for a shorter history instead.
- **Journal imports report unreadable rows.** Importing a file that added nothing said everything in it was already in the journal, even when some of its rows couldn't be read. It now says how many were already there and how many were left out.
- **Indicator panes keep their height.** A pane such as RSI or MACD dragged to a new height went back to the default within a second or two on a live chart, and on any change of symbol or timeframe. It now keeps its height, which is saved with the layout.

## v0.6.0

### Added

- **What's new.** A new page, `/whats-new`, shows the release notes of the newest version, with a link to every release on GitHub. The home page shows your version, small, above the headline: green when it's the newest release, grey when a newer one is out. It opens What's new.
- **Recently used indicators.** The indicator picker has a Recently used section with the last 12 indicators and strategies you added, newest first. It opens there when the list has something in it, and Clear the list empties it.
- **Kraken trades in the journal.** The journal imports Kraken's Trades export (CSV), and the trades show on Kraken's charts.

- **Crypto in Markets.** Markets has a Crypto view next to Movers and Breadth. It shows the size of the whole crypto market, Bitcoin's and Ethereum's share of it, a fear and greed reading, and how many coins rose over 24 hours, 7 days and 30 days. Its tables list the biggest coins with their 7- and 30-day moves and distance from their all-time high, the day's gainers and losers, crypto sectors such as Layer 1, DeFi, memecoins and AI, and futures funding rates.
- **Companies and coins under news headlines.** On the News page, a market or crypto headline shows the companies and coins it names, such as NVDA or BTC, with today's move. Click one to open its page.
- **Sample holdings on the Portfolio page.** Before you import anything, Or look around with sample holdings fills the page with five holdings from your market and one from abroad, so you can see the totals, P&L and sector mix. Nothing is saved, and Close the sample empties the page again.
- **A Williams Vix Fix example indicator.** `docs/examples/williams-vix-fix.js` plots the Williams Vix Fix in its own pane with a Bollinger Band, and colours the spikes that reach the band. Copy it into your `custom/` folder to use it.
- **New custom indicator files wait for your OK.** A file added to your `custom/` folder from outside OpenWick no longer runs on its own: it waits under Indicators → My scripts, where you can read the code, turn it on or delete it. It's asked once per file, and files you save in the Script editor or already had are on.

### Changed

- **A neutral chart in the Dark and Light themes.** The chart area is plain charcoal in Dark and light grey in Light, without the navy tint, and the high and low labels on the price scale are grey. Indicators are gold by default, with grey for their second line, such as MACD's signal or RSI's average, and colours you picked yourself stay as they are.
- **A painting on the home page.** The forest photo is replaced by Hans Bollongier's Floral Still Life, a vase of striped tulips painted in 1639, two years after tulip mania, the first famous market bubble, burst. It glows out of the dark beside the headline in dark themes and hangs as a framed print in light ones, with a small caption. The home page also downloads far less: 55 to 190 kB instead of up to 2.4 MB.
- **Clearer dividers between chart panes.** RSI, MACD and other indicators in their own panes are now set apart from the price chart and from each other by a visible band, instead of a faint one-pixel line.
- **The market summary is on the first screen of the home page.** The picture and headline above it are a shorter band, so the summary shows without scrolling.
- **The top story on the News page no longer has an empty area** above its headline.
- **The empty Notes page explains notes once,** beside the list instead of in both columns.
- **Brokers in a neutral order.** The journal lists the brokers it reads alphabetically, with Any other broker last, and the Portfolio page's Zerodha steps are one item after the any-broker CSV.
- **The Screener's Custom technical rule row** opens with a chevron like the rest of the app, instead of the browser's own triangle.
- **A tidier top bar.** The page links sit next to the logo, with the current page in a soft pill. The search box is on the right with its Ctrl K shortcut shown, and the market, language, notes and theme buttons are grouped before Charts. In a narrow window a menu button lists every page, so they stay one click away.
- **Shorter index names in lists.** Watchlists and other lists show long index names in their short form, such as Dow Jones, Nasdaq and VIX, so they fit; the full name shows when you point at the row and on the details panel.
- **Indicators in their own pane are named in that pane.** RSI, MACD and other indicators under the chart show their name, values and a remove button at the top left of their pane, and no longer take up room in the list over the price chart.
- **OpenWick contacts only approved services.** Every outside service it uses is listed with what it's for in `lib/hosts.js`, and the app refuses any other address, including when a service redirects. Webhooks you set up for alerts still go wherever you point them.
- **The pages are locked to OpenWick's own server.** They can't load scripts from elsewhere or send data anywhere except the chart's live prices from Binance, and other sites can't embed them.
- **Desktop updates come only from OpenWick's GitHub releases.** An update offered from any other address is refused before it downloads.
- **The EMA ribbon squeeze example no longer comes installed.** New copies start with an empty `custom/` folder, and the example is in `docs/examples/` to copy there. Copies that already have it keep it.

### Fixed

- **Company revenue is back** on stock pages, in the screener and in the financials charts. Yahoo stopped filling the revenue figures it used to send, so OpenWick now reads them where Yahoo moved them, and figures downloaded without revenue are downloaded again.

## v0.5.1

### Added

- **Bybit spot trades in the journal.** The journal now imports Bybit's spot trade history export. The trades show on Bybit's own spot charts, such as `BYBIT:BTCUSDT`, which can now be opened like any other symbol, with a live spread for the strategy tester.
- **The Ulcer Index indicator,** under Volatility. It measures how deep and how long prices have fallen from their recent high. OpenWick now has 93 built-in indicators.
- **Rectangles that extend to the edge of the chart.** Two buttons on a rectangle's toolbar stretch it to the left or right edge, so a price zone stays in view as new bars arrive.
- **A colour for each Fibonacci level.** On the two Fibonacci tools, the colour panel now sets each level's colour, and style templates keep them.
- **The data source and delay under the symbol.** Settings → Status line → Data source and delay shows which provider a chart's price comes from, whether it is live, delayed or stale, and the provider's own quote time. It is off by default.
- **2026 NSE and BSE holidays.** Market status, the bar countdown and intraday bar times skip the 2026 closures and open for the Budget and Muhurat special sessions. When a closure lies ahead, the markets menu names the day the market reopens.
- **A Node.js example for the local API,** next to the Python and Rust ones in `docs/examples`.

### Changed

- **BSE symbols (`.BO` and the Sensex) are now shown as BSE** instead of NSE, with the same hours and holidays.

## v0.5.0

### Added

- **Ten interface languages.** OpenWick is now in English, Simplified Chinese, Traditional Chinese, Japanese, Korean, Spanish, Portuguese (Brazil), German, French and Italian. It starts in your system's language when it's one of these. Change it with the new language button in the top bar, or in Settings on the chart page. The README is also translated into the nine other languages.
- **Favorite intervals.** Star any interval in the interval menu, custom ones such as 45m included, and it shows as a button in the chart's top bar, in the order you starred them.
- **Quick measure.** With the cursor, Shift + click on the chart and move the mouse to see the price change, the percent change, the number of bars and the time between the two points. Click again to fix the end; Esc or the next click clears it. Nothing is saved.
- **Themes and a colour panel.** Five new themes, Graphite, Ember, Moss, Paper and Chalk, join Light and Dark. Settings → Appearance changes each theme's colours with a live preview: accent, background, panels, text, chart background, grid, crosshair, line charts, and candle bodies and wicks. Reset to preset puts a theme's own colours back. The theme is saved on this computer and used on every page.
- **Style templates for drawings.** Save a drawing's colour, thickness, line style and Fibonacci levels under a name, apply it to another drawing made with the same tool, make it the default for new drawings, or reset a drawing to the standard look. The Fibonacci tools also take your own levels.
- **Favorite drawing tools.** Star any tool in the left toolbar's menus to put it on a small bar over the charts. Drag the bar by its handle to where you want it; it keeps its place.
- **Remove drawings with the middle mouse button.** Middle-click a drawing to remove it, or hold the middle button and sweep across several. Locked drawings stay, and one Undo brings back everything a sweep removed.
- **A magnet for drawings.** A button on the left toolbar sets it to off, weak or strong. Weak snaps a point to a candle's open, high, low or close when the pointer is close to it; strong always snaps. Holding Ctrl (Cmd on Mac) still snaps at full strength.
- **Exact points for drawings.** Double-click a drawing to type the date and price of each of its points. Dates follow the chart's time axis, and only the fields you change move.
- **Pre-market and after-hours bars on US stock charts.** Intraday charts of US stocks and funds now show pre-market (04:00 to 09:30 New York time) and after-hours (16:00 to 20:00) bars, with their history, lightly shaded. The Ext button next to the symbol turns them off for that chart. Daily and longer bars, indices and other markets keep the regular session. The countdown, indicators, alerts set on the chart and the strategy tester use the same bars. Prices outside the regular session can be thin and delayed, and when Yahoo isn't answering the chart falls back to the regular session.
- **A portable Windows app.** Each release now has a portable `.exe` next to the installer. It needs no install and runs from any folder or a USB drive, keeping its data in an `OpenWick-data` folder next to it instead of in AppData. It doesn't update itself: when a new version is out, it says so and links to the new portable file.
- **A link to OpenWick on GitHub** at the end of Settings → General, under the credits.
- **A network proxy setting.** Settings → Network offers Use system proxy (the default), Manual (an HTTP proxy as `host:port`, or a SOCKS5 proxy as `socks5://host:port`) and Off. It covers every request OpenWick makes to the internet: prices, news, the calendar, logos and the desktop app's update check. A change applies straight away, with no restart, and Test connection shows which data sources answer before you save. The `HTTPS_PROXY` environment variable still works, now on every supported Node version.

### Changed

- **The Windows installer's file name now ends in `-setup.exe`** (for example `OpenWick-0.5.0-win-x64-setup.exe`), and the portable app's in `-portable.exe`, so the two can't be mixed up.
- **US intraday bars of 2 hours and longer start at the 09:30 open,** like hourly bars and the countdown already did. They used to start on the UTC hour.
- **The first start follows the system's light or dark setting** instead of always opening dark. A light or dark choice made before this version is kept.

## v0.4.3

### Fixed

- **Trade markers no longer read backwards.** A long trade's Sell was always drawn above the candles, so a losing trade whose exit came a bar or two after the entry looked like it was bought low and sold high. An exit now sits on the side the price went: under the bars when it filled below the entry, over them when it filled above. This applies to the journal and to the journal markers on the main chart.
- **Fills close together no longer print over each other.** Adding to a position or scaling out a few bars apart used to stack two labels in one place; the first label now shows the total.
- **MAE and MFE lines appear straight away.** The first trade shown when the journal opened got its MAE and MFE lines only after you clicked another trade and came back.

### Changed

- The web demo opens on its best trade, a six-day winner, and has a Star on GitHub link in its top bar.

## v0.4.2

### Fixed

- **No more grey lines across intraday charts.** The dashed line at the start of each day and the shaded trading hours on crypto and forex charts made busy charts look jittery, and weren't from an indicator, so turning indicators off didn't remove them. Both are now off, for new and existing users. Settings → Scales and lines (Day separators) and Settings → Canvas (shaded hours) turn them back on.
- **Chart changes are kept even if you close straight away.** Adding or removing an indicator, or any other chart change, is saved a moment later; closing the app or the page within that moment could lose it. The change is now saved as the page closes, and the desktop app waits for it before quitting.
- **Exchange-prefixed tickers open the right market.** `TSE:7203` and `HKEX:700` failed to load, and `LSE:SHEL` or `XETR:SAP` showed the US listing instead of London or Frankfurt. They now open 7203.T, 0700.HK, SHEL.L and SAP.DE, and `NASDAQ:AAPL` or `NYSE:BRK.B` open the US stock.

## v0.4.1

### Fixed

- **The desktop app updates itself again.** Since v0.3.0, the update package left out the desktop app's own files, so installed apps downloaded each new version, refused it, and said nothing. The package now has them, and every release is installed once with the app's own updater before it's published, so a package the app would refuse can't go out again. Copies on v0.3.0 and v0.4.0 pick up this version by themselves.
- **No more silent misses.** If a new version can't be downloaded by itself, the app now says so and offers the installer. It also checks again every six hours while it stays open, not only when it starts.

## v0.4.0

### New

- **Trade journal** (`/journal`, in the top bar as Journal). Drop in your broker's file and see every trade you made, on its chart, with the numbers that tell you what's working.
  - **Import from nine brokers' files:** Zerodha's tradebook (equity and F&O, CSV or Excel), Interactive Brokers (Activity Statement CSV, or a Flex Query's Trades section), Binance and Coinbase trade history, Robinhood, Charles Schwab, Webull, Trading 212 and Groww, or any CSV with Date, Time, Symbol, Side, Quantity and Price (Fees, Currency and Exchange optional). Shares from all six markets and crypto. Futures and options from Zerodha count in the stats (they have no chart). Each import can be taken out again on its own (Settings).
  - **Indian charges:** Zerodha's tradebook has no charges in it, so the journal adds an estimate of brokerage, STT, exchange and SEBI fees, stamp duty, GST and the DP charge from the published rates (intraday, delivery, futures and options). It can be turned off; the page then says the figures are before charges. Buys and sells are matched into complete trades by themselves: flat to flat, with scaling in and out, shorts, and a fill that goes through zero closing one trade and opening the next. Importing the same file again adds nothing.
  - **Every trade on the chart:** entry and exit markers, lines at the entry, exit and stop, and how far price went against you (MAE) and in your favour (MFE) while you were in, in R or %. MAE and MFE come from the finest bars still kept for the trade's dates (5-minute for the last 60 days, hourly for two years, daily before that). The main chart shows your trades too (Settings → Events turns them off).
  - **Stats:** win rate, expectancy (average R a trade), average win and loss in R, profit factor, total R, max drawdown, net P&L (trades in other currencies converted at today's rates into one currency you can pick), and an equity curve in R or money. Broken down by setup, symbol, weekday, time of day (in each exchange's own hours), mistake and long/short, with the longest winning and losing streaks and how long winners and losers were held. Filter by period, symbol, setup or tag.
  - **Calendar:** daily P&L by month with weekly totals; click a day for its trades, a note and how the day went.
  - **R spread:** how many trades ended in each band of R, and what the total would be without your three best trades.
  - **MAE / MFE map:** every trade by how far it went against you and for you, with what that says about your stops and exits.
  - **R:** type a stop price on a trade to set its 1R; trades without one use a default stop distance (2% of the entry, changeable in the journal's Settings).
  - **One screen to review:** the trade list sits beside the picked trade (↑ and ↓ move through them), with the key numbers above and the performance views below.
  - **Review:** replay any trade bar by bar from before the entry (play, step, three speeds; the open P&L in R as it goes), or open it on the full chart with Replay already started at the entry. Tag the setup and mistakes ("Moved stop", "FOMO entry", "Early exit", your own), and add a note. A "Mistakes cost" card shows the R lost on tagged trades and your expectancy without them.
  - **Export** the trades with their R, MAE, MFE, tags and notes as a CSV.
  - The file is read in your browser; the trades are kept in `data/journal.json` on your computer.
- **Try the journal without installing anything:** the same page runs on the website with 30 sample trades on made-up prices (https://openwick.netlify.app/demo/). Your own file can be dropped in there too; it stays in your browser.

## v0.3.0

### New

- **Six countries.** A country picker in the top bar (the globe): India, USA, UK, Japan, Germany and Hong Kong. The home page, Markets, Screener, Heatmap, News and the calendar show the picked market, with crypto on every country's pages. It's guessed from your time zone and remembered; a link with `?country=US` opens that market.
  - **USA:** S&P 500 + Nasdaq-100 (518 stocks), the S&P 500, Nasdaq, Dow Jones, Russell 2000 and VIX, and the 11 sector funds.
  - **UK:** FTSE 350, with the FTSE 100, FTSE 250 and All-Share.
  - **Japan:** Nikkei 225, with TOPIX.
  - **Germany:** DAX and MDAX, with the SDAX and TecDAX.
  - **Hong Kong:** the Hang Seng Index, with Hang Seng TECH and HS China Enterprises.
- **Every country gets every page:** movers and breadth, the screener with company figures, the heatmap by sector, stock pages (financials, peers, index weights, news), market news from local English sources, and its economic calendar (Fed, Bank of England, Bank of Japan, ECB, China).
- **Charts follow each exchange:** trading hours, Tokyo's and Hong Kong's lunch breaks, the bar countdown, live refresh and session shading come from the symbol's own exchange. Prices show in the right currency (pence for London shares).
- **Portfolio for any country:** any CSV with Symbol, Quantity and Average price columns (`NASDAQ:AAPL`, `SHEL.L`, `7203.T`, `SAP.DE`, `0700.HK`), or typed in. Countries can be mixed; totals are converted at today's rates, and your sectors are compared with the country's main index.
- **Watchlist files** read and write other exchanges' tickers (`NASDAQ:AAPL`, `LSE:SHEL`, `TSE:7203`, `XETR:SAP`, `HKEX:700`).
- **Updates without the installer:** the desktop app (Windows, macOS and Linux) downloads only OpenWick's own files, about 7 MB instead of the whole installer, checks them against the release's checksum, and asks to restart (Restart now, Later or Skip this version). A version that fails to start is set aside automatically and the previous one is used; installing an older installer rolls back. Only a release that needs a newer desktop runtime asks for the installer.
- **First-run setup:** the first time OpenWick opens (desktop app or browser), it asks which markets you follow (India, USA, UK, Japan, Germany, Hong Kong and crypto; tick any) and which is home, with your time zone's market ticked already. Each market gets a starter watchlist: its main indices, its five biggest companies by market cap, its currency and gold; crypto gets the big coins. The first chart opens on the home market's main index. The choice is saved in the data folder, so the desktop app and a browser agree. Settings → General → Markets runs it again (adding lists, never replacing yours). People already using OpenWick never see it.
- **Market dot in the chart's top bar:** green while the chart's market is open, red while it's closed (crypto is always open; forex closes for the weekend). Hover for when it opens or closes; click for every market at a glance. The country menu's dots are red for closed markets too.

### How data is loaded

- The name lists for every country come with the app (about 150 KB in all), so search and switching are instant.
- A country's company figures and logos download in the background the first time you open it, and refresh weekly while you keep using it.
- A country not opened for 30 days has its figures and logos deleted; they come back the next time.
- Prices are never saved.

### Better

- **Search** finds stocks and indices from every country, and suggests the picked country's before you type.
- **Big numbers** read the way each country writes them: crore and lakh crore for India, millions and billions elsewhere.
- **Script editor, full screen:** write indicators and strategies in JavaScript with line numbers, highlighting, a console that names the line of an error, and a live preview on the active chart's bars (lines, markers, inputs to try, and a strategy's backtest). Start from six templates. Strategies written in code show in the Strategy tester under "Written in code". The Strategy tester itself has a full-screen button too.
- **More shortcuts:** Alt + a letter for 23 drawing tools (Alt+D pen, Alt+Y ray, Alt+P pitchfork, Alt+L long position…), Alt+A alert, / indicators, Ctrl+D clone, Ctrl+C and Ctrl+V copy a drawing to any chart, arrow keys to move a drawing, Alt+Shift+H hide all drawings, Alt+Shift+L lock them, Alt+Shift+S chart image. Press ? for the list.
- **Indicators on a higher timeframe:** Timeframe is now the first setting in every indicator's Inputs, with every common timeframe from 3 minutes to 1 month (only those above the chart's). The daily 200 EMA on a 15-minute chart matches the daily chart exactly, and history never peeks ahead.
- **Divergences on RSI and MACD:** Settings → Divergences: Regular, or Regular and hidden. Lines on the oscillator between the two pivots, arrows on the candles, and a signal output for alerts and the strategy tester.
- **VWAP bands:** one, two or three standard deviations around the VWAP (one by default), reset with each session.
- **Relative Volume (RVOL):** intraday, the session's volume so far against the usual volume by the same time of day; on daily bars, each bar against the average of the ones before. Bars from 2× are highlighted.
- **Auto Fib Retracement:** the last swing's Fibonacci levels (0 to 1, extensions optional), labelled on the price scale and redrawn as new swings form.
- **Auto Trendlines:** support and resistance through recent pivots, the newest unbroken ones running to the last bar, with "B" arrows where lines were broken and a break signal for alerts.
- **Company metrics on the chart for every country:** the 21 Fundamentals metrics (revenue, EPS, market cap, P/E…) now work for US, UK, Japanese, German and Hong Kong stocks too, in each company's own currency ($114B, £207B, ¥39.86T; crore for India). London prices in pence are handled.
- **Calendars for every country:** the USA, UK, Germany (euro area), Japan and Hong Kong (China) now list central-bank decisions from each bank's published schedule (Fed, Bank of England, ECB, Bank of Japan, China's Loan Prime Rate) and their index expiries, as well as the week's data, so they're never empty at a weekend. The chart's Calendar panel has all six countries.
- **No India default for the rest of the world:** a first visit picks the nearest of the six markets by time zone (the USA when none is near).
- **Fixes:** Breadth no longer says "NIFTY 500" for other countries; Japan's and other countries' news leave out Indian outlets and non-English headlines, and a failed news top-up is retried within a minute; a Hong Kong home tile with one price point no longer breaks its sparkline; US stock pages show volume as a whole number and market cap as $5.21T; the portfolio's quantities use the right digit grouping; the README no longer says "India first". Only one top-bar menu opens at a time (several could stay open together), and clicking Layouts again closes its menu. India's company figures and logos no longer download at start for people who don't follow India; like every other country, they come the first time an India page is opened. The chart's Financials view works for stocks in every country (it only knew India's). The exchange clock's tooltip names the right market. Pages, installers and examples no longer assume India.
- **Top bar always fits:** no more sideways scrolling. In a narrower window some labels become icons, then the least-used buttons move into a "More" (⋯) menu at the right end.
- **Price in the browser tab:** the tab shows the chart's symbol, last price and today's change (for example "RELIANCE 1,382.60 ▼ −0.97%"), updated live.
- **Shorter right-click menu:** at most 10 rows on the chart (alert, horizontal line or copy at the price, paste, indicators, hide or remove drawings, remove indicators, settings) and 8 on a drawing.
- **Script editor, redesigned:** one clean top bar (Scripts menu, name, Run, Save, Add to chart), the code on the left and the preview on the right, each in its own box so nothing overlaps; errors show under the code with a "Go to line" button; the preview can be resized or hidden, and moves under the code in a narrow window.
- **Fold the indicator list:** a small arrow under the symbol name hides the indicator names on the chart (it then shows how many there are) and brings them back.
- **Smoother pen:** freehand strokes keep every mouse sample at its exact position (they used to step from candle to candle) and are drawn as smooth curves.
- **Countdown on/off:** a clock button in the corner below the price scale shows or hides the countdown to the bar's close on every chart (also in Settings → Scales).

## v0.2.0

### New

- **Markets page** (`/markets`, Markets in the top bar), with two parts:
  - **Movers:** the full lists behind the home page's panels. Shows today's gainers and losers among the NIFTY 500 or within any of 34 indices (NIFTY 50, NIFTY BANK, NIFTY IT and others). Also lists every sector, broad-market and strategy index sorted by today's move, and for crypto the biggest coins, gainers and losers. Every column sorts.
  - **Breadth:** market breadth for any index: stocks up and down, 52-week highs and lows, the share above their 50- and 200-day averages, and sectors. Includes one table comparing every index.
- **Notes**, beside the chart and on their own page (`/notes`, the notes icon in the top bar):
  - Four kinds: trade ideas (entry, stop and target, with risk, reward and R:R worked out), investment theses (fair value and upside), journal entries and plain notes.
  - A note linked to a symbol shows how far the price has moved since you wrote it.
  - Pin, tag, search, filter and download notes as Markdown.
  - Notes are saved as you type, on your computer.
- **Your watchlist on the home page**, as a compact list with live prices that folds after nine symbols.

### Better

- **Live stock charts:** while NSE is open, Indian stock and index charts refresh every 2.5 seconds, and the current candle is built from minute data.
- **Top bar:** the chart button is now called Charts, Movers and Breadth share one Markets link, and Notes is an icon beside light/dark.
- **Dialogs:** confirmations, names and messages open in the app's own dialog instead of the browser's "localhost says" boxes. Deletes get a red button.
- **Dropdowns:** select boxes and the app's menus now share one design in both themes. Long choices end in "…".
- **Tables:** the Markets and Breadth tables fit the window, shortening long names and hiding the least important columns on smaller screens.
- **Watchlist panel:** the chart's side panel is labelled Watchlist, with the list name beside it.

### Fixed

- **Candles:** 5-minute and other intraday candles could show as thin lines that jumped forward during market hours until the page was reloaded.
- **Holidays:** charts no longer refresh at the fast market-hours rate on NSE holidays.

## v0.1.0

The first release.
