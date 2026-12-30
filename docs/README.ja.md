<p align="center">
  <img src="../public/img/logo.svg" width="72" height="72" alt="OpenWick のロゴ" />
</p>

<h1 align="center">OpenWick</h1>

<p align="center">
  <b>6 つの株式市場と暗号資産のためのチャート、スクリーナー、オプション、トレード日誌。</b><br />
  無料のオープンソース。あなたのパソコンで動きます。アカウントも API キーも広告も有料プランもありません。
</p>

<p align="center">
  <a href="https://github.com/openwickhq/OpenWick/releases/latest"><img src="https://img.shields.io/github/v/release/openwickhq/OpenWick?label=version&color=18a57b&style=flat-square" alt="最新バージョン" /></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-333333?style=flat-square" alt="Windows、macOS、Linux" />
  <img src="https://img.shields.io/badge/licence-MIT-333333?style=flat-square" alt="MIT ライセンス" />
</p>

<p align="center">
  <a href="https://openwick.netlify.app/download"><b>ダウンロード</b></a> ·
  <a href="https://openwick.netlify.app/demo/">ブラウザでトレード日誌を試す</a> ·
  <a href="https://openwick.netlify.app">ウェブサイト</a> ·
  <a href="../CHANGELOG.md">更新情報</a>
</p>

<p align="center">
  <a href="../README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <b>日本語</b> · <a href="README.ko.md">한국어</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a> · <a href="README.it.md">Italiano</a>
</p>

> このページは英語版 README の翻訳です。更新が遅れることがあります。内容が異なる場合は英語版が正となります。

![使用中の OpenWick：連動する 4 つの市場のチャート、インジケーター付きのチャート、オプションチェーンとボラティリティ・スマイル、市場のヒートマップ、スクリーナー、トレード日誌](screenshots/demo.gif)

OpenWick は **米国、英国、ドイツ、日本、香港、インド** の株式市場に加え、暗号資産と FX に対応しています。有料版はなく、使えない機能もありません。

- **無料。** アカウントも定期購入も広告もありません。
- **あなたのもの。** あなたのパソコンで動きます。ウォッチリスト、描画、トレードが外に出ることはありません。
- **オープン。** コードはすべてここにあり、MIT ライセンスです。

## ダウンロード

| お使いのパソコン | ダウンロード |
|---|---|
| Windows 10 / 11 | [インストーラー（.exe）](https://openwick.netlify.app/download) または [ポータブル版（.exe）](https://openwick.netlify.app/download) |
| Mac（Apple チップ / Intel） | [ディスクイメージ（.dmg）](https://openwick.netlify.app/download) |
| Linux | [AppImage または .deb](https://openwick.netlify.app/download) |

ファイルを開くだけで完了です。管理者権限は不要で、**自動で更新されます**。新しいバージョンでもチャートと設定はすべて残ります。

**Windows のポータブル版：** インストール不要です。任意のフォルダや USB メモリから起動できます。新しいバージョンが出るとお知らせし、新しいファイルへのリンクを表示します。

**初回のみ：** ダウンロードはまだコード署名されていないため、アプリを信頼するか OS に確認されることがあります。

- **Windows:** 「Windows によって PC が保護されました」と表示されたら、**詳細情報** をクリックし、**実行** をクリックします。
- **Mac:** macOS がアプリを確認できないと表示したら **完了** をクリックし（ゴミ箱に入れるではなく）、**システム設定 → プライバシーとセキュリティ** を開いて下へスクロールし、**このまま開く** をクリックします。
- **Linux:** まず AppImage に実行権限を付けます：`chmod +x OpenWick-*.AppImage`

## できること

**どの市場もチャートに。** ローソク足や平均足から練行足まで 15 種類のチャートを任意の時間足で。チャートごとの上限がない 96 種類のインジケーター、インジケーター枠にも使える 25 種類の描画ツール、最大 16 枚のチャート、仮想売買つきのバーリプレイ。決算はチャート上に印が付きます。

**取引する銘柄を探す。** 市場ごとに、用意されたスクリーンつきのスクリーナー、ヒートマップ、今日の値上がり・値下がり・売買代金上位・出来高急増、騰落の広がり、ニュース、経済カレンダー、財務・同業他社・次回決算日がわかる企業ページ。

**スクリーンをクエリで書く。** 1 行に 1 条件で、たとえば `Market cap > 50000 AND Return on capital employed > 25 AND Debt to equity < 0.5` のように書けます。3 年平均、PEG、業種の PER 中央値も使えます。条件を満たした銘柄は、ゴールデンクロスや 20 日高値ブレイクなどのテクニカル条件でさらに絞れます。インドのスクリーナーは NSE 本則市場の全銘柄（約 2,600）にも対応し、プロモーター保有比率と担保差し入れも見られます。

**オプションを取引する。** 1 つの限月のチェーンを、建玉、インプライド・ボラティリティ、グリークス、織り込まれた値幅、プット・コール・レシオ、マックスペインとともに表示。売り気配や買い気配をクリックして戦略を組み、満期時の損益を確認できます。米国株と米国指数、NSE の指数と株、ビットコインとイーサに対応。

**値動きを見逃さない。** 価格やインジケーターの条件を最大 5 つ組み合わせたアラートや、トレンドラインのブレイクのアラートを、1 銘柄またはウォッチリスト全体に。ポップアップのほか、スマホ（ntfy）、Discord、Slack、Telegram へ通知できます。決算前のリマインダーに加え、市場が開く前の朝のまとめと、引け後の夜のまとめも届きます。

**自分のトレードから学ぶ。** 11 の証券会社のファイルや任意の CSV を取り込むか、手で追加します。各トレードをそのチャートで確認し、勝ち日と負け日のカレンダー、勝率、期待値と R、効果のあるセットアップ、ミスのコストがわかります。[サンプルのトレードでブラウザから試す →](https://openwick.netlify.app/demo/)

![エントリー、エグジット、ストップ、R、セットアップを表示した勝ちトレードのチャート](screenshots/journal-trade.png)

**チャートを読む練習。** 6 つの市場と上位 100 の暗号資産の実際のチャートを、銘柄名・日付・価格を隠して使うゲームです。数本後に上か下かを当てたり、隠れたチャートを 1 本ずつトレードしたり、毎日のチャレンジに挑戦したりできます。価格を予測する方法ではなく、チャートを読む練習です。

![練習ゲーム：クイック練習を選び、隠れたチャートで上を選ぶと、値動きと企業名がわかる](screenshots/practice.gif)

**自分のツールを作って共有する。** 内蔵エディターで JavaScript のインジケーターや戦略を書き、バックテストし、[コミュニティライブラリ](https://github.com/openwickhq/community-scripts) に公開できます。ほかの人はワンクリックで追加できます。コミュニティのスクリプトはインターネットにもあなたのデータにもアクセスできないサンドボックスで動きます。

| | |
|---|---|
| ![書いたクエリで絞り込んだスクリーナー](screenshots/screener.png) | ![ヒートマップ](screenshots/heatmap.png) |
| **スクリーナー：** どの市場もバリュエーション、成長、配当、テクニカルで絞り込み、クエリでも書けます（例は S&P 500 と Nasdaq-100） | **ヒートマップ：** 市場全体をひと目で |
| ![企業ページ](screenshots/symbol.png) | ![マーケット](screenshots/markets.png) |
| **企業ページ：** 株価、主要指標、財務、同業他社、ニュース（例はトヨタ） | **マーケット：** 今日の値上がり・値下がり・売買代金上位・出来高急増・業種（例は DAX と MDAX） |

[OpenWick のすべての機能（英語） →](features.md)

## データはあなたのもの

OpenWick のアカウントやサーバーはありません。作成したものはすべて、パソコン上のフォルダに普通のファイルとして保存され、設定 → バックアップで好きな場所にコピーできます。アクセス解析や追跡はなく、OpenWick が接続するのは [`lib/hosts.js`](../lib/hosts.js) に載っているサービスだけです。価格とニュースは無料の公開データです。暗号資産はリアルタイム、株価は遅れることがあり、取引所によっては最大 20 分ほど遅れます。OpenWick は証券会社ではなく、実際の注文を出すことはありません。

## ご注意

- アラートと毎日のまとめは OpenWick を開いている間だけ動きます。
- 市場の状態とバーのカウントダウンは、米国とロンドンの取引所の 2026 年・2027 年、NSE と BSE の 2026 年の休場日と短縮取引に対応しています。東京、フランクフルト、香港は今のところ休場日も開いている表示になります。
- スマホアプリとクラウド同期はまだありません。設定 → Wi-Fi でスマホ表示をオンにすると、自宅の Wi-Fi につないだスマホのブラウザでウォッチリスト、小さなチャート、アラートを見られます。
- OpenWick の内容はいずれも投資助言ではありません。

## 開発者の方へ

OpenWick は依存関係のない小さな Node.js アプリです。`npm start` でソースから起動し、JavaScript で独自のインジケーターを書き、戦略を検証し、ローカル API を通じて Python や Rust から操作できます。パソコン上の AI アプリは MCP サーバーから株価やローソク足を読み取れます（読み取り専用）。 [開発者ガイドを読む（英語） →](developers.md)

## クレジット

作者は **Sourav Chakraborty** と[コントリビューター](../AUTHORS)です。Lewis Jackson の Quant Terminal（MIT）をもとにしています。チャートの描画には [Lightweight Charts](https://github.com/tradingview/lightweight-charts)（Apache 2.0）を使っています。ホームページの絵画はパブリックドメインです。詳しくは [`NOTICE`](../NOTICE) と [`LICENSE`](../LICENSE) をご覧ください。

OpenWick が役に立ったら、GitHub でスターを付けていただけると、ほかの人が見つけやすくなります。
