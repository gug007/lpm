import type { TerminalInstance } from "./paneTree";
import { pendingClosesForProject, subscribePendingCloses } from "./pendingClose";
import {
  appendHistoryEntry,
  getProjectTerminals,
  subscribeTerminalsChanged,
  type PersistedHistoryEntry,
} from "./terminals";

const NONE: PersistedHistoryEntry[] = [];

/** What a closed tab leaves behind to pick its chat up again; null for one that can't be. */
export function closedSessionOf(tab: TerminalInstance, closedAt: number): PersistedHistoryEntry | null {
  if (!tab.resumeCmd) return null;
  return {
    label: tab.label,
    sessionTitle: tab.sessionTitle,
    sessionTitleId: tab.sessionTitleId,
    sessionTitleSource: tab.sessionTitleSource,
    startCmd: tab.startCmd,
    resumeCmd: tab.resumeCmd,
    actionName: tab.actionName,
    closedAt,
  };
}

/** What the project's closed tabs left behind, newest first, with those that Undo can
 *  still bring back. The same list again while none of it changed. */
export function closedSessions(projectName: string): PersistedHistoryEntry[] {
  const now = Date.now();
  const held = pendingClosesForProject(projectName)
    .map(({ tab }) => closedSessionOf(tab, now))
    .filter((entry) => entry !== null);
  return held.reduce(appendHistoryEntry, getProjectTerminals(projectName)).history ?? NONE;
}

/** Hears whenever `closedSessions` may give another list: Undo and the end of a
 *  held close included. */
export function subscribeClosedSessions(listener: () => void): () => void {
  const offSaved = subscribeTerminalsChanged(listener);
  const offHeld = subscribePendingCloses(listener);
  return () => {
    offSaved();
    offHeld();
  };
}
