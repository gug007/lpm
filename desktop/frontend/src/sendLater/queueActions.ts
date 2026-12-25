import { toast } from "../notifications/toast";
import { reorderQueue, resumeQueue } from "../store/sendLater";

// Lets a queue held by a stop go on: its first prompt goes out now, the rest
// follow as each turn ends.
export function resumeQueued(historyKey: string): void {
  resumeQueue(historyKey).catch((err) => toast.error(`Couldn't resume the queue: ${String(err)}`));
}

export function reorderQueued(historyKey: string, ids: string[]): void {
  reorderQueue(historyKey, ids).catch((err) => toast.error(`Couldn't move it: ${String(err)}`));
}
