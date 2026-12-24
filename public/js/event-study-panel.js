// "What happens next?": the second tab of the bottom panel, beside the Strategy tester. Pick a
// condition (a preset, or conditions built like the tester's) and where to look (this symbol, a
// watchlist or an index's members), and see what the price did 1, 5 and 20 bars after each time it
// held, next to every bar of the same symbols. public/lib/event-study.js does the maths; this
// module fetches the bars (a few at a time, with progress and a Cancel button) and shows the result.
import { api, esc, ticker } from "./api.js";
import { lang, loc, locx } from "./i18n.js";
import { PRESETS, PRESET_BY_ID, studyBars, eventStudy } from "../lib/event-study.js";
import { ruleHtml, bindRules, readRules, compileRules, defaultRule } from "./rules.js";
import { symbolsOf } from "./watchlist-io.js";
import { PICKS, countryCode, placeName } from "./country.js";
import { dayShift, stockId } from "../lib/markets.js";
import { isIntraday } from "../lib/series.js";

const PARALLEL = 4; // bars requested at once during a scan
const MAX_ROWS = 200; // cases listed (all of them count)
const KEY = "ow.eventStudy";
// The presets' names (public/lib/event-study.js), translated where they are shown.
locx("Fell {pct}% or more in one bar"); locx("Rose {pct}% or more in one bar");
locx("Opened {pct}% or more above the last close"); locx("Opened {pct}% or more below the last close");
locx("RSI (14) under 30"); locx("RSI (14) over 70"); locx("New 52-week high"); locx("New 52-week low");
locx("Big move (far larger than usual for the symbol)");
const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

function loadChoice() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}") || {};
  } catch {
    return {};
  }
}

export function initEventStudy(app, bottom, { buyRules = () => [], onTab = () => {} } = {}) {
  const saved = loadChoice();
  const S = {
    cond: PRESET_BY_ID[saved.cond] || saved.cond === "rules" ? saved.cond : "fall",
    pct: { ...Object.fromEntries(PRESETS.filter((p) => p.pct).map((p) => [p.id, p.pct])), ...(saved.pct || {}) },
    rules: Array.isArray(saved.rules) && saved.rules.length ? saved.rules : [defaultRule()],
    scope: saved.scope || "symbol",
    index: saved.index || {},
    result: null,
    job: null,
  };
  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ cond: S.cond, pct: S.pct, rules: S.rules, scope: S.scope, index: S.index }));
    } catch { /* storage off */ }
  };
  const $ = (s) => bottom.querySelector(s);

  // ---------- numbers ----------
  const pctFmt = new Intl.NumberFormat(lang, { style: "percent", minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero" });
  const shareFmt = new Intl.NumberFormat(lang, { style: "percent", maximumFractionDigits: 0 });
  const intFmt = new Intl.NumberFormat(lang);
  const pc = (v) => (v == null ? "—" : pctFmt.format(v / 100));
  const cls = (v) => (v == null || v === 0 ? "" : v > 0 ? "up" : "down");
  const when = (t, tf) => new Date(t * 1000).toLocaleString(lang, isIntraday(tf) ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" });
  const afterText = (h) => (h === 1 ? loc("After 1 bar") : loc("After {n} bars", { n: h }));

  // ---------- tabs in the panel's header ----------
  const title = document.getElementById("bottomTitle");
  const tabs = document.createElement("div");
  tabs.className = "es-tabs";
  tabs.innerHTML = `<button data-bm="tester">${loc("Strategy tester")}</button><button data-bm="events" title="${esc(loc("What the price did after a condition held, in the past"))}">${loc("What happens next?")}</button>`;
  title?.after(tabs);
  if (title) title.hidden = true;
  tabs.onclick = (e) => {
    const b = e.target.closest("[data-bm]");
    if (b) onTab(b.dataset.bm);
  };
  const syncTabs = (mode) => tabs.querySelectorAll("[data-bm]").forEach((b) => b.classList.toggle("active", b.dataset.bm === mode));

  // ---------- where to look ----------
  const lists = () => Object.keys(app.state.watchlists || {});
  const membersOf = {}; // country code -> promise of [{ name, members }]
  const indexList = (code) =>
    (membersOf[code] ||= (code === countryCode()
      ? import("./breadth.js").then((m) => m.indexMembers())
      : api.get(code === "IN" ? "/api/index-members" : `/api/index-members?country=${code}`)
    ).catch((e) => {
      delete membersOf[code];
      throw e;
    }));
  const slug = (name) => name.toUpperCase().replace(/[^A-Z0-9]+/g, "-");
  const symbolOf = (code, m) => (code === "IN" && !m.includes(":") ? stockId("IN", m) : m);

  function scopeHtml() {
    const sym = app.active?.cfg.symbol || "";
    const opt = (v, t) => `<option value="${esc(v)}"${S.scope === v ? " selected" : ""}>${esc(t)}</option>`;
    return `<select class="in" id="esScope">${opt("symbol", loc("This symbol ({symbol})", { symbol: ticker(sym) }))}${
      lists().length ? `<optgroup label="${esc(loc("Every symbol of a watchlist"))}">${lists().map((n) => opt(`wl:${n}`, n)).join("")}</optgroup>` : ""
    }<optgroup label="${esc(loc("Every stock of an index"))}">${PICKS.map((c) => opt(`ix:${c.code}`, placeName(c))).join("")}</optgroup></select><select class="in" id="esIndex" hidden></select>`;
  }
  async function fillIndex() {
    const sel = $("#esIndex");
    if (!sel) return;
    if (!S.scope.startsWith("ix:")) return (sel.hidden = true);
    const code = S.scope.slice(3);
    sel.hidden = false;
    sel.innerHTML = `<option>${esc(loc("Loading…"))}</option>`;
    try {
      const list = (await indexList(code)).filter((x) => x.members?.length);
      if (S.scope !== `ix:${code}`) return;
      sel.innerHTML = list.map((x) => `<option value="${esc(slug(x.name))}"${S.index[code] === slug(x.name) ? " selected" : ""}>${esc(loc("{name} ({n} stocks)", { name: x.name, n: x.members.length }))}</option>`).join("");
    } catch (e) {
      sel.innerHTML = `<option>${esc(loc("Index lists unavailable: {error}", { error: e.message }))}</option>`;
    }
  }
  // The symbols of the picked scope, and its name.
  async function scopeSymbols() {
    const p = app.active;
    if (S.scope === "symbol") return { symbols: [p.cfg.symbol], label: ticker(p.cfg.symbol), single: true };
    if (S.scope.startsWith("wl:")) {
      const name = S.scope.slice(3);
      return { symbols: [...new Set(symbolsOf(app.state.watchlists?.[name] || []))], label: name };
    }
    const code = S.scope.slice(3);
    const list = (await indexList(code)).filter((x) => x.members?.length);
    const pick = $("#esIndex")?.value || S.index[code];
    const ix = list.find((x) => slug(x.name) === pick) || list[0];
    if (!ix) return { symbols: [], label: "" };
    return { symbols: [...new Set(ix.members.map((m) => symbolOf(code, m)))], label: ix.name };
  }

  // ---------- the condition ----------
  function readCond() {
    if (S.cond === "rules") {
      S.rules = readRules($("#esRules"));
      const c = compileRules({ rules: S.rules });
      return { rules: c.rules, indicators: c.indicators };
    }
    return { preset: S.cond, pct: S.pct[S.cond] };
  }
  const condText = (c = S.cond) => (c === "rules" ? loc("My own conditions") : loc(PRESET_BY_ID[c].label, { pct: intFmt.format(S.pct[c] ?? PRESET_BY_ID[c].pct ?? 0) }));

  // ---------- panel ----------
  function render() {
    const preset = PRESET_BY_ID[S.cond];
    const running = !!S.job;
    bottom.innerHTML = `<div class="tester es"><div class="left">
      <p class="hint-text">${loc("Find every past bar where a condition held, and see what the price did over the next 1, 5 and 20 bars.")}</p>
      <h4>${loc("When")}</h4>
      <div class="row-flex"><select class="in" id="esCond"><optgroup label="${esc(loc("Presets"))}">${PRESETS.map((p) => `<option value="${p.id}"${S.cond === p.id ? " selected" : ""}>${esc(condText(p.id))}</option>`).join("")}</optgroup><option value="rules"${S.cond === "rules" ? " selected" : ""}>${esc(loc("My own conditions"))}</option></select>${
        preset?.pct ? `<label class="es-size" title="${esc(loc("Size of the move, in percent"))}"><input class="in" id="esPct" type="number" min="0.1" step="0.5" value="${S.pct[S.cond]}"><span>%</span></label>` : ""
      }</div>
      ${S.cond === "rules" ? `<p class="hint-text">${loc("All of these must be true on a bar's close.")}</p><div class="rules" id="esRules">${S.rules.map(ruleHtml).join("")}</div><div class="row-flex"><button class="btn small" id="esAdd">${loc("+ Condition")}</button><button class="btn small" id="esBuy">${loc("Use the tester's buy conditions")}</button></div>` : ""}
      <h4>${loc("Look at")}</h4>
      <div class="row-flex">${scopeHtml()}</div>
      <div class="row-flex es-run"><button class="btn ${running ? "" : "primary"}" id="esRun">${running ? loc("Cancel") : loc("Run")}</button><span class="hint-text" id="esProg"></span></div>
      <p class="hint-text">${loc("Uses the active chart's timeframe ({tf}). Each symbol's moves are in its own currency.", { tf: esc(app.active?.cfg.tf || "") })}</p>
    </div><div class="right" id="esOut"></div></div>`;
    $("#esCond").onchange = (e) => {
      if (S.cond === "rules") S.rules = readRules($("#esRules"));
      S.cond = e.target.value;
      save();
      render();
    };
    const pctIn = $("#esPct");
    if (pctIn)
      pctIn.onchange = () => {
        const v = Number(pctIn.value);
        if (v > 0) S.pct[S.cond] = v;
        save();
        const o = $(`#esCond option[value="${S.cond}"]`);
        if (o) o.textContent = condText();
      };
    if (S.cond === "rules") {
      bindRules($("#esRules"), () => {
        S.rules = readRules($("#esRules"));
        save();
      });
      $("#esAdd").onclick = () => $("#esRules").insertAdjacentHTML("beforeend", ruleHtml(defaultRule()));
      $("#esBuy").onclick = () => {
        const r = buyRules();
        if (!r.length) return app.toast(loc("The Strategy tester has no buy conditions yet."));
        S.rules = structuredClone(r);
        save();
        render();
      };
    }
    // The chart's symbol can change while the panel is open.
    $("#esScope").onfocus = () => {
      const o = $('#esScope option[value="symbol"]');
      if (o) o.textContent = loc("This symbol ({symbol})", { symbol: ticker(app.active?.cfg.symbol || "") });
    };
    $("#esScope").onchange = (e) => {
      S.scope = e.target.value;
      save();
      fillIndex();
    };
    $("#esIndex").onchange = (e) => {
      S.index[S.scope.slice(3)] = e.target.value;
      save();
    };
    fillIndex();
    $("#esRun").onclick = () => (S.job ? cancel() : run());
    if (S.job) progress();
    showResult();
  }

  function progress() {
    const el = $("#esProg"), j = S.job;
    if (el && j) el.textContent = loc("Loading {n} of {of} symbols…", { n: intFmt.format(j.done), of: intFmt.format(j.total) });
  }
  function cancel() {
    if (S.job) S.job.cancelled = true;
  }

  async function run() {
    const p = app.active;
    if (!p?.bars.length || p.replay?.index < 0) return app.toast(loc("The active chart has no data yet."), "err");
    let cond;
    try {
      cond = readCond();
    } catch (e) {
      return app.toast(e.message, "err");
    }
    if (cond.rules && !cond.rules.length) return app.toast(loc("Add at least one condition."), "err");
    save();
    const tf = p.cfg.tf;
    let scope;
    try {
      scope = await scopeSymbols();
    } catch (e) {
      return app.toast(e.message, "err");
    }
    if (!scope.symbols.length) return app.toast(loc("There are no symbols to look at."), "err");
    const base = { cond: condText(), tf, label: scope.label, single: !!scope.single };
    // One symbol: the active chart's own bars (only up to the replayed bar during replay).
    if (scope.single) {
      const bars = p.replay ? p.bars.slice(0, p.replay.index + 1) : p.bars.slice();
      bars.dayShift = dayShift(p.cfg.symbol, isIntraday(tf));
      try {
        S.result = { ...base, symbol: p.cfg.symbol, ...eventStudy([{ symbol: p.cfg.symbol, bars }], cond), total: 1, failed: 0 };
      } catch (e) {
        return app.toast(e.message, "err");
      }
      markChart(p.cfg.symbol, tf, S.result.cases);
      p.render(false);
      return render();
    }
    // A list: fetch each symbol's bars, a few at a time; keep only each one's study, not its bars.
    const job = (S.job = { cancelled: false, done: 0, total: scope.symbols.length, parts: [], failed: 0, error: null });
    render();
    const limit = app.settings.bars || 3000;
    let next = 0;
    const worker = async () => {
      while (!job.cancelled && next < scope.symbols.length) {
        const sym = scope.symbols[next++];
        try {
          const r = await api.candles(sym, tf, limit);
          if (job.cancelled) break;
          const bars = r.candles || [];
          bars.dayShift = dayShift(r.symbol || sym, isIntraday(tf));
          if (bars.length) job.parts.push({ symbol: r.symbol || sym, study: studyBars(bars, cond), barCount: bars.length });
          else job.failed++;
        } catch (e) {
          job.failed++;
          job.error ||= e.message;
        }
        job.done++;
        if (S.job === job) progress();
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, scope.symbols.length) }, worker));
    if (S.job !== job) return;
    S.job = null;
    if (!job.parts.length && !job.cancelled) {
      render();
      return app.toast(loc("No bars came back: {error}", { error: job.error || "—" }), "err");
    }
    S.result = { ...eventStudy(job.parts, cond), ...base, total: job.total, done: job.done, failed: job.failed, stopped: job.cancelled };
    render();
  }

  // Case marks on the active chart; they show only on that symbol and timeframe (chart.js `for`).
  function markChart(symbol, tf, cases) {
    const p = app.active;
    if (!p) return;
    const color = css("--accent");
    p.extraMarkers = cases.filter((c) => c.symbol === symbol).map((c) => ({ time: c.time, position: "belowBar", shape: "circle", color, size: 0.6, for: `${symbol} ${tf}` }));
  }

  function showResult() {
    const out = $("#esOut");
    if (!out) return;
    const r = S.result;
    if (!r) {
      out.innerHTML = `<div class="hint-text">${loc("Pick a condition and where to look, then press <b>Run</b>.")}</div><div class="hint-text">${loc("Past results don't predict what comes next.")}</div>`;
      return;
    }
    const measured = Math.max(0, ...r.horizons.map((h) => r.held[h].n));
    const row = (name, s, any) => `<tr class="${any ? "es-any" : ""}"><td class="l">${name}</td><td>${intFmt.format(s.n)}</td><td class="${cls(s.median)}">${pc(s.median)}</td><td class="${cls(s.mean)}">${pc(s.mean)}</td><td>${s.upPct == null ? "—" : shareFmt.format(s.upPct / 100)}</td><td>${s.n ? `${pc(s.q1)} … ${pc(s.q3)}` : "—"}</td><td class="${cls(s.min)}">${pc(s.min)}</td><td class="${cls(s.max)}">${pc(s.max)}</td></tr>`;
    const table = `<table class="t es-t"><thead><tr><th class="l"></th><th>${loc("Cases")}</th><th>${loc("Median")}</th><th>${loc("Average")}</th><th>${loc("Share up")}</th><th title="${esc(loc("The middle half of the moves: from the lowest quarter's top to the highest quarter's bottom"))}">${loc("Middle half")}</th><th>${loc("Worst")}</th><th>${loc("Best")}</th></tr></thead><tbody>${r.horizons
      .map((h) => `<tr class="es-grp"><td class="l" colspan="8">${afterText(h)}</td></tr>${row(loc("When it held"), r.held[h], false)}${row(loc("Any bar"), r.any[h], true)}`)
      .join("")}</tbody></table>`;
    const warn = !r.cases.length
      ? `<div class="es-warn">${loc("The condition never held in these bars.")}</div>`
      : r.few
        ? `<div class="es-warn">${loc("Only {n} cases. That is too few to tell much from: a handful of moves can swing these numbers.", { n: intFmt.format(measured) })}</div>`
        : "";
    const notes = [
      loc("Each move runs from the close of the bar where the condition held to the close 1, 5 and 20 bars later. A case without that many bars after it is left out of that row."),
      r.repeats
        ? loc("{n} repeats within {w} bars of a counted case were not counted again, so one move counts once.", { n: intFmt.format(r.repeats), w: r.window })
        : loc("A repeat within {w} bars of a counted case is not counted again, so one move counts once.", { w: r.window }),
      loc("Any bar: the same moves from every bar of the same symbols, for comparison."),
      r.failed ? loc("{n} of {of} symbols had no bars and were left out.", { n: intFmt.format(r.failed), of: intFmt.format(r.total) }) : "",
      r.stopped ? loc("Stopped after {n} of {of} symbols.", { n: intFmt.format(r.done), of: intFmt.format(r.total) }) : "",
    ].filter(Boolean);
    const list = r.cases.slice(0, MAX_ROWS);
    const cases = r.cases.length
      ? `<h4>${loc("Cases")} <span class="hint-text">${r.cases.length > MAX_ROWS ? loc("the newest {n} of {of}", { n: MAX_ROWS, of: intFmt.format(r.cases.length) }) : loc("newest first")}${r.single ? ` · ${loc("marked on the chart")}` : ` · ${loc("click one to open its chart")}`}</span></h4>
      <div class="es-scroll"><table class="t es-cases"><thead><tr>${r.single ? "" : `<th class="l">${loc("Symbol")}</th>`}<th class="l">${loc("Date")}</th>${r.horizons.map((h) => `<th>${afterText(h)}</th>`).join("")}</tr></thead><tbody>${list
        .map((c, i) => `<tr data-i="${i}">${r.single ? "" : `<td class="l"><b>${esc(ticker(c.symbol))}</b></td>`}<td class="l">${esc(when(c.time, r.tf))}</td>${r.horizons.map((h) => `<td class="${cls(c.moves[h])}">${pc(c.moves[h])}</td>`).join("")}</tr>`)
        .join("")}</tbody></table></div>`
      : "";
    out.innerHTML = `<div class="row-flex"><b>${esc(r.label)} · ${esc(r.tf)}</b><span class="hint-text">${esc(r.cond)} · ${r.single ? loc("{n} bars", { n: intFmt.format(r.bars) }) : loc("{n} symbols · {bars} bars", { n: intFmt.format(r.symbols), bars: intFmt.format(r.bars) })}</span><span class="spacer"></span>${r.single && r.cases.length ? `<button class="btn small" id="esClear">${loc("Clear chart marks")}</button>` : ""}</div>
      ${warn}<div class="es-scroll">${table}</div>
      <div class="es-notes">${notes.map((n) => `<p class="hint-text">${n}</p>`).join("")}<p class="hint-text es-past">${loc("Past results don't predict what comes next.")}</p></div>
      ${cases}`;
    const clear = $("#esClear");
    if (clear)
      clear.onclick = () => {
        app.active.extraMarkers = [];
        app.active.render(false);
      };
    out.querySelector(".es-cases tbody")?.addEventListener("click", (e) => {
      const tr = e.target.closest("tr[data-i]");
      const c = tr && r.cases[Number(tr.dataset.i)];
      if (!c) return;
      const p = app.active;
      if (r.single || c.symbol === p?.cfg.symbol) return scrollTo(p, c.time);
      // Open that symbol's chart with its cases marked.
      markChart(c.symbol, r.tf, r.cases);
      app.setSymbol(c.symbol);
    });
  }
  // The chart around one case.
  function scrollTo(p, t) {
    if (!p?.chart) return;
    const bars = p.shown?.length ? p.shown : p.bars;
    let i = bars.findIndex((b) => b.time >= t);
    if (i < 0) i = bars.length - 1;
    p.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, i - 60), to: i + 40 });
  }

  return { render, syncTabs };
}
