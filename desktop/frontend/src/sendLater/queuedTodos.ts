import { updateTodo } from "../store/todos";
import { useSendLater } from "../store/sendLater";
import { tabHoldingTodo, todoStillWaits } from "../todoTab";

// How long a to-do's prompt gets, once off the schedule, to reach its agent, a
// prompt box or the schedule again.
const SETTLE_MS = 2_000;

function letGo(id: string): void {
  if (!todoStillWaits(id) || tabHoldingTodo(id)) return;
  void updateTodo(id, { tab: "" }).catch(() => undefined);
}

// A to-do queued from a prompt box waits in its tab's queue. Taken off it, here
// or on a phone, or filed with the drafts as its tab closed, it waits nowhere.
export function watchQueuedTodos(): () => void {
  return useSendLater.subscribe((s, prev) => {
    if (s.items === prev.items) return;
    const here = new Set(s.items.map((item) => item.id));
    for (const { id, todoId } of prev.items) {
      if (todoId && !here.has(id)) window.setTimeout(() => letGo(todoId), SETTLE_MS);
    }
  });
}
