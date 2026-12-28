// Phone notifications, set up once (lib/phone.js keeps it in the data folder): ntfy, Telegram or
// Discord. Alerts then get an "Also send to my phone" box. The dialog sits over whatever is open (the
// alert dialog, the screener's), so it can be opened from either. Saved secrets come back masked:
// a blank field keeps the saved one.
import { api, esc } from "./api.js";
import { lang, loc } from "./i18n.js";

export const SERVICE_NAMES = { ntfy: "ntfy", telegram: "Telegram", discord: "Discord" };

export const phoneStatus = () => api.get("/api/phone").catch(() => null);

// A topic nobody will guess: anyone who knows an ntfy.sh topic can read it.
const newTopic = () => `openwick-${Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => (b % 36).toString(36)).join("")}`;

// `service`: open with that one picked ("telegram"), as Settings → Notifications' Connect buttons do.
// A link that opens Telegram: a paper plane, what it opens, where, and an arrow.
const tgButton = (href, label, where) =>
  `<a class="ph-tg-open" href="${esc(href)}" target="_blank" rel="noopener"><svg class="ph-tg-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 4 3 11.2l6.3 2.4M21 4l-3.2 15.6-8.5-6M21 4 9.3 13.6v5.4l3.3-3.4" /></svg><span class="ph-tg-txt"><b>${esc(label)}</b><small>${esc(loc("{where}, opens the Telegram app", { where }))}</small></span><svg class="ph-tg-go" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13M12.5 6.5 18 12l-5.5 5.5" /></svg></a>`;

export async function openPhoneSetup({ onSaved, service } = {}) {
  document.querySelector(".ph-modal")?.remove();
  const st = (await phoneStatus()) || { service: "", ntfy: { server: "https://ntfy.sh", topic: "" }, telegram: { chat: "", token: "" }, discord: { url: "" } };
  const saved = (hint) => (hint ? loc("Saved ({hint}). Leave blank to keep it.", { hint }) : "");
  const m = document.createElement("div");
  m.className = "modal ph-modal";
  m.innerHTML = `<div class="modal-card ph-card" role="dialog" aria-label="${esc(loc("Phone notifications"))}">
    <div class="modal-head"><span>${esc(loc("Phone notifications"))}</span><button type="button" data-ph="close" title="${esc(loc("Close"))}"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="modal-body">
      <p class="hint-text">${esc(loc("Set this up once, then tick “Also send to my phone” on any alert. These details stay in this app's data folder on this computer."))}</p>
      <label class="field">${esc(loc("Send with"))}<select id="phSvc"><option value="">${esc(loc("Off"))}</option><option value="ntfy">ntfy</option><option value="telegram">Telegram</option><option value="discord">Discord</option></select></label>
      <div class="ph-part" data-for="ntfy">
        <label class="field">${esc(loc("Topic"))}<span class="ph-row"><input id="phTopic" value="${esc(st.ntfy.topic)}" maxlength="64" autocomplete="off" spellcheck="false"><button type="button" class="btn" id="phMake">${esc(loc("Make one"))}</button></span></label>
        <label class="field">${esc(loc("Server (optional)"))}<input id="phServer" value="${esc(st.ntfy.server === "https://ntfy.sh" ? "" : st.ntfy.server)}" placeholder="https://ntfy.sh" autocomplete="off" spellcheck="false"></label>
        <p class="hint-text">${esc(loc("Install the free ntfy app on your phone and subscribe to this topic. Anyone who knows the topic can read its messages, so keep it hard to guess."))}</p>
      </div>
      <div class="ph-part" data-for="telegram">
        <ol class="ph-steps-list">
          <li>${esc(loc("Open BotFather in Telegram, send /newbot and answer its two questions. It replies with a token."))} ${tgButton("https://t.me/BotFather", loc("Open BotFather"), "t.me/BotFather")}</li>
          <li>${esc(loc("Paste the token below."))}</li>
          <li>${esc(loc("Open your new bot and press Start. OpenWick finds the chat, sends a test and saves by itself."))}</li>
        </ol>
        <label class="field">${esc(loc("Bot token"))}<input id="phToken" placeholder="${esc(saved(st.telegram.token) || "123456789:AA…")}" autocomplete="off" spellcheck="false"></label>
        <div class="ph-tg-bot" id="phBot" hidden></div>
        <label class="field">${esc(loc("Chat ID"))}<span class="ph-row"><input id="phChat" value="${esc(st.telegram.chat)}" autocomplete="off" spellcheck="false"><button type="button" class="btn" id="phFind">${esc(loc("Find my chat ID"))}</button></span></label>
      </div>
      <div class="ph-part" data-for="discord">
        <label class="field">${esc(loc("Webhook address"))}<input id="phHook" placeholder="${esc(saved(st.discord.url) || "https://discord.com/api/webhooks/…")}" autocomplete="off" spellcheck="false"></label>
        <p class="hint-text">${esc(loc("In Discord: a channel's settings, Integrations, Webhooks, New Webhook, then Copy Webhook URL. Turn on notifications for that channel in the Discord app on your phone."))}</p>
      </div>
      <p class="ph-result" id="phResult" role="status"></p>
    </div>
    <div class="modal-foot">${st.service || st.ntfy.topic || st.telegram.token || st.discord.url ? `<button type="button" class="btn" id="phForget">${esc(loc("Forget"))}</button><span class="spacer"></span>` : ""}<button type="button" class="btn" id="phTest">${esc(loc("Send test"))}</button><button type="button" class="btn primary" id="phSave">${esc(loc("Save"))}</button></div>
  </div>`;
  document.body.appendChild(m);
  const $ = (s) => m.querySelector(s);
  const close = () => {
    clearTimeout(waitTimer);
    m.remove();
    document.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e) => {
    if (e.key !== "Escape") return;
    e.stopPropagation();
    close();
  };
  document.addEventListener("keydown", onKey, true);
  m.onmousedown = (e) => {
    if (e.target === m) close();
  };
  $("[data-ph=close]").onclick = close;
  const svc = $("#phSvc");
  svc.value = service || st.service || "";
  const say = (text, kind = "") => {
    const r = $("#phResult");
    r.textContent = text;
    r.className = `ph-result${kind ? ` ${kind}` : ""}`;
  };
  const show = () => {
    for (const p of m.querySelectorAll(".ph-part")) p.hidden = p.dataset.for !== svc.value;
    $("#phTest").disabled = !svc.value;
    say("");
  };
  svc.onchange = show;
  show();
  if (!st.ntfy.topic) $("#phTopic").value = newTopic();
  $("#phMake").onclick = () => ($("#phTopic").value = newTopic());
  const setup = () => ({
    service: svc.value,
    lang,
    ntfy: { topic: $("#phTopic").value.trim(), server: $("#phServer").value.trim() },
    telegram: { token: $("#phToken").value.trim(), chat: $("#phChat").value.trim() },
    discord: { url: $("#phHook").value.trim() },
  });
  const busy = async (btn, fn) => {
    btn.disabled = true;
    try {
      await fn();
    } catch (e) {
      say(e.message, "err");
    } finally {
      btn.disabled = false;
    }
  };
  // Telegram the easy way: a pasted token is checked (getMe) and linked to its bot; then the chat is
  // looked for every few seconds until the bot gets a message (Start), and once found it's tested and
  // saved. The fields and buttons below still work by hand.
  const TOKEN_RE = /^\d{5,15}:[A-Za-z0-9_-]{20,60}$/;
  let botFor = "", waitTimer = null, waitUntil = 0;
  const stopWaiting = () => { clearTimeout(waitTimer); waitTimer = null; };
  const bot = $("#phBot");
  const checkToken = async () => {
    const token = $("#phToken").value.trim();
    if (!TOKEN_RE.test(token) || token === botFor) return;
    botFor = token;
    stopWaiting();
    try {
      const b = await api.post("/api/phone/telegram-bot", setup());
      if ($("#phToken").value.trim() !== token) return;
      bot.hidden = false;
      bot.innerHTML = `<span>${esc(loc("Bot found: @{name}", { name: b.username }))}</span>${tgButton(`https://t.me/${encodeURIComponent(b.username)}?start=openwick`, loc("Open @{name} and press Start", { name: b.username }), `t.me/${b.username}`)}`;
      if (!$("#phChat").value.trim()) {
        say(loc("Waiting for you to press Start in Telegram…"));
        waitUntil = Date.now() + 5 * 60e3;
        waitTimer = setTimeout(waitForChat, 3000);
      }
    } catch (e) {
      botFor = "";
      bot.hidden = true;
      say(e.message, "err");
    }
  };
  async function waitForChat() {
    waitTimer = null;
    if (!m.isConnected || svc.value !== "telegram" || $("#phChat").value.trim()) return;
    if (Date.now() > waitUntil) return say(loc("No message to the bot yet. Press Start in Telegram, then Find my chat ID."), "err");
    let r = null;
    try {
      r = await api.post("/api/phone/telegram-chat", setup());
    } catch {
      /* not yet */
    }
    if (!r) return (waitTimer = setTimeout(waitForChat, 3000));
    $("#phChat").value = r.chat;
    say(loc("Found the chat with {name}. Sending a test…", { name: r.name || r.chat }));
    const t = await api.post("/api/phone/test", setup()).catch((e) => ({ ok: false, error: e.message }));
    if (!t.ok) return say(loc("Not sent: {error}", { error: t.error }), "err");
    const saved = await api.put("/api/phone", setup());
    say(loc("Connected and saved. A test message is in your Telegram."), "ok");
    onSaved?.(saved);
  }
  $("#phToken").addEventListener("input", () => setTimeout(checkToken, 400));
  $("#phToken").addEventListener("paste", () => setTimeout(checkToken, 50));
  $("#phFind").onclick = () => busy($("#phFind"), async () => {
    say(loc("Asking Telegram…"));
    const r = await api.post("/api/phone/telegram-chat", setup());
    $("#phChat").value = r.chat;
    say(r.name ? loc("Found the chat with {name}.", { name: r.name }) : loc("Found your chat."), "ok");
  });
  $("#phTest").onclick = () => busy($("#phTest"), async () => {
    say(loc("Sending…"));
    const r = await api.post("/api/phone/test", setup());
    if (r.ok) say(loc("Sent. Check your phone."), "ok");
    else say(loc("Not sent: {error}", { error: r.error }), "err");
  });
  $("#phSave").onclick = () => busy($("#phSave"), async () => {
    const r = await api.put("/api/phone", setup());
    close();
    onSaved?.(r);
  });
  const forget = $("#phForget");
  if (forget)
    forget.onclick = () => busy(forget, async () => {
      const r = await api.del("/api/phone");
      close();
      onSaved?.(r);
    });
  svc.focus();
}

// The "Also send to my phone" box for an alert dialog: a checkbox, a Set up button and a line saying
// where it goes. `box` is the element to fill; read `box.querySelector("input").checked` on save.
// The last choice is remembered on this computer.
export async function phoneChoice(box) {
  const draw = (st) => {
    const ok = !!st?.ready && !!st.service;
    let remembered = null;
    try {
      remembered = localStorage.getItem("ow.alertPhone");
    } catch {
      /* storage off */
    }
    const on = ok && remembered !== "0";
    box.innerHTML = `<label class="ph-choice"><input type="checkbox" ${on ? "checked" : ""} ${ok ? "" : "disabled"}> ${esc(loc("Also send to my phone"))}</label> <span class="hint-text">${esc(ok ? loc("with {service}", { service: SERVICE_NAMES[st.service] }) : loc("Not set up yet."))}</span> <button type="button" class="btn small" data-ph-setup>${esc(ok ? loc("Change setup") : loc("Set up…"))}</button>`;
    box.querySelector("input").onchange = (e) => {
      try {
        localStorage.setItem("ow.alertPhone", e.target.checked ? "1" : "0");
      } catch {
        /* storage off */
      }
    };
    box.querySelector("[data-ph-setup]").onclick = () => openPhoneSetup({ onSaved: draw });
  };
  draw(await phoneStatus());
}
