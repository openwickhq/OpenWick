<p align="center">
  <img src="../public/img/logo.svg" width="72" height="72" alt="Logo d'OpenWick" />
</p>

<h1 align="center">OpenWick</h1>

<p align="center">
  <b>Graphiques, screeners, options et journal de trading pour six marchés d'actions et la crypto.</b><br />
  Gratuit et open source. Il tourne sur votre propre ordinateur : pas de compte, pas de clé d'API, pas de publicité, pas d'abonnement.
</p>

<p align="center">
  <a href="https://github.com/openwickhq/OpenWick/releases/latest"><img src="https://img.shields.io/github/v/release/openwickhq/OpenWick?label=version&color=18a57b&style=flat-square" alt="Dernière version" /></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-333333?style=flat-square" alt="Windows, macOS et Linux" />
  <img src="https://img.shields.io/badge/licence-MIT-333333?style=flat-square" alt="Licence MIT" />
</p>

<p align="center">
  <a href="https://openwick.netlify.app/download"><b>Télécharger</b></a> ·
  <a href="https://openwick.netlify.app/demo/">Essayer le journal dans le navigateur</a> ·
  <a href="https://openwick.netlify.app">Site web</a> ·
  <a href="../CHANGELOG.md">Nouveautés</a>
</p>

<p align="center">
  <a href="../README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português</a> · <a href="README.de.md">Deutsch</a> · <b>Français</b> · <a href="README.it.md">Italiano</a>
</p>

> Cette page est une traduction du README anglais et peut avoir un peu de retard sur lui. En cas de différence, la version anglaise fait foi.

![OpenWick en action : quatre marchés sur des graphiques synchronisés, un graphique avec ses indicateurs, une chaîne d'options et son smile de volatilité, une heatmap du marché, le screener et le journal de trading](screenshots/demo.gif)

OpenWick couvre **les États-Unis, le Royaume-Uni, l'Allemagne, le Japon, Hong Kong et l'Inde**, ainsi que la crypto et le forex. Il n'y a pas de version payante, et rien n'est verrouillé.

- **Gratuit.** Pas de compte, pas d'abonnement, pas de publicité.
- **À vous.** Il tourne sur votre ordinateur. Vos listes, vos tracés et vos trades ne le quittent jamais.
- **Ouvert.** Tout le code est ici, sous licence MIT.

## Téléchargement

| Votre ordinateur | Téléchargement |
|---|---|
| Windows 10 ou 11 | [Installateur (.exe)](https://openwick.netlify.app/download) ou [application portable (.exe)](https://openwick.netlify.app/download) |
| Mac (puce Apple ou Intel) | [Image disque (.dmg)](https://openwick.netlify.app/download) |
| Linux | [AppImage ou .deb](https://openwick.netlify.app/download) |

Ouvrez le fichier, c'est tout. Aucun droit d'administrateur n'est nécessaire, et il **se met à jour tout seul** : les nouvelles versions gardent tous vos graphiques et réglages.

**Application portable pour Windows :** sans installation. Lancez-la depuis n'importe quel dossier ou une clé USB. Quand une nouvelle version sort, elle vous le dit et donne le lien du nouveau fichier.

**Au premier lancement seulement :** les téléchargements ne sont pas encore signés, votre système peut donc vous demander si vous faites confiance à l'application.

- **Windows:** « Windows a protégé votre ordinateur ». Cliquez sur **Informations complémentaires**, puis sur **Exécuter quand même**.
- **Mac:** quand macOS dit qu'il ne peut pas vérifier l'application, cliquez sur **Terminé** (pas Placer dans la corbeille), puis ouvrez **Réglages Système → Confidentialité et sécurité**, faites défiler et cliquez sur **Ouvrir quand même**.
- **Linux:** rendez d'abord l'AppImage exécutable : `chmod +x OpenWick-*.AppImage`.

## Ce que vous pouvez faire

**Tracer n'importe quel marché.** 15 types de graphiques, des chandeliers et Heikin Ashi au Renko, sur toutes les unités de temps. 96 indicateurs sans limite par graphique, 25 outils de dessin, y compris sur les panneaux d'indicateurs, jusqu'à 16 graphiques à la fois et le replay des barres avec trading fictif. Les résultats trimestriels sont marqués sur le graphique.

**Trouver quoi trader.** Pour chaque marché : un screener avec des filtres tout prêts, une heatmap, les plus fortes hausses, baisses, actions les plus échangées et pics de volume du jour, l'ampleur du marché, les actualités, un calendrier économique et une page par société avec ses comptes, ses concurrents et sa prochaine date de résultats.

**Écrire un filtre comme une requête.** Une condition par ligne, par exemple `Market cap > 50000 AND Return on capital employed > 25 AND Debt to equity < 0.5`, avec des moyennes sur 3 ans, le PEG et le PER médian du secteur. Passez ensuite tout ce qui reste au crible de règles techniques comme un golden cross ou une cassure sur 20 jours. Le screener de l'Inde couvre aussi toutes les actions du marché principal de la NSE, environ 2 600, avec la part des promoteurs et les nantissements.

**Trader les options.** La chaîne d'une échéance avec l'intérêt ouvert, la volatilité implicite et les grecques, le mouvement anticipé, le ratio put/call et le max pain. Cliquez sur un bid ou un ask pour construire une stratégie et voir son gain à l'échéance. Pour les actions et indices américains, les indices et actions de la NSE, le bitcoin et l'ether.

**Ne manquer aucun mouvement.** Des alertes avec jusqu'à cinq conditions de prix ou d'indicateur, ou sur une ligne de tendance franchie, pour un symbole ou toute une liste, en fenêtre ou en message sur votre téléphone (ntfy), Discord, Slack ou Telegram. Plus des rappels avant les résultats, un point du matin avant l'ouverture de votre marché et un bilan du soir après la clôture.

**Apprendre de vos trades.** Importez le fichier de 11 courtiers ou n'importe quel CSV, ou saisissez vos trades à la main. Voyez chaque trade sur son graphique, un calendrier des jours verts et rouges, votre taux de réussite, l'espérance et le R, les setups qui marchent et ce que vous coûtent vos erreurs. [Essayer dans le navigateur avec des trades d'exemple →](https://openwick.netlify.app/demo/)

![Un trade gagnant sur son graphique, avec son entrée, sa sortie, son stop, son R et son setup](screenshots/journal-trade.png)

**S'entraîner à lire les graphiques.** Un jeu sur de vrais graphiques des six marchés et des 100 premières cryptos, sans noms, dates ni prix. Dites si le prix sera plus haut ou plus bas quelques barres plus tard, tradez un graphique caché barre par barre, ou relevez le défi du jour. C'est un entraînement à la lecture, pas une prédiction des prix.

![Le jeu d'entraînement : choisir l'entraînement rapide, parier sur la hausse d'un graphique caché, puis voir le mouvement et la société](screenshots/practice.gif)

**Créer et partager vos outils.** Écrivez des indicateurs et des stratégies en JavaScript dans l'éditeur intégré, testez-les, puis publiez-les dans la [bibliothèque communautaire](https://github.com/openwickhq/community-scripts), où d'autres les ajoutent en un clic. Les scripts de la communauté tournent dans un bac à sable, sans internet ni accès à vos données.

| | |
|---|---|
| ![Le screener avec une requête écrite](screenshots/screener.png) | ![Heatmap](screenshots/heatmap.png) |
| **Screener :** filtrer n'importe quel marché par valorisation, croissance, dividendes ou technique, ou écrire une requête (ici le S&P 500 et le Nasdaq-100) | **Heatmap :** tout un marché d'un coup d'œil |
| ![Une page de société](screenshots/symbol.png) | ![Marchés](screenshots/markets.png) |
| **Pages de société :** cours, chiffres clés, comptes, concurrents et actualités (ici Toyota) | **Marchés :** les hausses, baisses, actions les plus échangées, pics de volume et secteurs du jour (ici le DAX et le MDAX) |

[Tout ce que fait OpenWick (en anglais) →](features.md)

## Vos données vous appartiennent

Il n'y a ni compte ni serveur OpenWick. Tout ce que vous créez est enregistré sous forme de fichiers ordinaires dans un dossier de votre ordinateur ; Paramètres → Sauvegarde les copie où vous voulez. Pas d'analyse ni de pistage : OpenWick ne contacte que les services listés dans [`lib/hosts.js`](../lib/hosts.js). Les cours et les actualités viennent de sources publiques gratuites : la crypto est en direct, les cours des actions peuvent être différés, jusqu'à environ 20 minutes sur certaines places. OpenWick n'est pas un courtier et n'envoie jamais de vrais ordres.

## Bon à savoir

- Les alertes et les points quotidiens ne fonctionnent que lorsque OpenWick est ouvert.
- L'état du marché et le compte à rebours des barres connaissent les jours fériés et les fermetures anticipées des bourses américaines et de Londres pour 2026 et 2027, et de la NSE et de la BSE pour 2026. Tokyo, Francfort et Hong Kong apparaissent ouvertes leurs jours fériés pour l'instant.
- Il n'y a pas encore d'application mobile ni de synchronisation dans le cloud. Avec Paramètres → Téléphone en Wi-Fi, un téléphone sur votre Wi-Fi voit vos listes, un petit graphique et vos alertes dans son navigateur.
- Rien dans OpenWick ne constitue un conseil en investissement.

## Pour les développeurs

OpenWick est une petite application Node.js sans dépendances. Lancez-la depuis le code avec `npm start`, écrivez vos indicateurs en JavaScript, testez des stratégies ou pilotez-la par son API locale depuis Python ou Rust. Les applications d'IA de votre ordinateur peuvent lire cours et bougies par son serveur MCP (lecture seule). [Lire le guide du développeur (en anglais) →](developers.md)

## Crédits

Créé par **Sourav Chakraborty** et les [contributeurs](../AUTHORS). Basé sur Quant Terminal de Lewis Jackson (MIT). Les graphiques sont tracés avec [Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache 2.0). Les tableaux de la page d'accueil sont dans le domaine public. Les détails sont dans [`NOTICE`](../NOTICE) et [`LICENSE`](../LICENSE).

Si OpenWick vous est utile, une étoile sur GitHub aide d'autres personnes à le trouver.
