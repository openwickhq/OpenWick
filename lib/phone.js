// Phone notifications: alerts sent to a service your phone already has, set up once and then chosen
// per alert ("Also send to my phone"). The setup lives in <data>/phone.json and nowhere else:
//
// { service: "ntfy" | "telegram" | "discord" | "",
//   ntfy: { server: "https://ntfy.sh", topic }, telegram: { token, chat }, discord: { url },
//   lang: "de" }   (the app's language when it was saved, for the message's labels)
//
// The bot token and the Discord address are secrets: the page only ever gets them masked (view()),
// a blank field on save keeps the saved one, and error messages have them taken out before they're
// shown or kept in the alert log. The raw webhook on an alert (lib/alerts.js) is separate and works
// as before.
import * as store from "./store.js";
import { allowAnyHost } from "./hosts.js";
import { alertMessage, testMessage } from "../public/js/phone-text.js";
import { briefMessage } from "../public/js/brief-text.js";

export const SERVICES = ["ntfy", "telegram", "discord"];
export const NTFY = "https://ntfy.sh";
const LANGS = ["en", "zh-CN", "zh-TW", "ja", "ko", "es", "pt-BR", "de", "fr", "it"];

const bad = (message, status = 400) => Object.assign(new Error(message), { status });
const TOPIC = /^[A-Za-z0-9_-]{1,64}$/;
const TOKEN = /^\d{5,15}:[A-Za-z0-9_-]{20,60}$/;
const CHAT = /^(-?\d{1,20}|@[A-Za-z0-9_]{5,32})$/;
const DISCORD = /^https:\/\/(?:discord|discordapp)\.com\/api\/webhooks\/(\d{5,25})\/([A-Za-z0-9_-]{20,100})\/?$/;
const SERVER = /^https?:\/\/[A-Za-z0-9.-]+(:\d{1,5})?(\/[^\s?#]*)?$/;

let saved = store.read("phone", {});
export const current = () => saved;
export const ready = (cfg = saved) => {
  try {
    return !!cfg.service && !!check(cfg);
  } catch {
    return false;
  }
};

const tail = (s) => (s ? `…${String(s).slice(-4)}` : "");

// What the settings page may see: everything but the secrets, which come back as their last four
// characters.
export function view(cfg = saved) {
  return {
    service: cfg.service || "",
    ready: ready(cfg),
    ntfy: { server: cfg.ntfy?.server || NTFY, topic: cfg.ntfy?.topic || "" },
    telegram: { chat: cfg.telegram?.chat || "", token: tail(cfg.telegram?.token) },
    discord: { url: tail(cfg.discord?.url) },
  };
}

// The chosen service's fields are complete and well formed; returns the config.
function check(cfg) {
  const s = cfg.service;
  if (!s) return cfg;
  if (!SERVICES.includes(s)) throw bad(`Pick one of ${SERVICES.join(", ")}`);
  if (s === "ntfy") {
    if (!SERVER.test(cfg.ntfy?.server || "")) throw bad("The ntfy server must be an http(s) address, like https://ntfy.sh");
    if (!TOPIC.test(cfg.ntfy?.topic || "")) throw bad("An ntfy topic is 1 to 64 letters, digits, - or _");
  }
  if (s === "telegram") {
    if (!TOKEN.test(cfg.telegram?.token || "")) throw bad("That doesn't look like a Telegram bot token (digits, a colon, then letters)");
    if (!CHAT.test(cfg.telegram?.chat || "")) throw bad("The chat ID is a number (or @channelname)");
  }
  if (s === "discord" && !DISCORD.test(cfg.discord?.url || "")) throw bad("A Discord webhook address starts https://discord.com/api/webhooks/");
  return cfg;
}

// The saved setup with the page's changes on top. A blank secret keeps the saved one.
export function merge(input = {}, base = saved) {
  if (!input || typeof input !== "object") throw bad("Send the setup as a JSON object");
  const str = (v) => (typeof v === "string" ? v.trim() : "");
  const keep = (v, old) => str(v) || old || "";
  const server = str(input.ntfy?.server).replace(/\/+$/, "") || base.ntfy?.server || NTFY;
  const url = keep(input.discord?.url, base.discord?.url).replace(/^https:\/\/discordapp\.com\//, "https://discord.com/");
  const next = {
    service: input.service === undefined ? base.service || "" : str(input.service),
    ntfy: { server, topic: input.ntfy?.topic === undefined ? base.ntfy?.topic || "" : str(input.ntfy.topic) },
    telegram: { token: keep(input.telegram?.token, base.telegram?.token), chat: input.telegram?.chat === undefined ? base.telegram?.chat || "" : str(input.telegram.chat) },
    discord: { url },
    lang: LANGS.includes(input.lang) ? input.lang : base.lang || "en",
  };
  return check(next);
}

export function save(input) {
  saved = merge(input);
  store.write("phone", saved);
  return view();
}

// Reads the file again (after a backup is restored).
export function reload() {
  saved = store.read("phone", {});
}

export function forget() {
  saved = {};
  store.write("phone", saved);
  return view();
}

// The request that sends { title, body } with this setup. A message may also carry its own
// `telegram` (HTML) and `discord` (Markdown) forms, used when they fit the service's limit.
export function request(cfg, { title, body, telegram, discord }) {
  const json = (url, payload) => ({ url, init: { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) } });
  const text = (max) => `${title}\n${body}`.slice(0, max);
  if (cfg.service === "ntfy") {
    // ntfy's JSON form (posted to the server's root) carries any language in the title.
    return json(`${cfg.ntfy.server || NTFY}/`, { topic: cfg.ntfy.topic, title: String(title).slice(0, 250), message: String(body).slice(0, 3900) });
  }
  if (cfg.service === "telegram")
    return json(`https://api.telegram.org/bot${cfg.telegram.token}/sendMessage`, telegram && telegram.length <= 4000
      ? { chat_id: cfg.telegram.chat, text: telegram, parse_mode: "HTML", disable_web_page_preview: true }
      : { chat_id: cfg.telegram.chat, text: text(4000), disable_web_page_preview: true });
  if (cfg.service === "discord") return json(cfg.discord.url.replace(/^https:\/\/discordapp\.com\//, "https://discord.com/"), { content: discord && discord.length <= 1900 ? discord : text(1900) });
  throw bad("Phone notifications aren't set up");
}

// The service's own words for what went wrong.
export function errorText(service, status, raw = "") {
  let why = "";
  try {
    const j = JSON.parse(raw);
    why = j.description || j.error || j.message || "";
  } catch {
    why = /<|^\s*$/.test(raw) ? "" : String(raw).slice(0, 200);
  }
  const name = { ntfy: "ntfy", telegram: "Telegram", discord: "Discord" }[service] || service;
  return `${name} replied HTTP ${status}${why ? `: ${String(why).trim()}` : ""}`;
}

// Takes the secrets out of a message before it's shown or logged.
export function scrub(message, cfg = saved) {
  let m = String(message || "");
  for (const secret of [cfg.telegram?.token, cfg.discord?.url, cfg.discord?.url?.split("/").filter(Boolean).pop()]) if (secret) m = m.split(secret).join("…");
  return m;
}

// Sends { title, body }; resolves, or throws an Error whose message is safe to show and keep.
export async function send(msg, { cfg = saved, fetchFn = (...a) => fetch(...a) } = {}) {
  if (!cfg.service) throw bad("Phone notifications aren't set up");
  check(cfg);
  const { url, init } = request(cfg, msg);
  const own = cfg.service === "ntfy" && new URL(url).origin !== new URL(NTFY).origin;
  const go = () => fetchFn(url, { ...init, signal: AbortSignal.timeout(10000) });
  let res;
  try {
    // An ntfy server of your own is an address you typed in, so any host (lib/hosts.js).
    res = await (own ? allowAnyHost(go) : go());
  } catch (e) {
    const why = e?.cause?.message || e?.message || "no answer";
    throw new Error(scrub(`Couldn't reach ${new URL(url).host}: ${why}`, cfg));
  }
  if (!res.ok) {
    let raw = "";
    try {
      raw = await res.text();
    } catch {
      /* no body */
    }
    throw new Error(scrub(errorText(cfg.service, res.status, raw), cfg));
  }
}

// The translator for the saved language: the app's own locale file, English when there's none.
const dicts = new Map();
async function translator(lang) {
  if (!dicts.has(lang)) {
    let dict = {};
    if (lang && lang !== "en" && LANGS.includes(lang)) {
      try {
        dict = (await import(new URL(`../public/locales/${lang}.js`, import.meta.url).href)).default || {};
      } catch {
        dict = {};
      }
    }
    dicts.set(lang, dict);
  }
  const dict = dicts.get(lang);
  return (s, vars) => (dict[s] ?? s).replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? String(vars[k]) : m));
}

// For lib/alerts.js: "sent" or "failed: why", for the alert log.
export async function deliver(msg, opts) {
  try {
    await send(msg, opts);
    return "sent";
  } catch (e) {
    return `failed: ${e.message}`;
  }
}

export async function alertNote(facts, cfg = saved) {
  const lang = cfg.lang || "en";
  return alertMessage(facts, await translator(lang), lang);
}

// The morning brief or evening recap (lib/brief.js), in the saved language.
export async function briefNote(b, cfg = saved) {
  const lang = cfg.lang || "en";
  return briefMessage(b, await translator(lang), lang);
}

// A plain message (screener alerts): the app's own alert text, under OpenWick.
export const plainNote = (text) => ({ title: "OpenWick", body: String(text || "") });

// The test button: the setup on screen (saved secrets fill blank fields), not saved.
export async function test(input, opts = {}) {
  const cfg = merge(input);
  if (!cfg.service) throw bad("Pick a service first");
  await send(testMessage(await translator(cfg.lang)), { ...opts, cfg });
  return { ok: true };
}

// Telegram: the chat ID of whoever last wrote to the bot, so nobody has to look it up.
// The bot a token belongs to (getMe), so the setup can link to it: { username, name }.
export async function telegramBot(input, { fetchFn = (...a) => fetch(...a) } = {}) {
  const token = String(input?.telegram?.token || "").trim() || saved.telegram?.token || "";
  if (!TOKEN.test(token)) throw bad("Enter the bot token first");
  const cfg = { telegram: { token } };
  let res, j;
  try {
    res = await fetchFn(`https://api.telegram.org/bot${token}/getMe`, { signal: AbortSignal.timeout(10000) });
    j = await res.json();
  } catch (e) {
    throw bad(scrub(`Couldn't reach api.telegram.org: ${e?.cause?.message || e?.message || "no answer"}`, cfg), 502);
  }
  if (!res.ok || !j?.ok || !j.result?.username) throw bad(scrub(errorText("telegram", res.status, JSON.stringify(j || {})), cfg), 502);
  return { username: String(j.result.username), name: String(j.result.first_name || j.result.username) };
}

export async function telegramChat(input, { fetchFn = (...a) => fetch(...a) } = {}) {
  const token = String(input?.telegram?.token || "").trim() || saved.telegram?.token || "";
  if (!TOKEN.test(token)) throw bad("Enter the bot token first");
  const cfg = { telegram: { token } };
  let res, j;
  try {
    res = await fetchFn(`https://api.telegram.org/bot${token}/getUpdates`, { signal: AbortSignal.timeout(10000) });
    j = await res.json();
  } catch (e) {
    throw bad(scrub(`Couldn't reach api.telegram.org: ${e?.cause?.message || e?.message || "no answer"}`, cfg), 502);
  }
  if (!res.ok || !j?.ok) throw bad(scrub(errorText("telegram", res.status, JSON.stringify(j || {})), cfg), 502);
  const chats = (j.result || []).map((u) => (u.message || u.channel_post || u.my_chat_member || {}).chat).filter((c) => c?.id != null);
  const last = chats.at(-1);
  if (!last) throw bad("No messages to the bot yet. Send it any message in Telegram, then try again", 404);
  return { chat: String(last.id), name: last.title || [last.first_name, last.last_name].filter(Boolean).join(" ") || last.username || "" };
}
