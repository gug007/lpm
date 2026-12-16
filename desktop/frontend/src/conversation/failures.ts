import type { ConversationItem, ToolItem } from "./types";

const worked = (item: ConversationItem): item is ToolItem =>
  item.kind === "tool" && item.state === "done" && !item.todos && item.what !== "think";

const stepOf = ({ what, subject, path }: ToolItem) => JSON.stringify([what, subject, path]);

const stillFailed = (item: ConversationItem): item is ToolItem =>
  item.kind === "tool" && item.state === "failed" && !item.retried;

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
  if (!turn.some(stillFailed)) return turn;
  const items = turn.slice();
  const workedLater = new Set<string>();
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (worked(item)) workedLater.add(stepOf(item));
    else if (stillFailed(item) && workedLater.size > 0) {
      items[i] = marked(item, workedLater.has(stepOf(item)) ? "retried" : "gotPast");
    }
  }
  return items;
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
