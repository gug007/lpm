// The names a tab answers to when a command names it (`lpm close`, `lpm focus`, `lpm send`),
// and the tabs of each project the main window holds, by those names.

import { terminalDisplayLabel, type TerminalInstance } from "./paneTree";
import { useTerminalCommands } from "./store/terminalCommands";
import { terminalStripLabel } from "./tabCommand";

/** A tab's id and the names it can be called by, strip name first. */
export interface TabNames {
  id: string;
  names: string[];
  /** The tab's lasting key, which outlives its id across restarts. */
  key?: string;
  /** The agent it runs, or "" for a plain terminal. */
  agent?: string;
}

export const tabNames = (t: TerminalInstance): string[] => [
  terminalStripLabel(t, useTerminalCommands.getState().byId[t.id]),
  terminalDisplayLabel(t),
];

type Lister = () => Promise<TabNames[]>;

const listers = new Map<string, Lister>();

export function listTabNames(project: string, lister: Lister): () => void {
  listers.set(project, lister);
  return () => {
    if (listers.get(project) === lister) listers.delete(project);
  };
}

/** `project`'s tabs, or null when its tabs aren't in this window. */
export async function tabNamesOf(project: string): Promise<TabNames[] | null> {
  const lister = listers.get(project);
  return lister ? lister() : null;
}
