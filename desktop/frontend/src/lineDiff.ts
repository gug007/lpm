import type { DiffRow } from "./components/diffRows";

/** Lines [from, to) of one text that became lines [start, end) of another. */
export interface LineChange {
  from: number;
  to: number;
  start: number;
  end: number;
}

// Past this many line pairs, the lines in between count as one change.
const MAX_CELLS = 4_000_000;

/** What turns `a` into `b`, by their longest common run of lines. */
export function lineChanges(a: string[], b: string[]): LineChange[] {
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < a.length - head && tail < b.length - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
  const rows = a.length - head - tail;
  const cols = b.length - head - tail;
  if (rows === 0 && cols === 0) return [];
  if (rows === 0 || cols === 0 || rows * cols > MAX_CELLS) {
    return [{ from: head, to: head + rows, start: head, end: head + cols }];
  }
  const width = cols + 1;
  const common = new Uint32Array((rows + 1) * width);
  for (let i = rows - 1; i >= 0; i--) {
    for (let j = cols - 1; j >= 0; j--) {
      common[i * width + j] =
        a[head + i] === b[head + j]
          ? common[(i + 1) * width + j + 1] + 1
          : Math.max(common[(i + 1) * width + j], common[i * width + j + 1]);
    }
  }
  const changes: LineChange[] = [];
  let open: LineChange | null = null;
  let i = 0;
  let j = 0;
  while (i < rows || j < cols) {
    if (i < rows && j < cols && a[head + i] === b[head + j]) {
      open = null;
      i++;
      j++;
      continue;
    }
    if (!open) {
      open = { from: head + i, to: head + i, start: head + j, end: head + j };
      changes.push(open);
    }
    if (i < rows && (j === cols || common[(i + 1) * width + j] >= common[i * width + j + 1])) open.to = head + ++i;
    else open.end = head + ++j;
  }
  return changes;
}

const linesOf = (text: string): string[] => (text ? text.replace(/\n$/, "").split("\n") : []);

/** Both texts as the rows of one diff, whole. */
export function diffTexts(before: string, after: string): DiffRow[] {
  const a = linesOf(before);
  const b = linesOf(after);
  const rows: DiffRow[] = [];
  let at = 0;
  let to = 0;
  const same = (until: number) => {
    for (; at < until; at++, to++) rows.push({ kind: "code", type: "ctx", text: a[at], oldNo: at + 1, newNo: to + 1 });
  };
  for (const change of lineChanges(a, b)) {
    same(change.from);
    for (; at < change.to; at++) rows.push({ kind: "code", type: "del", text: a[at], oldNo: at + 1, newNo: null });
    for (; to < change.end; to++) rows.push({ kind: "code", type: "add", text: b[to], oldNo: null, newNo: to + 1 });
  }
  same(a.length);
  return rows;
}
