import { TerminalFolder } from "../../../bridge/commands";
import { isTerminalTab, type PaneLeaf } from "../../paneTree";
import { useAppStore } from "../../store/app";
import { tabAgent } from "../../tabAgent";

// How long a paired computer has to say where its terminal is before the split
// opens in the main folder instead.
const ANSWER_MS = 1000;

/** The folder a split of `pane` starts in: the one the terminal it shows is in
 *  now. Undefined for the project's main folder, which is where one beside a
 *  service's log or an agent starts, and where one starts when it can't be told. */
export async function folderBeside(projectName: string, pane: PaneLeaf): Promise<string | undefined> {
  const tab = pane.activeServiceName ? undefined : pane.tabs[pane.activeTabIdx];
  if (!tab || !isTerminalTab(tab) || tabAgent(tab)) return undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const folder = await Promise.race([
    Promise.resolve(TerminalFolder(tab.id)).catch(() => null),
    new Promise<null>((done) => (timer = setTimeout(done, ANSWER_MS, null))),
  ]);
  clearTimeout(timer);
  if (typeof folder !== "string" || !folder) return undefined;
  const root = useAppStore.getState().projects.find((p) => p.name === projectName)?.root;
  return folder === root ? undefined : folder;
}
