// Learn (/learn): Wikipedia's articles on money and markets, read inside OpenWick.
//
// The server asks Wikipedia (search, an article, its pictures) and the page only ever talks to this
// server, so the page's security policy stays as it is. An article is cleaned here before the page
// sees it: Wikipedia's HTML is parsed into a tree and written out again from a short list of tags and
// attributes, so no script, style, form or frame can come through, and only Wikipedia's own picture
// hosts are fetched. Links to other articles open in Learn; links elsewhere open in the browser.
//
// What you open is kept in data/learn/ (articles for a week before they're asked for again, then
// still shown when Wikipedia can't be reached; the last 300 articles and about 150 MB of pictures),
// so articles read before open without internet. It's a cache: backups leave it out.
//
// Wikipedia's text is under CC BY-SA 4.0: the page credits Wikipedia and links each article's page.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DATA_DIR } from "./store.js";
import { cached } from "./providers.js";
import { HostNotAllowed } from "./hosts.js";

const VERSION = (() => {
  try {
    return JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
  } catch {
    return "0";
  }
})();
// Wikimedia asks programs to name themselves and a way to reach the project.
const UA = `OpenWick/${VERSION} (https://github.com/openwickhq/OpenWick)`;
const TIMEOUT = 15000;
const DAY = 86400e3;
const FRESH = 7 * DAY;
const TOPICS_FRESH = 30 * DAY;
const MAX_ARTICLES = 300;
const MAX_IMG_BYTES = 150e6;
const MAX_IMG = 8e6;

// ---------- which Wikipedia ----------
// The app's languages and the Wikipedia each reads; Chinese is one wiki shown in two scripts.
export const WIKIS = ["en", "zh-cn", "zh-tw", "ja", "ko", "es", "pt", "de", "fr", "it"];
const FROM_LANG = { en: "en", "zh-CN": "zh-cn", "zh-TW": "zh-tw", ja: "ja", ko: "ko", es: "es", "pt-BR": "pt", de: "de", fr: "fr", it: "it" };
export const wikiForLang = (lang) => FROM_LANG[lang] || "en";
export const wiki = (w) => (WIKIS.includes(w) ? w : "en");
const base = (w) => (w.startsWith("zh") ? "zh" : w);
const host = (w) => `${base(w)}.wikipedia.org`;
const variant = (w) => (w.startsWith("zh") ? `&variant=${w}` : "");
export const pageUrl = (w, title) => `https://${host(w)}/wiki/${encodeURIComponent(String(title).replace(/ /g, "_"))}`;
export const historyUrl = (w, title) => `https://${host(w)}/w/index.php?title=${encodeURIComponent(String(title).replace(/ /g, "_"))}&action=history`;

// "Price–earnings_ratio " → "Price–earnings ratio"
// A "#Section" part isn't part of the title.
export const normTitle = (t) => String(t ?? "").split("#")[0].replace(/_/g, " ").replace(/\s+/g, " ").trim().slice(0, 250);

const upstream = (message, status = 502) => Object.assign(new Error(message), { status, upstream: status >= 500 });
async function wget(url, { binary = false } = {}) {
  let res;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": UA, "Api-User-Agent": UA, Accept: binary ? "image/*" : "application/json" },
      signal: AbortSignal.timeout(TIMEOUT),
    });
  } catch (e) {
    if (e instanceof HostNotAllowed) throw e;
    throw upstream(`Wikipedia couldn't be reached (${e?.name === "TimeoutError" ? "timed out" : e?.cause?.code || e?.message})`);
  }
  if (res.status === 404) throw upstream("Wikipedia doesn't have this", 404);
  if (!res.ok) throw upstream(`Wikipedia answered HTTP ${res.status}`);
  return binary ? res : res.json();
}

// ---------- the reading list ----------
// English article titles, checked on 27 Dec 2026 to exist and to be in most of the app's languages.
// Each is shown under its own language's title (looked up once, kept for 30 days).
export const TOPICS = [
  { id: "start", items: ["Investment", "Saving", "Inflation", "Compound interest", "Time value of money", "Personal finance", "Diversification (finance)", "Financial risk"] },
  { id: "stocks", items: ["Share (finance)", "Shareholder", "Stock exchange", "Stock market index", "Initial public offering", "Dividend", "Stock split", "Market capitalization"] },
  { id: "funds", items: ["Mutual fund", "Exchange-traded fund", "Index fund", "Dollar-cost averaging", "Bond (finance)", "Yield curve", "Credit rating", "Pension"] },
  { id: "charts", items: ["Candlestick chart", "Technical analysis", "Market trend", "Moving average", "Relative strength index", "MACD", "Bollinger Bands", "Volume (finance)"] },
  { id: "company", items: ["Fundamental analysis", "Financial statement", "Income statement", "Balance sheet", "Cash flow statement", "Price–earnings ratio", "Earnings per share", "Return on equity"] },
  { id: "trading", items: ["Order (exchange)", "Bid–ask spread", "Market liquidity", "Day trading", "Short (finance)", "Short squeeze", "Leverage (finance)", "Margin (finance)"] },
  { id: "risk", items: ["Risk management", "Volatility (finance)", "Sharpe ratio", "Hedge (finance)", "Behavioral economics"] },
  { id: "derivatives", items: ["Derivative (finance)", "Futures contract", "Option (finance)", "Black–Scholes model", "Futures exchange"] },
  { id: "crypto", items: ["Cryptocurrency", "Bitcoin", "Ethereum", "Blockchain", "Stablecoin", "Cryptocurrency wallet", "Cryptocurrency exchange", "Decentralized finance"] },
  { id: "economy", items: ["Central bank", "Interest rate", "Monetary policy", "Gross domestic product", "Recession", "Business cycle", "Exchange rate", "Foreign exchange market", "Hyperinflation"] },
  { id: "history", items: ["Tulip mania", "Dutch East India Company", "South Sea Company", "Wall Street crash of 1929", "Dot-com bubble", "2008 financial crisis"] },
];

// The reading list with each article's title in that Wikipedia, or null where it has none (the
// page then opens the English one). Without internet: the last list kept, or English titles.
export async function topics(w) {
  w = wiki(w);
  const shape = (names = {}) => ({ w, sections: TOPICS.map((s) => ({ id: s.id, items: s.items.map((en) => ({ en, title: w === "en" ? en : names[en] ?? null })) })) });
  if (w === "en") return shape();
  const file = path.join(dir(), `topics-${w}.json`);
  const kept = readJson(file);
  if (kept?.names && Date.now() - kept.at < TOPICS_FRESH) return shape(kept.names);
  try {
    const names = await localTitles(TOPICS.flatMap((s) => s.items), w);
    writeJson(file, { at: Date.now(), names });
    return shape(names);
  } catch {
    return { ...shape(kept?.names), offline: true };
  }
}

// English titles → { english: title in w } through English Wikipedia's language links, 50 at a time;
// Chinese titles are then written in the script picked.
async function localTitles(titles, w) {
  const out = {};
  for (let i = 0; i < titles.length; i += 50) {
    const chunk = titles.slice(i, i + 50);
    let cont = "";
    const found = {};
    let alias = {};
    for (let guard = 0; guard < 20; guard++) {
      const d = await wget(`https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1&prop=langlinks&lllimit=500&lllang=${base(w)}&titles=${encodeURIComponent(chunk.join("|"))}${cont}`);
      for (const r of [...(d.query?.normalized || []), ...(d.query?.redirects || [])]) alias[r.from] = r.to;
      for (const p of d.query?.pages || []) for (const l of p.langlinks || []) found[p.title] = l.title;
      if (!d.continue) break;
      cont = Object.entries(d.continue).map(([k, v]) => `&${k}=${encodeURIComponent(v)}`).join("");
    }
    for (const en of chunk) {
      let t = en;
      for (let k = 0; k < 3 && alias[t]; k++) t = alias[t];
      if (found[t]) out[en] = found[t];
    }
  }
  if (w.startsWith("zh")) {
    const zh = Object.values(out);
    const conv = {};
    for (let i = 0; i < zh.length; i += 50) {
      const d = await wget(`https://zh.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&prop=info&inprop=varianttitles&titles=${encodeURIComponent(zh.slice(i, i + 50).join("|"))}`);
      for (const p of d.query?.pages || []) if (p.varianttitles?.[w]) conv[p.title] = p.varianttitles[w];
    }
    for (const k of Object.keys(out)) out[k] = conv[out[k]] || out[k];
  }
  return out;
}

// ---------- search ----------
// Up to 12 articles for what was typed: title, Wikipedia's short description and a line of text.
// Without internet, the articles kept on this computer whose title has the words.
export async function search(q, w) {
  w = wiki(w);
  q = String(q ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  if (!q) return { results: [] };
  try {
    const results = await cached(`learn:search:${w}:${q.toLowerCase()}`, 10 * 60e3, () => searchOnline(q, w));
    return { results };
  } catch (e) {
    if (e instanceof HostNotAllowed) throw e;
    const words = q.toLowerCase().split(" ");
    const results = savedList()
      .filter((s) => words.every((x) => `${s.title} ${s.display}`.toLowerCase().includes(x)))
      .slice(0, 12)
      .map((s) => ({ title: s.title, w: s.w, desc: "", excerpt: "" }));
    return { results, offline: true };
  }
}
async function searchOnline(q, w) {
  try {
    const d = await wget(`https://${host(w)}/w/rest.php/v1/search/page?q=${encodeURIComponent(q)}&limit=12`);
    return (d.pages || []).map((p) => ({ title: normTitle(p.title), w, desc: plain(p.description || ""), excerpt: plain(p.excerpt || "") }));
  } catch (e) {
    if (e instanceof HostNotAllowed) throw e;
    // The search service sometimes answers "too busy"; the older search answers the same question.
    const d = await wget(`https://${host(w)}/w/api.php?action=query&format=json&formatversion=2&list=search&srlimit=12&srprop=snippet&srsearch=${encodeURIComponent(q)}`);
    return (d.query?.search || []).map((p) => ({ title: normTitle(p.title), w, desc: "", excerpt: plain(p.snippet || "") }));
  }
}

// ---------- an article ----------
// `from`: the Wikipedia the title is written for (the reading list and the finance tips name English
// articles); the same article in w is found through its language links, or the English one is shown
// with notIn set when w has none.
export async function article(title, w, from = null) {
  w = wiki(w);
  // Only English titles are looked up in another language (the reading list and the tips name them).
  from = from === "en" ? "en" : null;
  title = normTitle(title);
  if (!title) throw upstream("Give an article title", 400);
  const key = `${from && from !== w ? `${from}>` : ""}${w}:${title}`;
  const file = articleFile(key);
  const kept = readJson(file);
  if (kept?.html && Date.now() - kept.fetched < FRESH) return remember(file, kept);
  try {
    let tw = w, t = title, notIn = null;
    if (from && from !== w) {
      const names = await localTitles([title], w);
      if (names[title]) t = names[title];
      else (tw = from), (notIn = w);
    }
    const d = await wget(`https://${host(tw)}/w/api.php?action=parse&format=json&formatversion=2&redirects=1&disableeditsection=1&disabletoc=1&prop=text%7Cdisplaytitle%7Crevid%7Clanglinks&page=${encodeURIComponent(t)}${variant(tw)}`);
    if (d.error || !d.parse) throw upstream(d.error?.code === "missingtitle" ? "Wikipedia has no article with this title" : "Wikipedia couldn't show this article", d.error?.code === "missingtitle" ? 404 : 502);
    const clean = cleanArticle(d.parse.text, tw);
    const langs = {};
    for (const l of d.parse.langlinks || []) {
      if (l.lang === "zh") langs["zh-cn"] = langs["zh-tw"] = l.title;
      else if (WIKIS.includes(l.lang)) langs[l.lang] = l.title;
    }
    if (base(tw) === "zh") langs["zh-cn"] = langs["zh-tw"] = d.parse.title;
    else langs[tw] = d.parse.title;
    const out = {
      key, w: tw, title: d.parse.title, display: plain(d.parse.displaytitle || d.parse.title) || d.parse.title, revid: d.parse.revid || null,
      url: pageUrl(tw, d.parse.title), history: historyUrl(tw, d.parse.title), notIn, langs,
      html: clean.html, sections: clean.sections, fetched: Date.now(),
    };
    return remember(file, out);
  } catch (e) {
    if (kept?.html && e?.status !== 404) return { ...remember(file, kept), offline: true };
    throw e;
  }
}

// ---------- kept on this computer ----------
const dir = () => {
  const d = path.join(DATA_DIR, "learn");
  fs.mkdirSync(d, { recursive: true });
  return d;
};
const sha = (s) => crypto.createHash("sha1").update(s).digest("hex");
const articleFile = (key) => {
  const d = path.join(dir(), "articles");
  fs.mkdirSync(d, { recursive: true });
  return path.join(d, `${sha(key)}.json`);
};
function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}
function writeJson(file, v) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(v));
  fs.renameSync(tmp, file);
}
const indexFile = () => path.join(dir(), "saved.json");
export function savedList() {
  const v = readJson(indexFile());
  return Array.isArray(v) ? v.filter((s) => s && typeof s.key === "string") : [];
}
// Saves the article and puts it first in the list of articles read; the oldest past 300 are deleted.
function remember(file, a) {
  try {
    writeJson(file, a);
    // One entry an article, however it was reached (from the reading list or a link).
    const list = savedList().filter((s) => {
      if (s.key === a.key) return false;
      if (s.w !== a.w || s.title !== a.title) return true;
      fs.rmSync(articleFile(s.key), { force: true });
      return false;
    });
    list.unshift({ key: a.key, w: a.w, title: a.title, display: a.display, read: Date.now() });
    for (const old of list.splice(MAX_ARTICLES)) fs.rmSync(articleFile(old.key), { force: true });
    writeJson(indexFile(), list);
  } catch {
    // a full or read-only disk: the article is still shown, just not kept
  }
  return a;
}
// The articles read, newest first (for "Continue reading").
export const saved = (limit = 12) => savedList().slice(0, limit).map(({ w, title, display, read }) => ({ w, title, display, read }));
export function clearSaved() {
  fs.rmSync(path.join(dir(), "articles"), { recursive: true, force: true });
  fs.rmSync(indexFile(), { force: true });
  return { ok: true };
}

// ---------- pictures ----------
// Only Wikimedia's picture hosts; kept on disk so an article read before shows its pictures offline.
const IMG_TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp", "image/svg+xml": "svg" };
const TYPE_OF = Object.fromEntries(Object.entries(IMG_TYPES).map(([t, e]) => [e, t]));
export function imageUrlOk(u) {
  try {
    const x = new URL(u);
    if (x.protocol !== "https:" || x.username || x.password || x.port) return false;
    if (x.hostname === "upload.wikimedia.org" || x.hostname === "thumb.wikimedia.org") return true;
    return x.hostname === "wikimedia.org" && x.pathname.startsWith("/api/rest_v1/media/math/render/");
  } catch {
    return false;
  }
}
let imgWrites = 0;
export async function image(u) {
  u = String(u ?? "");
  if (!imageUrlOk(u)) throw upstream("Not a Wikipedia picture", 400);
  const d = path.join(dir(), "img");
  fs.mkdirSync(d, { recursive: true });
  const id = sha(u);
  for (const ext of Object.values(IMG_TYPES)) {
    const f = path.join(d, `${id}.${ext}`);
    if (fs.existsSync(f)) return { body: fs.readFileSync(f), type: TYPE_OF[ext] };
  }
  const res = await wget(u, { binary: true });
  const type = String(res.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (!IMG_TYPES[type]) throw upstream("Not a picture");
  const body = Buffer.from(await res.arrayBuffer());
  if (body.length > MAX_IMG) throw upstream("Picture too big");
  try {
    fs.writeFileSync(path.join(d, `${id}.${IMG_TYPES[type]}`), body);
    if (++imgWrites % 40 === 0) pruneImages(d);
  } catch {
    // not kept; still shown
  }
  return { body, type };
}
function pruneImages(d) {
  const files = fs.readdirSync(d).map((name) => {
    const st = fs.statSync(path.join(d, name));
    return { name, size: st.size, at: st.mtimeMs };
  });
  let total = files.reduce((a, f) => a + f.size, 0);
  if (total <= MAX_IMG_BYTES) return;
  for (const f of files.sort((a, b) => a.at - b.at)) {
    if (total <= MAX_IMG_BYTES * 0.8) break;
    fs.rmSync(path.join(d, f.name), { force: true });
    total -= f.size;
  }
}

// ---------- cleaning an article ----------
// Entities in Wikipedia's output: the named ones it uses, and numbers.
const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", minus: "−", times: "×", hellip: "…" };
export const decode = (s) =>
  String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return n > 0 && n < 0x110000 && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : "";
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
const escText = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const escAttr = (s) => escText(s).replace(/"/g, "&quot;");
// Wikipedia's markup → plain text (search excerpts, titles).
export const plain = (html) => decode(String(html).replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();

const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);
const RAW = new Set(["script", "style", "textarea", "title", "noscript", "xmp", "iframe", "noembed", "noframes", "template"]);
const ATTRS = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
// HTML → a tree of { tag, attrs, kids } and text strings (still escaped as in the source).
export function parseHtml(html) {
  html = String(html);
  const lower = html.toLowerCase();
  const root = { tag: "#root", attrs: {}, kids: [] };
  const stack = [root];
  const top = () => stack[stack.length - 1];
  const re = /<!--[\s\S]*?-->|<![^>]*>|<\/([a-zA-Z][\w:-]*)\s*>|<([a-zA-Z][\w:-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'=<>`]+))?)*)\s*(\/?)>/g;
  let last = 0, m;
  while ((m = re.exec(html))) {
    if (m.index > last) top().kids.push(html.slice(last, m.index));
    last = re.lastIndex;
    if (m[1]) {
      const tag = m[1].toLowerCase();
      const at = stack.findLastIndex((n) => n.tag === tag);
      if (at > 0) stack.length = at;
      continue;
    }
    if (!m[2]) continue; // a comment or a doctype
    const tag = m[2].toLowerCase();
    const attrs = {};
    for (const a of (m[3] || "").matchAll(ATTRS)) {
      const k = a[1].toLowerCase();
      if (!(k in attrs)) attrs[k] = decode(a[2] ?? a[3] ?? a[4] ?? "");
    }
    const node = { tag, attrs, kids: [] };
    top().kids.push(node);
    if (RAW.has(tag)) {
      const end = lower.indexOf(`</${tag}`, last);
      last = re.lastIndex = end < 0 ? html.length : html.indexOf(">", end) + 1 || html.length;
      continue;
    }
    if (!VOID.has(tag) && !m[4]) stack.push(node);
  }
  if (last < html.length) top().kids.push(html.slice(last));
  return root;
}

const DROP_TAGS = new Set([...RAW, "link", "meta", "object", "embed", "form", "input", "button", "select", "option", "svg", "canvas", "audio", "video", "source", "track", "map", "area", "base", "annotation", "annotation-xml", "frame", "frameset", "applet", "dialog", "portal"]);
// Wikipedia's boxes that aren't the article: notes about the article, navigation, references,
// edit links, "citation needed" marks, sidebars of a series.
const DROP_CLASS = new Set([
  "shortdescription", "hatnote", "dablink", "rellink", "ambox", "ombox", "tmbox", "cmbox", "fmbox", "dmbox", "mbox-small", "metadata",
  "navbox", "navbox-styles", "vertical-navbox", "sidebar", "navbar", "noprint", "mw-editsection", "reference", "mw-references-wrap",
  "references", "reflist", "refbegin", "mw-cite-backlink", "sistersitebox", "side-box", "portalbox", "portal", "toc", "mw-jump-link",
  "catlinks", "authority-control", "printfooter", "mw-indicators", "selfreference", "mw-empty-elt", "stub", "box-Multiple_issues",
  "mw-kartographer-container", "plainlist-collapsed", "error", "cs1-maint", "Z3988", "geo-inline-hidden", "mw-ext-score",
]);
// Section headings that only list sources and outside links, in each Wikipedia's words.
const DROP_HEADINGS = new Set([
  "references", "notes", "external links", "further reading", "sources", "citations", "bibliography", "footnotes", "notes and references", "references and notes", "works cited",
  "einzelnachweise", "weblinks", "literatur", "anmerkungen", "quellen", "belege", "fußnoten",
  "références", "notes et références", "liens externes", "bibliographie", "articles connexes externes",
  "referencias", "enlaces externos", "bibliografía", "notas", "lecturas adicionales",
  "note", "collegamenti esterni", "bibliografia", "altri progetti",
  "referências", "ligações externas", "leitura adicional", "leituras adicionais", "notas e referências",
  "脚注", "出典", "参考文献", "外部リンク", "注釈", "関連文献",
  "각주", "외부 링크", "참고 문헌", "참고문헌", "내용주", "더 읽어보기",
  "参考资料", "外部链接", "注释", "參考文獻", "參考資料", "外部連結", "注釋", "延伸阅读", "延伸閱讀", "参考来源", "參考來源", "引用", "参考书目", "參考書目", "扩展阅读", "擴展閱讀", "外部鏈接", "外部連接", "参考資料", "참고 자료",
]);
const MATH = {
  math: ["display"], mrow: [], mi: ["mathvariant"], mn: [], mo: ["stretchy", "fence", "separator", "lspace", "rspace", "form", "largeop", "movablelimits", "symmetric", "minsize", "maxsize"],
  ms: [], mtext: [], mspace: ["width", "height", "depth"], msub: [], msup: [], msubsup: [], mfrac: ["linethickness"], msqrt: [], mroot: [],
  mstyle: ["displaystyle", "scriptlevel"], mtable: [], mtr: [], mtd: ["columnspan", "rowspan"], mover: ["accent"], munder: ["accentunder"], munderover: ["accent", "accentunder"],
  mpadded: ["width", "height", "depth", "lspace", "voffset"], mphantom: [], mmultiscripts: [], mprescripts: [], none: [], semantics: [], merror: [],
};
const KEEP = {
  p: [], h2: ["id"], h3: ["id"], h4: ["id"], h5: ["id"], h6: ["id"], ul: [], ol: ["start", "type"], li: [], dl: [], dt: [], dd: [],
  table: [], caption: [], thead: [], tbody: [], tfoot: [], tr: [], th: ["colspan", "rowspan", "scope"], td: ["colspan", "rowspan"], colgroup: [], col: ["span"],
  b: [], strong: [], i: [], em: [], u: [], s: [], sub: [], sup: [], small: [], abbr: ["title"], q: [], cite: [], code: [], kbd: [], var: [], pre: [],
  blockquote: [], br: [], hr: [], bdi: [], figure: [], figcaption: [], a: [], img: [], ...MATH,
};
// Namespaces that aren't articles (in each language), and links to sister projects: not followed.
const NOT_ARTICLE = /^(special|spezial|spécial|especial|speciale|特別|특수|特殊|help|hilfe|aide|ayuda|aiuto|ajuda|ヘルプ|도움말|帮助|幫助|wikipedia|wp|category|kategorie|catégorie|categoría|categoria|カテゴリ|분류|分类|分類|template|vorlage|modèle|plantilla|predefinição|テンプレート|틀|模板|portal|portail|ポータル|포털|talk|diskussion|discussion|discusión|discussione|discussão|ノート|토론|讨论|討論|user|benutzer|utilisateur|usuario|utente|usuário|利用者|사용자|用户|用戶|module|modul|draft|mediawiki|wikt|wiktionary|commons|wikisource|wikiquote|wikibooks|wikinews|wikiversity|wikivoyage|wikidata|species|meta|mw|d|s|q|n|b|v|voy|c|w|m):/i;
const FILE_NS = /^(file|image|datei|bild|fichier|archivo|ficheiro|arquivo|immagine|ファイル|画像|파일|文件|檔案|media):/i;
const MAP_CLASS = { infobox: "lw-info", wikitable: "lw-table", gallery: "lw-gallery", "mw-halign-right": "lw-right", tright: "lw-right", "mw-halign-left": "lw-left", tleft: "lw-left", "mw-halign-center": "lw-center" };

// Wikipedia's article HTML → { html, sections: [{ id, text }] } (the h2 headings, for Contents).
export function cleanArticle(html, w = "en") {
  w = wiki(w);
  const top = walk(parseHtml(html), w);
  let list = dropSections(top);
  for (let i = 0; i < 3; i++) list = dropEmptySections(list);
  const sections = list.filter((n) => n.tag === "h2" && n.attrs.id).map((n) => ({ id: n.attrs.id, text: plain(serialize(n.kids)) }));
  return { html: serialize(list).replace(/\n{3,}/g, "\n\n").trim(), sections };
}

function walk(node, w) {
  if (typeof node === "string") return [node];
  const { tag, attrs } = node;
  if (DROP_TAGS.has(tag)) return [];
  const cls = String(attrs.class || "").split(/\s+/).filter(Boolean);
  if (cls.some((c) => DROP_CLASS.has(c))) return [];
  if (attrs.role === "navigation" || attrs.role === "note") return [];
  if (/display\s*:\s*none/i.test(attrs.style || "")) return [];
  const kids = node.kids.flatMap((k) => walk(k, w));
  if (tag === "#root") return kids;
  if (tag === "a") return link(attrs, kids, w);
  if (tag === "img") return picture(attrs);
  if (!KEEP[tag]) return kids;
  const out = {};
  for (const k of KEEP[tag]) if (attrs[k] != null && /^[\w%.:#,\- ]{0,80}$/u.test(attrs[k])) out[k] = attrs[k];
  if (/^h[2-6]$/.test(tag)) {
    if (attrs.id) out.id = anchor(attrs.id);
    else delete out.id;
  }
  const mapped = [...new Set(cls.map((c) => MAP_CLASS[c]).filter(Boolean))];
  if (tag === "figure") {
    // A thumbnail or framed picture sits on the right unless the article puts it elsewhere.
    if (!mapped.length && /mw:File\/(Thumb|Frame)/.test(attrs.typeof || "") && !cls.includes("mw-halign-none")) mapped.push("lw-right");
    mapped.unshift("lw-fig");
  }
  if (tag === "table" && !mapped.length) mapped.push("lw-plain");
  if (mapped.length && !MATH[tag]) out.class = mapped.join(" ");
  if (tag === "math" && attrs.display === "block") out.display = "block";
  return [{ tag, attrs: out, kids }];
}

function link(attrs, kids, w) {
  const h = String(attrs.href || "");
  if (h.startsWith("#")) {
    if (/^#(cite|ref|CITEREF)/i.test(h)) return kids;
    return [{ tag: "a", attrs: { href: `#${anchor(h.slice(1))}` }, kids }];
  }
  const m = /^\/wiki\/([^?#]+)(#.*)?$/.exec(h);
  if (m) {
    let title;
    try {
      title = normTitle(decodeURIComponent(m[1]));
    } catch {
      return kids;
    }
    if (FILE_NS.test(title)) return [{ tag: "a", attrs: { href: pageUrl(w, title), target: "_blank", rel: "noopener noreferrer", class: "lw-file" }, kids }];
    if (NOT_ARTICLE.test(title) || !title) return kids;
    let frag = "";
    try {
      if (m[2]) frag = `#${anchor(decodeURIComponent(m[2].slice(1)))}`;
    } catch { /* a broken section name: the top of the article */ }
    return [{ tag: "a", attrs: { href: `/learn?a=${encodeURIComponent(title)}&w=${w}${frag}`, class: "lw-in", title }, kids }];
  }
  if (/^(https?:)?\/\//i.test(h)) {
    const url = h.startsWith("//") ? `https:${h}` : h;
    try {
      const u = new URL(url);
      if (u.protocol !== "https:" && u.protocol !== "http:") return kids;
      // A link to another Wikipedia article (a language link in the text): open it on Wikipedia.
      return [{ tag: "a", attrs: { href: u.href, target: "_blank", rel: "noopener noreferrer", class: "lw-ext" }, kids }];
    } catch {
      return kids;
    }
  }
  return kids;
}

const imgProxy = (u) => {
  let url = String(u || "").trim();
  if (url.startsWith("//")) url = `https:${url}`;
  if (!imageUrlOk(url)) return null;
  const x = new URL(url);
  for (const k of [...x.searchParams.keys()]) if (k.startsWith("utm_")) x.searchParams.delete(k);
  return `/api/learn/img?u=${encodeURIComponent(x.href)}`;
};
function picture(attrs) {
  const src = imgProxy(attrs.src);
  if (!src) return [];
  const out = { src, alt: String(attrs.alt || "").slice(0, 300), loading: "lazy", decoding: "async" };
  for (const k of ["width", "height"]) if (/^\d{1,4}$/.test(attrs[k] || "")) out[k] = attrs[k];
  if (attrs.srcset) {
    const set = String(attrs.srcset).split(",").map((s) => s.trim().split(/\s+/)).map(([u, d]) => [imgProxy(u), d]).filter(([u, d]) => u && /^\d(\.\d+)?x$/.test(d || ""));
    if (set.length) out.srcset = set.map(([u, d]) => `${u} ${d}`).join(", ");
  }
  return [{ tag: "img", attrs: out, kids: [] }];
}

// A heading's id on the page, "s-" first so it can't clash with the page's own ids.
const anchor = (id) => `s-${id}`.replace(/[^\w\-.:%\u00a0-\uffff]/gu, "_").slice(0, 120);
const level = (n) => (typeof n === "object" && /^h[2-6]$/.test(n.tag) ? Number(n.tag[1]) : 0);
const blank = (n) => typeof n === "string" && !decode(n).trim();
function dropSections(list) {
  const out = [];
  let skip = 0;
  for (const n of list) {
    const lv = level(n);
    if (lv && skip && lv <= skip) skip = 0;
    if (skip) continue;
    if (lv && DROP_HEADINGS.has(plain(serialize(n.kids)).toLowerCase())) {
      skip = lv;
      continue;
    }
    out.push(n);
  }
  return out;
}
// A heading with nothing under it before the next heading of its level or above.
function dropEmptySections(list) {
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const lv = level(list[i]);
    if (lv) {
      let j = i + 1;
      while (j < list.length && blank(list[j])) j++;
      if (j >= list.length || (level(list[j]) && level(list[j]) <= lv)) continue;
    }
    out.push(list[i]);
  }
  return out;
}

function serialize(list) {
  let s = "";
  for (const n of list) {
    if (typeof n === "string") {
      s += n.replace(/</g, "&lt;").replace(/>/g, "&gt;"); // entities stay as Wikipedia wrote them
      continue;
    }
    // An empty paragraph or list left by a removed box.
    if ((n.tag === "p" || n.tag === "ul" || n.tag === "ol" || n.tag === "dl" || n.tag === "figure") && !n.kids.some((k) => (typeof k === "string" ? decode(k).trim() : true))) continue;
    const attrs = Object.entries(n.attrs).map(([k, v]) => ` ${k}="${escAttr(v)}"`).join("");
    if (n.tag === "img" || n.tag === "br" || n.tag === "hr" || n.tag === "col") s += `<${n.tag}${attrs}>`;
    else s += `<${n.tag}${attrs}>${serialize(n.kids)}</${n.tag}>`;
  }
  return s;
}
