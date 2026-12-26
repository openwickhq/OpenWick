// The Learn page: Wikipedia's articles on money and markets, read inside OpenWick (lib/learn.js
// fetches and cleans them). Three views on one page, each with its own address so Back works:
//   /learn                       the reading list, in sections, and the articles read before
//   /learn?q=inflation           search results
//   /learn?a=Title&w=de          an article, with its contents beside it on a wide window
// Article links inside an article open here; links elsewhere open in the browser.
import { esc } from "./api.js";
import { $, mountSite } from "./site.js";
import { loc } from "./i18n.js";
import { WIKIS, wikiName, preferredWiki, setPreferredWiki, learnHref, titleText } from "./learn-link.js";

await mountSite("learn");

const SECTION = {
  start: loc("Start here"), stocks: loc("Stocks and markets"), funds: loc("Funds and bonds"), charts: loc("Reading charts"),
  company: loc("Company numbers"), trading: loc("Trading"), risk: loc("Risk and behaviour"), derivatives: loc("Options and futures"),
  crypto: loc("Crypto"), economy: loc("The economy"), history: loc("Bubbles and crashes"),
};
const app = $("#lwApp");
let wiki = preferredWiki();
let topicsFor = null, topicsData = null;
let searchTimer = null, searchSeq = 0, tocObserver = null;

const get = (path) => fetch(path, { headers: { "x-ow": "1" } }).then(async (r) => {
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(body.error || `HTTP ${r.status}`), { status: r.status });
  return body;
});
// "fr" → "French" in an English page, "Französisch" in a German one.
function langInUi(w) {
  try {
    const code = w === "zh-cn" ? "zh-Hans" : w === "zh-tw" ? "zh-Hant" : w;
    return new Intl.DisplayNames([document.documentElement.lang || "en"], { type: "language" }).of(code) || wikiName(w);
  } catch {
    return wikiName(w);
  }
}
// Articles opened from here, kept in this browser so the reading list can tick them off.
const READ_KEY = "ow.learn.read";
const readSet = () => { try { return new Set(JSON.parse(localStorage.getItem(READ_KEY) || "[]")); } catch { return new Set(); } };
function markRead(...keys) {
  const s = readSet();
  keys.forEach((k) => s.add(k));
  try { localStorage.setItem(READ_KEY, JSON.stringify([...s].slice(-600))); } catch { /* full or blocked */ }
}
// About how long an article takes to read: words for most languages, characters for Chinese and Japanese.
function readMinutes(html, w) {
  const text = html.replace(/<(math|table|figure)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ").replace(/&[a-z#0-9]+;/gi, " ");
  const n = /^(zh|ja)/.test(w) ? text.replace(/\s+/g, "").length / 500 : text.split(/\s+/).filter(Boolean).length / 230;
  return Math.max(1, Math.round(n));
}
const dateText = (ms) => new Date(ms).toLocaleDateString(document.documentElement.lang || undefined, { day: "numeric", month: "short", year: "numeric" });

// ---------- moving between views ----------
function go(href, { replace = false } = {}) {
  const u = new URL(href, location.href);
  if (u.pathname !== "/learn") return (location.href = u.href);
  history[replace ? "replaceState" : "pushState"](null, "", u.pathname + u.search + u.hash);
  route();
}
addEventListener("popstate", route);
// Links into Learn open without reloading the page; any other link does what it normally does.
app.addEventListener("click", (e) => {
  const a = e.target.closest("a[href]");
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target) return;
  const u = new URL(a.href, location.href);
  if (u.origin !== location.origin || u.pathname !== "/learn") return;
  if (u.search === location.search && u.hash) return; // a heading in the same article
  e.preventDefault();
  go(u.href);
});

function route() {
  const q = new URLSearchParams(location.search);
  tocObserver?.disconnect();
  if (q.get("a")) return showArticle(q.get("a"), q.get("w") || wiki, q.get("from"));
  document.body.classList.remove("lw-reading");
  showHome(q.get("q") || "");
}

// ---------- the reading list and search ----------
function showHome(query) {
  document.title = `${loc("Learn")} · OpenWick`;
  app.innerHTML = `
    <div class="lw-bar">
      <label class="lw-search"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg><input id="lwQ" type="search" value="${esc(query)}" placeholder="${esc(loc("Search Wikipedia: inflation, P/E ratio, options…"))}" aria-label="${esc(loc("Search Wikipedia"))}" autocomplete="off" spellcheck="false" enterkeyhint="search"></label>
      <label class="lw-wiki"><span>${loc("Wikipedia in")}</span><select class="st-select" id="lwWiki">${WIKIS.map(([c, n]) => `<option value="${c}" ${c === wiki ? "selected" : ""} lang="${c.slice(0, 2)}">${esc(n)}</option>`).join("")}</select></label>
    </div>
    <div id="lwResults" class="lw-results" hidden></div>
    <div id="lwHome">
      <section class="lw-recent" id="lwRecent" hidden></section>
      <div class="lw-grid" id="lwTopics"><p class="muted">${loc("Loading…")}</p></div>
      <p class="lw-about">${loc("Articles are written by Wikipedia's volunteers and shared under CC BY-SA 4.0. The ones you open are kept on this computer, so you can read them again without internet.")}</p>
    </div>`;
  const input = $("#lwQ");
  input.oninput = () => {
    clearTimeout(searchTimer);
    const v = input.value.trim();
    history.replaceState(null, "", v ? `/learn?q=${encodeURIComponent(v)}` : "/learn");
    searchTimer = setTimeout(() => runSearch(v), 260);
  };
  input.onkeydown = (e) => {
    if (e.key === "Enter") {
      clearTimeout(searchTimer);
      runSearch(input.value.trim(), { openFirst: true });
    }
    if (e.key === "Escape" && input.value) {
      input.value = "";
      input.oninput();
    }
  };
  $("#lwWiki").onchange = (e) => {
    wiki = e.target.value;
    setPreferredWiki(wiki);
    drawTopics();
    if (input.value.trim()) runSearch(input.value.trim());
  };
  drawRecent();
  drawTopics();
  if (query) runSearch(query);
  else if (matchMedia("(pointer: fine)").matches) input.focus();
}

async function drawTopics() {
  const box = $("#lwTopics");
  try {
    if (topicsFor !== wiki) {
      topicsData = await get(`/api/learn/topics?w=${wiki}`);
      topicsFor = wiki;
    }
  } catch {
    if (box) box.innerHTML = `<p class="muted">${loc("Wikipedia can't be reached right now. Articles you've read before still open.")}</p>`;
    return;
  }
  if (!box || topicsData.w !== wiki) return;
  const read = readSet();
  const page = (t) => String(t).split("#")[0];
  const isRead = (it) => read.has(it.title ? `${wiki}:${page(it.title)}` : `en:${page(it.en)}`);
  box.innerHTML = topicsData.sections.map((s) => {
    const done = s.items.filter(isRead).length;
    return `<section class="lw-card"><div class="lw-card-head"><h2>${esc(SECTION[s.id] || s.id)}</h2><span class="lw-count${done === s.items.length ? " all" : ""}">${done ? `${done} / ` : ""}${s.items.length}</span></div><ol>${s.items.map((it) => {
      const href = it.title ? learnHref(it.title, { w: wiki }) : learnHref(it.en, { w: wiki, en: true });
      const tag = it.title || wiki === "en" ? "" : ` <span class="lw-tag" lang="en">${esc(wikiName("en"))}</span>`;
      return `<li${isRead(it) ? ' class="read"' : ""}><a href="${esc(href)}"${it.title ? "" : ' lang="en"'}>${esc(titleText(it.title || it.en))}</a>${tag}${isRead(it) ? '<svg class="lw-done" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>' : ""}</li>`;
    }).join("")}</ol></section>`;
  }).join("");
}

async function drawRecent() {
  let list = [];
  try {
    list = await get("/api/learn/saved?limit=8");
  } catch { /* nothing to show */ }
  const box = $("#lwRecent");
  if (!box) return;
  box.hidden = !list.length;
  if (!list.length) return;
  box.innerHTML = `<div class="lw-recent-head"><h2>${loc("Continue reading")}</h2><button class="linklike" id="lwClear">${loc("Clear")}</button></div><div class="lw-chips">${list.map((s) =>
    `<a class="lw-chip" href="${esc(learnHref(s.title, { w: s.w }))}"><span>${esc(s.display || s.title)}</span>${s.w === wiki ? "" : `<small>${esc(wikiName(s.w))}</small>`}</a>`).join("")}</div>`;
  $("#lwClear").onclick = async () => {
    await fetch("/api/learn/saved", { method: "DELETE", headers: { "x-ow": "1" } }).catch(() => {});
    try { localStorage.removeItem(READ_KEY); } catch { /* fine */ }
    drawRecent();
    drawTopics();
  };
}

async function runSearch(q, { openFirst = false } = {}) {
  const out = $("#lwResults"), home = $("#lwHome");
  if (!out) return;
  const seq = ++searchSeq;
  if (!q) {
    out.hidden = true;
    home.hidden = false;
    return;
  }
  out.hidden = false;
  home.hidden = true;
  if (!out.children.length) out.innerHTML = `<p class="muted lw-pad">${loc("Searching…")}</p>`;
  let r;
  try {
    r = await get(`/api/learn/search?w=${wiki}&q=${encodeURIComponent(q)}`);
  } catch {
    r = { results: [], failed: true };
  }
  if (seq !== searchSeq) return;
  if (openFirst && r.results[0]) return go(learnHref(r.results[0].title, { w: r.results[0].w }));
  const note = r.offline ? `<p class="lw-note">${loc("Offline: these are articles you've read before.")}</p>` : "";
  if (!r.results.length) {
    out.innerHTML = note + `<p class="muted lw-pad">${r.failed ? loc("Wikipedia can't be reached right now. Articles you've read before still open.") : esc(loc("No articles found for “{q}”.", { q }))}</p>`;
    return;
  }
  out.innerHTML = note + `<ol class="lw-list">${r.results.map((x) => `<li><a href="${esc(learnHref(x.title, { w: x.w }))}"><b>${esc(x.title)}</b>${x.desc ? `<span class="lw-desc">${esc(x.desc)}</span>` : ""}${x.excerpt ? `<span class="lw-ex">${esc(x.excerpt)}…</span>` : ""}</a></li>`).join("")}</ol>`;
}

// ---------- an article ----------
async function showArticle(title, w, from) {
  document.body.classList.add("lw-reading");
  document.title = `${title} · ${loc("Learn")} · OpenWick`;
  scrollTo(0, 0);
  app.innerHTML = `<div class="lw-art"><nav class="lw-crumbs"><a href="/learn">${loc("Back to Learn")}</a></nav><h1 class="lw-title">${esc(title)}</h1><p class="muted">${loc("Loading the article…")}</p></div>`;
  const q = new URLSearchParams({ a: title, w });
  if (from) q.set("from", from);
  let a;
  try {
    a = await get(`/api/learn/article?${q}`);
  } catch (e) {
    if (new URLSearchParams(location.search).get("a") !== title) return;
    const msg = e.status === 404 ? loc("Wikipedia has no article with this title.") : loc("Wikipedia can't be reached right now. Articles you've read before still open.");
    app.querySelector(".lw-art p").outerHTML = `<p class="lw-note">${msg}</p><p><button class="btn" id="lwRetry">${loc("Try again")}</button> <a class="pill btnlike" href="/learn?q=${esc(encodeURIComponent(title))}">${loc("Search Wikipedia")}</a></p>`;
    $("#lwRetry").onclick = () => route();
    return;
  }
  const now = new URLSearchParams(location.search);
  if (now.get("a") !== title) return; // another article was asked for meanwhile
  document.title = `${a.display} · ${loc("Learn")} · OpenWick`;
  markRead(`${w}:${title}`, `${a.w}:${a.title || title}`, ...(from === "en" ? [`en:${title}`] : []));
  const others = WIKIS.filter(([c]) => a.langs?.[c]);
  const langPick = others.length > 1
    ? `<label class="lw-lang"><span>${loc("Read in")}</span><select class="st-select" id="lwLang">${others.map(([c, n]) => `<option value="${c}" ${c === a.w ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>`
    : "";
  const notes = [
    a.notIn ? loc("There's no {language} article on this yet, so here is the English one.", { language: langInUi(a.notIn) }) : "",
    a.offline ? loc("You're offline. This is the copy kept on this computer from {date}.", { date: dateText(a.fetched) }) : "",
  ].filter(Boolean).map((t) => `<p class="lw-note">${esc(t)}</p>`).join("");
  const toc = a.sections?.length > 1
    ? `<aside class="lw-toc" aria-label="${esc(loc("Contents"))}"><b>${loc("Contents")}</b>${a.sections.map((s) => `<a href="#${esc(s.id)}" data-toc="${esc(s.id)}">${esc(s.text)}</a>`).join("")}</aside>`
    : "";
  const credit = loc("Text from the Wikipedia article {title}, by its contributors ({history}), under {license}. Pictures have their own licences; click one to see it on Wikipedia.", {
    title: `<a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">${esc(a.display)}</a>`,
    history: `<a href="${esc(a.history)}" target="_blank" rel="noopener noreferrer">${esc(loc("page history"))}</a>`,
    license: `<a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener noreferrer">CC BY-SA 4.0</a>`,
  });
  const dir = a.w === "en" || !a.w ? "" : ` lang="${esc(a.w.startsWith("zh") ? (a.w === "zh-tw" ? "zh-Hant" : "zh-Hans") : a.w)}"`;
  app.innerHTML = `<article class="lw-art">
    <nav class="lw-crumbs"><a href="/learn">${loc("Back to Learn")}</a></nav>
    <header class="lw-head"${dir}><h1 class="lw-title">${esc(a.display)}</h1></header>
    <div class="lw-progress" aria-hidden="true"><i></i></div>
    <div class="lw-meta"><span>${loc("From Wikipedia, the free encyclopedia")}</span><span>${loc("{n} min read", { n: readMinutes(a.html, a.w) })}</span><a href="${esc(a.url)}" target="_blank" rel="noopener noreferrer">${loc("Open on Wikipedia")}</a>${langPick}</div>
    ${notes}
    <div class="lw-layout${toc ? "" : " no-toc"}"><div class="lw-body"${dir}>${a.html}</div>${toc}</div>
    <footer class="lw-lic">${credit}</footer>
  </article>`;
  $("#lwLang")?.addEventListener("change", (e) => {
    const c = e.target.value;
    if (a.langs[c]) go(learnHref(a.langs[c], { w: c }));
  });
  if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
  watchToc();
}

// A thin line along the top of the window fills as the article is read.
addEventListener("scroll", () => {
  const bar = app.querySelector(".lw-progress i"), body = app.querySelector(".lw-body");
  if (!bar || !body) return;
  const r = body.getBoundingClientRect(), span = r.height - innerHeight * 0.6;
  bar.style.transform = `scaleX(${span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 1})`;
}, { passive: true });

// The section being read is marked in Contents.
function watchToc() {
  const links = new Map([...app.querySelectorAll("[data-toc]")].map((l) => [l.dataset.toc, l]));
  if (!links.size || !("IntersectionObserver" in window)) return;
  const seen = new Set();
  tocObserver = new IntersectionObserver((entries) => {
    for (const en of entries) en.isIntersecting ? seen.add(en.target.id) : seen.delete(en.target.id);
    const heads = [...app.querySelectorAll(".lw-body h2[id]")];
    let cur = heads.find((h) => seen.has(h.id))?.id;
    if (!cur) cur = heads.filter((h) => h.getBoundingClientRect().top < 120).pop()?.id;
    for (const [id, l] of links) l.classList.toggle("on", id === cur);
  }, { rootMargin: "-80px 0px -60% 0px" });
  for (const h of app.querySelectorAll(".lw-body h2[id]")) tocObserver.observe(h);
}

route();
