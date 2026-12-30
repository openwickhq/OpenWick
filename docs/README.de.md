<p align="center">
  <img src="../public/img/logo.svg" width="72" height="72" alt="OpenWick-Logo" />
</p>

<h1 align="center">OpenWick</h1>

<p align="center">
  <b>Charts, Screener, Optionen und ein Trading-Journal für sechs Aktienmärkte und Krypto.</b><br />
  Kostenlos und quelloffen. Läuft auf deinem eigenen Computer: kein Konto, keine API-Schlüssel, keine Werbung, kein Bezahl-Abo.
</p>

<p align="center">
  <a href="https://github.com/openwickhq/OpenWick/releases/latest"><img src="https://img.shields.io/github/v/release/openwickhq/OpenWick?label=version&color=18a57b&style=flat-square" alt="Neueste Version" /></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-333333?style=flat-square" alt="Windows, macOS und Linux" />
  <img src="https://img.shields.io/badge/licence-MIT-333333?style=flat-square" alt="MIT-Lizenz" />
</p>

<p align="center">
  <a href="https://openwick.netlify.app/download"><b>Herunterladen</b></a> ·
  <a href="https://openwick.netlify.app/demo/">Das Journal im Browser ausprobieren</a> ·
  <a href="https://openwick.netlify.app">Website</a> ·
  <a href="../CHANGELOG.md">Neuigkeiten</a>
</p>

<p align="center">
  <a href="../README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <b>Deutsch</b> · <a href="README.fr.md">Français</a> · <a href="README.it.md">Italiano</a>
</p>

> Diese Seite ist eine Übersetzung der englischen README und kann ihr etwas hinterherhinken. Bei Abweichungen gilt die englische Fassung.

![OpenWick im Einsatz: vier Märkte in synchronisierten Charts, ein Chart mit Indikatoren, eine Optionskette mit ihrem Volatilitäts-Smile, eine Markt-Heatmap, der Screener und das Trading-Journal](screenshots/demo.gif)

OpenWick deckt **die USA, Großbritannien, Deutschland, Japan, Hongkong und Indien** ab, dazu Krypto und Devisen. Es gibt keine Bezahlversion, und nichts ist gesperrt.

- **Kostenlos.** Kein Konto, kein Abo, keine Werbung.
- **Deins.** Es läuft auf deinem Computer. Deine Watchlists, Zeichnungen und Trades verlassen ihn nie.
- **Offen.** Der gesamte Code ist hier, unter der MIT-Lizenz.

## Download

| Dein Computer | Download |
|---|---|
| Windows 10 oder 11 | [Installer (.exe)](https://openwick.netlify.app/download) oder [portable App (.exe)](https://openwick.netlify.app/download) |
| Mac (Apple-Chip oder Intel) | [Disk-Image (.dmg)](https://openwick.netlify.app/download) |
| Linux | [AppImage oder .deb](https://openwick.netlify.app/download) |

Datei öffnen, fertig. Es braucht keine Administratorrechte, und es **aktualisiert sich selbst**: Neue Versionen behalten alle deine Charts und Einstellungen.

**Portable App für Windows:** keine Installation. Starte sie aus einem beliebigen Ordner oder von einem USB-Stick. Wenn eine neue Version erscheint, sagt sie Bescheid und verlinkt die neue Datei.

**Nur beim ersten Start:** Die Downloads sind noch nicht code-signiert, daher fragt dein System eventuell, ob du der App vertraust.

- **Windows:** „Der Computer wurde durch Windows geschützt“. Klicke auf **Weitere Informationen** und dann auf **Trotzdem ausführen**.
- **Mac:** Wenn macOS meldet, dass es die App nicht überprüfen kann, klicke auf **Fertig** (nicht In den Papierkorb), öffne **Systemeinstellungen → Datenschutz & Sicherheit**, scrolle nach unten und klicke auf **Dennoch öffnen**.
- **Linux:** Mach das AppImage zuerst ausführbar: `chmod +x OpenWick-*.AppImage`.

## Was du damit machen kannst

**Jeden Markt charten.** 15 Chartarten von Kerzen und Heikin Ashi bis Renko, in jedem Zeitrahmen. 96 Indikatoren ohne Limit pro Chart, 25 Zeichenwerkzeuge, auch auf Indikatorfenstern, bis zu 16 Charts gleichzeitig und Kerzen-Replay mit Papierhandel. Quartalszahlen sind im Chart markiert.

**Finden, was du handeln willst.** Für jeden Markt ein Screener mit fertigen Screens, eine Heatmap, die Gewinner, Verlierer, meistgehandelten Aktien und Volumen-Ausreißer des Tages, Marktbreite, Nachrichten, ein Wirtschaftskalender und eine Seite für jedes Unternehmen mit Finanzdaten, Vergleichsunternehmen und nächstem Berichtstermin.

**Screens als Abfrage schreiben.** Eine Bedingung pro Zeile, etwa `Market cap > 50000 AND Return on capital employed > 25 AND Debt to equity < 0.5`, mit 3-Jahres-Durchschnitten, PEG und dem Median-KGV der Branche. Danach prüfst du alles, was durchkommt, mit technischen Regeln wie einem Golden Cross oder einem 20-Tage-Ausbruch. Der Screener für Indien umfasst auch jede Aktie am NSE-Hauptmarkt, etwa 2.600, mit Promoter-Anteil und Verpfändungen.

**Optionen handeln.** Die Optionskette eines Verfalls mit Open Interest, impliziter Volatilität und Greeks, der eingepreisten Bewegung, dem Put/Call-Verhältnis und Max Pain. Klicke auf Geld- oder Briefkurse, um eine Strategie zu bauen und ihre Auszahlung zu sehen. Für US-Aktien und -Indizes, NSE-Indizes und -Aktien sowie Bitcoin und Ether.

**Keine Bewegung verpassen.** Alarme mit bis zu fünf Kurs- oder Indikatorbedingungen oder auf eine durchbrochene Trendlinie, für ein Symbol oder eine ganze Watchlist, als Pop-up oder als Nachricht an dein Handy (ntfy), Discord, Slack oder Telegram. Dazu Erinnerungen vor Quartalszahlen sowie ein Morgenbericht vor der Eröffnung und ein Abendrückblick nach dem Schluss deines Marktes.

**Aus deinen Trades lernen.** Importiere die Trade-Datei von 11 Brokern oder jede CSV, oder trage Trades von Hand ein. Sieh jeden Trade in seinem Chart, einen Kalender grüner und roter Tage, Trefferquote, Erwartungswert und R, welche Setups funktionieren und was dich deine Fehler kosten. [Im Browser mit Beispiel-Trades ausprobieren →](https://openwick.netlify.app/demo/)

![Ein Gewinn-Trade in seinem Chart, mit Einstieg, Ausstieg, Stopp, R und Setup](screenshots/journal-trade.png)

**Charts lesen üben.** Ein Spiel mit echten Charts aus allen sechs Märkten und den 100 größten Coins, ohne Namen, Daten und Kurse. Sag voraus, ob der Kurs ein paar Kerzen später höher oder tiefer steht, handle einen verdeckten Chart Kerze für Kerze, oder spiele die tägliche Challenge. Es ist Übung im Chartlesen, keine Kursprognose.

![Das Übungsspiel: Schnelles Üben wählen, auf einem verdeckten Chart Steigt tippen und die Bewegung und das Unternehmen sehen](screenshots/practice.gif)

**Eigene Werkzeuge bauen und teilen.** Schreibe Indikatoren und Strategien in JavaScript im eingebauten Editor, teste sie und veröffentliche sie in der [Community-Bibliothek](https://github.com/openwickhq/community-scripts), wo andere sie mit einem Klick hinzufügen. Community-Skripte laufen in einer Sandbox ohne Internet und ohne Zugriff auf deine Daten.

| | |
|---|---|
| ![Der Screener mit einer geschriebenen Abfrage](screenshots/screener.png) | ![Heatmap](screenshots/heatmap.png) |
| **Screener:** jeden Markt nach Bewertung, Wachstum, Dividenden oder Technik filtern, oder eine Abfrage schreiben (hier S&P 500 und Nasdaq-100) | **Heatmap:** einen ganzen Markt auf einen Blick |
| ![Eine Unternehmensseite](screenshots/symbol.png) | ![Märkte](screenshots/markets.png) |
| **Unternehmensseiten:** Kurs, Kennzahlen, Finanzdaten, Vergleichsunternehmen und Nachrichten (hier Toyota) | **Märkte:** Gewinner, Verlierer, meistgehandelte Aktien, Volumen-Ausreißer und Sektoren des Tages (hier DAX und MDAX) |

[Alles, was OpenWick kann (auf Englisch) →](features.md)

## Deine Daten gehören dir

Es gibt kein OpenWick-Konto und keinen OpenWick-Server. Alles, was du erstellst, wird als normale Dateien in einem Ordner auf deinem Computer gespeichert; Einstellungen → Sicherung kopiert sie, wohin du willst. Es gibt keine Analyse und kein Tracking: OpenWick kontaktiert nur die Dienste in [`lib/hosts.js`](../lib/hosts.js). Kurse und Nachrichten kommen aus kostenlosen, öffentlichen Quellen: Krypto ist live, Aktienkurse können verzögert sein, an manchen Börsen um bis zu etwa 20 Minuten. OpenWick ist kein Broker und sendet nie echte Orders.

## Gut zu wissen

- Alarme und tägliche Berichte funktionieren nur, solange OpenWick geöffnet ist.
- Marktstatus und Bar-Countdown kennen die Feiertage und verkürzten Handelstage der Börsen in den USA und London für 2026 und 2027 sowie von NSE und BSE für 2026. Tokio, Frankfurt und Hongkong erscheinen an ihren Feiertagen vorerst als geöffnet.
- Es gibt noch keine Handy-App und keine Cloud-Synchronisierung. Mit Einstellungen → Handy im WLAN sieht ein Handy in deinem Heim-WLAN deine Watchlists, einen kleinen Chart und deine Alarme im Browser.
- Nichts in OpenWick ist eine Anlageberatung.

## Für Entwickler

OpenWick ist eine kleine Node.js-App ohne Abhängigkeiten. Starte sie aus dem Quellcode mit `npm start`, schreibe eigene Indikatoren in JavaScript, teste Strategien oder steuere sie über ihre lokale API aus Python oder Rust. KI-Apps auf deinem Computer können über ihren MCP-Server Kurse und Kerzen lesen (nur lesend). [Den Entwicklerleitfaden lesen (auf Englisch) →](developers.md)

## Mitwirkende

Erstellt von **Sourav Chakraborty** und den [Mitwirkenden](../AUTHORS). Basiert auf Quant Terminal von Lewis Jackson (MIT). Die Charts werden mit [Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache 2.0) gezeichnet. Die Gemälde auf der Startseite sind gemeinfrei. Details stehen in [`NOTICE`](../NOTICE) und [`LICENSE`](../LICENSE).

Wenn dir OpenWick nützlich ist, hilft ein Stern auf GitHub anderen, es zu finden.
