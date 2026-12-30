<p align="center">
  <img src="../public/img/logo.svg" width="72" height="72" alt="OpenWick 로고" />
</p>

<h1 align="center">OpenWick</h1>

<p align="center">
  <b>6개 주식 시장과 암호화폐를 위한 차트, 스크리너, 옵션, 매매 일지.</b><br />
  무료 오픈 소스입니다. 내 컴퓨터에서 실행되며 계정, API 키, 광고, 유료 요금제가 없습니다.
</p>

<p align="center">
  <a href="https://github.com/openwickhq/OpenWick/releases/latest"><img src="https://img.shields.io/github/v/release/openwickhq/OpenWick?label=version&color=18a57b&style=flat-square" alt="최신 버전" /></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-333333?style=flat-square" alt="Windows, macOS, Linux" />
  <img src="https://img.shields.io/badge/licence-MIT-333333?style=flat-square" alt="MIT 라이선스" />
</p>

<p align="center">
  <a href="https://openwick.netlify.app/download"><b>다운로드</b></a> ·
  <a href="https://openwick.netlify.app/demo/">브라우저에서 매매 일지 체험</a> ·
  <a href="https://openwick.netlify.app">웹사이트</a> ·
  <a href="../CHANGELOG.md">새로운 기능</a>
</p>

<p align="center">
  <a href="../README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <b>한국어</b> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a> · <a href="README.it.md">Italiano</a>
</p>

> 이 페이지는 영어 README의 번역본이라 조금 늦게 갱신될 수 있습니다. 내용이 다르면 영어판이 기준입니다.

![사용 중인 OpenWick: 연동된 4개 시장의 차트, 지표를 얹은 차트, 옵션 체인과 변동성 스마일, 시장 히트맵, 스크리너, 매매 일지](screenshots/demo.gif)

OpenWick은 **미국, 영국, 독일, 일본, 홍콩, 인도** 주식 시장과 암호화폐, 외환을 다룹니다. 유료 버전이 없고 잠긴 기능도 없습니다.

- **무료.** 계정도, 구독도, 광고도 없습니다.
- **내 것.** 내 컴퓨터에서 실행됩니다. 관심 종목, 그림, 매매 기록이 밖으로 나가지 않습니다.
- **공개.** 모든 코드가 여기 MIT 라이선스로 있습니다.

## 다운로드

| 내 컴퓨터 | 다운로드 |
|---|---|
| Windows 10 또는 11 | [설치 프로그램 (.exe)](https://openwick.netlify.app/download) 또는 [포터블 앱 (.exe)](https://openwick.netlify.app/download) |
| Mac (Apple 칩 또는 Intel) | [디스크 이미지 (.dmg)](https://openwick.netlify.app/download) |
| Linux | [AppImage 또는 .deb](https://openwick.netlify.app/download) |

파일을 열면 끝입니다. 관리자 권한이 필요 없고 **스스로 업데이트됩니다**. 새 버전에서도 차트와 설정이 모두 그대로 남습니다.

**Windows 포터블 앱:** 설치가 필요 없습니다. 아무 폴더나 USB 드라이브에서 실행하세요. 새 버전이 나오면 알려 주고 새 파일 링크를 보여 줍니다.

**처음 실행할 때만:** 다운로드 파일에 아직 코드 서명이 없어서, 운영 체제가 앱을 신뢰하는지 물을 수 있습니다.

- **Windows:** "Windows의 PC 보호"가 나오면 **추가 정보**를 누른 뒤 **실행**을 누르세요.
- **Mac:** macOS가 앱을 확인할 수 없다고 하면 **완료**를 누르고(휴지통으로 이동 말고), **시스템 설정 → 개인정보 보호 및 보안**을 열어 아래로 스크롤한 뒤 **그래도 열기**를 누르세요.
- **Linux:** 먼저 AppImage를 실행 가능하게 만드세요: `chmod +x OpenWick-*.AppImage`

## 할 수 있는 일

**어떤 시장이든 차트로.** 캔들과 하이킨 아시부터 렌코까지 15가지 차트를 원하는 시간 단위로. 차트당 제한 없는 96개 지표, 지표 창에도 쓸 수 있는 25개 그리기 도구, 최대 16개 차트 동시 표시, 모의 매매가 되는 바 리플레이. 실적 발표는 차트에 표시됩니다.

**매매할 종목 찾기.** 시장마다 준비된 조건이 있는 스크리너, 히트맵, 오늘의 상승·하락·거래대금 상위·거래량 급증 종목, 시장 폭, 뉴스, 경제 캘린더, 재무와 비교 기업과 다음 실적일을 담은 기업 페이지가 있습니다.

**조건을 쿼리로 쓰기.** 한 줄에 조건 하나씩, 예를 들어 `Market cap > 50000 AND Return on capital employed > 25 AND Debt to equity < 0.5`처럼 씁니다. 3년 평균, PEG, 업종의 PER 중앙값도 쓸 수 있습니다. 통과한 종목은 골든 크로스나 20일 돌파 같은 기술적 규칙으로 다시 걸러 낼 수 있습니다. 인도 스크리너는 NSE 본시장의 모든 종목(약 2,600개)도 다루며, 프로모터 지분과 담보 제공 비율도 보여 줍니다.

**옵션 거래.** 한 만기의 체인을 미결제약정, 내재 변동성, 그릭스, 시장이 반영한 예상 변동폭, 풋/콜 비율, 맥스 페인과 함께 보여 줍니다. 매수·매도 호가를 눌러 전략을 만들고 만기 손익을 확인하세요. 미국 주식과 지수, NSE 지수와 주식, 비트코인과 이더를 지원합니다.

**움직임을 놓치지 않기.** 가격이나 지표 조건을 최대 5개까지 조합한 알림, 또는 추세선 돌파 알림을 한 종목이나 관심 목록 전체에 걸 수 있습니다. 팝업이나 휴대폰(ntfy), Discord, Slack, Telegram 메시지로 받습니다. 실적 발표 전 알림, 장 시작 전 아침 브리핑과 장 마감 후 저녁 정리도 받을 수 있습니다.

**내 매매에서 배우기.** 11개 증권사 파일이나 아무 CSV를 가져오거나 직접 입력하세요. 매매마다 차트로 보고, 수익일과 손실일 캘린더, 승률, 기대값과 R, 잘 맞는 셋업, 실수의 비용을 확인할 수 있습니다. [예시 매매로 브라우저에서 체험 →](https://openwick.netlify.app/demo/)

![진입, 청산, 손절, R, 셋업이 표시된 수익 매매의 차트](screenshots/journal-trade.png)

**차트 읽기 연습.** 6개 시장과 상위 100개 코인의 실제 차트에서 이름, 날짜, 가격을 가린 게임입니다. 몇 봉 뒤 가격이 오를지 내릴지 맞히거나, 가려진 차트를 한 봉씩 매매하거나, 매일 도전 과제를 풀어 보세요. 가격을 예측하는 방법이 아니라 차트를 읽는 연습입니다.

![연습 게임: 빠른 연습을 고르고 가려진 차트에서 상승을 고르면 움직임과 기업이 공개됨](screenshots/practice.gif)

**나만의 도구 만들고 공유하기.** 내장 편집기에서 JavaScript로 지표와 전략을 쓰고 백테스트한 뒤 [커뮤니티 라이브러리](https://github.com/openwickhq/community-scripts)에 올리면, 다른 사람이 한 번의 클릭으로 추가합니다. 커뮤니티 스크립트는 인터넷과 내 데이터에 접근할 수 없는 샌드박스에서 실행됩니다.

| | |
|---|---|
| ![쿼리를 쓴 스크리너](screenshots/screener.png) | ![히트맵](screenshots/heatmap.png) |
| **스크리너:** 어떤 시장이든 가치, 성장, 배당, 기술적 지표로 거르거나 쿼리로 쓰기 (예: S&P 500과 Nasdaq-100) | **히트맵:** 시장 전체를 한눈에 |
| ![기업 페이지](screenshots/symbol.png) | ![마켓](screenshots/markets.png) |
| **기업 페이지:** 가격, 주요 지표, 재무, 비교 기업, 뉴스 (예: 도요타) | **마켓:** 오늘의 상승·하락·거래대금 상위·거래량 급증 종목과 업종 (예: DAX와 MDAX) |

[OpenWick의 모든 기능 (영어) →](features.md)

## 데이터는 내 것

OpenWick 계정이나 서버는 없습니다. 만든 모든 것은 내 컴퓨터의 폴더에 일반 파일로 저장되며, 설정 → 백업으로 원하는 곳에 복사할 수 있습니다. 분석이나 추적도 없습니다. OpenWick은 [`lib/hosts.js`](../lib/hosts.js)에 적힌 서비스에만 연결합니다. 가격과 뉴스는 무료 공개 데이터입니다. 암호화폐는 실시간이며, 주가는 거래소에 따라 최대 약 20분까지 늦을 수 있습니다. OpenWick은 증권사가 아니며 실제 주문을 내지 않습니다.

## 알아 둘 점

- 알림과 매일 브리핑은 OpenWick이 열려 있을 때만 작동합니다.
- 시장 상태와 봉 카운트다운은 미국과 런던 거래소의 2026·2027년, NSE와 BSE의 2026년 휴장일과 조기 마감을 압니다. 도쿄, 프랑크푸르트, 홍콩은 아직 휴장일에도 열려 있다고 표시됩니다.
- 아직 휴대폰 앱과 클라우드 동기화는 없습니다. 설정 → Wi-Fi로 휴대폰에서 보기를 켜면 집 Wi-Fi에 연결된 휴대폰 브라우저에서 관심 목록, 작은 차트, 알림을 볼 수 있습니다.
- OpenWick의 어떤 내용도 투자 조언이 아닙니다.

## 개발자를 위해

OpenWick은 의존성이 없는 작은 Node.js 앱입니다. `npm start`로 소스에서 실행하고, JavaScript로 지표를 쓰고, 전략을 검증하거나, 로컬 API로 Python이나 Rust에서 다룰 수 있습니다. 내 컴퓨터의 AI 앱은 MCP 서버로 시세와 캔들을 읽을 수 있습니다(읽기 전용). [개발자 가이드 읽기 (영어) →](developers.md)

## 크레디트

**Sourav Chakraborty**와 [기여자들](../AUTHORS)이 만들었습니다. Lewis Jackson의 Quant Terminal(MIT)을 바탕으로 합니다. 차트는 [Lightweight Charts](https://github.com/tradingview/lightweight-charts)(Apache 2.0)로 그립니다. 홈 페이지의 그림은 퍼블릭 도메인입니다. 자세한 내용은 [`NOTICE`](../NOTICE)와 [`LICENSE`](../LICENSE)에 있습니다.

OpenWick이 유용했다면 GitHub에서 별을 눌러 주세요. 다른 사람들이 찾는 데 도움이 됩니다.
