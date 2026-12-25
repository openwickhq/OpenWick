// Sharing with the community library, and taking from it:
//   - publishScript: from the Script editor. Checks the script as the library will (the format, then a
//     run in the sandbox on the active chart), then opens GitHub's form in the browser, filled in.
//     Nothing is sent from OpenWick: you look over the form and submit it yourself.
//   - makeItMine: a library script copied into your custom folder, after you've read it. There it
//     runs with your own scripts' full access, so it works in alerts, and library updates leave it be.
//   - likeUrl / reportUrl: likes are thumbs-up reactions on a script's GitHub issue; a report opens
//     the library's report form for that script.
// The forms (publish.yml, report.yml) and their field ids are part of the library's repository.
import { api, esc, ticker } from "./api.js";
import { loc } from "./i18n.js";
import { ask } from "./dialog.js";
import { SandboxedScript } from "./sandbox.js";
import { scriptProblems, cleanText } from "../lib/script-check.js";
import { LIB_REPO, publishUrl, leadingComment, freeFile } from "../lib/community-links.js";

export { likeUrl, reportUrl } from "../lib/community-links.js";

// The checks the library runs, here first: the format, then a run in the sandbox on the active
// chart. Returns { meta, where } or throws with what to fix.
export async function checkForLibrary(app, code) {
  const problems = scriptProblems(code);
  if (problems.length) throw new Error(problems.map((p) => loc(p)).join(" "));
  const pane = app.active;
  const bars = pane?.bars?.slice(-2000) || [];
  if (!bars.length) throw new Error(loc("The active chart has no bars yet."));
  const box = new SandboxedScript(code, { libUrl: new URL("/lib/indicators.js", location.href).href });
  try {
    const meta = await box.start();
    const res = await box.run(bars, Object.fromEntries(meta.inputs.map((i) => [i.key, i.default])));
    if (res.error) throw new Error(loc(res.error));
    if (meta.strategy && !Array.isArray(res.position)) throw new Error(loc("A strategy's calc() must return `position`: 1 long, 0 flat or -1 short for each bar."));
    return { meta, where: `${app.panels?.labelOf?.(pane.cfg.symbol) || ticker(pane.cfg.symbol).replace(/\.(NS|BO)$/, "")} · ${pane.cfg.tf}` };
  } finally {
    box.stop("Check done.");
  }
}

export async function publishScript(app, code) {
  let checked;
  try {
    checked = await checkForLibrary(app, code);
  } catch (e) {
    return app.modal(loc("Publish to the community"), `<div class="pad pub"><p><b>${loc("It needs a change before it can be published.")}</b></p><pre class="pub-err">${esc(e.message)}</pre><p class="hint-text">${loc("Fix it in the editor, then publish again.")}</p></div>`);
  }
  const { meta, where } = checked;
  const card = app.modal(
    loc("Publish to the community"),
    `<div class="pad pub">
      <p class="pub-ok">${esc(loc("It passed the library's format check and ran in the sandbox on {chart}.", { chart: where }))}</p>
      <label class="field">${loc("Name")}<input id="pubName" maxlength="60" value="${esc(cleanText(meta.name, 60))}"></label>
      <label class="field">${loc("Description")}<textarea id="pubDesc" rows="4" maxlength="600" placeholder="${loc("What it shows or trades, and how to read it")}">${esc(cleanText(withoutCopyNote(leadingComment(code)), 600, { lines: true }))}</textarea></label>
      <label class="field">${loc("Tags")}<input id="pubTags" maxlength="120" placeholder="${loc("Up to 6, such as trend, momentum")}"></label>
      <p class="hint-text">${loc("GitHub opens in your browser with this form filled in. You need a GitHub account: look it over and submit it. The script is published under the MIT License with your GitHub name as its author, and the library checks it again before listing it. OpenWick sends nothing itself.")}</p>
    </div>`,
    { foot: `<button class="btn" data-close-pub>${loc("Cancel")}</button><button class="btn primary" id="pubGo">${loc("Open GitHub")}</button>` },
  );
  card.querySelector("[data-close-pub]").onclick = () => app.closeModal();
  card.querySelector("#pubGo").onclick = async () => {
    const name = cleanText(card.querySelector("#pubName").value, 60);
    if (!name) return card.querySelector("#pubName").focus();
    const tags = card.querySelector("#pubTags").value.split(/[,\s]+/).map((t) => cleanText(t, 20).toLowerCase()).filter(Boolean).slice(0, 6).join(", ");
    const { url, codeIncluded } = publishUrl({ name, description: cleanText(card.querySelector("#pubDesc").value, 600, { lines: true }), tags, code });
    if (!codeIncluded) {
      try {
        await navigator.clipboard.writeText(code);
      } catch {
        return app.toast(loc("The code is too long to fill in, and it couldn't be copied. Copy it from the editor and paste it into the Code box on GitHub."), "err");
      }
    }
    window.open(url, "_blank", "noopener");
    app.closeModal();
    app.toast(codeIncluded ? loc("GitHub opened with the form filled in. Submit it there.") : loc("GitHub opened. The code is too long to fill in, so it's on your clipboard: paste it into the Code box."));
  };
}

// The two lines "Make it mine" puts at the top of a copy say where it came from; they aren't a
// description of what it does.
const withoutCopyNote = (text) =>
  String(text || "")
    .split("\n")
    .filter((l) => !/^\s*(From the OpenWick community library: |Copied on \d{4}-\d{2}-\d{2}\. It runs with full access now)/.test(l))
    .join("\n")
    .trim();

export async function makeItMine(app, d) {
  let files = [];
  try {
    files = (await api.get("/api/custom")).map((c) => c.file);
  } catch {}
  const file = freeFile(d.id, files);
  if (!(await ask(loc("Make {name} your own? A copy goes into your custom folder as {file}. There it runs with the same full access as the scripts you write, can be used in alerts, and no longer changes with the library's updates. Read its code first, and do this only if you trust it.", { name: d.name, file }), { ok: loc("Make it mine") }))) return null;
  const now = new Date();
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const head = `// From the OpenWick community library: ${d.name}${d.author ? ` by ${d.author}` : ""}, version ${d.version || 1} (${LIB_REPO}).\n// Copied on ${date}. It runs with full access now; the library's updates don't change it.\n`;
  const r = await api.post("/api/custom", { name: file.replace(/\.js$/, ""), code: head + d.code });
  const loaded = await app.importCustom(r.file);
  if (!loaded) throw new Error(loc("Saved, but the chart couldn't load it."));
  app.closeModal();
  app.panels.openEditor(false, { file: r.file });
  app.toast(loc("Copied to My scripts as {file}", { file: esc(r.file) }));
  return r.file;
}
