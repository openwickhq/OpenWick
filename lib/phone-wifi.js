// Your OpenWick on your phone, over your own Wi-Fi (Settings → Phone on Wi-Fi). Off until you turn
// it on. When on, a second, separate server listens on this computer's private network address
// (192.168.x.x, 10.x.x.x...) on its own port. It answers only devices with a private address, only
// to its own address in the Host header, and only with a short list of phone pages and read-only
// data. The app's own server on 127.0.0.1 is not touched by any of this (server.js allowed() still
// guards it).
//
// Pairing: Settings shows a one-time 8-digit code (and a QR code of the address with it). The phone
// sends it once; the answer is a long random token in an HttpOnly, SameSite=Strict cookie. Only a
// hash of each token is saved (data/phone-wifi.json). Every data request needs a valid token. Codes
// last 10 minutes and work once; wrong tries are limited per device and per code. Turning the
// feature off forgets every paired phone. docs/phone-wifi.md has the threat model.
//
// The LAN side writes nothing you made: no watchlists, alerts, portfolio, notes or settings. The
// only thing it saves is the paired phones list (pairing and when each phone was last seen).

import http from "node:http";
import net from "node:net";
import os from "node:os";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const CODE_TTL = 10 * 60e3; // a pairing code lasts 10 minutes
export const TOKEN_IDLE = 90 * 86400e3; // a phone not seen for 90 days is forgotten
export const MAX_PHONES = 10;
export const FAILS_PER_IP = 5; // wrong codes per device in FAIL_WINDOW before it has to wait
export const FAIL_WINDOW = 10 * 60e3;
export const FAILS_PER_CODE = 10; // wrong tries, from anywhere, before a code stops working
export const COOKIE = "ow_phone";
export const DEFAULT_PORT = 3778;
const SEEN_EVERY = 10 * 60e3; // how often "last seen" is saved

// ---------- addresses ----------
// "::ffff:192.168.1.5" (an IPv4 address on an IPv6 socket) -> "192.168.1.5"; drops a zone (%en0).
export function normalizeIp(a) {
  let s = String(a || "").trim().toLowerCase().replace(/%.*$/, "");
  const m = s.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (m) s = m[1];
  return s;
}

// Private and link-local addresses only: 10/8, 172.16/12, 192.168/16, 169.254/16, fc00::/7,
// fe80::/10. Loopback, public addresses and anything unparsable are not.
export function isPrivateAddress(a) {
  const ip = normalizeIp(a);
  if (net.isIPv4(ip)) {
    const [p, q] = ip.split(".").map(Number);
    return p === 10 || (p === 172 && q >= 16 && q <= 31) || (p === 192 && q === 168) || (p === 169 && q === 254);
  }
  if (net.isIPv6(ip)) {
    const first = ip.startsWith("::") ? 0 : parseInt(ip.split(":")[0], 16);
    return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80;
  }
  return false;
}
export const isLoopback = (a) => {
  const ip = normalizeIp(a);
  return ip === "::1" || (net.isIPv4(ip) && ip.startsWith("127."));
};

// This computer's private IPv4 addresses, home networks first (192.168, then 10, then 172.16-31,
// link-local 169.254 last). IPv6 link-local addresses need a zone and change often, so they aren't
// offered for listening.
export function lanAddresses(ifaces = os.networkInterfaces()) {
  const rank = (ip) => (ip.startsWith("192.168.") ? 0 : ip.startsWith("10.") ? 1 : ip.startsWith("169.254.") ? 3 : 2);
  const all = Object.values(ifaces || {}).flat().filter((i) => i && !i.internal && net.isIPv4(i.address) && isPrivateAddress(i.address)).map((i) => i.address);
  return [...new Set(all)].sort((a, b) => rank(a) - rank(b));
}

// What kind of device paired, from its browser's User-Agent, for the list in Settings.
export function deviceOf(ua = "") {
  const s = String(ua);
  if (/iPhone/.test(s)) return "iPhone";
  if (/iPad/.test(s)) return "iPad";
  if (/Android/.test(s)) return "Android";
  if (/Macintosh/.test(s)) return "Mac";
  if (/Windows/.test(s)) return "Windows";
  if (/Linux|CrOS/.test(s)) return "Linux";
  return "other";
}

export function cookieValue(header, name = COOKIE) {
  for (const part of String(header || "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

const sha = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
const sameText = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// ---------- the phone side's files ----------
// Everything the LAN port serves without a token: the one phone page and what it loads. All of it
// is OpenWick's own open-source code; none of it holds your data.
const LOCALES = ["zh-CN", "zh-TW", "ja", "ko", "es", "pt-BR", "de", "fr", "it"];
export const PHONE_FILES = {
  "/": "phone.html",
  "/css/phone.css": "css/phone.css",
  "/js/phone-page.js": "js/phone-page.js",
  "/js/i18n.js": "js/i18n.js",
  "/img/logo.svg": "img/logo.svg",
  ...Object.fromEntries(LOCALES.map((l) => [`/locales/${l}.js`, `locales/${l}.js`])),
};
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml" };
// The phone page's policy: its own scripts, styles and requests only; no inline code, no frames.
export const PHONE_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Cross-Origin-Opener-Policy": "same-origin",
};

// opts: { load(), save(cfg): the saved settings; publicDir; views: the read-only data
// (lib/phone-data.js viewsFor); now(); interfaces() for lanAddresses; port: a fixed port
// (OW_PHONE_PORT, 0 for any free one); address: a fixed address (tests only); log(msg) }.
export function createPhone(opts) {
  const now = opts.now || Date.now;
  const interfaces = opts.interfaces || (() => os.networkInterfaces());
  const log = opts.log || (() => {});
  const cfg = { enabled: false, address: null, port: null, phones: [], ...(opts.load?.() || {}) };
  if (!Array.isArray(cfg.phones)) cfg.phones = [];
  const save = () => opts.save?.({ enabled: cfg.enabled, address: cfg.address, port: cfg.port, phones: cfg.phones });
  let code = null; // { value, expires, fails }
  const fails = new Map(); // ip -> [times of wrong tries]
  let server = null, listening = null, error = null, watch = null;
  const renewed = new WeakSet();

  // ---------- pairing ----------
  function newCode() {
    if (!cfg.enabled) return null;
    code = { value: String(crypto.randomInt(0, 1e8)).padStart(8, "0"), expires: now() + CODE_TTL, fails: 0 };
    return code;
  }
  const liveCode = () => (code && code.expires > now() ? code : (code = null));

  // { token, phone } or { error: "wait" | "code" | "full" | "off" }.
  function pair(typed, ip, ua) {
    if (!cfg.enabled) return { error: "off" };
    const t = now();
    const mine = (fails.get(ip) || []).filter((x) => t - x < FAIL_WINDOW);
    fails.set(ip, mine);
    if (mine.length >= FAILS_PER_IP) return { error: "wait" };
    const c = liveCode();
    const clean = String(typed ?? "").replace(/\s+/g, "");
    if (!c || !/^\d{8}$/.test(clean) || !sameText(clean, c.value)) {
      mine.push(t);
      if (c && ++c.fails >= FAILS_PER_CODE) code = null;
      return { error: "code" };
    }
    code = null; // once only
    fails.delete(ip);
    if (cfg.phones.length >= MAX_PHONES) return { error: "full" };
    const token = crypto.randomBytes(32).toString("base64url");
    const at = new Date(t).toISOString();
    const phone = { id: crypto.randomBytes(8).toString("hex"), hash: sha(token), device: deviceOf(ua), ip: normalizeIp(ip), paired: at, seen: at };
    cfg.phones.push(phone);
    save();
    return { token, phone };
  }

  // The paired phone a request's cookie belongs to, or null. A phone not seen for TOKEN_IDLE is
  // forgotten here. `touch`: note it was seen (saved at most every SEEN_EVERY); renewed.has(phone)
  // is then true, and its cookie is sent again so it lasts another TOKEN_IDLE.
  function phoneFor(cookieHeader, ip, touch = true) {
    const token = cookieValue(cookieHeader);
    if (!cfg.enabled || !token || token.length > 100) return null;
    const h = sha(token);
    const p = cfg.phones.find((x) => sameText(x.hash, h));
    if (!p) return null;
    const t = now();
    if (t - Date.parse(p.seen) > TOKEN_IDLE) {
      cfg.phones = cfg.phones.filter((x) => x !== p);
      save();
      return null;
    }
    if (touch && t - Date.parse(p.seen) > SEEN_EVERY) {
      p.seen = new Date(t).toISOString();
      p.ip = normalizeIp(ip);
      renewed.add(p);
      save();
    }
    return p;
  }

  function revoke(id) {
    const before = cfg.phones.length;
    cfg.phones = cfg.phones.filter((p) => p.id !== id);
    if (cfg.phones.length !== before) save();
    return before !== cfg.phones.length;
  }

  // ---------- the listener ----------
  async function close() {
    clearInterval(watch);
    watch = null;
    const s = server;
    server = listening = null;
    if (s) await new Promise((r) => { s.close(() => r()); s.closeAllConnections?.(); });
  }

  async function listen() {
    await close();
    error = null;
    if (!cfg.enabled) return;
    const addrs = opts.address ? [opts.address] : lanAddresses(interfaces());
    if (!addrs.length) {
      error = "no-network";
      return;
    }
    const address = addrs.includes(cfg.address) ? cfg.address : addrs[0];
    const fixed = opts.port != null && opts.port !== "";
    const first = fixed ? Number(opts.port) : Number(cfg.port) || DEFAULT_PORT;
    for (let port = first; port < first + 10; port++) {
      const s = http.createServer((req, res) => handle(req, res).catch(() => { if (!res.headersSent) reply(res, 500, { error: "failed" }); else res.end(); }));
      s.headersTimeout = 10e3;
      s.requestTimeout = 20e3;
      s.maxHeadersCount = 50;
      // Anything outside the private ranges is dropped before a byte is read.
      s.on("connection", (sock) => { if (!isPrivateAddress(sock.remoteAddress)) sock.destroy(); });
      try {
        await new Promise((resolve, reject) => {
          s.once("error", reject);
          s.listen(port, address, () => { s.off("error", reject); resolve(); });
        });
      } catch (e) {
        if (e.code === "EADDRINUSE" && !fixed) continue;
        error = e.code === "EADDRINUSE" ? "port-busy" : "listen-failed";
        log(`Phone access couldn't listen on ${address}:${port} (${e.code || e.message})`);
        return;
      }
      s.on("error", (e) => log(`Phone access: ${e.message}`));
      server = s;
      listening = { address, port: s.address().port };
      if (!fixed && cfg.port !== listening.port) {
        cfg.port = listening.port;
        save();
      }
      // A new address from the router (or a different network) moves the listener with it.
      watch = setInterval(() => {
        if (listening && !opts.address && !lanAddresses(interfaces()).includes(listening.address)) listen().catch(() => {});
      }, 60e3);
      watch.unref?.();
      log(`Phone access on http://${listening.address}:${listening.port}`);
      return;
    }
    error = "port-busy";
  }

  // ---------- what Settings (on 127.0.0.1) sees and does ----------
  function status() {
    const c = liveCode();
    const url = listening ? `http://${listening.address}:${listening.port}` : null;
    return {
      enabled: cfg.enabled,
      addresses: opts.address ? [opts.address] : lanAddresses(interfaces()),
      address: listening?.address || cfg.address || null,
      url,
      error,
      code: c && url ? { code: c.value, expires: c.expires, link: `${url}/#${c.value}` } : null,
      phones: cfg.phones.map(({ id, device, ip, paired, seen }) => ({ id, device, ip, paired, seen })),
    };
  }
  async function enable(address) {
    cfg.enabled = true;
    if (address && lanAddresses(interfaces()).includes(address)) cfg.address = address;
    save();
    await listen();
    newCode();
  }
  async function disable() {
    cfg.enabled = false;
    cfg.phones = []; // turning it off forgets every phone
    code = null;
    fails.clear();
    save();
    await close();
    error = null;
  }

  // The routes the app's own server hands over (server.js, loopback only): [status, body].
  async function localApi(method, p, body = {}) {
    if (p === "/api/phone-wifi" && method === "GET") return [200, status()];
    if (p === "/api/phone-wifi" && method === "POST") {
      if (typeof body.on !== "boolean") return [400, { error: "Send { on: true } or { on: false }" }];
      if (body.on) await enable(typeof body.address === "string" ? body.address : null);
      else await disable();
      return [200, status()];
    }
    if (p === "/api/phone-wifi/code" && method === "POST") {
      if (!cfg.enabled) return [409, { error: "Phone access is off" }];
      if (!listening) await listen();
      newCode();
      return [200, status()];
    }
    if (p.startsWith("/api/phone-wifi/phones/") && method === "DELETE") {
      revoke(decodeURIComponent(p.slice(23)));
      return [200, status()];
    }
    return [404, { error: "Unknown endpoint" }];
  }

  // ---------- the LAN side ----------
  function reply(res, status, body, headers = {}) {
    const text = typeof body === "string" ? body : JSON.stringify(body);
    res.writeHead(status, { ...HEADERS, "Content-Type": typeof body === "string" ? "text/plain; charset=utf-8" : "application/json", ...headers });
    res.end(text);
  }
  const cookie = (token) => `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${Math.floor(TOKEN_IDLE / 1000)}`;

  async function readJson(req, limit = 1024) {
    let size = 0;
    const chunks = [];
    for await (const c of req) {
      size += c.length;
      if (size > limit) return null;
      chunks.push(c);
    }
    try {
      const b = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
      return b && typeof b === "object" && !Array.isArray(b) ? b : {};
    } catch {
      return {};
    }
  }

  async function handle(req, res) {
    const ip = normalizeIp(req.socket?.remoteAddress);
    if (!isPrivateAddress(ip)) return reply(res, 403, "Forbidden");
    if (!cfg.enabled || !listening) return reply(res, 503, "Phone access is off");
    // Only requests made to this address (not to some other name that points here).
    const self = `${listening.address}:${listening.port}`;
    if (String(req.headers.host || "").toLowerCase() !== self) return reply(res, 421, "Wrong address");
    let url;
    try {
      url = new URL(req.url, `http://${self}`);
    } catch {
      return reply(res, 400, "Bad URL");
    }
    const p = url.pathname;

    // The one thing a phone can send: its pairing code.
    if (p === "/pair") {
      if (req.method !== "POST") return reply(res, 405, "Use POST", { Allow: "POST" });
      if (req.headers.origin && req.headers.origin !== `http://${self}`) return reply(res, 403, "Forbidden");
      if (!/^application\/json\b/i.test(req.headers["content-type"] || "")) return reply(res, 415, "Send JSON");
      const b = await readJson(req);
      if (!b) return reply(res, 413, "Too large");
      const r = pair(b.code, ip, req.headers["user-agent"]);
      if (r.error) return reply(res, r.error === "wait" ? 429 : r.error === "full" ? 409 : r.error === "off" ? 503 : 403, { error: r.error });
      return reply(res, 200, { ok: true }, { "Set-Cookie": cookie(r.token) });
    }
    // Read-only from here on.
    if (req.method !== "GET" && req.method !== "HEAD") return reply(res, 405, "This view is read-only", { Allow: "GET, HEAD" });

    if (Object.hasOwn(PHONE_FILES, p)) {
      const file = path.join(opts.publicDir, PHONE_FILES[p]);
      let body;
      try {
        body = await fs.promises.readFile(file);
      } catch {
        return reply(res, 404, "Not found");
      }
      const type = TYPES[path.extname(file)] || "application/octet-stream";
      res.writeHead(200, { ...HEADERS, "Content-Type": type, ...(type.startsWith("text/html") ? { "Content-Security-Policy": PHONE_CSP } : {}) });
      return res.end(req.method === "HEAD" ? undefined : body);
    }

    if (p.startsWith("/api/")) {
      const phone = phoneFor(req.headers.cookie, ip);
      if (!phone) return reply(res, 401, { error: "pair" });
      const extra = renewed.has(phone) ? { "Set-Cookie": cookie(cookieValue(req.headers.cookie)) } : {};
      renewed.delete(phone);
      const q = Object.fromEntries(url.searchParams);
      const v = opts.views;
      try {
        let out;
        if (p === "/api/lists") out = v.lists();
        else if (p === "/api/quotes") out = await v.quotes(String(q.list || "").slice(0, 80));
        else if (p === "/api/symbol") out = await v.symbol(String(q.symbol || "").slice(0, 80));
        else if (p === "/api/alerts") out = v.alerts();
        else if (p === "/api/portfolio") out = await v.portfolio();
        else return reply(res, 404, { error: "Unknown endpoint" }, extra);
        if (out == null) return reply(res, 404, { error: "Not on your lists" }, extra);
        return reply(res, 200, out, extra);
      } catch {
        return reply(res, 502, { error: "unavailable" }, extra);
      }
    }
    return reply(res, 404, "Not found");
  }

  return {
    status, enable, disable, newCode, revoke, pair, phoneFor, localApi, handle, listen, close,
    get enabled() { return cfg.enabled; },
    get listening() { return listening; },
  };
}
