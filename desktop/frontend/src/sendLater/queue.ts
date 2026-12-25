import type { ScheduledPrompt } from "../store/sendLater";

// A prompt sent while its tab's agent was at work, held for when it finishes:
// the tray above that tab's input shows it rather than the Send later line.
export function isQueued(item: ScheduledPrompt): boolean {
  return item.kind === "done" && !item.after && item.state !== "missed";
}

export function queuedIn(items: readonly ScheduledPrompt[], historyKey: string): ScheduledPrompt[] {
  return items.filter((item) => item.historyKey === historyKey && isQueued(item)).sort((a, b) => a.createdAt - b.createdAt);
}

// Due prompts in the order they go out: a tab's queue by its places, which
// dragging and editing change without touching when each came due.
export function inSendOrder(items: readonly ScheduledPrompt[]): ScheduledPrompt[] {
  const place = (item: ScheduledPrompt) => (isQueued(item) ? item.createdAt : item.dueAt);
  return [...items].sort((a, b) => place(a) - place(b));
}

// The places (`createdAt`) a queue's prompts take in the order of `ids`, as the
// backend gives them out: the same times, one of each, so the queue keeps its
// place among other prompts. Any `ids` leaves out go last.
export function reordered(queue: readonly ScheduledPrompt[], ids: readonly string[]): Map<string, number> {
  const times = queue.map((item) => item.createdAt).sort((a, b) => a - b);
  for (let i = 1; i < times.length; i++) times[i] = Math.max(times[i], times[i - 1] + 1);
  const place = (item: ScheduledPrompt) => {
    const at = ids.indexOf(item.id);
    return at < 0 ? ids.length : at;
  };
  const line = [...queue].sort((a, b) => place(a) - place(b) || a.createdAt - b.createdAt);
  return new Map(line.map((item, i) => [item.id, times[i]]));
}

export function moved(ids: readonly string[], from: number, to: number): string[] {
  const next = [...ids];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}
