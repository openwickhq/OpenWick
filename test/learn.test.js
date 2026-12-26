// Learn (lib/learn.js): what an article keeps from Wikipedia's HTML, and what it never lets through.
import test from "node:test";
import assert from "node:assert/strict";
import { cleanArticle, parseHtml, normTitle, imageUrlOk, wiki, wikiForLang, TOPICS, WIKIS, plain, pageUrl } from "../lib/learn.js";

const wrap = (body) => `<div class="mw-content-ltr mw-parser-output" lang="en" dir="ltr">${body}</div>`;

test("nothing that runs, styles the page or sends a form gets through", () => {
  const { html } = cleanArticle(wrap(`
    <p onclick="steal()" style="color:red" class="x">Hi <b onmouseover="x()">there</b></p>
    <script>alert(1)</script><style>body{display:none}</style><iframe src="https://evil.example"></iframe>
    <form action="https://evil.example"><input name="q"><button>Go</button></form>
    <p><a href="javascript:alert(1)">bad</a> <a href="data:text/html,x">data</a> <a href="vbscript:x">vb</a></p>
    <svg onload="x()"><script>alert(2)</script></svg><object data="x.swf"></object><embed src="x">
    <p><img src="https://evil.example/track.png" onerror="x()"><img src="javascript:alert(1)"></p>
    <math><annotation encoding="application/x-tex">\\frac{a}{b}</annotation><mi href="javascript:x">a</mi></math>
    <p>&lt;script&gt;still text&lt;/script&gt; and a stray < sign</p>`));
  for (const bad of ["<script", "onclick", "onmouseover", "onerror", "onload", "style=", "<iframe", "<form", "<input", "<button", "javascript:", "data:text", "vbscript:", "<svg", "<object", "<embed", "evil.example", "annotation", "href=\"javascript"])
    assert.ok(!html.includes(bad), `${bad} got through: ${html}`);
  assert.match(html, /<p>Hi <b>there<\/b><\/p>/);
  assert.match(html, /&lt;script&gt;still text&lt;\/script&gt; and a stray &lt; sign/);
  assert.match(html, /<math><mi>a<\/mi><\/math>/);
});

test("attributes are written out again, quoted and escaped", () => {
  const { html } = cleanArticle(wrap(`<table class="wikitable"><tr><td colspan='2" onmouseover="x' rowspan="3">a</td></tr></table><p><abbr title="a&quot; onclick=&quot;x">AB</abbr></p>`));
  assert.ok(!/onmouseover|onclick="/.test(html), html);
  assert.match(html, /<td rowspan="3">a<\/td>/);
  assert.match(html, /<table class="lw-table">/);
});

test("Wikipedia's notes, navigation, references and edit links are left out", () => {
  const { html, sections } = cleanArticle(wrap(`
    <div class="shortdescription nomobile">Financial metric</div>
    <div role="note" class="hatnote navigation-not-searchable">"P/E" redirects here.</div>
    <table class="box-More_citations_needed ambox"><tr><td>This article needs citations.</td></tr></table>
    <p>The <b>ratio</b> is used for valuing.<sup id="cite_ref-1" class="reference"><a href="#cite_note-1">[1]</a></sup><sup class="noprint Inline-Template">[citation needed]</sup></p>
    <div class="mw-heading mw-heading2"><h2 id="Versions">Versions</h2><span class="mw-editsection">[edit]</span></div>
    <p>Trailing and forward.</p>
    <div class="mw-heading mw-heading3"><h3 id="Empty">Empty</h3></div>
    <div class="mw-heading mw-heading2"><h2 id="See_also">See also</h2></div>
    <ul><li><a href="/wiki/Earnings_yield" title="Earnings yield">Earnings yield</a></li></ul>
    <div class="mw-heading mw-heading2"><h2 id="References">References</h2></div>
    <div class="reflist"><ol class="references"><li>Some book</li></ol></div>
    <div class="mw-heading mw-heading2"><h2 id="External_links">External links</h2></div>
    <ul><li><a rel="nofollow" class="external text" href="https://example.com">A site</a></li></ul>
    <div role="navigation" class="navbox">Finance navigation</div>
    <style>.x{}</style>`));
  for (const gone of ["Financial metric", "redirects here", "needs citations", "[1]", "citation needed", "[edit]", "Some book", "A site", "Finance navigation", "Empty", "References", "External links"])
    assert.ok(!html.includes(gone), `${gone} stayed: ${html}`);
  assert.deepEqual(sections.map((s) => s.text), ["Versions", "See also"]);
  assert.match(html, /<h2 id="s-Versions">Versions<\/h2>/);
});

test("the same sections are left out in the other languages", () => {
  const html = cleanArticle(wrap(`<p>Text.</p><h2 id="a">Einzelnachweise</h2><p>Quelle 1</p><h2 id="b">Weblinks</h2><p>Link</p><h2 id="c">脚注</h2><p>注1</p><h2 id="d">Siehe auch</h2><p>Mehr.</p>`), "de").html;
  assert.ok(!/Quelle 1|Link|注1/.test(html), html);
  assert.match(html, /Siehe auch/);
});

test("article links open in Learn, pictures' links on Wikipedia, outside links in the browser", () => {
  const { html } = cleanArticle(wrap(`<p>
    <a href="/wiki/Earnings_per_share" title="Earnings per share">EPS</a>
    <a href="/wiki/Stock_market#History">history</a>
    <a href="/wiki/Help:IPA/English">help</a> <a href="/wiki/Category:Ratios">cat</a> <a href="/wiki/wikt:ratio">wikt</a>
    <a href="/w/index.php?title=Nope&amp;action=edit&amp;redlink=1" class="new">red</a>
    <a href="#Versions">jump</a> <a href="#cite_note-2">note</a>
    <a rel="nofollow" class="external text" href="https://www.sec.gov/x?a=1&amp;b=2">SEC</a>
    <a href="//de.wikipedia.org/wiki/KGV">de</a></p>
    <figure typeof="mw:File/Thumb"><a href="/wiki/File:Chart.png" class="mw-file-description"><img src="//upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Chart.png/250px-Chart.png?utm_source=en.wikipedia.org&amp;utm_campaign=parser" width="250" height="147" srcset="//upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Chart.png/500px-Chart.png 2x" alt="A chart"></a><figcaption>A chart</figcaption></figure>`), "de");
  assert.match(html, /<a href="\/learn\?a=Earnings%20per%20share&amp;w=de" class="lw-in" title="Earnings per share">EPS<\/a>/);
  assert.match(html, /href="\/learn\?a=Stock%20market&amp;w=de#s-History"/);
  assert.ok(!/Help:|Category:|wikt:|redlink|cite_note/.test(html), html);
  assert.match(html, /<a href="#s-Versions">jump<\/a>/);
  assert.match(html, /<a href="https:\/\/www\.sec\.gov\/x\?a=1&amp;b=2" target="_blank" rel="noopener noreferrer" class="lw-ext">SEC<\/a>/);
  assert.match(html, /href="https:\/\/de\.wikipedia\.org\/wiki\/KGV" target="_blank"/);
  assert.match(html, /<figure class="lw-fig lw-right"><a href="https:\/\/de\.wikipedia\.org\/wiki\/File%3AChart\.png" target="_blank" rel="noopener noreferrer" class="lw-file">/);
  assert.match(html, /<img src="\/api\/learn\/img\?u=https%3A%2F%2Fupload\.wikimedia\.org%2Fwikipedia%2Fcommons%2Fthumb%2Fa%2Fab%2FChart\.png%2F250px-Chart\.png" alt="A chart" loading="lazy" decoding="async" width="250" height="147" srcset="\/api\/learn\/img\?u=[^"]+500px-Chart\.png 2x">/);
  assert.ok(!html.includes("utm_"), html);
});

test("formulas stay as MathML, without their TeX source", () => {
  const { html } = cleanArticle(wrap(`<p>Value <span class="mwe-math-element"><span class="mwe-math-mathml-inline" style="display:none"><math xmlns="http://www.w3.org/1998/Math/MathML" alttext="A"><semantics><mrow><mi>A</mi><mo>=</mo><msup><mi>P</mi><mn>2</mn></msup></mrow><annotation encoding="application/x-tex">A=P^2</annotation></semantics></math></span><img src="https://wikimedia.org/api/rest_v1/media/math/render/svg/abc" class="mwe-math-fallback-image-inline" alt="A=P^2"></span></p>
    <p><math display="block" class="mwe-math-element"><mfrac linethickness="0"><mi>a</mi><mi>b</mi></mfrac></math></p>`));
  assert.ok(!html.includes("annotation") && !html.includes(">A=P^2<"), html);
  assert.match(html, /<math display="block"><mfrac linethickness="0"><mi>a<\/mi><mi>b<\/mi><\/mfrac><\/math>/);
  // The hidden MathML copy goes; the picture of the formula stays.
  assert.match(html, /api\/learn\/img\?u=https%3A%2F%2Fwikimedia\.org%2Fapi%2Frest_v1%2Fmedia%2Fmath%2Frender%2Fsvg%2Fabc/);
});

test("the parser copes with void, self-closed and unclosed tags", () => {
  assert.equal(parseHtml(`<mspace width="1em"/><mi>x</mi>`).kids.length, 2);
  assert.equal(parseHtml(`<p>a<br>b<img src="x"/>c</p><p>d</div></p>`).kids.length, 2);
  const { html } = cleanArticle(`<p>one<br>two</p><ul><li>a<li>b</ul><table class="infobox"><tr><th>Type</th><td>Ratio</td></tr></table>`);
  assert.match(html, /<p>one<br>two<\/p>/);
  assert.match(html, /<table class="lw-info"><tr><th>Type<\/th><td>Ratio<\/td><\/tr><\/table>/);
});

test("pictures only from Wikimedia's own hosts", () => {
  assert.ok(imageUrlOk("https://upload.wikimedia.org/wikipedia/commons/a/ab/X.png"));
  assert.ok(imageUrlOk("https://thumb.wikimedia.org/wikipedia/commons/thumb/a/ab/X.png/250px-X.png"));
  assert.ok(imageUrlOk("https://wikimedia.org/api/rest_v1/media/math/render/svg/abc"));
  for (const bad of ["http://upload.wikimedia.org/x.png", "https://wikimedia.org/wiki/x", "https://evil.example/x.png", "https://upload.wikimedia.org.evil.example/x.png", "https://user:pw@upload.wikimedia.org/x.png", "https://upload.wikimedia.org:8443/x.png", "javascript:alert(1)", "", "/api/learn/img"])
    assert.ok(!imageUrlOk(bad), bad);
});

test("titles, languages and the reading list", () => {
  assert.equal(normTitle("  Price–earnings_ratio "), "Price–earnings ratio");
  assert.equal(normTitle("Chartanalyse#Candlestick-Chart (Kerzenchart)"), "Chartanalyse");
  assert.equal(normTitle("x".repeat(400)).length, 250);
  assert.equal(wiki("zh-tw"), "zh-tw");
  assert.equal(wiki("evil.example"), "en");
  assert.equal(wiki("../../etc"), "en");
  assert.equal(wikiForLang("pt-BR"), "pt");
  assert.equal(wikiForLang("zh-TW"), "zh-tw");
  assert.equal(wikiForLang("xx"), "en");
  assert.equal(WIKIS.length, 10);
  assert.equal(pageUrl("zh-tw", "本益比"), "https://zh.wikipedia.org/wiki/%E6%9C%AC%E7%9B%8A%E6%AF%94");
  assert.equal(plain("price–earnings <span class=\"searchmatch\">ratio</span> &amp; company&#039;s"), "price–earnings ratio & company's");
  const all = TOPICS.flatMap((s) => s.items);
  assert.equal(new Set(all).size, all.length, "no article twice");
  assert.equal(new Set(TOPICS.map((s) => s.id)).size, TOPICS.length);
  for (const s of TOPICS) assert.ok(s.items.length >= 5 && s.items.length <= 9, s.id);
});

test("the Learn page reads every section name and the tips link real articles", async () => {
  const fs = await import("node:fs");
  const page = fs.readFileSync(new URL("../public/js/learn-page.js", import.meta.url), "utf8");
  for (const s of TOPICS) assert.match(page, new RegExp(`\\b${s.id}: loc\\(`), s.id);
  const gloss = fs.readFileSync(new URL("../public/js/glossary.js", import.meta.url), "utf8");
  const titles = [...gloss.matchAll(/wiki: "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(titles.length >= 30);
  for (const t of titles) assert.equal(t, normTitle(t), t);
});
