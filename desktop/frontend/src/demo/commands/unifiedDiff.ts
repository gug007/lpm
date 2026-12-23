const CONTEXT = 3;

interface Line {
  mark: " " | "-" | "+";
  text: string;
}

/** The lines of both versions in one run, by their longest common subsequence. */
function mergedLines(before: string[], after: string[]): Line[] {
  const common = Array.from({ length: before.length + 1 }, () => new Uint16Array(after.length + 1));
  for (let i = before.length - 1; i >= 0; i--) {
    for (let j = after.length - 1; j >= 0; j--) {
      common[i][j] = before[i] === after[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1]);
    }
  }
  const out: Line[] = [];
  let i = 0;
  let j = 0;
  while (i < before.length || j < after.length) {
    if (i < before.length && j < after.length && before[i] === after[j]) {
      out.push({ mark: " ", text: before[i++] });
      j++;
    } else if (i < before.length && (j === after.length || common[i + 1][j] >= common[i][j + 1])) {
      out.push({ mark: "-", text: before[i++] });
    } else {
      out.push({ mark: "+", text: after[j++] });
    }
  }
  return out;
}

const linesOf = (text: string) => (text ? text.replace(/\n$/, "").split("\n") : []);

/** A sample file's hunks as `git diff` writes them. */
export function unifiedHunks(before: string, after: string): string {
  const lines = mergedLines(linesOf(before), linesOf(after));
  const near = lines.map((_, at) =>
    lines.slice(Math.max(0, at - CONTEXT), at + CONTEXT + 1).some((line) => line.mark !== " "),
  );
  const out: string[] = [];
  let oldNo = 1;
  let newNo = 1;
  for (let at = 0; at < lines.length; ) {
    if (!near[at]) {
      at++;
      oldNo++;
      newNo++;
      continue;
    }
    let end = at;
    while (end < lines.length && near[end]) end++;
    const hunk = lines.slice(at, end);
    const oldCount = hunk.filter((line) => line.mark !== "+").length;
    const newCount = hunk.filter((line) => line.mark !== "-").length;
    const start = (no: number, count: number) => (count === 0 ? no - 1 : no);
    out.push(
      `@@ -${start(oldNo, oldCount)},${oldCount} +${start(newNo, newCount)},${newCount} @@`,
      ...hunk.map((line) => line.mark + line.text),
    );
    oldNo += oldCount;
    newNo += newCount;
    at = end;
  }
  return out.length > 0 ? `${out.join("\n")}\n` : "";
}
