import type { ConversationItem, ToolItem } from "./types";

const worked = (item: ConversationItem): item is ToolItem =>
  item.kind === "tool" && item.state === "done" && !item.todos && item.what !== "think";

const sameStep = (a: ToolItem, b: ToolItem) => a.what === b.what && a.subject === b.subject && a.path === b.path;

// One marked copy per call and mark, so a call the feed didn't change keeps its
// identity and a view needn't draw it again.
const COPIES = { retried: new WeakMap<ToolItem, ToolItem>(), gotPast: new WeakMap<ToolItem, ToolItem>() };

function marked(item: ToolItem, mark: keyof typeof COPIES): ToolItem {
  let copy = COPIES[mark].get(item);
  if (!copy) {
    copy = { ...item, [mark]: true };
    COPIES[mark].set(item, copy);
  }
  return copy;
}

/** A turn's items, each failed call marked `retried` when a later run of the same
 *  step put it right, so it draws as tried again rather than as a failure, or
 *  `gotPast` when another step worked after it. */
export function markFailures(turn: ConversationItem[]): ConversationItem[] {
  return turn.map((item, i) => {
    if (item.kind !== "tool" || item.state !== "failed" || item.retried) return item;
    const later = turn.slice(i + 1).filter(worked);
    if (later.length === 0) return item;
    return marked(item, later.some((step) => sameStep(step, item)) ? "retried" : "gotPast");
  });
}

export interface Failures {
  /** Calls still failed. */
  failed: number;
  /** Failed calls a later run of the same step put right. */
  fixed: number;
  /** Nothing worked after one still failed: the one to look at, so it's told in red. */
  stuck: boolean;
}

export function failures(calls: ToolItem[]): Failures {
  const failed = calls.filter((call) => call.state === "failed" && !call.retried);
  return {
    failed: failed.length,
    fixed: calls.filter((call) => call.retried).length,
    stuck: failed.some((call) => !call.gotPast),
  };
}
