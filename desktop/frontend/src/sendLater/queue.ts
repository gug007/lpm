import type { ScheduledPrompt } from "../store/sendLater";

// A prompt sent while its tab's agent was at work, held for when it finishes:
// the tray above that tab's input shows it rather than the Send later line.
export function isQueued(item: ScheduledPrompt): boolean {
  return item.kind === "done" && !item.after && item.state !== "missed";
}

export function queuedIn(items: readonly ScheduledPrompt[], historyKey: string): ScheduledPrompt[] {
  return items.filter((item) => item.historyKey === historyKey && isQueued(item)).sort((a, b) => a.createdAt - b.createdAt);
}
