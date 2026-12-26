// Which Wikipedia the Learn page reads, and links into it (the finance tips use learnHref). The
// choice made on the Learn page is kept on this computer; until then it follows the app's language.
import { lang } from "./i18n.js";

const KEY = "ow.learn.wiki";
// Each Wikipedia Learn can read, by the name it has in its own language.
export const WIKIS = [
  ["en", "English"], ["zh-cn", "简体中文"], ["zh-tw", "繁體中文"], ["ja", "日本語"], ["ko", "한국어"],
  ["es", "Español"], ["pt", "Português"], ["de", "Deutsch"], ["fr", "Français"], ["it", "Italiano"],
];
const FOR_LANG = { en: "en", "zh-CN": "zh-cn", "zh-TW": "zh-tw", ja: "ja", ko: "ko", es: "es", "pt-BR": "pt", de: "de", fr: "fr", it: "it" };
const known = (w) => WIKIS.some(([c]) => c === w);
export const wikiName = (w) => WIKIS.find(([c]) => c === w)?.[1] || w;

export function preferredWiki() {
  try {
    const w = localStorage.getItem(KEY);
    if (known(w)) return w;
  } catch { /* storage off: the app's language */ }
  return FOR_LANG[lang] || "en";
}
export function setPreferredWiki(w) {
  if (!known(w)) return;
  try {
    localStorage.setItem(KEY, w);
  } catch { /* kept for this page only */ }
}

// An article in Learn. `en`: the title is English Wikipedia's (the page finds the same article in
// the Wikipedia picked, or shows the English one when it has none).
// A title can name a section ("Chartanalyse#Candlestick-Chart"): the link opens the article there.
export function learnHref(title, { w = preferredWiki(), en = false } = {}) {
  const [page, ...rest] = String(title).split("#");
  const q = new URLSearchParams({ a: page, w });
  if (en && w !== "en") q.set("from", "en");
  return `/learn?${q}${rest.length ? `#${sectionId(rest.join("#"))}` : ""}`;
}
// The id a section heading has in Learn (lib/learn.js anchor()).
export const sectionId = (name) => `s-${String(name).replace(/ /g, "_")}`.replace(/[^\w\-.:%\u00a0-\uffff]/gu, "_").slice(0, 120);
// What to call an article in a list: a section of another by the section's name, and without the
// bracket Wikipedia adds to tell same-named articles apart ("Bond (finance)" → "Bond").
export const titleText = (title) => String(title).split("#").pop().replace(/\s*[(（][^()（）]+[)）]$/u, "") || String(title);
