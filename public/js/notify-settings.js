// Settings → Notifications (the chart page's Settings window, app.js openSettings): the phone or chat
// app that alerts go to (Telegram, Discord or ntfy, set up in phone-setup.js), and the daily briefs
// sent there: a morning brief before your home market opens and an evening recap after it closes
// (lib/brief.js). Kept by the server and applied at once, like Phone on Wi-Fi: OK and Cancel don't
// keep or undo them. Any error stays on this page (the window builds every page's HTML).
import { api, esc } from "./api.js";
import { loc } from "./i18n.js";
import { openPhoneSetup, SERVICE_NAMES } from "./phone-setup.js";
import { EXCHANGES, countryByCode } from "../lib/markets.js";

const MINUTES = [10, 15, 30, 45, 60, 90, 120];

// redraw(): draw the page again; alive(): the window is open.
export function notifySettings({ redraw, alive }) {
  let st = null, cfg = null, err = "", msg = "", busy = false;
  const failed = () => loc("OpenWick's server didn't answer. Is it still running?");
  const load = async () => {
    try {
      [st, cfg] = await Promise.all([api.get("/api/phone"), api.get("/api/brief/settings")]);
      err = "";
    } catch {
      err = failed();
    }
  };
  const again = () => alive() && redraw();
  load().then(again);

  const note = (t) => `<p class="st-note">${esc(t)}</p>`;
  const head = (t) => `<div class="st-head">${esc(t)}</div>`;
  const row = (label, controls) => `<div class="st-row"><div class="st-label">${label}</div><div class="st-ctrls">${controls}</div></div>`;
  const minutes = (k, ok) => `<select class="st-select" data-nt-min="${k}" ${ok ? "" : "disabled"}>${MINUTES.map((n) => `<option value="${n}" ${cfg[k] === n ? "selected" : ""}>${esc(loc("{n} min", { n }))}</option>`).join("")}</select>`;
  const tick = (k, text, ok) => `<label class="st-check"><input type="checkbox" data-nt-on="${k}" ${cfg[k] && ok ? "checked" : ""} ${ok && !busy ? "" : "disabled"}><span class="box"></span><span>${esc(text)}</span></label>`;

  function build() {
    if (err) return head(loc("Notifications")) + `<div class="px-err">${esc(err)}</div>`;
    if (!st || !cfg) return head(loc("Notifications"));
    const ok = !!st.ready && !!st.service;
    const ex = EXCHANGES[countryByCode[cfg.home]?.ex]?.name || cfg.home;
    const where = !ok ? loc("Not connected")
      : st.service === "telegram" ? loc("Telegram, chat {chat}", { chat: st.telegram?.chat || "" })
      : st.service === "ntfy" ? loc("ntfy, topic {topic}", { topic: st.ntfy?.topic || "" })
      : SERVICE_NAMES[st.service];
    return head(loc("Phone and chat apps")) +
      note(loc("Alerts, screener alerts and the daily briefs can go to Telegram, Discord or ntfy. Telegram is the easiest: it takes about two minutes, with the steps in the window that opens.")) +
      (ok ? row(`<span>${esc(where)}</span>`, `<button class="btn" data-nt-setup>${esc(loc("Change…"))}</button>`)
        : row(`<span>${esc(where)}</span>`, `<button class="btn primary" data-nt-setup="telegram">${esc(loc("Connect Telegram"))}</button><button class="btn" data-nt-setup="discord">Discord</button><button class="btn" data-nt-setup="ntfy">ntfy</button>`)) +
      head(loc("Daily briefs")) +
      note(loc("A short message on each trading day of {exchange}, your home market: the other markets, your holdings, the biggest moves on your lists, what's due, and your alerts.", { exchange: ex })) +
      row(tick("morning", loc("Morning brief"), ok), `${minutes("before", ok)}<span class="st-unit">${esc(loc("before the open"))}</span>`) +
      row(tick("evening", loc("Evening recap"), ok), `${minutes("after", ok)}<span class="st-unit">${esc(loc("after the close"))}</span>`) +
      `<div class="st-desk"><button class="btn" data-nt-send="morning" ${ok && !busy ? "" : "disabled"}>${esc(loc("Send a morning brief now"))}</button><button class="btn" data-nt-send="evening" ${ok && !busy ? "" : "disabled"}>${esc(loc("Send an evening recap now"))}</button></div>` +
      (msg ? note(msg) : "") +
      note(ok ? loc("Sent while OpenWick is running on this computer. Change the home market under General, Markets.") : loc("Connect an app above to turn these on."));
  }
  function html() {
    try {
      return build();
    } catch (e) {
      console.error(e);
      return note(failed());
    }
  }

  const save = async (patch) => {
    try {
      cfg = await api.put("/api/brief/settings", patch);
      msg = "";
    } catch (e) {
      msg = e.message;
    }
    again();
  };
  async function onClick(e) {
    const setup = e.target.closest("[data-nt-setup]");
    if (setup) return openPhoneSetup({ service: setup.dataset.ntSetup || undefined, onSaved: async () => { await load(); again(); } });
    const b = e.target.closest("[data-nt-send]");
    if (!b || busy) return;
    busy = true;
    msg = loc("Sending…");
    again();
    try {
      await api.post("/api/brief/send", { kind: b.dataset.ntSend });
      msg = loc("Sent. Check your phone.");
    } catch (err) {
      msg = err.message;
    }
    busy = false;
    again();
  }
  function onChange(e) {
    const t = e.target;
    if (t.matches("[data-nt-on]")) return save({ [t.dataset.ntOn]: t.checked });
    if (t.matches("[data-nt-min]")) return save({ [t.dataset.ntMin]: Number(t.value) });
  }
  return { html, onClick, onChange };
}
