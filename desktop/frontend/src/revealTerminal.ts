import { useAppStore } from "./store/app";
import { focusDetachedTerminal } from "./windowFocus";

/** A phone's Show on <computer>, or `lpm focus`: the tab on screen, in whichever
 *  window its project opens in. Says which window that is. With `raise` false a
 *  detached project's window switches tab without coming forward. */
export async function revealTerminal(projectName: string, terminalId: string, raise = true): Promise<"main" | "own"> {
  const store = useAppStore.getState();
  if (store.detached.has(projectName) && (!raise || (await store.focusDetachedProject(projectName)))) {
    focusDetachedTerminal(projectName, terminalId);
    return "own";
  }
  store.focusProjectTerminal(projectName, terminalId);
  return "main";
}
