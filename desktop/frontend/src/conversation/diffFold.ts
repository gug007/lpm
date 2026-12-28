import type { DiffRow } from "../components/diffRows";

/** How many unchanged lines stay beside a change. */
const KEEP = 1;
/** Fewer unchanged lines than this aren't worth a fold of their own. */
const MIN_FOLD = 2;

export type DiffEntry =
  | { kind: "row"; row: DiffRow; index: number }
  | { kind: "fold"; id: number; rows: { row: DiffRow; index: number }[] };

// A diff's rows with the unchanged lines away from any change folded into one
// "⋯ 6 unchanged lines" entry: a line stays on each side of a change, and a
// hunk's edges keep theirs next to the change only.
export function foldDiff(rows: DiffRow[]): DiffEntry[] {
  const out: DiffEntry[] = [];
  let run: { row: DiffRow; index: number }[] = [];
  let folds = 0;
  const unchanged = (row: DiffRow) => row.kind === "code" && row.type === "ctx";
  const settle = (before: boolean, after: boolean) => {
    const head = before ? KEEP : 0;
    const tail = after ? KEEP : 0;
    if (run.length - head - tail < MIN_FOLD) {
      for (const entry of run) out.push({ kind: "row", ...entry });
    } else {
      for (const entry of run.slice(0, head)) out.push({ kind: "row", ...entry });
      out.push({ kind: "fold", id: folds++, rows: run.slice(head, run.length - tail) });
      for (const entry of run.slice(run.length - tail)) out.push({ kind: "row", ...entry });
    }
    run = [];
  };
  rows.forEach((row, index) => {
    if (unchanged(row)) {
      run.push({ row, index });
      return;
    }
    const prev = rows[index - run.length - 1];
    settle(prev?.kind === "code", row.kind === "code");
    out.push({ kind: "row", row, index });
  });
  const prev = rows[rows.length - run.length - 1];
  settle(prev?.kind === "code", false);
  return out;
}

/** The part of a line that changed, as [start, end) in its text. */
export type Span = [number, number];

const TOKEN = /\w+|\s+|[^\w\s]/g;

// Where a removed line and the line that took its place differ, word by word:
// what's left once their common start and end are taken off. Nothing when the
// lines share nothing, which reads better as two whole changed lines.
export function changedSpans(removed: string, added: string): { removed: Span; added: Span } | null {
  const a = removed.match(TOKEN) ?? [];
  const b = added.match(TOKEN) ?? [];
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  if (start === 0 && end === 0) return null;
  if (start + end === a.length && start + end === b.length) return null;
  const at = (tokens: string[], n: number) => tokens.slice(0, n).join("").length;
  return {
    removed: [at(a, start), at(a, a.length - end)],
    added: [at(b, start), at(b, b.length - end)],
  };
}

// For each changed row that has a partner (the nth line removed and the nth
// added in one block of changes), the span of it that changed.
export function wordChanges(rows: DiffRow[]): Map<number, Span> {
  const spans = new Map<number, Span>();
  let i = 0;
  while (i < rows.length) {
    const dels: number[] = [];
    const adds: number[] = [];
    while (i < rows.length && isCode(rows[i], "del")) dels.push(i++);
    while (i < rows.length && isCode(rows[i], "add")) adds.push(i++);
    if (dels.length === 0 && adds.length === 0) {
      i++;
      continue;
    }
    for (let n = 0; n < Math.min(dels.length, adds.length); n++) {
      const del = rows[dels[n]];
      const add = rows[adds[n]];
      if (del.kind !== "code" || add.kind !== "code") continue;
      const changed = changedSpans(del.text, add.text);
      if (!changed) continue;
      spans.set(dels[n], changed.removed);
      spans.set(adds[n], changed.added);
    }
  }
  return spans;
}

export const isCode = (row: DiffRow, type: "add" | "del") => row.kind === "code" && row.type === type;
