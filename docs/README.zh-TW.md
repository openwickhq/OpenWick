<p align="center">
  <img src="../public/img/logo.svg" width="72" height="72" alt="OpenWick 標誌" />
</p>

<h1 align="center">OpenWick</h1>

<p align="center">
  <b>涵蓋六個股票市場與加密貨幣的圖表、選股器、選擇權和交易日誌。</b><br />
  免費開源，在你自己的電腦上執行：不需要帳號、不需要 API 金鑰，沒有廣告，也沒有付費方案。
</p>

<p align="center">
  <a href="https://github.com/openwickhq/OpenWick/releases/latest"><img src="https://img.shields.io/github/v/release/openwickhq/OpenWick?label=version&color=18a57b&style=flat-square" alt="最新版本" /></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-333333?style=flat-square" alt="Windows、macOS 和 Linux" />
  <img src="https://img.shields.io/badge/licence-MIT-333333?style=flat-square" alt="MIT 授權" />
</p>

<p align="center">
  <a href="https://openwick.netlify.app/download"><b>下載</b></a> ·
  <a href="https://openwick.netlify.app/demo/">在瀏覽器中試用交易日誌</a> ·
  <a href="https://openwick.netlify.app">網站</a> ·
  <a href="../CHANGELOG.md">更新內容</a>
</p>

<p align="center">
  <a href="../README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <b>繁體中文</b> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a> · <a href="README.it.md">Italiano</a>
</p>

> 本頁譯自英文版 README，內容可能略有滯後。如有出入，以英文版為準。

![使用中的 OpenWick：四個市場的連動圖表、加上指標的圖表、選擇權鏈及其波動率微笑、市場熱力圖、選股器和交易日誌](screenshots/demo.gif)

OpenWick 涵蓋**美國、英國、德國、日本、香港和印度**的股票市場，以及加密貨幣和外匯。沒有付費版本，也沒有鎖住的功能。

- **免費。** 不需要帳號、訂閱，沒有廣告。
- **屬於你。** 它在你的電腦上執行。你的自選清單、畫線和交易紀錄從不離開你的電腦。
- **開放。** 所有程式碼都在這裡，採用 MIT 授權。

## 下載

| 你的電腦 | 下載 |
|---|---|
| Windows 10 或 11 | [安裝程式（.exe）](https://openwick.netlify.app/download) 或 [免安裝版（.exe）](https://openwick.netlify.app/download) |
| Mac（Apple 晶片或 Intel） | [磁碟映像檔（.dmg）](https://openwick.netlify.app/download) |
| Linux | [AppImage 或 .deb](https://openwick.netlify.app/download) |

打開檔案即可使用。不需要系統管理員權限，而且會**自動更新**：新版本會保留你所有的圖表和設定。

**Windows 免安裝版：**不需要安裝，可在任何資料夾或隨身碟中執行。有新版本時會提醒你，並附上新檔案的連結。

**僅限第一次執行：**下載的檔案還沒有程式碼簽章，系統可能會詢問你是否信任這個應用程式。

- **Windows:** 出現「Windows 已保護您的電腦」時，按一下**其他資訊**，再按**仍要執行**。
- **Mac:** macOS 表示無法驗證此 App 時，按一下**完成**（不要按丟到垃圾桶），然後打開**系統設定 → 隱私權與安全性**，向下捲動並按**強制打開**。
- **Linux:** 先讓 AppImage 可以執行：`chmod +x OpenWick-*.AppImage`。

## 功能

**為任何市場畫圖。** 從 K 線、平均 K 線到磚形圖共 15 種圖表，任意週期。96 個指標，每張圖不限數量；25 種畫線工具，也能用在指標窗格上；最多 16 張圖同時顯示；附模擬交易的 K 線回放。財報會標在圖表上。

**找到要交易的標的。** 每個市場都有附現成篩選的選股器、熱力圖、當日漲幅榜、跌幅榜、成交值榜和爆量榜、市場寬度、新聞、經濟行事曆，以及每家公司的頁面，含財務、同業公司和下次財報日期。

**把篩選條件寫成查詢。** 每行一個條件，例如 `Market cap > 50000 AND Return on capital employed > 25 AND Debt to equity < 0.5`，也可以用 3 年平均、PEG 和產業本益比中位數。接著用黃金交叉、20 日突破等技術規則再篩一次。印度的選股器也涵蓋 NSE 主板所有股票（約 2,600 檔），並顯示發起人持股和股權質押。

**交易選擇權。** 一次顯示一個到期日的選擇權鏈，含未平倉量、隱含波動率和希臘值，以及市場預期的波動幅度、賣權/買權比和最大痛點。按一下買價或賣價即可組成策略，查看到期損益。支援美股和美國指數、NSE 指數和股票，以及比特幣和以太幣。

**不錯過任何行情。** 提醒最多可組合五個價格或指標條件，也可在趨勢線被突破時觸發，套用在單一標的或整個自選清單，以彈出視窗或傳到手機（ntfy）、Discord、Slack 或 Telegram 的訊息通知你。還有財報前提醒，以及開盤前的早報和收盤後的晚報。

**從自己的交易中學習。** 匯入 11 家券商的成交檔或任何 CSV，也可以手動新增。在圖表上查看每筆交易，查看損益行事曆、勝率、期望值和 R、哪些交易型態有效，以及每個錯誤讓你付出多少。[用範例交易在瀏覽器中試用 →](https://openwick.netlify.app/demo/)

![一筆獲利交易的圖表，標出進場、出場、停損、R 和交易型態](screenshots/journal-trade.png)

**練習看圖。** 用六個市場和前 100 種加密貨幣的真實圖表做遊戲，隱藏名稱、日期和價格。判斷幾根 K 線後價格是高是低，逐根 K 線交易一張隱藏的圖表，或挑戰每日題目。這是看圖練習，不是預測價格的方法。

![練習遊戲：選擇快速練習，在隱藏的圖表上選擇上漲，然後看到走勢和公司](screenshots/practice.gif)

**打造並分享你的工具。** 在內建編輯器中用 JavaScript 撰寫指標和策略並回測，然後發布到[社群腳本庫](https://github.com/openwickhq/community-scripts)，其他人按一下就能加入。社群腳本在沙盒中執行，不能連上網路，也無法存取你的資料。

| | |
|---|---|
| ![用查詢篩選的選股器](screenshots/screener.png) | ![熱力圖](screenshots/heatmap.png) |
| **選股器：**依估值、成長、股利或技術面篩選任何市場，或寫一條查詢（圖中為標普 500 和那斯達克 100） | **熱力圖：**一眼看清整個市場 |
| ![公司頁面](screenshots/symbol.png) | ![市場](screenshots/markets.png) |
| **公司頁面：**價格、主要數據、財務、同業公司和新聞（圖中為豐田） | **市場：**當日漲幅榜、跌幅榜、成交值榜、爆量榜和產業（圖中為 DAX 和 MDAX） |

[OpenWick 的全部功能（英文）→](features.md)

## 你的資料屬於你

沒有 OpenWick 帳號，也沒有 OpenWick 伺服器。你建立的一切都以一般檔案存在你電腦上的一個資料夾裡，設定 → 備份可以把它們複製到任何地方。沒有分析或追蹤：OpenWick 只連線到 [`lib/hosts.js`](../lib/hosts.js) 中列出的服務。報價和新聞來自免費的公開資料：加密貨幣是即時的，股價可能有延遲，部分交易所最多約 20 分鐘。OpenWick 不是券商，從不送出真實訂單。

## 須知

- 提醒和每日簡報只在 OpenWick 開啟時運作。
- 市場狀態和 K 線倒數知道美國和倫敦交易所 2026 和 2027 年、NSE 和 BSE 2026 年的休市日和提前收盤。東京、法蘭克福和香港目前在休市日仍顯示為開市。
- 還沒有手機 App，也沒有雲端同步。開啟設定 → Wi-Fi 手機存取後，連上家中 Wi-Fi 的手機可以在瀏覽器中查看你的自選清單、小圖表和提醒。
- OpenWick 中的任何內容都不構成投資建議。

## 開發者

OpenWick 是一個沒有相依套件的小型 Node.js 應用程式。用 `npm start` 從原始碼執行，用 JavaScript 撰寫自己的指標、測試策略，或透過本機 API 從 Python 或 Rust 控制它。你電腦上的 AI 應用程式可以透過它的 MCP 伺服器讀取報價和 K 線（唯讀）。 [閱讀開發者指南（英文）→](developers.md)

## 致謝

由 **Sourav Chakraborty** 和[貢獻者](../AUTHORS)製作。以 Lewis Jackson 的 Quant Terminal（MIT）為基礎。圖表由 [Lightweight Charts](https://github.com/tradingview/lightweight-charts)（Apache 2.0）繪製。首頁上的畫作屬於公有領域。詳情見 [`NOTICE`](../NOTICE) 和 [`LICENSE`](../LICENSE)。

如果 OpenWick 對你有幫助，在 GitHub 上按一顆星可以幫助更多人找到它。
