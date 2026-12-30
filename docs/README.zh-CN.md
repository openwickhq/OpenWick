<p align="center">
  <img src="../public/img/logo.svg" width="72" height="72" alt="OpenWick 标志" />
</p>

<h1 align="center">OpenWick</h1>

<p align="center">
  <b>面向六个股票市场和加密货币的图表、选股器、期权和交易日志。</b><br />
  免费开源，在你自己的电脑上运行：无需账户、无需 API 密钥，没有广告，也没有付费套餐。
</p>

<p align="center">
  <a href="https://github.com/openwickhq/OpenWick/releases/latest"><img src="https://img.shields.io/github/v/release/openwickhq/OpenWick?label=version&color=18a57b&style=flat-square" alt="最新版本" /></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-333333?style=flat-square" alt="Windows、macOS 和 Linux" />
  <img src="https://img.shields.io/badge/licence-MIT-333333?style=flat-square" alt="MIT 许可证" />
</p>

<p align="center">
  <a href="https://openwick.netlify.app/download"><b>下载</b></a> ·
  <a href="https://openwick.netlify.app/demo/">在浏览器中试用交易日志</a> ·
  <a href="https://openwick.netlify.app">网站</a> ·
  <a href="../CHANGELOG.md">更新内容</a>
</p>

<p align="center">
  <a href="../README.md">English</a> · <b>简体中文</b> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a> · <a href="README.it.md">Italiano</a>
</p>

> 本页译自英文版 README，内容可能略有滞后。如有出入，以英文版为准。

![使用中的 OpenWick：四个市场的联动图表、带指标的图表、期权链及其波动率微笑、市场热力图、选股器和交易日志](screenshots/demo.gif)

OpenWick 覆盖**美国、英国、德国、日本、香港和印度**的股票市场，以及加密货币和外汇。没有付费版本，也没有锁定的功能。

- **免费。** 无需账户、订阅，没有广告。
- **属于你。** 它在你的电脑上运行。你的自选列表、画线和交易记录从不离开你的电脑。
- **开放。** 全部代码都在这里，采用 MIT 许可证。

## 下载

| 你的电脑 | 下载 |
|---|---|
| Windows 10 或 11 | [安装程序（.exe）](https://openwick.netlify.app/download) 或 [便携版（.exe）](https://openwick.netlify.app/download) |
| Mac（Apple 芯片或 Intel） | [磁盘映像（.dmg）](https://openwick.netlify.app/download) |
| Linux | [AppImage 或 .deb](https://openwick.netlify.app/download) |

打开文件即可使用。不需要管理员权限，而且会**自动更新**：新版本会保留你所有的图表和设置。

**Windows 便携版：**无需安装，可在任意文件夹或 U 盘中运行。有新版本时它会提醒你，并给出新文件的链接。

**仅首次运行：**下载的文件还没有代码签名，系统可能会询问你是否信任这个应用。

- **Windows:** 出现“Windows 已保护你的电脑”时，点击**更多信息**，再点击**仍要运行**。
- **Mac:** macOS 提示无法验证该应用时，点击**完成**（不要点移到废纸篓），然后打开**系统设置 → 隐私与安全性**，向下滚动并点击**仍要打开**。
- **Linux:** 先让 AppImage 可执行：`chmod +x OpenWick-*.AppImage`。

## 功能

**为任何市场画图。** 从 K 线、平均 K 线到砖形图共 15 种图表，任意周期。96 个指标，每张图不限数量；25 种画线工具，也能用在指标窗格上；最多 16 张图同时显示；带模拟交易的 K 线回放。财报会标在图表上。

**找到要交易的标的。** 每个市场都有带现成筛选的选股器、热力图、当日涨幅榜、跌幅榜、成交额榜和放量榜、市场宽度、新闻、经济日历，以及每家公司的页面，含财务、同业公司和下次财报日期。

**把筛选条件写成查询。** 每行一个条件，例如 `Market cap > 50000 AND Return on capital employed > 25 AND Debt to equity < 0.5`，还可以用 3 年平均值、PEG 和行业市盈率中位数。然后用金叉、20 日突破等技术规则再筛一遍。印度的选股器还覆盖 NSE 主板全部股票（约 2,600 只），并显示发起人持股和股权质押。

**交易期权。** 一次显示一个到期日的期权链，含持仓量、隐含波动率和希腊值，以及市场预期的波动幅度、看跌/看涨比率和最大痛点。点击买价或卖价即可组建策略，查看到期盈亏。支持美股和美国指数、NSE 指数和股票，以及比特币和以太坊。

**不错过任何行情。** 提醒最多可组合五个价格或指标条件，也可在趋势线被突破时触发，作用于单个标的或整个自选列表，以弹窗或发送到手机（ntfy）、Discord、Slack 或 Telegram 的消息提醒你。还有财报前提醒，以及开盘前的早报和收盘后的晚报。

**从自己的交易中学习。** 导入 11 家券商的成交文件或任意 CSV，也可以手动添加。在图表上查看每笔交易，查看盈亏日历、胜率、期望值和 R、哪些交易形态有效，以及每个错误让你付出了多少。[用示例交易在浏览器中试用 →](https://openwick.netlify.app/demo/)

![一笔盈利交易的图表，标出入场、出场、止损、R 和交易形态](screenshots/journal-trade.png)

**练习看图。** 用六个市场和前 100 种加密货币的真实图表做游戏，隐藏名称、日期和价格。判断几根 K 线后价格是高是低，逐根 K 线交易一张隐藏的图表，或者挑战每日题目。这是看图练习，不是预测价格的方法。

![练习游戏：选择快速练习，在隐藏的图表上选择上涨，然后看到走势和公司](screenshots/practice.gif)

**打造并分享你的工具。** 在内置编辑器中用 JavaScript 编写指标和策略并回测，然后发布到[社区脚本库](https://github.com/openwickhq/community-scripts)，其他人一键就能添加。社区脚本在沙盒中运行，不能联网，也不能访问你的数据。

| | |
|---|---|
| ![用查询筛选的选股器](screenshots/screener.png) | ![热力图](screenshots/heatmap.png) |
| **选股器：**按估值、成长、股息或技术面筛选任何市场，或写一条查询（图中为标普 500 和纳斯达克 100） | **热力图：**一眼看清整个市场 |
| ![公司页面](screenshots/symbol.png) | ![市场](screenshots/markets.png) |
| **公司页面：**价格、主要数据、财务、同业公司和新闻（图中为丰田） | **市场：**当日涨幅榜、跌幅榜、成交额榜、放量榜和行业（图中为 DAX 和 MDAX） |

[OpenWick 的全部功能（英文）→](features.md)

## 你的数据属于你

没有 OpenWick 账户，也没有 OpenWick 服务器。你创建的一切都以普通文件保存在你电脑上的一个文件夹里，设置 → 备份可以把它们复制到任何地方。没有统计分析或追踪：OpenWick 只连接 [`lib/hosts.js`](../lib/hosts.js) 中列出的服务。行情和新闻来自免费的公开数据：加密货币是实时的，股票价格可能有延迟，部分交易所最多约 20 分钟。OpenWick 不是券商，从不发出真实订单。

## 须知

- 提醒和每日简报只在 OpenWick 打开时运行。
- 市场状态和 K 线倒计时知道美国和伦敦交易所 2026 和 2027 年、NSE 和 BSE 2026 年的休市日和提前收盘。东京、法兰克福和香港目前在休市日仍显示为开市。
- 还没有手机应用，也没有云同步。打开设置 → Wi-Fi 手机访问后，连接家中 Wi-Fi 的手机可以在浏览器中查看你的自选列表、小图表和提醒。
- OpenWick 中的任何内容都不构成投资建议。

## 开发者

OpenWick 是一个没有依赖的小型 Node.js 应用。用 `npm start` 从源码运行，用 JavaScript 编写自己的指标、测试策略，或通过本地 API 从 Python 或 Rust 控制它。你电脑上的 AI 应用可以通过它的 MCP 服务器读取行情和 K 线（只读）。 [阅读开发者指南（英文）→](developers.md)

## 致谢

由 **Sourav Chakraborty** 和[贡献者](../AUTHORS)制作。基于 Lewis Jackson 的 Quant Terminal（MIT）。图表由 [Lightweight Charts](https://github.com/tradingview/lightweight-charts)（Apache 2.0）绘制。主页上的画作属于公有领域。详情见 [`NOTICE`](../NOTICE) 和 [`LICENSE`](../LICENSE)。

如果 OpenWick 对你有用，在 GitHub 上点一颗星可以帮助更多人找到它。
