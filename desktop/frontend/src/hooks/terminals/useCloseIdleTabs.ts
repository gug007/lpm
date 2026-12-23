import { useCallback, type RefObject } from "react";
import { HoldPaneStatus, ReleasePaneStatus } from "../../../bridge/commands";
import { agentStates } from "../../closeGuard";
import { hasUnsavedFiles } from "../../components/files/fileDrafts";
import { showUndoCloseToast } from "../../components/UndoCloseToast";
import { count } from "../../count";
import { IS_MIRROR_WINDOW } from "../../mirror";
import { toast } from "../../notifications/toast";
import { collectTerminals, isTerminalTab, type PaneNode, type TerminalInstance } from "../../paneTree";
import { UNDO_CLOSE_DURATION_MS, registerPendingClose, takePendingClose } from "../../pendingClose";
import { knownStatusEntries, refreshStatusEntries, scheduledPanesOf } from "../../projectStatusEntries";
import { hasComposerText } from "../../store/composerDrafts";
import { useSendLater } from "../../store/sendLater";
import { focusAfter, putTabsBack, takeTabs } from "../../tabTake";

interface UseCloseIdleTabsProps {
  projectName: string;
  treeRef: RefObject<PaneNode | null>;
  focusedRef: RefObject<string | null>;
  restoreSettled: RefObject<Promise<void>>;
  applyTree: (next: PaneNode | null, focus?: string | null) => void;
  forward: (kind: string, ...args: unknown[]) => void;
  endTabs: (tabs: TerminalInstance[], toastId: string) => void;
}

const hasScheduledPrompt = (projectName: string, t: TerminalInstance) =>
  useSendLater.getState().items.some((i) => i.projectName === projectName && i.historyKey === t.historyKey);

const keepsWork = (projectName: string, t: TerminalInstance) =>
  hasUnsavedFiles(t.id) || hasComposerText(t.id, t.historyKey) || hasScheduledPrompt(projectName, t);

// Closes the listed agents' tabs together behind one undo toast. Asked from
// outside the project, maybe while it was still opening, so what each agent
// does is read again first: one that has started on something or scheduled
// it, a pinned tab and one holding something typed or due to be sent stay.
export function useCloseIdleTabs({
  projectName,
  treeRef,
  focusedRef,
  restoreSettled,
  applyTree,
  forward,
  endTabs,
}: UseCloseIdleTabsProps) {
  return useCallback(
    async (ids: string[]) => {
      if (IS_MIRROR_WINDOW) return forward("closeIdleTabs", ids);
      await restoreSettled.current;
      await refreshStatusEntries(projectName).catch(() => {});
      const current = treeRef.current;
      const entries = knownStatusEntries(projectName);
      if (!current || !entries) return;
      const asked = new Set(ids);
      const tabs = collectTerminals(current).filter((t) => asked.has(t.id) && isTerminalTab(t) && !t.pinned);
      const states = agentStates(tabs, entries);
      const scheduled = scheduledPanesOf(projectName);
      const idle = tabs.filter((t) => !states.has(t.id) && !scheduled.has(t.id));
      const closing = idle.filter((t) => !keepsWork(projectName, t));
      const kept = idle.length - closing.length;
      const keptWords = `${count(kept, "agent", "agents")} kept, with unsent text, a scheduled prompt or unsaved files`;
      if (closing.length === 0) {
        if (kept > 0) toast(keptWords);
        return;
      }

      const { next, taken } = takeTabs(current, new Set(closing.map((t) => t.id)));
      const toastId = `close-idle-${closing[0].id}`;
      for (const { pane, tabs: from } of taken) {
        for (const { tab, idx } of from) {
          registerPendingClose({ tab, paneId: pane.id, tabIdx: idx, projectName, toastId, finalized: false });
          HoldPaneStatus(projectName, tab.id).catch(() => {});
        }
      }
      const claim = () => closing.flatMap((t) => takePendingClose(t.id)?.tab ?? []);
      showUndoCloseToast({
        toastId,
        title: closing.length === 1 ? "Idle agent closed" : `${closing.length} idle agents closed`,
        detail: kept > 0 ? `${kept} kept` : undefined,
        durationMs: UNDO_CLOSE_DURATION_MS,
        endsHidden: true,
        onUndo: () => {
          const back = claim();
          toast.dismiss(toastId);
          if (back.length === 0) return;
          for (const t of back) ReleasePaneStatus(projectName, t.id).catch(() => {});
          const tree = putTabsBack(treeRef.current, taken);
          applyTree(tree, focusAfter(tree, focusedRef.current));
        },
        onFinalize: () => {
          const gone = claim();
          if (gone.length > 0) endTabs(gone, toastId);
        },
      });
      applyTree(next, focusAfter(next, focusedRef.current));
    },
    [projectName, treeRef, focusedRef, restoreSettled, applyTree, forward, endTabs],
  );
}
