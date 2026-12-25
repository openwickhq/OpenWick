// What changed between two versions of a text, line by line: [{ t: " " | "+" | "-", s }], the
// shortest edit (longest common subsequence). Shared lines at both ends are matched first, so a small
// change in a long script is cheap. Very large middles fall back to "all removed, all added".
export function lineDiff(before, after, maxCells = 4e6) {
  const a = String(before ?? "").split("\n"), b = String(after ?? "").split("\n");
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length, endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) (endA--, endB--);
  const head = a.slice(0, start).map((s) => ({ t: " ", s }));
  const tail = a.slice(endA).map((s) => ({ t: " ", s }));
  const x = a.slice(start, endA), y = b.slice(start, endB);
  const n = x.length, m = y.length;
  let mid = [];
  if (n * m > maxCells) mid = [...x.map((s) => ({ t: "-", s })), ...y.map((s) => ({ t: "+", s }))];
  else {
    // L[i][j]: the longest common run of x[i..] and y[j..].
    const L = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = x[i] === y[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    let i = 0, j = 0;
    while (i < n && j < m) {
      if (x[i] === y[j]) (mid.push({ t: " ", s: x[i] }), i++, j++);
      else if (L[i + 1][j] >= L[i][j + 1]) mid.push({ t: "-", s: x[i++] });
      else mid.push({ t: "+", s: y[j++] });
    }
    while (i < n) mid.push({ t: "-", s: x[i++] });
    while (j < m) mid.push({ t: "+", s: y[j++] });
  }
  return [...head, ...mid, ...tail];
}

// The changed lines with `context` unchanged lines around each change; long unchanged runs become
// { t: "…", n } (how many lines were skipped).
export function diffHunks(diff, context = 3) {
  const keep = diff.map((d) => d.t !== " ");
  const near = diff.map((_, i) => keep.slice(Math.max(0, i - context), i + context + 1).some(Boolean));
  const out = [];
  let skipped = 0;
  diff.forEach((d, i) => {
    if (near[i]) {
      if (skipped) out.push({ t: "…", n: skipped });
      skipped = 0;
      out.push(d);
    } else skipped++;
  });
  if (skipped) out.push({ t: "…", n: skipped });
  return out;
}
