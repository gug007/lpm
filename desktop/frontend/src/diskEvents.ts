import { EventsOn } from "../bridge/runtime";
import { AUTO_CLEANUP_CHANGED } from "./autoCleanup";

/** Calls `work` when `machine` ("" for this computer) cleans up by itself, or
 *  waits for something else. Returns how to stop. */
export function onDiskChange(machine: string, work: () => void): () => void {
  if (!machine) return EventsOn(AUTO_CLEANUP_CHANGED, work);
  return EventsOn(`peer-evt-${machine}`, (event: { name?: string } | null) => {
    if (event?.name === AUTO_CLEANUP_CHANGED) work();
  });
}
