import type { ConversationItem, ToolItem } from "./types";

const sameStep = (a: ToolItem, b: ToolItem) => a.what === b.what && a.subject === b.subject && a.path === b.path;

// One marked copy per call, so a call the feed didn't change keeps its identity
// and a view needn't draw it again.
const marked = new WeakMap<ToolItem, ToolItem>();

/** A turn's items, each failed call that a later run of the same step put right
 *  marked `retried`, so it draws as tried again rather than as a failure. */
export function markRetried(turn: ConversationItem[]): ConversationItem[] {
  return turn.map((item, i) => {
    if (item.kind !== "tool" || item.state !== "failed" || item.retried) return item;
    const putRight = turn
      .slice(i + 1)
      .some((later) => later.kind === "tool" && later.state === "done" && sameStep(later, item));
    if (!putRight) return item;
    let copy = marked.get(item);
    if (!copy) {
      copy = { ...item, retried: true };
      marked.set(item, copy);
    }
    return copy;
  });
}

/** A turn's failed calls: those still failed, and how many were retried. */
export function failures(calls: ToolItem[]): { failed: ToolItem[]; fixed: number } {
  return {
    failed: calls.filter((call) => call.state === "failed" && !call.retried),
    fixed: calls.filter((call) => call.retried).length,
  };
}

/** "1 failed", and "1 retried" for those put right. */
export function failedLabel(work: { failed: ToolItem[]; fixed: number }): { open?: string; fixed?: string } {
  return {
    open: work.failed.length > 0 ? `${work.failed.length} failed` : undefined,
    fixed: work.fixed > 0 ? `${work.fixed} retried` : undefined,
  };
}
