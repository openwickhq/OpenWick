<p align="center">
  <img src="../public/img/logo.svg" width="72" height="72" alt="Logo di OpenWick" />
</p>

<h1 align="center">OpenWick</h1>

<p align="center">
  <b>Grafici, screener, opzioni e un diario di trading per sei mercati azionari e le cripto.</b><br />
  Gratuito e open source. Funziona sul tuo computer: niente account, niente chiavi API, niente pubblicità, niente piani a pagamento.
</p>

<p align="center">
  <a href="https://github.com/openwickhq/OpenWick/releases/latest"><img src="https://img.shields.io/github/v/release/openwickhq/OpenWick?label=version&color=18a57b&style=flat-square" alt="Ultima versione" /></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-333333?style=flat-square" alt="Windows, macOS e Linux" />
  <img src="https://img.shields.io/badge/licence-MIT-333333?style=flat-square" alt="Licenza MIT" />
</p>

<p align="center">
  <a href="https://openwick.netlify.app/download"><b>Scarica</b></a> ·
  <a href="https://openwick.netlify.app/demo/">Prova il diario nel browser</a> ·
  <a href="https://openwick.netlify.app">Sito web</a> ·
  <a href="../CHANGELOG.md">Novità</a>
</p>

<p align="center">
  <a href="../README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a> · <b>Italiano</b>
</p>

> Questa pagina è una traduzione del README in inglese e potrebbe essere un po' indietro. In caso di differenze vale la versione inglese.

![OpenWick in uso: quattro mercati su grafici sincronizzati, un grafico con i suoi indicatori, una catena di opzioni con il suo smile di volatilità, una heatmap del mercato, lo screener e il diario di trading](screenshots/demo.gif)

OpenWick copre **Stati Uniti, Regno Unito, Germania, Giappone, Hong Kong e India**, più cripto e forex. Non esiste una versione a pagamento e niente è bloccato.

- **Gratuito.** Niente account, abbonamenti o pubblicità.
- **Tuo.** Funziona sul tuo computer. Le tue liste, i disegni e le operazioni non lo lasciano mai.
- **Aperto.** Tutto il codice è qui, con licenza MIT.

## Download

| Il tuo computer | Download |
|---|---|
| Windows 10 o 11 | [Installer (.exe)](https://openwick.netlify.app/download) o [app portatile (.exe)](https://openwick.netlify.app/download) |
| Mac (chip Apple o Intel) | [Immagine disco (.dmg)](https://openwick.netlify.app/download) |
| Linux | [AppImage o .deb](https://openwick.netlify.app/download) |

Apri il file e hai finito. Non servono permessi di amministratore e **si aggiorna da solo**: le nuove versioni conservano tutti i tuoi grafici e le impostazioni.

**App portatile per Windows:** nessuna installazione. Avviala da qualsiasi cartella o da una chiavetta USB. Quando esce una nuova versione te lo dice e collega il nuovo file.

**Solo al primo avvio:** i download non sono ancora firmati, quindi il sistema potrebbe chiederti se ti fidi dell'app.

- **Windows:** "PC protetto da Windows". Fai clic su **Ulteriori informazioni** e poi su **Esegui comunque**.
- **Mac:** quando macOS dice di non poter verificare l'app, fai clic su **Fine** (non Sposta nel Cestino), poi apri **Impostazioni di Sistema → Privacy e sicurezza**, scorri in basso e fai clic su **Apri comunque**.
- **Linux:** prima rendi eseguibile l'AppImage: `chmod +x OpenWick-*.AppImage`.

## Cosa puoi fare

**Grafici di ogni mercato.** 15 tipi di grafico, dalle candele e Heikin Ashi al Renko, su ogni timeframe. 96 indicatori senza limiti per grafico, 25 strumenti di disegno, anche sui pannelli degli indicatori, fino a 16 grafici insieme e il replay delle barre con trading simulato. I risultati trimestrali sono segnati sul grafico.

**Trova cosa fare trading.** Per ogni mercato: uno screener con filtri pronti, una heatmap, i maggiori rialzi, ribassi, titoli più scambiati e picchi di volume del giorno, l'ampiezza del mercato, le notizie, un calendario economico e una pagina per ogni società con bilanci, concorrenti e prossima data dei risultati.

**Scrivi un filtro come una query.** Una condizione per riga, come `Market cap > 50000 AND Return on capital employed > 25 AND Debt to equity < 0.5`, con medie a 3 anni, PEG e il P/E mediano del settore. Poi passa tutto ciò che resta al vaglio di regole tecniche come un golden cross o una rottura a 20 giorni. Lo screener dell'India copre anche tutte le azioni del mercato principale della NSE, circa 2.600, con la quota dei promotori e i pegni.

**Fai trading di opzioni.** La catena di una scadenza con open interest, volatilità implicita e greche, il movimento atteso dal mercato, il rapporto put/call e il max pain. Fai clic su un bid o un ask per costruire una strategia e vedere quanto rende alla scadenza. Per azioni e indici USA, indici e azioni della NSE, bitcoin ed ether.

**Non perdere nessun movimento.** Avvisi con fino a cinque condizioni di prezzo o di indicatore, o sul superamento di una trendline, per un simbolo o un'intera lista, come popup o messaggio al telefono (ntfy), Discord, Slack o Telegram. In più promemoria prima dei risultati, un riepilogo del mattino prima dell'apertura del tuo mercato e uno della sera dopo la chiusura.

**Impara dalle tue operazioni.** Importa il file di 11 broker o un CSV qualsiasi, oppure aggiungi le operazioni a mano. Guarda ogni operazione sul suo grafico, un calendario di giorni verdi e rossi, la percentuale di successo, l'aspettativa e l'R, quali setup funzionano e quanto ti costano gli errori. [Provalo nel browser con operazioni di esempio →](https://openwick.netlify.app/demo/)

![Un'operazione vincente sul suo grafico, con entrata, uscita, stop, R e setup](screenshots/journal-trade.png)

**Esercitati a leggere i grafici.** Un gioco su grafici veri dei sei mercati e delle prime 100 cripto, senza nomi, date né prezzi. Indovina se il prezzo sarà più alto o più basso qualche barra dopo, opera su un grafico nascosto barra per barra o affronta la sfida del giorno. È esercizio di lettura dei grafici, non un modo per prevedere i prezzi.

![Il gioco di allenamento: scegliere Pratica veloce, puntare su Su in un grafico nascosto e vedere il movimento e la società](screenshots/practice.gif)

**Crea e condividi i tuoi strumenti.** Scrivi indicatori e strategie in JavaScript nell'editor integrato, provali e pubblicali nella [libreria della comunità](https://github.com/openwickhq/community-scripts), dove altri li aggiungono con un clic. Gli script della comunità girano in una sandbox, senza internet né accesso ai tuoi dati.

| | |
|---|---|
| ![Lo screener con una query scritta](screenshots/screener.png) | ![Heatmap](screenshots/heatmap.png) |
| **Screener:** filtra ogni mercato per valutazione, crescita, dividendi o tecnica, oppure scrivi una query (qui l'S&P 500 e il Nasdaq-100) | **Heatmap:** un intero mercato a colpo d'occhio |
| ![Una pagina di società](screenshots/symbol.png) | ![Mercati](screenshots/markets.png) |
| **Pagine delle società:** prezzo, dati chiave, bilanci, concorrenti e notizie (qui Toyota) | **Mercati:** rialzi, ribassi, titoli più scambiati, picchi di volume e settori del giorno (qui il DAX e l'MDAX) |

[Tutto ciò che fa OpenWick (in inglese) →](features.md)

## I tuoi dati sono tuoi

Non esiste un account né un server di OpenWick. Tutto ciò che crei è salvato come normali file in una cartella del tuo computer; Impostazioni → Backup li copia dove vuoi. Nessuna analisi né tracciamento: OpenWick contatta solo i servizi elencati in [`lib/hosts.js`](../lib/hosts.js). Prezzi e notizie arrivano da fonti pubbliche gratuite: le cripto sono in tempo reale, i prezzi delle azioni possono essere in ritardo, fino a circa 20 minuti su alcune borse. OpenWick non è un broker e non invia mai ordini reali.

## Buono a sapersi

- Avvisi e riepiloghi quotidiani funzionano solo mentre OpenWick è aperto.
- Lo stato del mercato e il conto alla rovescia della barra conoscono festività e chiusure anticipate delle borse USA e di Londra per il 2026 e il 2027, e di NSE e BSE per il 2026. Tokyo, Francoforte e Hong Kong risultano aperte nei loro giorni festivi, per ora.
- Non c'è ancora un'app per telefono né la sincronizzazione nel cloud. Con Impostazioni → Telefono via Wi-Fi, un telefono sul Wi-Fi di casa vede le tue liste, un piccolo grafico e i tuoi avvisi nel browser.
- Niente in OpenWick è una consulenza finanziaria.

## Per gli sviluppatori

OpenWick è una piccola app Node.js senza dipendenze. Avviala dal codice con `npm start`, scrivi i tuoi indicatori in JavaScript, prova strategie o controllala con la sua API locale da Python o Rust. Le app di IA sul tuo computer possono leggere quotazioni e candele dal suo server MCP (sola lettura). [Leggi la guida per sviluppatori (in inglese) →](developers.md)

## Riconoscimenti

Creato da **Sourav Chakraborty** e dai [contributori](../AUTHORS). Basato su Quant Terminal di Lewis Jackson (MIT). I grafici sono disegnati con [Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache 2.0). I dipinti della pagina iniziale sono di pubblico dominio. I dettagli sono in [`NOTICE`](../NOTICE) e [`LICENSE`](../LICENSE).

Se OpenWick ti è utile, una stella su GitHub aiuta altre persone a trovarlo.
