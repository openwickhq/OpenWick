// Settings → Backup on the chart page: the folder, the daily backup, Back up now, and restoring a
// backup. The server does the work (lib/backup.js, /api/backup…); this is the page.
//
// Settings builds every page's HTML when it opens, so body() must never throw: a mistake here would
// stop the whole window. Each change is saved at once (like the home page picture), apart from OK
// and Cancel.
import { esc, download } from "./api.js";
import { loc, lang } from "./i18n.js";

const desktop = () => typeof window !== "undefined" && typeof window.openwickDesktop?.pickFolder === "function";

// The server's messages, by key, in the person's language.
const ERRORS = {
  "not-backup": () => loc("This isn't an OpenWick backup file."),
  "too-large": () => loc("This backup is too large to restore."),
  newer: () => loc("This backup was made by a newer OpenWick. Update OpenWick first."),
  "bad-name": () => loc("This backup has a file OpenWick doesn't restore."),
  damaged: () => loc("This backup is damaged."),
  "no-folder": () => loc("Choose a folder for the backups."),
  "not-absolute": () => loc("Give the folder's full path."),
  root: () => loc("Choose a folder, not the top of a drive."),
  system: () => loc("That's one of the system's own folders. Choose a folder of your own."),
  "data-folder": () => loc("That's OpenWick's data folder. Choose a folder outside it."),
  "app-folder": () => loc("That's inside OpenWick's own folder, which an update replaces. Choose another folder."),
  "not-writable": () => loc("OpenWick can't write to that folder."),
  "no-file": () => loc("Pick a backup file."),
  missing: () => loc("That backup isn't in the folder any more."),
  busy: () => loc("A backup is already being made."),
};
// The same, from a message saved earlier (the last backup's error) that has no key with it.
const BY_TEXT = {
  "Choose a folder for the backups.": "no-folder",
  "OpenWick can't write to that folder.": "not-writable",
  "That's one of the system's own folders. Choose a folder of your own.": "system",
  "That's OpenWick's data folder. Choose a folder outside it.": "data-folder",
  "That's inside OpenWick's own folder, which an update replaces. Choose another folder.": "app-folder",
  "Give the folder's full path.": "not-absolute",
  "Choose a folder, not the top of a drive.": "root",
};
const errText = (e) => {
  const key = e?.key || BY_TEXT[e?.message || e];
  return ERRORS[key] ? ERRORS[key]() : String(e?.message || e || "");
};

async function call(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json", "x-ow": "1" } : { "x-ow": "1" },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {
    /* not JSON */
  }
  if (!res.ok) throw Object.assign(new Error(data?.error || `HTTP ${res.status}`), { key: data?.key || "" });
  return data;
}

export function fmtSize(n) {
  const b = Number(n) || 0;
  const num = (v) => v.toLocaleString(lang, { maximumFractionDigits: 1 });
  if (b < 1e6) return loc("{n} KB", { n: num(Math.max(0.1, b / 1024)) });
  return loc("{n} MB", { n: num(b / 1024 / 1024) });
}
export function fmtDate(iso) {
  const t = Date.parse(iso || "");
  if (!Number.isFinite(t)) return "";
  try {
    return new Date(t).toLocaleString(lang, { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return new Date(t).toISOString().slice(0, 16).replace("T", " ");
  }
}

// What a file in a backup is, for the restore preview. Other files show their name.
export function fileLabel(name) {
  const m = /^imports\/(.+)\.csv$/.exec(name);
  if (m) return loc("Imported data: {name}", { name: m[1] });
  const known = {
    "state.json": () => loc("Charts, watchlists, drawings and layouts"),
    "browser.json": () => loc("Practice progress, theme, language and page choices"),
    "setup.json": () => loc("Your markets"),
    "alerts.json": () => loc("Alerts"),
    "alert-log.json": () => loc("Alert history"),
    "screen-alerts.json": () => loc("Screener alerts"),
    "journal.json": () => loc("Trade journal"),
    "notes.json": () => loc("Notes"),
    "portfolio.json": () => loc("Portfolio"),
    "proxy.json": () => loc("Network setting"),
    "feeds.json": () => loc("Your own data feed keys"),
  };
  return known[name] ? known[name]() : name;
}

// The chart page stops saving and loads again, so what it holds in memory can't be written over
// the restored files. Also used when another tab restores (the "restored" event).
export function reloadWithoutSaving(app) {
  if (app) {
    clearTimeout(app.saveTimer);
    app.savePending = false;
    app.persist = () => {};
    app.flushSave = () => Promise.resolve();
  }
  location.reload();
}

const toBase64 = (buf) => {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

// What the browser keeps for OpenWick (practice progress, theme, language, home page choices): its
// "ow." keys. An exported file carries them; restoring one that has them puts them back in place of
// what's here.
const browserKeys = () => {
  const out = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith("ow.")) out.push(k);
  }
  return out;
};
function browserKept() {
  try {
    return Object.fromEntries(browserKeys().map((k) => [k, localStorage.getItem(k)]));
  } catch {
    return {};
  }
}
function putBrowserKept(kept) {
  try {
    for (const k of browserKeys()) localStorage.removeItem(k);
    for (const [k, v] of Object.entries(kept)) if (k.startsWith("ow.") && typeof v === "string") localStorage.setItem(k, v);
  } catch (e) {
    console.warn("Backup: the browser's part wasn't restored:", e);
  }
}

// One Settings window's Backup page. `app` is the chart page (toast, flushSave).
export function backupSettings(app) {
  const s = { loaded: false, cfg: null, error: "", busy: "", restoreOpen: false, preview: null, pickError: "", keys: false, exportError: "" };
  let card = null;

  const head = (t) => `<div class="st-head">${esc(t)}</div>`;
  const note = (t) => `<p class="st-note">${t}</p>`;
  const row = (label, controls) => `<div class="st-row"><div class="st-label">${label}</div><div class="st-ctrls">${controls}</div></div>`;

  const lastLine = () => {
    const last = s.cfg?.last;
    const parts = [esc(last?.at ? loc("Last backup: {date}, {size}", { date: fmtDate(last.at), size: fmtSize(last.size) }) : loc("No backup yet."))];
    if (last?.error && (!last.at || Date.parse(last.errorAt || "") > Date.parse(last.at)))
      parts.push(`<span class="bk-bad">${esc(loc("The last try failed: {error}", { error: errText(last.error) }))}</span>`);
    return parts.join("<br>");
  };

  const restorePanel = () => {
    if (!s.restoreOpen) return "";
    if (s.preview) {
      const p = s.preview;
      const made = p.app ? loc("Made {date} with OpenWick {version}", { date: fmtDate(p.created) || "?", version: p.app }) : loc("Made {date}", { date: fmtDate(p.created) || "?" });
      return `<div class="bk-box">` +
        `<div class="bk-title">${esc(p.label)}</div><div class="bk-sub">${esc(made)}</div>` +
        `<div class="bk-files">${p.files.map((f) => `<div class="bk-f"><span>${esc(fileLabel(f.name))}</span><span class="bk-size">${esc(fmtSize(f.size))}</span></div>`).join("") || `<div class="bk-f"><span>${esc(loc("No files in this backup."))}</span></div>`}</div>` +
        note(esc(loc("Everything listed replaces what you have now, and your files that aren't in the list are removed. Your data as it is now is backed up first. The page then loads again."))) +
        (p.noKeys ? note(esc(loc("This file was saved without keys and secrets, so yours stay as they are."))) : "") +
        `<div class="bk-acts"><button class="btn" data-bk-back ${s.busy ? "disabled" : ""}>${esc(loc("Cancel"))}</button><button class="btn primary" data-bk-restore ${s.busy ? "disabled" : ""}>${esc(s.busy === "restore" ? loc("Restoring…") : loc("Restore this backup"))}</button></div>` +
        `</div>`;
    }
    const list = s.cfg?.backups || [];
    const items = s.cfg?.folder
      ? list.length
        ? `<div class="bk-files">${list.slice(0, 20).map((b) => `<div class="bk-f"><span>${esc(fmtDate(b.at))}${b.before ? ` <small>${esc(loc("Made before a restore"))}</small>` : ""}</span><span class="bk-size">${esc(fmtSize(b.size))}</span><button class="btn" data-bk-show="${esc(b.file)}" ${s.busy ? "disabled" : ""}>${esc(loc("Show contents"))}</button></div>`).join("")}</div>`
        : note(esc(loc("No backups in this folder yet.")))
      : "";
    return `<div class="bk-box">` +
      (s.cfg?.folder ? `<div class="bk-title">${esc(loc("Backups in the folder"))}</div>` : "") + items +
      `<div class="bk-acts"><button class="btn" data-bk-file ${s.busy ? "disabled" : ""}>${esc(loc("Choose a file…"))}</button></div>` +
      (s.pickError ? `<div class="bk-err">${esc(s.pickError)}</div>` : "") +
      `</div>`;
  };

  const inner = () => {
    if (!s.loaded) return note(esc(loc("Loading…")));
    const c = s.cfg || { folder: "", auto: false, keep: 10 };
    const pickBtn = desktop() ? `<button class="btn" data-bk-pick>${esc(loc("Choose…"))}</button>` : "";
    return head(loc("Export and import")) +
      row(`<span>${esc(loc("Save all your data in one file, to keep or to move to another computer."))}</span>`, `<button class="btn" data-bk-export ${s.busy ? "disabled" : ""}>${esc(s.busy === "export" ? loc("Exporting…") : loc("Export to a file"))}</button>`) +
      row(`<label class="st-check"><input type="checkbox" data-bk-keys ${s.keys ? "checked" : ""}><span class="box"></span><span>${esc(loc("Include data feed keys and alert secrets"))}</span></label>`, "") +
      (s.exportError ? `<div class="bk-err">${esc(s.exportError)}</div>` : "") +
      note(esc(loc("An exported file also holds your practice progress, theme, language and page choices, which this browser keeps and the folder backups leave out."))) +
      row(`<span>${esc(loc("Puts a backup's files in place of yours. Your data as it is now is backed up first, so you can go back."))}</span>`, `<button class="btn" data-bk-import ${s.busy ? "disabled" : ""}>${esc(loc("Import from a file…"))}</button><input type="file" accept=".owbackup" data-bk-input hidden>`) +
      head(loc("Backup folder")) +
      `<div class="bk-folder"><input class="st-input bk-path" data-bk-folder value="${esc(c.folder || "")}" placeholder="${esc(loc("The folder's full path"))}" spellcheck="false" autocomplete="off">${pickBtn}</div>` +
      (s.error ? `<div class="bk-err">${esc(s.error)}</div>` : "") +
      note(esc(loc("A folder that Dropbox, Google Drive, OneDrive or Syncthing keeps in sync gives you copies on your other computers too, with no account in OpenWick."))) +
      head(loc("Automatic backup")) +
      row(`<label class="st-check"><input type="checkbox" data-bk-auto ${c.auto ? "checked" : ""}><span class="box"></span><span>${esc(loc("Back up once a day"))}</span></label>`, "") +
      row(`<span>${esc(loc("Backups to keep"))}</span>`, `<input class="st-input bk-keep" type="number" min="1" max="100" step="1" data-bk-keep value="${Number(c.keep) || 10}">`) +
      note(esc(loc("When there are more, the oldest are deleted from the folder. Backups made just before a restore are kept."))) +
      head(loc("Back up now")) +
      row(`<span class="bk-last">${lastLine()}</span>`, `<button class="btn" data-bk-run ${s.busy || !c.folder ? "disabled" : ""}>${esc(s.busy === "run" ? loc("Backing up…") : loc("Back up now"))}</button>`) +
      head(loc("Restore")) +
      row(`<span>${esc(loc("Puts a backup's files in place of yours. Your data as it is now is backed up first, so you can go back."))}</span>`, `<button class="btn" data-bk-open ${s.restoreOpen ? "disabled" : ""}>${esc(loc("Restore from a backup…"))}</button>`) +
      restorePanel() +
      note(esc(loc("What's in a backup: your charts, watchlists, drawings, layouts, alerts, journal, notes, portfolio, markets, network and data feed settings, and your imported data files. Not in it: logos, downloaded market data and headlines, which OpenWick fetches again, and your own indicator files in the custom folder."))) +
      note(esc(loc("Your own data feed keys and alert secrets are in a backup too, so keep the folder private.")));
  };

  const body = () => {
    try {
      return `<div class="bk" data-bk>${inner()}</div>`;
    } catch (e) {
      console.warn("Backup settings:", e);
      return `<div class="bk" data-bk></div>`;
    }
  };

  const redraw = (reveal = false) => {
    const el = card?.querySelector("[data-bk]");
    if (!el) return;
    try {
      el.innerHTML = inner();
      if (reveal) el.querySelector(".bk-box")?.scrollIntoView({ block: "nearest" });
    } catch (e) {
      console.warn("Backup settings:", e);
    }
  };

  const load = async () => {
    try {
      s.cfg = await call("GET", "/api/backup");
    } catch {
      s.cfg = null;
    }
    s.loaded = true;
    redraw();
  };

  // A click right after typing the folder (Back up now, say) waits for that change to be saved.
  let saving = Promise.resolve();
  const save = (patch) => (saving = (async () => {
    try {
      s.cfg = await call("PUT", "/api/backup", patch);
      s.error = "";
    } catch (e) {
      s.error = errText(e);
    }
    redraw();
  })());

  const show = async (what, label) => {
    await saving;
    s.busy = "inspect";
    s.pickError = "";
    redraw();
    try {
      s.preview = { ...(await call("POST", "/api/backup/inspect", what)), label, what };
    } catch (e) {
      s.pickError = errText(e);
    }
    s.busy = "";
    redraw(true);
  };

  const wire = (c) => {
    card = c;
    card.addEventListener("change", (e) => {
      const t = e.target;
      if (t.matches("[data-bk-folder]")) save({ folder: t.value });
      else if (t.matches("[data-bk-auto]")) save({ auto: t.checked });
      else if (t.matches("[data-bk-keep]")) save({ keep: Number(t.value) });
      else if (t.matches("[data-bk-keys]")) s.keys = t.checked;
      else if (t.matches("[data-bk-input]")) {
        const f = t.files?.[0];
        t.value = "";
        if (!f) return;
        s.restoreOpen = true;
        s.preview = null;
        if (f.size > 140e6) {
          s.pickError = loc("This backup is too large to restore.");
          return redraw();
        }
        f.arrayBuffer().then((buf) => show({ data: toBase64(buf) }, f.name), () => {
          s.pickError = loc("This isn't an OpenWick backup file.");
          redraw();
        });
      }
    });
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target.matches?.("[data-bk-folder]")) {
        e.preventDefault();
        e.target.blur();
      }
    });
    card.addEventListener("click", async (e) => {
      const t = e.target;
      if (t.closest("[data-bk-pick]")) {
        const chosen = await window.openwickDesktop.pickFolder(s.cfg?.folder || undefined);
        if (chosen) save({ folder: chosen });
        return;
      }
      if (t.closest("[data-bk-run]")) {
        if (s.busy) return;
        s.busy = "run";
        redraw();
        try {
          await saving;
          await app?.flushSave?.();
          const r = await call("POST", "/api/backup/run");
          s.cfg = r;
          s.error = "";
          app?.toast?.(esc(loc("Backed up to {file}.", { file: r.made.file })));
        } catch (err) {
          s.error = errText(err);
          try {
            s.cfg = await call("GET", "/api/backup");
          } catch {
            /* keep what's shown */
          }
        }
        s.busy = "";
        return redraw();
      }
      if (t.closest("[data-bk-open]")) {
        s.restoreOpen = true;
        s.preview = null;
        s.pickError = "";
        return redraw(true);
      }
      if (t.closest("[data-bk-file], [data-bk-import]")) return card.querySelector("[data-bk-input]")?.click();
      if (t.closest("[data-bk-export]")) {
        if (s.busy) return;
        s.busy = "export";
        s.exportError = "";
        redraw();
        try {
          // A change still waiting on this page goes into the file.
          await app?.flushSave?.();
          const res = await fetch("/api/backup/export", { method: "POST", headers: { "Content-Type": "application/json", "x-ow": "1" }, body: JSON.stringify({ keys: s.keys, browser: browserKept() }) });
          if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
          const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") || "")?.[1] || "openwick.owbackup";
          download(name, await res.blob());
        } catch (err) {
          s.exportError = errText(err);
        }
        s.busy = "";
        return redraw();
      }
      const showBtn = t.closest("[data-bk-show]");
      if (showBtn) {
        const f = showBtn.dataset.bkShow;
        return show({ file: f }, fmtDate((s.cfg?.backups || []).find((b) => b.file === f)?.at) || f);
      }
      if (t.closest("[data-bk-back]")) {
        s.preview = null;
        s.restoreOpen = false;
        return redraw();
      }
      if (t.closest("[data-bk-restore]")) {
        if (s.busy || !s.preview) return;
        s.busy = "restore";
        redraw();
        try {
          // A change still waiting on this page goes into the backup made before the restore.
          await app?.flushSave?.();
          const r = await call("POST", "/api/backup/restore", s.preview.what);
          if (r?.browser) putBrowserKept(r.browser);
          app?.toast?.(esc(loc("Restored. Loading again…")));
          return reloadWithoutSaving(app);
        } catch (err) {
          s.pickError = errText(err);
          s.preview = null;
          s.busy = "";
          redraw();
        }
      }
    });
    load();
  };

  return { body, wire };
}
