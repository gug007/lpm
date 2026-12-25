import { updateTodo } from "../store/todos";
import { useSendLater, type ScheduledPrompt } from "../store/sendLater";
import { useTerminalTargets } from "../store/terminalTargets";
import { tabHoldingTodo, todoStillWaits, todoWaitsHere } from "../todoTab";

// How long a to-do's prompt gets, once off the schedule, to reach its agent, a
// prompt box or the schedule again.
const SETTLE_MS = 2_000;

function letGo(id: string): void {
  if (!todoStillWaits(id) || tabHoldingTodo(id)) return;
  void updateTodo(id, { tab: "" }).catch(() => undefined);
}

function waitInTab({ todoId, projectName, historyKey }: ScheduledPrompt): void {
  const tab = useTerminalTargets.getState().byProject[projectName]?.find((t) => t.historyKey === historyKey);
  if (todoId && tab) todoWaitsHere(todoId, projectName, tab.id);
}

// A to-do queued from a prompt box waits in its tab's queue. Taken off it, here
// or on a phone, or filed with the drafts as its tab closed, it waits nowhere,
// and in its tab again once a phone that took it off to edit has put it back.
export function watchQueuedTodos(): () => void {
  return useSendLater.subscribe((s, prev) => {
    if (s.items === prev.items) return;
    const here = new Set(s.items.map((item) => item.id));
    for (const { id, todoId } of prev.items) {
      if (todoId && !here.has(id)) window.setTimeout(() => letGo(todoId), SETTLE_MS);
    }
    const before = new Set(prev.items.map((item) => item.id));
    for (const item of s.items) if (!before.has(item.id)) waitInTab(item);
  });
}
