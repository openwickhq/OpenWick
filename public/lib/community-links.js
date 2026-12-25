// The community library's addresses on GitHub, and the plain helpers for sharing with it
// (public/js/community-publish.js uses them; they're here so the tests can too).
export const LIB_REPO = "https://github.com/openwickhq/community-scripts";
// GitHub refuses very long addresses; past this the code goes on the clipboard instead.
const MAX_URL = 7000;

export const likeUrl = (issue) => (issue ? `${LIB_REPO}/issues/${issue}` : null);
export const reportUrl = (id) => `${LIB_REPO}/issues/new?${new URLSearchParams({ template: "report.yml", title: `Report ${id}`, script: id })}`;

// The publish form's address, with the code in it when it fits (`codeIncluded`).
export function publishUrl({ name, description, tags, code }) {
  const q = { template: "publish.yml", title: `Publish ${name}`, name, description, tags };
  const withCode = `${LIB_REPO}/issues/new?${new URLSearchParams({ ...q, code })}`;
  if (withCode.length <= MAX_URL) return { url: withCode, codeIncluded: true };
  return { url: `${LIB_REPO}/issues/new?${new URLSearchParams(q)}`, codeIncluded: false };
}

// The comment lines a script starts with, as its description.
export const leadingComment = (code) =>
  (/^\s*((?:\/\/[^\n]*\n?)+)/.exec(code)?.[1] || "").split("\n").map((l) => l.replace(/^\s*\/\/\s?/, "")).join("\n").trim();

// A file name in the custom folder that's free: shared-momentum.js, then shared-momentum-2.js…
export function freeFile(id, taken) {
  const have = new Set(taken);
  for (let n = 1; ; n++) {
    const f = `${id}${n > 1 ? `-${n}` : ""}.js`;
    if (!have.has(f)) return f;
  }
}

