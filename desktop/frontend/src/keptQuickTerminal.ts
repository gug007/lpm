import { takeOutput, type CarriedOutput } from "./components/terminal/carriedOutput";
import { showTab } from "./openLinks";
import { makeTerminal } from "./paneTree";
import { useAppStore } from "./store/app";

export const QUICK_TERMINAL_KEPT = "quick-terminal-kept";

export interface KeptQuickTerminal {
  id: string;
  /** Whose folder the shell is in, or the standalone Terminals. */
  project: string;
  folder: string | null;
  historyKey: string;
  /** What it had on screen, when lpm has no record of it to replay. */
  output?: CarriedOutput;
}

// Main window: the quick terminal's running shell becomes a tab here, in front.
export function openKeptQuickTerminal({ id, project, folder, historyKey, output }: KeptQuickTerminal): void {
  if (output) takeOutput(id, output);
  useAppStore.getState().takeInTerminal(project, makeTerminal(id, "", { cwd: folder ?? undefined, historyKey }));
  showTab(project, (tab) => tab.id === id);
}
