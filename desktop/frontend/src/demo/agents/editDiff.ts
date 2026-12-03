const CONTEXT = 3;

type Op = { mark: " " | "-" | "+"; text: string };

function ops(before: string[], after: string[]): Op[] {
  const n = before.length;
  const m = after.length;
  const lcs = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = before[i] === after[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const out: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && before[i] === after[j]) {
      out.push({ mark: " ", text: before[i++] });
      j++;
    } else if (i < n && (j === m || lcs[i + 1][j] >= lcs[i][j + 1])) {
      out.push({ mark: "-", text: before[i++] });
    } else {
      out.push({ mark: "+", text: after[j++] });
    }
  }
  return out;
}

// A unified diff of two versions of a file, as an agent's edit shows: its
// changed lines with three of context, hunk by hunk.
export function unifiedDiff(before: string, after: string): string {
  const all = ops(before.split("\n"), after.split("\n"));
  const changed = all.flatMap((op, i) => (op.mark === " " ? [] : [i]));
  const hunks: [number, number][] = [];
  for (const i of changed) {
    const last = hunks[hunks.length - 1];
    const start = Math.max(0, i - CONTEXT);
    const end = Math.min(all.length, i + CONTEXT + 1);
    if (last && start <= last[1]) last[1] = end;
    else hunks.push([start, end]);
  }
  const out: string[] = [];
  for (const [start, end] of hunks) {
    const before = all.slice(0, start);
    const lines = all.slice(start, end);
    const count = (mark: Op["mark"]) => lines.filter((op) => op.mark !== mark).length;
    const at = (mark: Op["mark"], n: number) => before.filter((op) => op.mark !== mark).length + (n > 0 ? 1 : 0);
    const old = count("+");
    const now = count("-");
    out.push(`@@ -${at("+", old)},${old} +${at("-", now)},${now} @@`);
    out.push(...lines.map((op) => `${op.mark}${op.text}`));
  }
  return out.join("\n");
}
