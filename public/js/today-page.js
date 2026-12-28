// Today (/today): the morning brief before your home market opens and the evening recap after it
// closes, from /api/brief (lib/brief.js). A few sentences on top (brief-text.js, the same words the
// phone gets), then the parts: the world's benchmarks, the biggest moves on your lists and holdings,
// what's due (earnings and the calendar), alerts close to firing and, in the evening, the alerts that
// fired and the holdings' day. Each part is left out when it has nothing. No advice.
import { api, esc, fmtPct, fmtPriceOf } from "./api.js";
import { $, mountSite, badge, pageUrl, chartUrl, cls, ago } from "./site.js";
import { loc, lang } from "./i18n.js";
import { countryCode } from "./country.js";
import { briefLines, money, level } from "./brief-text.js";
import { openPhoneSetup } from "./phone-setup.js";
import { EXCHANGES, countryByCode } from "../lib/markets.js";

await mountSite("today");

const params = new URLSearchParams(location.search);
let kind = ["morning", "evening"].includes(params.get("kind")) ? params.get("kind") : null;
const short = (s) => String(s || "").replace(/^[A-Z_]+:/, "").replace(/\.(NS|BO)$/, "");
const timeOf = (iso) => {
  try {
    return new Intl.DateTimeFormat(lang, { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  } catch {
    return "";
  }
};

const ch = (pct) => `<span class="hw-ch ${cls(pct)}">${fmtPct(pct)}</span>`;
const row = (symbol, title, sub, right, end, href = pageUrl(symbol)) =>
  `<a class="hw-row" href="${esc(href)}">${badge(symbol, short(title))}<span class="hw-name"><b>${esc(short(title))}</b><small>${esc(sub || "")}</small></span><span class="hw-p">${right}</span>${end}</a>`;
const part = (title, html, small = "") => `<section class="block wr-block"><div class="block-head"><h2>${esc(title)}${small ? ` <small>${esc(small)}</small>` : ""}</h2></div><div class="panel">${html}</div></section>`;

let shown = null;
function draw(b) {
  shown = b.kind;
  for (const x of document.querySelectorAll("#tdKind [data-k]")) {
    x.classList.toggle("active", x.dataset.k === b.kind);
    x.setAttribute("aria-selected", String(x.dataset.k === b.kind));
  }
  $("#tdAt").textContent = loc("Updated {when}", { when: ago(Date.parse(b.at)) });
  const morning = b.kind === "morning", today = morning && b.trading;
  const parts = [];
  if (b.holdings) {
    const totals = b.holdings.totals.map((t) => `<div class="wr-big"><b class="${cls(t.change)}">${esc(money(t.change, t.currency, lang))}</b><span class="hw-ch ${cls(t.changePct)}">${fmtPct(t.changePct)}</span></div>`).join("");
    const top = b.holdings.top.map((h) => row(h.symbol, h.label, "", `<span class="wr-amt ${cls(h.change)}">${esc(money(h.change, h.currency, lang))}</span>`, ch(h.changePct))).join("");
    parts.push(part(morning ? loc("Your holdings, last session") : loc("Your holdings today"), `${totals}<div class="hw-rows">${top}</div>`));
  }
  if (b.world.length)
    parts.push(part(loc("World markets"), `<div class="hw-rows">${b.world.map((w) => row(w.symbol, w.name, w.code === b.home ? loc("Your home market") : "", esc(fmtPriceOf(w.symbol, w.price)), ch(w.changePct))).join("")}</div>`,
      morning ? loc("each at its last move") : ""));
  if (b.movers.length)
    parts.push(part(loc("Biggest moves on your lists"), `<div class="hw-rows">${b.movers.map((m) => row(m.symbol, m.label, m.title, esc(fmtPriceOf(m.symbol, m.price)), ch(m.changePct))).join("")}</div>`, loc("1% or more")));
  if (b.earnings.length || b.events.length) {
    const ev = b.events.map((e) => `<div class="wr-li"><span class="wr-k">${esc(timeOf(e.date))}</span><span class="wr-v">${esc(e.title)}</span></div>`).join("");
    const er = b.earnings.map((e) => `<a class="wr-li" href="${esc(pageUrl(e.symbol))}"><span class="wr-k">${esc(loc("Earnings"))}</span><span class="wr-v">${esc(short(e.label))} <small>${esc(e.title)}${e.estimate ? ` · ${esc(loc("expected"))}` : ""}</small></span></a>`).join("");
    parts.push(part(today ? loc("Due today") : loc("Due next session"), er + ev));
  }
  if (b.near.length)
    parts.push(part(loc("Alerts close to firing"), `<div class="hw-rows">${b.near.map((n) => row(n.symbol, n.label, loc("Alert at {level}", { level: level(n.level, lang) }), esc(fmtPriceOf(n.symbol, n.price)), `<span class="hw-ch">${esc(loc("{away} away", { away: `${Math.abs(n.awayPct).toFixed(1)}%` }))}</span>`, chartUrl(n.symbol))).join("")}</div>`, loc("within 2% of the price")));
  if (!morning && b.fired.length)
    parts.push(part(loc("Alerts fired today"), b.fired.map((e) => `<div class="wr-li"><span class="wr-k">${esc(timeOf(e.at))}</span><span class="wr-v">${esc(e.text)}</span></div>`).join("")));
  if (!morning)
    parts.push(`<p class="wr-note td-jn">${esc(loc("Traded today? Add your trades to the Journal while you remember why you took them."))} <a href="/journal">${esc(loc("Open the Journal"))}</a></p>`);
  $("#tdBody").innerHTML = `<p class="wr-sum">${briefLines(b, loc, lang).map(esc).join(" ")}</p>${parts.join("") || `<div class="panel wr-empty">${esc(loc("Add symbols to a watchlist and the brief fills in."))}</div>`}<div id="tdPhone"></div>`;
  drawPhone();
}

// On your phone: the brief and the recap sent through the phone notifications set up for alerts,
// on the home market's trading days, while OpenWick runs on this computer. Off until ticked.
let phoneCfg = null;
async function drawPhone() {
  const box = $("#tdPhone");
  if (!box) return;
  try {
    phoneCfg ||= await api.get("/api/brief/settings");
  } catch {
    return;
  }
  const c = phoneCfg, ex = EXCHANGES[countryByCode[c.home]?.ex]?.name || c.home;
  const tick = (k, text) => `<label class="td-opt"><input type="checkbox" data-o="${k}"${c[k] ? " checked" : ""}> <span>${esc(text)}</span></label>`;
  box.innerHTML = part(loc("On your phone"), c.phone
    ? `${tick("morning", loc("Morning brief, {n} minutes before {exchange} opens", { n: c.before, exchange: ex }))}${tick("evening", loc("Evening recap, {n} minutes after {exchange} closes", { n: c.after, exchange: ex }))}
      <div class="td-send"><button class="btn" id="tdSend">${esc(loc("Send this one now"))}</button><span class="wr-msg" id="tdSendMsg"></span></div>
      <p class="wr-note">${esc(loc("Sent through your phone notifications on {exchange}'s trading days, while OpenWick is running on this computer.", { exchange: ex }))}</p>`
    : `<p class="td-p">${esc(loc("Get the morning brief and the evening recap on your phone through ntfy, Telegram or Discord."))}</p><button class="btn" id="tdSetup">${esc(loc("Set up phone notifications"))}</button>`);
  box.onchange = async (e) => {
    const k = e.target.dataset?.o;
    if (!k) return;
    try {
      phoneCfg = { ...phoneCfg, ...(await api.put("/api/brief/settings", { [k]: e.target.checked })) };
    } catch (err) {
      e.target.checked = !e.target.checked;
      $("#tdSendMsg") && ($("#tdSendMsg").textContent = err.message);
    }
  };
  box.onclick = async (e) => {
    if (e.target.closest("#tdSetup")) return openPhoneSetup({ onSaved: () => { phoneCfg = null; drawPhone(); } });
    if (!e.target.closest("#tdSend")) return;
    const msg = $("#tdSendMsg"), btn = $("#tdSend");
    btn.disabled = true;
    msg.textContent = loc("Sending…");
    try {
      await api.post("/api/brief/send", { kind: shown, home: countryCode() });
      msg.textContent = loc("Sent.");
    } catch (err) {
      msg.textContent = err.message;
    }
    btn.disabled = false;
  };
}

async function load() {
  try {
    const q = new URLSearchParams({ home: countryCode() === "CRYPTO" ? "" : countryCode(), ...(kind ? { kind } : {}) });
    draw(await api.get(`/api/brief?${q}`));
  } catch (e) {
    $("#tdBody").innerHTML = `<div class="panel wr-empty">${esc(loc("The brief isn't available right now ({error}).", { error: e.message }))}</div>`;
  }
}
$("#tdKind").onclick = (e) => {
  const k = e.target.closest("[data-k]")?.dataset.k;
  if (!k || k === kind) return;
  kind = k;
  history.replaceState(null, "", `/today?kind=${k}`);
  load();
};
load();
setInterval(load, 5 * 60e3);
