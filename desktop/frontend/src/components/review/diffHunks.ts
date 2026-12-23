import type * as monacoNs from "monaco-editor";
import type { ReviewComment } from "../../reviewComments";

// The unchanged lines git shows around a change.
const CONTEXT = 3;

/** Whether every line from `first` to `last` is part of the diff as GitHub has
 *  it: changed, or beside a change. It takes no notes on the rest of the file. */
export function inDiff(
  changes: readonly monacoNs.editor.ILineChange[] | null,
  side: ReviewComment["side"],
  first: number,
  last = first,
): boolean {
  if (!changes) return false;
  let next = first;
  for (const c of changes) {
    const [start, end] =
      side === "new"
        ? [c.modifiedStartLineNumber, c.modifiedEndLineNumber]
        : [c.originalStartLineNumber, c.originalEndLineNumber];
    // Monaco marks an empty side with 0 for its end and, for its start, the line
    // the change comes after.
    const from = (end === 0 ? start + 1 : start) - CONTEXT;
    const to = (end === 0 ? start : end) + CONTEXT;
    if (next < from) return false;
    if (next <= to) next = to + 1;
    if (next > last) return true;
  }
  return false;
}
