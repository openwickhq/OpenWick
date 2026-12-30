<p align="center">
  <img src="../public/img/logo.svg" width="72" height="72" alt="Logotipo do OpenWick" />
</p>

<h1 align="center">OpenWick</h1>

<p align="center">
  <b>Gráficos, screeners, opções e um diário de trading para seis mercados de ações e cripto.</b><br />
  Gratuito e de código aberto. Roda no seu próprio computador: sem conta, sem chaves de API, sem anúncios, sem plano pago.
</p>

<p align="center">
  <a href="https://github.com/openwickhq/OpenWick/releases/latest"><img src="https://img.shields.io/github/v/release/openwickhq/OpenWick?label=version&color=18a57b&style=flat-square" alt="Versão mais recente" /></a>
  <img src="https://img.shields.io/badge/Windows%20%C2%B7%20macOS%20%C2%B7%20Linux-333333?style=flat-square" alt="Windows, macOS e Linux" />
  <img src="https://img.shields.io/badge/licence-MIT-333333?style=flat-square" alt="Licença MIT" />
</p>

<p align="center">
  <a href="https://openwick.netlify.app/download"><b>Baixar</b></a> ·
  <a href="https://openwick.netlify.app/demo/">Experimente o diário no navegador</a> ·
  <a href="https://openwick.netlify.app">Site</a> ·
  <a href="../CHANGELOG.md">Novidades</a>
</p>

<p align="center">
  <a href="../README.md">English</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.zh-TW.md">繁體中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a> · <a href="README.es.md">Español</a> · <b>Português</b> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a> · <a href="README.it.md">Italiano</a>
</p>

> Esta página é uma tradução do README em inglês e pode estar um pouco desatualizada. Em caso de diferença, vale a versão em inglês.

![OpenWick em uso: quatro mercados em gráficos sincronizados, um gráfico com seus indicadores, uma cadeia de opções e seu sorriso de volatilidade, um mapa de calor do mercado, o screener e o diário de trading](screenshots/demo.gif)

O OpenWick cobre **Estados Unidos, Reino Unido, Alemanha, Japão, Hong Kong e Índia**, além de cripto e câmbio. Não existe versão paga, e nada fica bloqueado.

- **Gratuito.** Sem conta, sem assinatura, sem anúncios.
- **Seu.** Roda no seu computador. Suas listas, desenhos e operações nunca saem dele.
- **Aberto.** Todo o código está aqui, sob a licença MIT.

## Download

| Seu computador | Download |
|---|---|
| Windows 10 ou 11 | [Instalador (.exe)](https://openwick.netlify.app/download) ou [app portátil (.exe)](https://openwick.netlify.app/download) |
| Mac (chip Apple ou Intel) | [Imagem de disco (.dmg)](https://openwick.netlify.app/download) |
| Linux | [AppImage ou .deb](https://openwick.netlify.app/download) |

Abra o arquivo e pronto. Não precisa de permissão de administrador e **se atualiza sozinho**: as versões novas mantêm todos os seus gráficos e ajustes.

**App portátil para Windows:** sem instalação. Abra de qualquer pasta ou de um pen drive. Quando sai uma versão nova, ele avisa e mostra o link do arquivo novo.

**Só na primeira vez:** os downloads ainda não têm assinatura de código, então seu sistema pode perguntar se você confia no app.

- **Windows:** "O Windows protegeu o computador". Clique em **Mais informações** e depois em **Executar assim mesmo**.
- **Mac:** quando o macOS disser que não consegue verificar o app, clique em **OK** (não em Mover para o Lixo), abra **Ajustes do Sistema → Privacidade e Segurança**, role para baixo e clique em **Abrir Mesmo Assim**.
- **Linux:** primeiro torne o AppImage executável: `chmod +x OpenWick-*.AppImage`.

## O que você pode fazer

**Faça gráficos de qualquer mercado.** 15 tipos de gráfico, de candles e Heikin Ashi a Renko, em qualquer tempo gráfico. 96 indicadores sem limite por gráfico, 25 ferramentas de desenho, também nos painéis de indicadores, até 16 gráficos ao mesmo tempo e replay de barras com operações simuladas. Os resultados trimestrais aparecem marcados no gráfico.

**Encontre o que operar.** Para cada mercado: um screener com filtros prontos, um mapa de calor, as maiores altas, quedas, ações mais negociadas e picos de volume do dia, a amplitude do mercado, notícias, um calendário econômico e uma página para cada empresa com finanças, concorrentes e a próxima data de resultados.

**Escreva um filtro como uma consulta.** Uma condição por linha, como `Market cap > 50000 AND Return on capital employed > 25 AND Debt to equity < 0.5`, com médias de 3 anos, PEG e o P/L mediano do setor. Depois passe tudo o que sobrou por regras técnicas como um cruzamento dourado ou um rompimento de 20 dias. O screener da Índia também cobre todas as ações do mercado principal da NSE, cerca de 2.600, com a participação dos promotores e as ações dadas em garantia.

**Opere opções.** A cadeia de um vencimento com contratos em aberto, volatilidade implícita e gregas, o movimento que o mercado precifica, a razão put/call e o max pain. Clique num bid ou num ask para montar uma estratégia e ver o resultado no vencimento. Para ações e índices dos EUA, índices e ações da NSE, e bitcoin e ether.

**Não perca nenhum movimento.** Alertas com até cinco condições de preço ou indicador, ou no rompimento de uma linha de tendência, para um ativo ou uma lista inteira, como aviso na tela ou mensagem no celular (ntfy), Discord, Slack ou Telegram. Também lembretes antes dos resultados, um resumo da manhã antes da abertura do seu mercado e outro da noite depois do fechamento.

**Aprenda com suas operações.** Importe o arquivo de 11 corretoras ou qualquer CSV, ou adicione operações à mão. Veja cada operação no seu gráfico, um calendário de dias verdes e vermelhos, sua taxa de acerto, a expectativa e o R, quais setups funcionam e quanto custam seus erros. [Experimente no navegador com operações de exemplo →](https://openwick.netlify.app/demo/)

![Uma operação vencedora no seu gráfico, com entrada, saída, stop, R e setup](screenshots/journal-trade.png)

**Pratique a leitura de gráficos.** Um jogo com gráficos reais dos seis mercados e das 100 maiores criptos, sem nomes, datas nem preços. Diga se o preço estará mais alto ou mais baixo algumas barras depois, opere um gráfico oculto barra a barra ou faça o desafio do dia. É prática de leitura de gráficos, não uma forma de prever preços.

![O jogo de prática: escolher Prática rápida, apostar em Sobe num gráfico oculto e ver o movimento e a empresa](screenshots/practice.gif)

**Crie e compartilhe suas ferramentas.** Escreva indicadores e estratégias em JavaScript no editor embutido, teste-os e publique na [biblioteca da comunidade](https://github.com/openwickhq/community-scripts), onde outras pessoas os adicionam com um clique. Os scripts da comunidade rodam num ambiente isolado, sem internet e sem acesso aos seus dados.

| | |
|---|---|
| ![O screener com uma consulta escrita](screenshots/screener.png) | ![Mapa de calor](screenshots/heatmap.png) |
| **Screener:** filtre qualquer mercado por valuation, crescimento, dividendos ou técnica, ou escreva uma consulta (aqui o S&P 500 e o Nasdaq-100) | **Mapa de calor:** um mercado inteiro num relance |
| ![Uma página de empresa](screenshots/symbol.png) | ![Mercados](screenshots/markets.png) |
| **Páginas de empresa:** preço, dados principais, finanças, concorrentes e notícias (aqui a Toyota) | **Mercados:** altas, quedas, ações mais negociadas, picos de volume e setores do dia (aqui o DAX e o MDAX) |

[Tudo o que o OpenWick faz (em inglês) →](features.md)

## Seus dados são seus

Não existe conta nem servidor do OpenWick. Tudo o que você cria fica salvo como arquivos comuns numa pasta do seu computador; Configurações → Backup copia tudo para onde você quiser. Sem análise nem rastreamento: o OpenWick só contata os serviços listados em [`lib/hosts.js`](../lib/hosts.js). Preços e notícias vêm de fontes públicas gratuitas: cripto é em tempo real; os preços das ações podem ter atraso, de até cerca de 20 minutos em algumas bolsas. O OpenWick não é uma corretora e nunca envia ordens reais.

## Bom saber

- Alertas e resumos diários só funcionam enquanto o OpenWick está aberto.
- O status do mercado e a contagem regressiva da barra conhecem os feriados e fechamentos antecipados das bolsas dos EUA e de Londres para 2026 e 2027, e da NSE e da BSE para 2026. Tóquio, Frankfurt e Hong Kong aparecem abertas nos seus feriados por enquanto.
- Ainda não há app para celular nem sincronização na nuvem. Com Configurações → Celular pelo Wi-Fi, um celular no Wi-Fi de casa vê suas listas, um gráfico pequeno e seus alertas no navegador.
- Nada no OpenWick é recomendação de investimento.

## Para desenvolvedores

O OpenWick é um app pequeno em Node.js, sem dependências. Rode a partir do código com `npm start`, escreva seus próprios indicadores em JavaScript, teste estratégias ou controle-o pela API local a partir de Python ou Rust. Apps de IA no seu computador podem ler cotações e candles pelo servidor MCP (só leitura). [Ler o guia para desenvolvedores (em inglês) →](developers.md)

## Créditos

Feito por **Sourav Chakraborty** e pelos [colaboradores](../AUTHORS). Baseado no Quant Terminal de Lewis Jackson (MIT). Os gráficos são desenhados com [Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache 2.0). As pinturas da página inicial são de domínio público. Os detalhes estão em [`NOTICE`](../NOTICE) e [`LICENSE`](../LICENSE).

Se o OpenWick for útil para você, uma estrela no GitHub ajuda outras pessoas a encontrá-lo.
