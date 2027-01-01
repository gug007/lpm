import { countSavedTerminals } from "./terminals";
import { useTerminalTargets } from "./store/terminalTargets";
import { useUnsavedEdits } from "./store/unsavedEdits";

/** Whether the terminals saved while the project's folder was gone are still to
 *  come back. Restoring draws every tab anew, so not over a file's unsaved edits. */
export function terminalsStillSaved({ name, root }: { name: string; root: string }): boolean {
  if (useTerminalTargets.getState().byProject[name]?.length) return false;
  if ([...useUnsavedEdits.getState().tabs.values()].some((tab) => tab.root === root && tab.dirty.size > 0)) return false;
  return countSavedTerminals(name) > 0;
}
