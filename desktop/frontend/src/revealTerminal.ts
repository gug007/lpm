import { useAppStore } from "./store/app";
import { focusDetachedTerminal } from "./windowFocus";

/** A phone's Show on <computer>: the tab on screen, in whichever window its
 *  project opens in. */
export async function revealTerminal(projectName: string, terminalId: string): Promise<void> {
  const store = useAppStore.getState();
  if (store.detached.has(projectName) && (await store.focusDetachedProject(projectName))) {
    focusDetachedTerminal(projectName, terminalId);
    return;
  }
  store.focusProjectTerminal(projectName, terminalId);
}
