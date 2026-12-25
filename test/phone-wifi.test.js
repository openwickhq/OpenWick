// Phone on Wi-Fi (lib/phone-wifi.js, lib/phone-data.js): the address filter, pairing codes and tokens,
// the read-only LAN side, and the app's own loopback server staying as it was.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { isPrivateAddress, normalizeIp, lanAddresses, cookieValue, deviceOf, createPhone, CODE_TTL, FAILS_PER_IP, FAILS_PER_CODE, MAX_PHONES, TOKEN_IDLE, PHONE_CSP } from "../lib/phone-wifi.js";
import { listsOf, knownSymbols, viewsFor } from "../lib/phone-data.js";

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public");

test("only private and link-local source addresses count", () => {
  for (const a of ["10.0.0.1", "10.255.255.255", "172.16.0.1", "172.31.255.254", "192.168.1.20", "169.254.3.4", "::ffff:192.168.1.20", "fc00::1", "fd12:3456::9", "fe80::1%en0", "FEBF::1"])
    assert.equal(isPrivateAddress(a), true, a);
  for (const a of ["127.0.0.1", "::1", "::ffff:127.0.0.1", "8.8.8.8", "172.15.0.1", "172.32.0.1", "192.169.0.1", "100.64.0.1", "2001:db8::1", "fec0::1", "::", "0.0.0.0", "", "localhost", "192.168.1", null])
    assert.equal(isPrivateAddress(a), false, String(a));
  assert.equal(normalizeIp("::FFFF:10.1.2.3"), "10.1.2.3");
  const ifaces = { lo: [{ address: "127.0.0.1", family: "IPv4", internal: true }], wl: [{ address: "10.0.0.5", internal: false }, { address: "fe80::1", internal: false }], en: [{ address: "192.168.29.103", internal: false }, { address: "203.0.113.9", internal: false }] };
  assert.deepEqual(lanAddresses(ifaces), ["192.168.29.103", "10.0.0.5"]);
  assert.equal(cookieValue("a=1; ow_phone=abc; b=2"), "abc");
  assert.equal(cookieValue("ow_phonex=1"), null);
  assert.equal(deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)"), "iPhone");
  assert.equal(deviceOf("Mozilla/5.0 (Linux; Android 14; Pixel 8)"), "Android");
});

// A phone instance on 127.0.0.1 with a fake clock and saved file. 127.0.0.1 itself isn't a
// private address, so real connections to it are dropped; requests go to the handler directly,
// with the source address a phone would have.
function setup(extra = {}) {
  let t = Date.parse("2026-12-24T10:00:00Z");
  const saved = { value: null };
  const writes = [];
  const views = viewsFor({
    state: () => ({ activeWatchlist: "Main", watchlists: { Main: ["###Banks", "YAHOO:HDFCBANK.NS", "US:AAPL"], Crypto: ["BINANCE:BTCUSDT"] } }),
    portfolio: () => ({ holdings: [{ symbol: "RELIANCE", qty: 10, avg: 1000 }, { symbol: "US:AAPL", qty: 2, avg: 150 }] }),
    alertLog: () => [{ at: "2026-12-24T09:00:00Z", symbol: "BINANCE:ETHUSDT", text: "Alert: ETH above 4000", price: 4001 }],
    setup: () => ({ home: "IN" }),
    quotes: async (syms) => Object.fromEntries(syms.map((s) => [s, s.endsWith("=X") ? { price: 85, changePct: 0 } : { price: 100, changePct: 1 }])),
    candles: async () => Array.from({ length: 80 }, (_, i) => ({ time: 1.7e9 + i * 86400, close: 100 + (i === 79 ? 9 : i % 2), volume: 10 })),
    headlines: async () => ({ own: [{ title: "Bank news", source: "Feed", time: 1, url: "javascript:alert(1)" }], market: [] }),
    label: (s) => s.split(":").pop(),
    ...extra.deps,
  });
  const phone = createPhone({ load: () => saved.value, save: (c) => { saved.value = structuredClone(c); writes.push(c); }, publicDir: PUBLIC, views, now: () => t, address: "127.0.0.1", port: 0 });
  return { phone, saved, writes, tick: (ms) => (t += ms) };
}

async function call(phone, { method = "GET", url = "/", headers = {}, body = "", ip = "192.168.1.20" } = {}) {
  const host = `${phone.listening.address}:${phone.listening.port}`;
  const req = Object.assign(Readable.from(body ? [Buffer.from(body)] : []), { method, url, headers: { host, ...headers }, socket: { remoteAddress: ip } });
  return new Promise((resolve) => {
    const res = {
      headersSent: false,
      writeHead(status, h) { this.status = status; this.headers = h; this.headersSent = true; },
      end(b) { resolve({ status: this.status, headers: this.headers, text: b == null ? "" : String(b), json() { return JSON.parse(this.text); } }); },
    };
    phone.handle(req, res);
  });
}
const pairWith = (phone, code, ip) => call(phone, { method: "POST", url: "/pair", headers: { "content-type": "application/json", "user-agent": "iPhone" }, body: JSON.stringify({ code }), ip });
const cookieOf = (r) => r.headers["Set-Cookie"].split(";")[0];

test("pairing codes are one-time, expire in 10 minutes, and only a token hash is saved", async () => {
  const { phone, saved, tick } = setup();
  assert.equal(phone.newCode(), null, "off: no code");
  await phone.enable();
  try {
    let c = phone.status().code.code;
    assert.match(c, /^\d{8}$/);
    assert.ok(phone.status().code.link.endsWith(`/#${c}`));
    const r = await pairWith(phone, c);
    assert.equal(r.status, 200);
    const set = r.headers["Set-Cookie"];
    assert.match(set, /^ow_phone=[\w-]{43}; Path=\/; HttpOnly; SameSite=Strict; Max-Age=\d+$/);
    const token = set.split(";")[0].split("=")[1];
    assert.ok(!JSON.stringify(saved.value).includes(token), "the token itself is never saved");
    assert.equal(saved.value.phones.length, 1);
    assert.equal(saved.value.phones[0].device, "iPhone");
    assert.equal((await pairWith(phone, c)).status, 403, "a code works once");
    c = phone.newCode().value;
    tick(CODE_TTL + 1);
    assert.equal(phone.status().code, null);
    assert.equal((await pairWith(phone, c)).status, 403, "an expired code");
    // The token works until revoked; it isn't accepted as a cookie of another name.
    assert.equal((await call(phone, { url: "/api/lists", headers: { cookie: cookieOf(r) } })).status, 200);
    assert.equal((await call(phone, { url: "/api/lists", headers: { cookie: `other=${token}` } })).status, 401);
    phone.revoke(phone.status().phones[0].id);
    assert.equal((await call(phone, { url: "/api/lists", headers: { cookie: cookieOf(r) } })).status, 401);
  } finally {
    await phone.close();
  }
});

test("wrong codes are limited per device and per code", async () => {
  const { phone } = setup();
  await phone.enable();
  try {
    const good = phone.status().code.code;
    const wrong = good === "00000000" ? "11111111" : "00000000";
    for (let i = 0; i < FAILS_PER_IP; i++) assert.equal((await pairWith(phone, wrong, "192.168.1.30")).status, 403);
    assert.equal((await pairWith(phone, good, "192.168.1.30")).status, 429, "this device waits, even with the right code");
    // Wrong tries from many devices use the code up.
    for (let i = FAILS_PER_IP; i < FAILS_PER_CODE; i++) await pairWith(phone, wrong, `10.0.0.${i}`);
    assert.equal(phone.status().code, null, "the code stopped working");
    assert.equal((await pairWith(phone, good, "10.9.9.9")).status, 403);
    const c = phone.newCode().value;
    assert.equal((await pairWith(phone, c, "10.9.9.9")).status, 200, "a new code works");
  } finally {
    await phone.close();
  }
});

test("at most 10 phones; turning it off forgets them all; idle phones are forgotten", async () => {
  const { phone, tick } = setup();
  await phone.enable();
  try {
    const cookies = [];
    for (let i = 0; i < MAX_PHONES; i++) cookies.push(cookieOf(await pairWith(phone, phone.newCode().value)));
    assert.equal((await pairWith(phone, phone.newCode().value)).status, 409);
    tick(TOKEN_IDLE + 1000);
    assert.equal((await call(phone, { url: "/api/lists", headers: { cookie: cookies[0] } })).status, 401);
    assert.equal(phone.status().phones.length, MAX_PHONES - 1);
    await phone.disable();
    assert.deepEqual(phone.status().phones, []);
    assert.equal(phone.listening, null, "the listener stops");
    assert.equal((await phone.localApi("POST", "/api/phone-wifi/code")).at(0), 409);
  } finally {
    await phone.close();
  }
});

test("the LAN side is read-only, checks the source and the Host, and shows only your own symbols", async () => {
  const { phone, writes } = setup();
  await phone.enable();
  try {
    const ck = cookieOf(await pairWith(phone, phone.status().code.code));
    const before = writes.length;
    const auth = { cookie: ck, "x-ow": "1", "content-type": "application/json", origin: `http://127.0.0.1:${phone.listening.port}` };
    for (const url of ["/api/state", "/api/watchlist", "/api/alerts", "/api/portfolio", "/api/notes/x", "/api/journal", "/api/shutdown", "/api/phone-wifi", "/mcp", "/api/lists", "/"])
      for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
        const r = await call(phone, { method, url, headers: auth, body: "{}" });
        assert.equal(r.status, 405, `${method} ${url}`);
      }
    assert.equal(writes.length, before, "nothing was saved");
    // None of the app's own routes exist here.
    for (const url of ["/api/state", "/api/health", "/api/phone-wifi", "/api/candles?symbol=BTCUSDT", "/chart", "/js/app.js", "/custom/x.js", "/../server.js", "/%2e%2e/server.js"])
      assert.equal((await call(phone, { url, headers: { cookie: ck } })).status, 404, url);
    assert.equal((await call(phone, { url: "/api/lists" })).status, 401, "no token");
    assert.equal((await call(phone, { url: "/api/lists", headers: { cookie: ck }, ip: "127.0.0.1" })).status, 403, "loopback isn't a phone");
    assert.equal((await call(phone, { url: "/api/lists", headers: { cookie: ck }, ip: "8.8.8.8" })).status, 403, "public address");
    assert.equal((await call(phone, { url: "/api/lists", headers: { cookie: ck, host: "evil.example:80" } })).status, 421, "another name for this address");
    assert.equal((await call(phone, { method: "POST", url: "/pair", headers: { "content-type": "application/json", origin: "http://evil.example" }, body: "{}" })).status, 403);
    assert.equal((await call(phone, { method: "POST", url: "/pair", headers: { "content-type": "text/plain" }, body: "{}" })).status, 415);
    // The page and its files, with a strict policy and no data in them.
    const page = await call(phone, { url: "/" });
    assert.equal(page.status, 200);
    assert.equal(page.headers["Content-Security-Policy"], PHONE_CSP);
    assert.equal(page.headers["X-Frame-Options"], "DENY");
    assert.equal((await call(phone, { url: "/js/phone-page.js" })).status, 200);
    assert.equal((await call(phone, { url: "/locales/de.js" })).status, 200);
    // Data, only for symbols you have.
    const lists = (await call(phone, { url: "/api/lists", headers: { cookie: ck } })).json();
    assert.equal(lists.active, "Main");
    assert.deepEqual(lists.lists[0].rows[0], { section: "Banks" });
    const q = (await call(phone, { url: "/api/quotes?list=Main", headers: { cookie: ck } })).json();
    assert.deepEqual(Object.keys(q), ["YAHOO:HDFCBANK.NS", "US:AAPL"]);
    assert.equal((await call(phone, { url: "/api/quotes?list=Nope", headers: { cookie: ck } })).status, 404);
    assert.equal((await call(phone, { url: "/api/symbol?symbol=US:MSFT", headers: { cookie: ck } })).status, 404, "not on your lists");
    const s = (await call(phone, { url: "/api/symbol?symbol=YAHOO:RELIANCE.NS", headers: { cookie: ck } })).json();
    assert.equal(s.move.bench.name, "NIFTY 50");
    assert.equal(s.headlines[0].url, null, "only http(s) links");
    assert.equal(s.closes.length, 66);
    assert.equal((await call(phone, { url: "/api/symbol?symbol=BINANCE:ETHUSDT", headers: { cookie: ck } })).status, 200, "a symbol from the alerts list");
    const pf = (await call(phone, { url: "/api/portfolio", headers: { cookie: ck } })).json();
    assert.equal(pf.base, "INR");
    assert.equal(pf.count, 2);
    assert.equal(Math.round(pf.value), 10 * 100 + 2 * 100 * 85);
    assert.equal((await call(phone, { url: "/api/alerts", headers: { cookie: ck } })).json().events[0].label, "ETHUSDT");
  } finally {
    await phone.close();
  }
});

test("real connections from outside the private ranges are dropped", async () => {
  const { phone } = setup();
  await phone.enable();
  try {
    // A raw socket with a time limit: fetch on Node 20 can wait forever on a dropped connection.
    const got = await new Promise((resolve) => {
      let bytes = 0;
      const sock = net.connect(phone.listening.port, "127.0.0.1", () => sock.write("GET / HTTP/1.1\r\nHost: x\r\n\r\n"));
      const timer = setTimeout(() => { sock.destroy(); resolve("still open"); }, 5000);
      sock.on("data", (b) => (bytes += b.length));
      sock.on("error", () => {});
      sock.on("close", () => { clearTimeout(timer); resolve(bytes); });
    });
    assert.equal(got, 0, "a loopback connection is closed unanswered");
  } finally {
    await phone.close();
  }
});

test("watchlist and symbol helpers", () => {
  assert.deepEqual(listsOf({ watchlists: { A: ["###S", "X:Y"] } }).lists[0].rows, [{ section: "S" }, { symbol: "X:Y", label: "X:Y" }]);
  assert.equal(listsOf({}).active, null);
  assert.deepEqual([...knownSymbols({ watchlists: { A: ["###S", "US:AAPL"] } }, { holdings: [{ symbol: "TCS" }] }, [{ symbol: "BINANCE:BTCUSDT" }])], ["US:AAPL", "YAHOO:TCS.NS", "BINANCE:BTCUSDT"]);
});

// ---------- the app's own server, with the phone side in the same process ----------
process.env.OW_OFFLINE = "1";
process.env.OW_PHONE_PORT = "0";
process.env.OW_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "ow-phone-"));
const { start, phoneAccess } = await import("../server.js");
const { server, port } = await start(39500 + Math.floor(Math.random() * 400));
const base = `http://127.0.0.1:${port}`;
after(async () => {
  await phoneAccess.close();
  server.close();
});

test("the loopback server keeps its rules, and Settings' phone routes follow them", async () => {
  const H = { "x-ow": "1", "Content-Type": "application/json" };
  const st = await (await fetch(`${base}/api/phone-wifi`)).json();
  assert.equal(st.enabled, false, "off by default");
  assert.equal(st.url, null);
  // Writes need the app header and a same-site Origin, as everywhere else.
  assert.equal((await fetch(`${base}/api/phone-wifi`, { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"on":true}' })).status, 403);
  assert.equal((await fetch(`${base}/api/phone-wifi`, { method: "POST", headers: { ...H, Origin: "https://example.com" }, body: '{"on":true}' })).status, 403);
  const rebound = await new Promise((resolve) => http.get({ host: "127.0.0.1", port, path: "/api/phone-wifi", headers: { Host: "evil.example" } }, (r) => { r.resume(); resolve(r.statusCode); }));
  assert.equal(rebound, 403, "DNS rebinding");
  assert.equal((await fetch(`${base}/api/state`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: "{}" })).status, 403);
  assert.equal((await fetch(`${base}/api/phone-wifi`, { method: "POST", headers: H, body: '{"on":"yes"}' })).status, 400);
  const on = await (await fetch(`${base}/api/phone-wifi`, { method: "POST", headers: H, body: '{"on":true}' })).json();
  assert.equal(on.enabled, true);
  if (on.addresses.length) {
    assert.match(on.url, /^http:\/\/(10|172|192\.168|169\.254)\./);
    assert.match(on.code.code, /^\d{8}$/);
    assert.ok(!on.url.includes(`:${port}`) || on.url.split(":")[1] !== "//127.0.0.1", "a separate listener");
    // The app's own pages and API are not on the phone port.
    const r = await fetch(`${on.url}/api/state`).catch(() => null);
    assert.ok(!r || r.status === 404, "the app's API isn't on the phone port");
  } else assert.equal(on.error, "no-network");
  // The app's server still answers on 127.0.0.1 only, as before.
  assert.equal(server.address().address, "127.0.0.1");
  assert.equal((await fetch(`${base}/api/health`)).status, 200);
  const off = await (await fetch(`${base}/api/phone-wifi`, { method: "POST", headers: H, body: '{"on":false}' })).json();
  assert.deepEqual([off.enabled, off.url, off.phones.length], [false, null, 0]);
  const saved = JSON.parse(fs.readFileSync(path.join(process.env.OW_DATA_DIR, "phone-wifi.json"), "utf8"));
  assert.equal(saved.enabled, false);
});
