// Settings → Phone on Wi-Fi (the chart page's Settings window, app.js openSettings): turn phone
// access on or off, show the phone address with a one-time pairing code and a QR code of both
// (public/lib/qr.js), and list the paired phones with Revoke. The server side is lib/phone-wifi.js.
// Not to be confused with phone notifications for alerts: this lets a phone look at OpenWick.
// Changes apply at once, like the home page picture: they're on the server, not in the chart
// settings that OK and Cancel keep or undo. Any error stays on this page (the window builds every
// page's HTML, so a throw would stop all of them).
import { api, esc } from "./api.js";
import { lang, loc } from "./i18n.js";
import { qrSvg } from "../lib/qr.js";

// redraw(): draw the page again; shown(): this page is the one open; alive(): the window is open.
export function phoneSettings({ redraw, shown, alive }) {
  let st = null, busy = false, err = "", last = "";
  const failed = () => loc("OpenWick's server didn't answer. Is it still running?");
  const load = async () => {
    try {
      st = await api.get("/api/phone-wifi");
      err = "";
    } catch {
      err = failed();
    }
  };
  const update = () => {
    if (!alive()) return clearInterval(timer);
    if (shown() && html(true) !== last) redraw();
  };
  // While the window is open: a phone that pairs shows up, and an expired code goes away.
  const timer = setInterval(async () => {
    if (!alive()) return clearInterval(timer);
    if (!shown() || busy) return;
    await load();
    update();
  }, 3000);
  load().then(update);

  const send = async (fn) => {
    busy = true;
    update();
    try {
      st = await fn();
      err = "";
    } catch {
      err = failed();
    }
    busy = false;
    update();
  };

  const when = (t) => new Date(t).toLocaleString(lang, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const note = (t) => `<p class="st-note">${esc(t)}</p>`;
  const head = (t) => `<div class="st-head">${esc(t)}</div>`;
  const dis = () => (busy ? "disabled" : "");

  function build() {
    const on = !!st?.enabled;
    let h = head(loc("Phone on Wi-Fi")) +
      note(loc("See your watchlists, the alerts that went off and your portfolio on your phone, straight from this computer over your own network. Nothing goes through the internet, and the phone can only look: it can't change anything.")) +
      `<div class="st-row"><div class="st-label"><label class="st-check"><input type="checkbox" data-ph-on ${on ? "checked" : ""} ${busy || !st ? "disabled" : ""}><span class="box"></span><span>${esc(loc("Let phones on this network see OpenWick"))}</span></label></div><div class="st-ctrls"></div></div>`;
    if (err) h += `<div class="px-err">${esc(err)}</div>`;
    if (on) {
      if (st.error === "no-network") h += note(loc("This computer has no home or office network address right now, so a phone can't reach it. Connect to your Wi-Fi and this page updates."));
      else if (st.error) h += `<div class="px-err">${esc(loc("Phone access couldn't start on this computer's network address. Turn it off and on again, or restart OpenWick."))}</div>`;
      if (st.addresses?.length > 1)
        h += `<div class="st-row"><div class="st-label">${esc(loc("Network address"))}</div><div class="st-ctrls"><select class="st-select" data-ph-addr ${dis()}>${st.addresses.map((a) => `<option value="${esc(a)}" ${a === st.address ? "selected" : ""}>${esc(a)}</option>`).join("")}</select></div></div>`;
      if (st.url) {
        h += head(loc("Pair a phone"));
        h += st.code
          ? `<div class="ph-pair"><div class="ph-qr">${qrSvg(st.code.link, { label: loc("QR code of the phone address") })}</div><div class="ph-steps">` +
            note(loc("Scan the code with your phone's camera, or open this address in the phone's browser and type the code.")) +
            `<div class="ph-url">${esc(st.url)}</div><div class="ph-code">${esc(st.code.code.replace(/(\d{4})(\d{4})/, "$1 $2"))}</div>` +
            note(loc("Works once, until {time}.", { time: new Date(st.code.expires).toLocaleTimeString(lang, { hour: "2-digit", minute: "2-digit" }) })) +
            `<button class="btn" data-ph-code ${dis()}>${esc(loc("New code"))}</button></div></div>`
          : `<div class="ph-url">${esc(st.url)}</div><div class="ph-acts"><button class="btn" data-ph-code ${dis()}>${esc(loc("Show a pairing code"))}</button></div>`;
      }
      h += head(loc("Paired phones"));
      h += st.phones.length
        ? `<div class="ph-devs">${st.phones.map((p) => `<div class="ph-dev"><span><b>${esc(p.device === "other" ? loc("Other device") : p.device)}</b><small>${esc(loc("Paired {date}, last seen {seen}, from {ip}", { date: when(p.paired), seen: when(p.seen), ip: p.ip }))}</small></span><button class="btn" data-ph-revoke="${esc(p.id)}" ${dis()}>${esc(loc("Revoke"))}</button></div>`).join("")}</div>`
        : note(loc("No phones paired yet."));
    }
    return h + head(loc("Keep it safe")) +
      note(loc("Use it only on a network you trust, such as your home Wi-Fi. The connection isn't encrypted, so on a shared or public network someone else on it could read what your phone is shown.")) +
      note(loc("Your computer's firewall may ask whether OpenWick can accept connections. Allow it for private networks only.")) +
      note(loc("It stays on when OpenWick restarts, until you turn it off. Turning it off forgets every paired phone."));
  }

  // The page's HTML. `peek`: only to compare with what's on screen.
  function html(peek = false) {
    let out;
    try {
      out = build();
    } catch (e) {
      console.error(e);
      out = note(failed());
    }
    if (!peek) last = out;
    return out;
  }

  function onClick(e) {
    if (e.target.closest("[data-ph-code]")) return send(() => api.post("/api/phone-wifi/code"));
    const r = e.target.closest("[data-ph-revoke]");
    if (r) return send(() => api.del(`/api/phone-wifi/phones/${encodeURIComponent(r.dataset.phRevoke)}`));
  }
  function onChange(e) {
    const t = e.target;
    if (t.matches("[data-ph-on]")) return send(() => api.post("/api/phone-wifi", { on: t.checked }));
    if (t.matches("[data-ph-addr]")) return send(() => api.post("/api/phone-wifi", { on: true, address: t.value }));
  }
  return { html, onClick, onChange };
}
