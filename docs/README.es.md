<p align="center">
  <img src="../public/img/logo.svg" width="72" height="72" alt="Logotipo de OpenWick" />
</p>

<h1 align="center">OpenWick</h1>

<p align="center">
  <b>Gráficos, screeners, opciones y un diario de trading para seis mercados de acciones y cripto.</b><br />
  Gratis y de código abierto. Funciona en tu propio ordenador: sin cuenta, sin claves de API, sin anuncios, sin planes de pago.
</p>

<p align="center">
  <a href="https://github.com/openwickhq/OpenWick/releases/latest"><img src="https://img.shields.io/github/v/release/openwickhq/OpenWick?label=version&color=18a57b&style=flat-square" alt="Última versión" /></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-333333?style=flat-square" alt="Windows, macOS y Linux" />
  <img src="https://img.shields.io/badge/licence-MIT-333333?style=flat-square" alt="Licencia MIT" />
</p>

<p align="center">
  <a href="https://openwick.netlify.app/download"><b>Descargar</b></a> ·
  <a href="https://openwick.netlify.app/demo/">Prueba el diario en el navegador</a> ·
  <a href="https://openwick.netlify.app">Sitio web</a> ·
  <a href="../CHANGELOG.md">Novedades</a>
</p>

<p align="center">
  <a href="../README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <b>Español</b> · <a href="README.pt-BR.md">Português</a> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a> · <a href="README.it.md">Italiano</a>
</p>

> Esta página es una traducción del README en inglés y puede ir un poco por detrás. Si hay diferencias, vale la versión en inglés.

![OpenWick en uso: cuatro mercados en gráficos sincronizados, un gráfico con sus indicadores, una cadena de opciones y su sonrisa de volatilidad, un mapa de calor del mercado, el screener y el diario de trading](screenshots/demo.gif)

OpenWick cubre **Estados Unidos, Reino Unido, Alemania, Japón, Hong Kong e India**, además de cripto y divisas. No hay versión de pago y nada está bloqueado.

- **Gratis.** Sin cuenta, sin suscripción, sin anuncios.
- **Tuyo.** Funciona en tu ordenador. Tus listas, dibujos y operaciones nunca salen de él.
- **Abierto.** Todo el código está aquí, con licencia MIT.

## Descarga

| Tu ordenador | Descarga |
|---|---|
| Windows 10 u 11 | [Instalador (.exe)](https://openwick.netlify.app/download) o [app portátil (.exe)](https://openwick.netlify.app/download) |
| Mac (chip Apple o Intel) | [Imagen de disco (.dmg)](https://openwick.netlify.app/download) |
| Linux | [AppImage o .deb](https://openwick.netlify.app/download) |

Abre el archivo y listo. No necesita permisos de administrador y **se actualiza solo**: las versiones nuevas conservan todos tus gráficos y ajustes.

**App portátil para Windows:** sin instalación. Ábrela desde cualquier carpeta o una memoria USB. Cuando sale una versión nueva, te avisa y enlaza el archivo nuevo.

**Solo la primera vez:** las descargas aún no están firmadas, así que tu sistema puede preguntarte si confías en la app.

- **Windows:** «Windows protegió su PC». Haz clic en **Más información** y luego en **Ejecutar de todas formas**.
- **Mac:** cuando macOS diga que no puede comprobar la app, haz clic en **OK** (no en Trasladar a la papelera), abre **Ajustes del Sistema → Privacidad y seguridad**, desplázate hacia abajo y haz clic en **Abrir igualmente**.
- **Linux:** primero haz ejecutable el AppImage: `chmod +x OpenWick-*.AppImage`.

## Qué puedes hacer

**Grafica cualquier mercado.** 15 tipos de gráfico, de velas y Heikin Ashi a Renko, en cualquier temporalidad. 96 indicadores sin límite por gráfico, 25 herramientas de dibujo, también en los paneles de indicadores, hasta 16 gráficos a la vez y repetición de barras con operaciones simuladas. Los resultados trimestrales aparecen marcados en el gráfico.

**Encuentra qué operar.** Para cada mercado: un screener con filtros listos, un mapa de calor, las mayores subidas, bajadas, acciones más negociadas y picos de volumen del día, la amplitud del mercado, noticias, un calendario económico y una página por empresa con sus finanzas, comparables y próxima fecha de resultados.

**Escribe un filtro como una consulta.** Una condición por línea, como `Market cap > 50000 AND Return on capital employed > 25 AND Debt to equity < 0.5`, con medias de 3 años, PEG y el PER mediano del sector. Después revisa todo lo que pasa con reglas técnicas como un cruce dorado o una ruptura de 20 días. El screener de India cubre además todas las acciones del mercado principal de la NSE, unas 2.600, con la participación de los promotores y las pignoraciones.

**Opera con opciones.** La cadena de un vencimiento con interés abierto, volatilidad implícita y griegas, el movimiento que descuenta el mercado, el ratio put/call y el max pain. Haz clic en un bid o un ask para montar una estrategia y ver lo que paga al vencimiento. Para acciones e índices de EE. UU., índices y acciones de la NSE, y bitcoin y ether.

**No te pierdas ningún movimiento.** Alertas con hasta cinco condiciones de precio o indicador, o al cruzar una línea de tendencia, en un símbolo o una lista entera, como aviso en pantalla o mensaje a tu móvil (ntfy), Discord, Slack o Telegram. También recordatorios antes de los resultados, un resumen de la mañana antes de que abra tu mercado y otro de la tarde tras el cierre.

**Aprende de tus operaciones.** Importa el archivo de 11 brókeres o cualquier CSV, o añade operaciones a mano. Mira cada operación en su gráfico, un calendario de días verdes y rojos, tu tasa de acierto, la esperanza y el R, qué setups funcionan y cuánto te cuestan tus errores. [Pruébalo en el navegador con operaciones de ejemplo →](https://openwick.netlify.app/demo/)

![Una operación ganadora en su gráfico, con su entrada, salida, stop, R y setup](screenshots/journal-trade.png)

**Practica la lectura de gráficos.** Un juego con gráficos reales de los seis mercados y las 100 principales criptos, sin nombres, fechas ni precios. Di si el precio estará más alto o más bajo unas barras después, opera un gráfico oculto barra a barra o haz el reto diario. Es práctica para leer gráficos, no una forma de predecir precios.

![El juego de práctica: elegir Práctica rápida, apostar por Sube en un gráfico oculto y ver el movimiento y la empresa](screenshots/practice.gif)

**Crea y comparte tus herramientas.** Escribe indicadores y estrategias en JavaScript en el editor integrado, pruébalos y publícalos en la [biblioteca de la comunidad](https://github.com/openwickhq/community-scripts), donde otros los añaden con un clic. Los scripts de la comunidad se ejecutan en un entorno aislado, sin internet ni acceso a tus datos.

| | |
|---|---|
| ![El screener con una consulta escrita](screenshots/screener.png) | ![Mapa de calor](screenshots/heatmap.png) |
| **Screener:** filtra cualquier mercado por valoración, crecimiento, dividendos o técnico, o escribe una consulta (aquí el S&P 500 y el Nasdaq-100) | **Mapa de calor:** todo un mercado de un vistazo |
| ![Una página de empresa](screenshots/symbol.png) | ![Mercados](screenshots/markets.png) |
| **Páginas de empresa:** precio, datos clave, finanzas, comparables y noticias (aquí Toyota) | **Mercados:** subidas, bajadas, acciones más negociadas, picos de volumen y sectores del día (aquí el DAX y el MDAX) |

[Todo lo que hace OpenWick (en inglés) →](features.md)

## Tus datos son tuyos

No hay cuenta ni servidor de OpenWick. Todo lo que creas se guarda como archivos normales en una carpeta de tu ordenador; Ajustes → Copia de seguridad los copia donde quieras. Sin analítica ni rastreo: OpenWick solo contacta con los servicios de [`lib/hosts.js`](../lib/hosts.js). Precios y noticias vienen de fuentes públicas gratuitas: cripto es en tiempo real; los precios de las acciones pueden ir con retraso, de hasta unos 20 minutos en algunas bolsas. OpenWick no es un bróker y nunca envía órdenes reales.

## Conviene saber

- Las alertas y los resúmenes diarios solo funcionan mientras OpenWick está abierto.
- El estado del mercado y la cuenta atrás de la barra conocen los festivos y cierres anticipados de las bolsas de EE. UU. y Londres para 2026 y 2027, y de la NSE y la BSE para 2026. Tokio, Fráncfort y Hong Kong aparecen abiertas en sus festivos por ahora.
- Aún no hay app para móvil ni sincronización en la nube. Con Ajustes → Teléfono por Wi-Fi, un móvil en tu Wi-Fi de casa ve tus listas, un gráfico pequeño y tus alertas en su navegador.
- Nada en OpenWick es asesoramiento de inversión.

## Para desarrolladores

OpenWick es una app pequeña de Node.js sin dependencias. Ejecútala desde el código con `npm start`, escribe tus propios indicadores en JavaScript, prueba estrategias o contrólala con su API local desde Python o Rust. Las apps de IA de tu ordenador pueden leer cotizaciones y velas a través de su servidor MCP (solo lectura). [Leer la guía para desarrolladores (en inglés) →](developers.md)

## Créditos

Hecho por **Sourav Chakraborty** y los [colaboradores](../AUTHORS). Basado en Quant Terminal de Lewis Jackson (MIT). Los gráficos se dibujan con [Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache 2.0). Los cuadros de la página de inicio son de dominio público. Los detalles están en [`NOTICE`](../NOTICE) y [`LICENSE`](../LICENSE).

Si OpenWick te resulta útil, una estrella en GitHub ayuda a que otros lo encuentren.
