// Checks on a community script's code before it is stored or run (lib/community.js on the server,
// public/js/sandbox.js in the app, and the community library's own publishing check). They keep the
// code to the plain format of docs/custom-indicators.md, so the sandbox can run it with nothing else
// loaded: one `export default { … }`, no `import` of any kind (static or `import()`), and a size limit.
// The sandbox (sandbox.js) is what keeps a script away from the network and your data; this check
// closes the one door it can't shut at run time, loading more code.

export const MAX_SCRIPT_BYTES = 200_000;
// Names the sandbox uses around the script; a script may not use them.
export const RESERVED = "__ow_";

// The problems with `code`, as short sentences; an empty list means it can run in the sandbox.
export function scriptProblems(code) {
  const out = [];
  if (typeof code !== "string" || !code.trim()) return ["The script is empty."];
  if (new TextEncoder().encode(code).length > MAX_SCRIPT_BYTES) out.push(`The script is larger than ${MAX_SCRIPT_BYTES / 1000} KB.`);
  const defaults = code.match(/\bexport\s+default\b/g) || [];
  if (defaults.length !== 1) out.push("The script needs exactly one `export default { name, calc(bars, p, ta) { … } }`.");
  if (/\bexport\b(?!\s+default\b)/.test(code)) out.push("Only `export default` is allowed: no other exports.");
  // The word anywhere (code, strings or comments): with it, a script could load code from elsewhere.
  if (/\bimport\b/.test(code)) out.push("Community scripts can't use the word `import` (they get every helper through `ta`).");
  if (code.includes(RESERVED)) out.push(`Names starting with ${RESERVED} are reserved.`);
  // A NUL or other control character (other than tab and line breaks) has no place in source code.
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u2028\u2029]/.test(code)) out.push("The script contains control characters.");
  return out;
}

// A shown name, label or description from a script or the library: plain text of a sane length,
// with no markup characters and no line breaks (except in descriptions).
export function cleanText(v, max = 80, { lines = false } = {}) {
  let s = String(v ?? "").replace(/<[^>]*>/g, "").replace(/[<>&"`]/g, "").replace(/[\u0000-\u0008\u000b-\u001f\u007f\u2028\u2029]/g, "");
  s = lines ? s.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n") : s.replace(/\s+/g, " ");
  s = s.trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

// A library id: lowercase letters, digits and dashes, as the library makes them from the name.
export const cleanId = (v) => (/^[a-z0-9][a-z0-9-]{0,63}$/.test(String(v || "")) ? String(v) : null);
