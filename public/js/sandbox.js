// Community scripts run here, sealed off: each in a worker of its own, which loses every way to reach
// the network, storage or other pages before the script's code runs. The script gets the chart's bars
// and its inputs and gives back its lines and markers; it never sees your portfolio, journal, alerts
// or settings, and can't send anything anywhere.
//
// How it holds:
// - The worker is a module made of three parts: our start (which loads the indicator helpers `ta` and
//   then deletes fetch, XMLHttpRequest, WebSocket, EventSource, workers, channels, storage, fonts,
//   navigator and the like from the worker's global object and every prototype it inherits from), the
//   script with its `export default` turned into a constant, and our end (which registers it and
//   answers requests). Our start runs before any line of the script.
// - The page's Content Security Policy (server.js) carries over to the worker: no eval, no
//   new Function, no WebAssembly, and scripts only from OpenWick itself.
// - The one thing that can't be deleted, `import()`, is refused before the worker is made: the code
//   may not contain the word import (public/lib/script-check.js), and the server refuses requests for
//   /api that are loads of a script or worker.
// - A script that runs for more than RUN_LIMIT_MS is stopped, and its worker thrown away.
// - What comes back is checked: only the declared outputs, as numbers, and markers and colours in a
//   plain form. Names and labels are cleaned of markup.
//
// The chart computes indicators synchronously, so a sandboxed indicator's calc() answers from a cache
// and asks the worker in the background; when the answer comes, onReady listeners redraw the charts.
import { scriptProblems, cleanText, RESERVED } from "../lib/script-check.js";
import { locx } from "./i18n.js";

export const RUN_LIMIT_MS = 5000;
const LOAD_LIMIT_MS = 5000;
const CACHE_SIZE = 12;

const KILL = [
  "fetch", "XMLHttpRequest", "WebSocket", "WebSocketStream", "WebTransport", "EventSource",
  "importScripts", "Worker", "SharedWorker", "ServiceWorker", "BroadcastChannel", "MessageChannel", "MessagePort",
  "indexedDB", "IDBFactory", "caches", "CacheStorage", "cookieStore", "CookieStore",
  "Request", "Response", "Headers", "FormData", "Blob", "File", "FileReader", "FileReaderSync", "URL", "URLSearchParams",
  "FontFace", "fonts", "navigator", "location", "Notification", "StorageManager", "LockManager",
  "postMessage", "addEventListener", "removeEventListener", "onmessage", "onmessageerror",
];

// The worker's source for a script (already checked with scriptProblems).
export function workerSource(code, libUrl) {
  const body = code.replace(/\bexport\s+default\b/, `const ${RESERVED}script =`);
  return `import { previewIndicator as ${RESERVED}register, compute as ${RESERVED}compute } from ${JSON.stringify(libUrl)};
const ${RESERVED}send = self.postMessage.bind(self);
let ${RESERVED}def = null, ${RESERVED}bad = null;
self.addEventListener("message", (e) => {
  const m = e.data || {};
  if (!m.job) return;
  try {
    if (${RESERVED}bad) throw new Error(${RESERVED}bad);
    ${RESERVED}send({ job: m.job, result: ${RESERVED}compute("sandboxed", m.bars, m.params) });
  } catch (err) {
    ${RESERVED}send({ job: m.job, error: String((err && err.message) || err) });
  }
});
(() => {
  const own = Object.prototype.hasOwnProperty;
  for (const n of ${JSON.stringify(KILL)})
    for (let o = self; o && o !== Object.prototype; o = Object.getPrototypeOf(o)) {
      if (!own.call(o, n)) continue;
      try { delete o[n]; } catch {}
      if (own.call(o, n)) try { Object.defineProperty(o, n, { value: undefined, writable: false, configurable: false }); } catch {}
    }
})();
${body}
;try {
  ${RESERVED}def = ${RESERVED}register({ ...${RESERVED}script, id: "sandboxed" });
} catch (err) {
  ${RESERVED}bad = String((err && err.message) || err);
}
${RESERVED}send({ ready: true, error: ${RESERVED}bad, meta: ${RESERVED}def && JSON.parse(JSON.stringify({
  name: ${RESERVED}def.name, overlay: ${RESERVED}def.overlay, inputs: ${RESERVED}def.inputs, outputs: ${RESERVED}def.outputs,
  levels: ${RESERVED}def.levels, scaleRange: ${RESERVED}def.scaleRange, strategy: ${RESERVED}def.strategy,
})) });
`;
}

// ---------- what comes back ----------
const COLOR = /^(#[0-9a-f]{3,8}|rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+\s*(,\s*[\d.]+\s*)?\))$/i;
const color = (c, dflt = null) => (typeof c === "string" && COLOR.test(c.trim()) ? c.trim() : dflt);
const num = (v) => (typeof v === "number" ? v : v == null ? NaN : Number(v));
const POSITIONS = new Set(["aboveBar", "belowBar", "inBar"]);
const SHAPES = new Set(["arrowUp", "arrowDown", "circle", "square"]);
const INPUT_TYPES = new Set(["int", "float", "select", "source", "time", "bool"]);

// The script's description of itself, kept to plain values the chart understands.
export function cleanMeta(m) {
  if (!m || typeof m !== "object") throw new Error(locx("The script didn't describe itself."));
  const inputs = (Array.isArray(m.inputs) ? m.inputs : []).slice(0, 30).filter((i) => i && /^[A-Za-z_]\w{0,39}$/.test(i.key) && INPUT_TYPES.has(i.type)).map((i) => ({
    key: i.key,
    label: cleanText(i.label || i.key, 40),
    type: i.type,
    default: ["int", "float", "time"].includes(i.type) ? num(i.default) : i.type === "bool" ? Boolean(i.default) : cleanText(i.default, 40),
    ...(Number.isFinite(i.min) ? { min: i.min } : {}),
    ...(Number.isFinite(i.max) ? { max: i.max } : {}),
    ...(Number.isFinite(i.step) ? { step: i.step } : {}),
    ...(Array.isArray(i.options) ? { options: i.options.slice(0, 30).map((o) => cleanText(o, 40)) } : {}),
  }));
  const outputs = (Array.isArray(m.outputs) ? m.outputs : []).slice(0, 20).filter((o) => o && /^[A-Za-z_]\w{0,39}$/.test(o.key) && o.key !== "markers").map((o) => ({
    key: o.key,
    label: cleanText(o.label || o.key, 40),
    kind: o.kind === "histogram" ? "histogram" : "line",
    color: color(o.color, "#ff9800"),
    ...(Number.isFinite(o.lineWidth) ? { lineWidth: Math.max(1, Math.min(4, o.lineWidth)) } : {}),
    ...(o.step ? { step: true } : {}),
    ...(o.dots ? { dots: true } : {}),
    ...(o.hidden ? { hidden: true } : {}),
  }));
  if (!outputs.length) throw new Error(locx("The script has no outputs."));
  const strategy = m.strategy && typeof m.strategy === "object"
    ? Object.fromEntries(Object.entries(m.strategy).filter(([, v]) => typeof v === "number" || typeof v === "boolean" || typeof v === "string").map(([k, v]) => [k, typeof v === "string" ? cleanText(v, 20) : v]))
    : undefined;
  return {
    name: cleanText(m.name, 60) || "Community script",
    overlay: m.overlay !== false,
    inputs,
    outputs,
    ...(Array.isArray(m.levels) ? { levels: m.levels.filter(Number.isFinite).slice(0, 10) } : {}),
    ...(Array.isArray(m.scaleRange) && m.scaleRange.length === 2 && m.scaleRange.every(Number.isFinite) ? { scaleRange: m.scaleRange } : {}),
    ...(strategy ? { strategy } : {}),
  };
}

// A result from the worker, for `n` bars: the declared outputs as numbers, and markers, bar colours
// and histogram colours in a plain form. Anything else is dropped.
export function cleanResult(r, meta, n) {
  if (!r || typeof r !== "object") throw new Error(locx("calc() must return an object with one array per output."));
  const max = n + 500;
  const out = {};
  const keys = [...meta.outputs.map((o) => o.key), ...(meta.strategy ? ["position"] : [])];
  for (const k of keys) if (Array.isArray(r[k])) out[k] = r[k].slice(0, max).map(num);
  if (Array.isArray(r.markers))
    out.markers = r.markers.slice(0, 5000).filter((m) => m && Number.isFinite(m.time)).map((m) => ({
      time: m.time,
      position: POSITIONS.has(m.position) ? m.position : "aboveBar",
      shape: SHAPES.has(m.shape) ? m.shape : "circle",
      color: color(m.color, "#8c8c8c"),
      ...(m.text != null ? { text: cleanText(m.text, 24) } : {}),
    }));
  if (Array.isArray(r.barColors)) out.barColors = r.barColors.slice(0, max).map((c) => color(c));
  if (Array.isArray(r.colors)) out.colors = r.colors.slice(0, max).map((c) => color(c));
  return out;
}

// A question's key: the bars' fingerprint (which series, by its first bar; how far it goes; its last
// bar's values) and the plain inputs.
const plainParams = (params) => Object.fromEntries(Object.entries(params || {}).filter(([, v]) => v == null || ["number", "string", "boolean"].includes(typeof v)));
export function questionKey(bars, params) {
  const a = bars[0], z = bars.at(-1);
  const b = a ? `${bars.length}:${a.time}:${z.time}:${z.open}:${z.high}:${z.low}:${z.close}:${z.volume}` : "0";
  return `${b}|${JSON.stringify(plainParams(params))}`;
}

// ---------- one script ----------
// `code` has passed scriptProblems. `libUrl`: the absolute URL of public/lib/indicators.js.
export class SandboxedScript {
  constructor(code, { libUrl, onResult = () => {} } = {}) {
    this.code = code;
    this.libUrl = libUrl;
    this.onResult = onResult;
    this.cache = new Map(); // key -> result
    this.waiting = new Map(); // job -> { key, n, resolve, timer }
    this.queued = new Map(); // key -> { bars, params } not sent yet (one job at a time)
    this.jobNo = 0;
    this.dead = null; // why it stopped, once it has
    this.meta = null;
    this.latest = null; // { first, n, result }: shown while a new answer is on its way
    this.waiters = new Set(); // run() calls waiting for any answer
  }
  changed() {
    for (const w of [...this.waiters]) w();
    this.onResult();
  }
  // Resolves at the next answer (or stop).
  whenChanged() {
    return new Promise((res) => {
      const w = () => {
        this.waiters.delete(w);
        res();
      };
      this.waiters.add(w);
    });
  }

  // Starts the worker and resolves with the script's cleaned description (or rejects).
  start() {
    if (this.ready) return this.ready;
    const problems = scriptProblems(this.code);
    if (problems.length) return (this.ready = Promise.reject(new Error(problems.join(" "))));
    this.ready = new Promise((resolve, reject) => {
      let url;
      try {
        url = URL.createObjectURL(new Blob([workerSource(this.code, this.libUrl)], { type: "text/javascript" }));
        this.worker = new Worker(url, { type: "module", name: "community-script" });
      } catch (e) {
        return reject(e);
      }
      const timer = setTimeout(() => {
        this.stop(locx("It took longer than 5 seconds to load."));
        reject(new Error(this.dead));
      }, LOAD_LIMIT_MS);
      this.worker.onmessage = (e) => {
        const m = e.data || {};
        if (m.ready && !this.meta && !this.dead) {
          clearTimeout(timer);
          URL.revokeObjectURL(url);
          try {
            if (m.error) throw new Error(m.error);
            this.meta = cleanMeta(m.meta);
            resolve(this.meta);
          } catch (err) {
            this.stop(err.message);
            reject(err);
          }
          return;
        }
        if (m.job) this.answer(m);
      };
      this.worker.onerror = (e) => {
        e.preventDefault?.();
        clearTimeout(timer);
        const why = e.message ? String(e.message).replace(/^Uncaught\s+/, "") : locx("The script failed to load.");
        this.stop(why);
        reject(new Error(why));
      };
    });
    return this.ready;
  }

  stop(why) {
    if (this.dead) return;
    this.dead = why;
    try {
      this.worker?.terminate();
    } catch {
      /* gone */
    }
    for (const w of this.waiting.values()) clearTimeout(w.timer);
    this.waiting.clear();
    this.queued.clear();
    this.changed();
  }

  answer(m) {
    const w = this.waiting.get(m.job);
    if (!w) return; // not a question we asked
    this.waiting.delete(m.job);
    clearTimeout(w.timer);
    let res;
    try {
      if (m.error) throw new Error(m.error);
      res = cleanResult(m.result, this.meta, w.n);
    } catch (err) {
      res = { error: err.message };
    }
    this.remember(w.key, res, w.first, w.n);
    this.next();
    this.changed();
  }

  remember(key, res, first, n) {
    this.cache.set(key, res);
    while (this.cache.size > CACHE_SIZE) this.cache.delete(this.cache.keys().next().value);
    if (!res.error) this.latest = { first, n, result: res };
  }

  // Sends the next queued request, if nothing is running. One at a time: a slow script can't pile up.
  next() {
    if (this.waiting.size || this.dead || !this.meta) return;
    const [key, q] = this.queued.entries().next().value || [];
    if (!key) return;
    this.queued.delete(key);
    const job = ++this.jobNo;
    const timer = setTimeout(() => this.stop(locx("It ran for more than 5 seconds, so it was stopped.")), RUN_LIMIT_MS);
    this.waiting.set(job, { key, n: q.bars.length, first: q.bars[0]?.time, timer });
    try {
      this.worker.postMessage({ job, bars: q.bars, params: q.params });
    } catch (err) {
      clearTimeout(timer);
      this.waiting.delete(job);
      this.remember(key, { error: err.message });
    }
  }

  // The chart's synchronous question: the answer if known; else the last answer for the same series
  // while the new one is worked out (a live bar), or { pending } (a new symbol or timeframe).
  calc(bars, params) {
    if (this.dead) return { error: this.dead };
    if (!this.meta) return { pending: true };
    const key = questionKey(bars, params);
    const hit = this.cache.get(key);
    if (hit) return hit;
    const asked = [...this.waiting.values()].some((w) => w.key === key) || this.queued.has(key);
    if (!asked) {
      // Only the newest question matters: older ones waiting to be sent are dropped.
      this.queued.clear();
      this.queued.set(key, { bars: bars.map((b) => ({ time: b.time, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume })), params: plainParams(params) });
      this.next();
    }
    const l = this.latest;
    if (l && l.first === bars[0]?.time && Math.abs(l.n - bars.length) <= 2) return l.result;
    return { pending: true };
  }

  // The same, waiting for the answer (the strategy tester and the script's preview).
  async run(bars, params) {
    await this.start();
    const key = questionKey(bars, params);
    for (;;) {
      const r = this.calc(bars, params);
      if (r.error || this.cache.has(key)) return r;
      await new Promise((res) => {
        const w = () => {
          this.waiters.delete(w);
          res();
        };
        this.waiters.add(w);
      });
    }
  }
}
