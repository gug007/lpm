import { useCallback, type RefObject } from "react";
import { agentStarting } from "../../agentStarting";
import { resumableSessionOf, resumableSessionRefOf } from "../../agentSession";
import { IS_MIRROR_WINDOW } from "../../mirror";
import { collectTerminals, findTerminalLocation, type PaneNode } from "../../paneTree";
import type { PersistedHistoryEntry } from "../../terminals";
import { mayStillRun } from "./heldChat";

interface UseContinueChatProps {
  treeRef: RefObject<PaneNode | null>;
  restoreSettled: RefObject<Promise<void>>;
  focusTerminal: (paneId: string, tabIdx: number) => void;
  resumeFromHistory: (entry: PersistedHistoryEntry, background?: boolean, prompt?: string) => Promise<string | undefined>;
  scheduleSeedInject: (id: string, prompt?: string, launched?: string) => void;
}

// A project mounted twice, as React does in development, restores its tabs twice.
async function tabsBack(settled: RefObject<Promise<void>>): Promise<void> {
  for (let last; last !== settled.current; ) {
    last = settled.current;
    await last;
  }
}

/** Goes on with a chat in the tab that has it open, once the project's saved tabs
 *  are back, else in a new one, and asks it `prompt`. Answers which tab. */
export function useContinueChat({
  treeRef,
  restoreSettled,
  focusTerminal,
  resumeFromHistory,
  scheduleSeedInject,
}: UseContinueChatProps) {
  return useCallback(
    async (entry: PersistedHistoryEntry, background = false, prompt?: string): Promise<string | undefined> => {
      if (IS_MIRROR_WINDOW) return resumeFromHistory(entry, background, prompt);
      await tabsBack(restoreSettled);
      const tree = treeRef.current;
      const sessionId = resumableSessionRefOf(entry.resumeCmd)?.sessionId;
      const tab = tree
        ? collectTerminals(tree).find((t) => resumableSessionOf(t)?.sessionId === sessionId && mayStillRun(t))
        : undefined;
      const at = tree && tab && findTerminalLocation(tree, tab.id);
      if (!tab || !at) return resumeFromHistory(entry, background, prompt);
      if (!background) focusTerminal(at.paneId, at.tabIdx);
      scheduleSeedInject(tab.id, prompt, agentStarting(tab.id) ? tab.resumeCmd : undefined);
      return tab.id;
    },
    [treeRef, restoreSettled, focusTerminal, resumeFromHistory, scheduleSeedInject],
  );
}
