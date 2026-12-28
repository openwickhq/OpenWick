// Phone notifications (lib/phone.js, public/js/phone-text.js): the message, the request each service
// gets, the errors shown, and that the secrets stay out of what the page sees and the alert log.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "ow-phone-"));
process.env.OW_DATA_DIR = dir;
const phone = await import("../lib/phone.js");
const alerts = await import("../lib/alerts.js");
const { alertMessage, testMessage, tickerOf } = await import("../public/js/phone-text.js");
after(() => rmSync(dir, { recursive: true, force: true }));

// Made-up values, joined at run time so secret scanners don't mistake them for real ones.
const TOKEN = ["123456789", "fake".repeat(8) + "Tok1"].join(":");
const HOOK = ["https://discord.com/api/webhooks", "112233445566778899", "fake".repeat(8) + "Hk42"].join("/");
const reply = (status, body = "") => ({ ok: status >= 200 && status < 300, status, text: async () => body, json: async () => JSON.parse(body) });
function recorder(res = reply(200, "{}")) {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url, init, body: init?.body ? JSON.parse(init.body) : null });
    if (res instanceof Error) throw res;
    return res;
  };
  return { calls, fetchFn };
}

test("the message has the symbol, what fired, the price, the day's change and a big move", () => {
  const m = alertMessage({ symbol: "BINANCE:BTCUSDT", tf: "1h", what: "close crosses above 100000", price: 100120.5, currency: "USDT", day: { pct: 2.414, x: 4.23, today: true } });
  assert.equal(m.title, "BTCUSDT · 1h");
  assert.equal(m.body, "close crosses above 100000\nPrice 100,120.5 USDT · Today +2.41%\n4.2x its usual daily move");
  // An ordinary-sized day leaves the ratio out; a closed market says it's the last session.
  const quiet = alertMessage({ symbol: "YAHOO:SAP.DE", tf: "1d", what: "BTC broke out", price: 0.000123456, currency: "EUR", day: { pct: -0.5, x: 0.6, today: false } });
  assert.equal(quiet.body, "BTC broke out\nPrice 0.00012346 EUR · Last session -0.5%");
  // Without daily bars: the price alone.
  assert.equal(alertMessage({ symbol: "NSE:RELIANCE", what: "x", price: 2950, day: null }).body, "x\nPrice 2,950");
  assert.equal(tickerOf("US:AAPL"), "AAPL");
  assert.equal(tickerOf("YAHOO:0700.HK"), "0700.HK");
});

test("the message uses the language passed in", () => {
  const de = { "Price {price}": "Preis {price}", "Today {change}": "Heute {change}", "{x}x its usual daily move": "{x}-mal die übliche Tagesbewegung" };
  const loc = (s, v) => (de[s] ?? s).replace(/\{(\w+)\}/g, (m, k) => v[k]);
  const m = alertMessage({ symbol: "YAHOO:SAP.DE", tf: "1d", what: "close > 200", price: 1234.5, currency: "EUR", day: { pct: 3.25, x: 2, today: true } }, loc, "de");
  assert.equal(m.body, "close > 200\nPreis 1.234,5 EUR · Heute +3,25%\n2-mal die übliche Tagesbewegung");
  assert.match(testMessage().body, /Test message from OpenWick/);
});

test("each service gets its own request", () => {
  const msg = { title: "BTCUSDT · 1h", body: "close > 1\nPrice 2" };
  const n = phone.request({ service: "ntfy", ntfy: { server: "https://ntfy.sh", topic: "openwick-abc" } }, msg);
  assert.equal(n.url, "https://ntfy.sh/");
  assert.deepEqual(JSON.parse(n.init.body), { topic: "openwick-abc", title: "BTCUSDT · 1h", message: "close > 1\nPrice 2" });
  const own = phone.request({ service: "ntfy", ntfy: { server: "https://push.example.com/ntfy", topic: "t" } }, msg);
  assert.equal(own.url, "https://push.example.com/ntfy/");
  const t = phone.request({ service: "telegram", telegram: { token: TOKEN, chat: "-1001234" } }, msg);
  assert.equal(t.url, `https://api.telegram.org/bot${TOKEN}/sendMessage`);
  assert.deepEqual(JSON.parse(t.init.body), { chat_id: "-1001234", text: "BTCUSDT · 1h\nclose > 1\nPrice 2", disable_web_page_preview: true });
  const d = phone.request({ service: "discord", discord: { url: HOOK } }, msg);
  assert.equal(d.url, HOOK);
  assert.deepEqual(JSON.parse(d.init.body), { content: "BTCUSDT · 1h\nclose > 1\nPrice 2" });
  assert.equal(JSON.parse(phone.request({ service: "discord", discord: { url: HOOK } }, { title: "x", body: "y".repeat(5000) }).init.body).content.length, 1900, "Discord's 2000-character limit");
  // A message with its own Telegram (HTML) and Discord (Markdown) forms: used when they fit.
  const rich = { ...msg, telegram: "<b>BTCUSDT</b>\n<pre>1  2</pre>", discord: "**BTCUSDT**" };
  assert.deepEqual(JSON.parse(phone.request({ service: "telegram", telegram: { token: TOKEN, chat: "-1001234" } }, rich).init.body), { chat_id: "-1001234", text: rich.telegram, parse_mode: "HTML", disable_web_page_preview: true });
  assert.equal(JSON.parse(phone.request({ service: "telegram", telegram: { token: TOKEN, chat: "-1001234" } }, { ...rich, telegram: "x".repeat(4100) }).init.body).parse_mode, undefined, "too long: plain text");
  assert.equal(JSON.parse(phone.request({ service: "discord", discord: { url: HOOK } }, rich).init.body).content, "**BTCUSDT**");
  for (const r of [n, t, d]) assert.equal(r.init.method, "POST");
  assert.throws(() => phone.request({ service: "" }, msg), /aren't set up/);
});

test("the setup is checked, kept in the data folder and shown masked", () => {
  assert.throws(() => phone.merge({ service: "ntfy", ntfy: { topic: "has spaces" } }, {}), /topic/);
  assert.throws(() => phone.merge({ service: "telegram", telegram: { token: "nope", chat: "1" } }, {}), /bot token/);
  assert.throws(() => phone.merge({ service: "telegram", telegram: { token: TOKEN, chat: "abc" } }, {}), /chat ID/);
  assert.throws(() => phone.merge({ service: "discord", discord: { url: "https://evil.example.com/api/webhooks/1/2" } }, {}), /Discord/);
  assert.throws(() => phone.merge({ service: "sms" }, {}), /Pick one/);
  assert.equal(phone.merge({ service: "discord", discord: { url: HOOK.replace("discord.com", "discordapp.com") } }, {}).discord.url, HOOK, "old Discord addresses go to discord.com");

  const v = phone.save({ service: "telegram", telegram: { token: TOKEN, chat: "42" }, discord: { url: HOOK }, lang: "de" });
  assert.deepEqual(v.telegram, { chat: "42", token: "…Tok1" });
  assert.deepEqual(v.discord, { url: "…Hk42" });
  assert.equal(v.ready, true);
  assert.ok(!JSON.stringify(v).includes(TOKEN) && !JSON.stringify(v).includes(HOOK), "no secret in what the page gets");
  const file = JSON.parse(readFileSync(join(dir, "phone.json"), "utf8"));
  assert.equal(file.telegram.token, TOKEN);
  assert.equal(file.lang, "de");
  // A blank secret keeps the saved one; switching service keeps the others' details.
  phone.save({ service: "ntfy", ntfy: { topic: "openwick-test" }, telegram: { token: "", chat: "42" }, discord: { url: "" } });
  assert.equal(phone.current().telegram.token, TOKEN);
  assert.equal(phone.current().discord.url, HOOK);
  assert.equal(phone.current().ntfy.server, "https://ntfy.sh");
  assert.equal(phone.current().lang, "de", "kept when not sent");
  phone.forget();
  assert.equal(phone.view().ready, false);
});

test("sending reports the service's own error, without the secrets", async () => {
  const cfg = { service: "telegram", telegram: { token: TOKEN, chat: "42" } };
  const ok = recorder();
  await phone.send({ title: "a", body: "b" }, { cfg, fetchFn: ok.fetchFn });
  assert.equal(ok.calls.length, 1);
  assert.ok(ok.calls[0].init.signal, "it has a timeout");

  const no = recorder(reply(401, JSON.stringify({ ok: false, error_code: 401, description: "Unauthorized" })));
  await assert.rejects(phone.send({ title: "a", body: "b" }, { cfg, fetchFn: no.fetchFn }), { message: "Telegram replied HTTP 401: Unauthorized" });
  const nt = recorder(reply(400, JSON.stringify({ code: 40009, http: 400, error: "invalid request: topic invalid" })));
  await assert.rejects(phone.send({ title: "a", body: "b" }, { cfg: { service: "ntfy", ntfy: { server: "https://ntfy.sh", topic: "x" } }, fetchFn: nt.fetchFn }), { message: "ntfy replied HTTP 400: invalid request: topic invalid" });
  const dc = recorder(reply(404, JSON.stringify({ message: "Unknown Webhook", code: 10015 })));
  await assert.rejects(phone.send({ title: "a", body: "b" }, { cfg: { service: "discord", discord: { url: HOOK } }, fetchFn: dc.fetchFn }), { message: "Discord replied HTTP 404: Unknown Webhook" });
  assert.equal(phone.errorText("ntfy", 502, "<html>Bad gateway</html>"), "ntfy replied HTTP 502");

  // A network error that quotes the address has the token taken out.
  const down = recorder(Object.assign(new TypeError("fetch failed"), { cause: new Error(`connect ECONNREFUSED for https://api.telegram.org/bot${TOKEN}/sendMessage`) }));
  await assert.rejects(phone.send({ title: "a", body: "b" }, { cfg, fetchFn: down.fetchFn }), (e) => !e.message.includes(TOKEN) && /Couldn't reach api\.telegram\.org/.test(e.message));
  assert.equal(phone.scrub(`x ${HOOK} y`, { discord: { url: HOOK } }), "x … y");
});

test("the test button uses the setup on screen and saved secrets for blank fields", async () => {
  phone.save({ service: "telegram", telegram: { token: TOKEN, chat: "42" }, lang: "en" });
  const r = recorder();
  assert.deepEqual(await phone.test({ service: "telegram", telegram: { token: "", chat: "77" } }, { fetchFn: r.fetchFn }), { ok: true });
  assert.equal(r.calls[0].url, `https://api.telegram.org/bot${TOKEN}/sendMessage`);
  assert.equal(r.calls[0].body.chat_id, "77");
  assert.match(r.calls[0].body.text, /^OpenWick\nTest message/);
  assert.equal(phone.current().telegram.chat, "42", "a test doesn't save");
  await assert.rejects(phone.test({ service: "" }), /Pick a service/);
});

test("Telegram's chat ID is found from the bot's last message", async () => {
  const updates = { ok: true, result: [{ message: { chat: { id: 11, first_name: "Old" } } }, { message: { chat: { id: 987654, first_name: "Ana", last_name: "Lima" } } }] };
  const r = recorder(reply(200, JSON.stringify(updates)));
  assert.deepEqual(await phone.telegramChat({ telegram: { token: TOKEN } }, { fetchFn: r.fetchFn }), { chat: "987654", name: "Ana Lima" });
  assert.equal(r.calls[0].url, `https://api.telegram.org/bot${TOKEN}/getUpdates`);
  const none = recorder(reply(200, JSON.stringify({ ok: true, result: [] })));
  await assert.rejects(phone.telegramChat({ telegram: { token: TOKEN } }, { fetchFn: none.fetchFn }), /No messages to the bot yet/);
});

test("a Telegram token tells which bot it is, for the link to open it", async () => {
  const r = recorder(reply(200, JSON.stringify({ ok: true, result: { id: 1, is_bot: true, first_name: "My alerts", username: "my_alerts_bot" } })));
  assert.deepEqual(await phone.telegramBot({ telegram: { token: TOKEN } }, { fetchFn: r.fetchFn }), { username: "my_alerts_bot", name: "My alerts" });
  assert.equal(r.calls[0].url, `https://api.telegram.org/bot${TOKEN}/getMe`);
  const wrong = recorder(reply(401, JSON.stringify({ ok: false, error_code: 401, description: "Unauthorized" })));
  await assert.rejects(phone.telegramBot({ telegram: { token: TOKEN } }, { fetchFn: wrong.fetchFn }), (e) => !e.message.includes(TOKEN));
  await assert.rejects(phone.telegramBot({ telegram: { token: "nope" } }), /bot token first/);
});

test("an alert set to go to the phone sends one message with the day's move", async () => {
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    sent.push({ url, body: JSON.parse(init.body) });
    return reply(200, "{}");
  };
  phone.save({ service: "ntfy", ntfy: { topic: "openwick-alerts" }, lang: "en" });
  // 40 quiet days of 1% moves, then a 5% day: 5x the usual move.
  const daily = [];
  let c = 100;
  for (let i = 0; i < 40; i++) daily.push({ time: i * 86400, close: (c *= i % 2 ? 1.01 : 1 / 1.01) });
  daily.push({ time: 40 * 86400, close: c * 1.05 });
  const hour = [{ time: 1, close: 99 }, { time: 2, close: 99 }, { time: 3, close: 99.5 }, { time: 4, close: c * 1.05 }];
  const load = async (sym, tf) => ({ symbol: sym, provider: "Binance", candles: tf === "1d" ? daily : hour, quote: { mode: "live" } });
  const a = alerts.add({ symbol: "BINANCE:ETHUSDT", tf: "1h", left: "close", op: ">", right: 100, phone: true });
  const plain = alerts.add({ symbol: "BINANCE:ETHUSDT", tf: "1h", left: "close", op: ">", right: 100 });
  try {
    await alerts.evaluate({ load, now: () => 5000e3 });
    assert.equal(sent.length, 1, "only the alert with the phone on");
    assert.equal(sent[0].url, "https://ntfy.sh/");
    assert.equal(sent[0].body.title, "ETHUSDT · 1h");
    assert.match(sent[0].body.message, /^close is above 100\nPrice [\d,.]+ USDT · Today \+5%\n5x its usual daily move$/);
    assert.equal(alerts.history().find((e) => e.alertId === a.id).phone, "sent");
    assert.equal(alerts.history().find((e) => e.alertId === plain.id).phone, undefined);
    assert.throws(() => alerts.update(a.id, { phone: "yes" }), /phone must be true or false/);

    // A failure is logged without stopping the alert, and without the secret.
    phone.save({ service: "telegram", telegram: { token: TOKEN, chat: "42" } });
    globalThis.fetch = async () => reply(403, JSON.stringify({ ok: false, description: "Forbidden: bot was blocked by the user" }));
    const ev = await alerts.notify({ kind: "screener", text: "Screener “Cheap”: 1 new match: AAPL" }, "", true);
    assert.equal(ev.phone, "failed: Telegram replied HTTP 403: Forbidden: bot was blocked by the user");
    assert.ok(!readFileSync(join(dir, "alert-log.json"), "utf8").includes(TOKEN));
  } finally {
    globalThis.fetch = realFetch;
    alerts.remove(a.id);
    alerts.remove(plain.id);
    phone.forget();
  }
});
