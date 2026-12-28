import { HoldPaneStatus, ReleasePaneStatus } from "../../../bridge/commands";
import { showUndoCloseToast } from "../../components/UndoCloseToast";
import { toast } from "../../notifications/toast";
import { isTerminalTab, type TerminalInstance } from "../../paneTree";
import { UNDO_CLOSE_DURATION_MS, registerPendingClose, takePendingClose } from "../../pendingClose";
import type { TakenTabs } from "../../tabTake";

interface HoldTabsOptions {
  projectName: string;
  taken: readonly TakenTabs[];
  toastId: string;
  title: string;
  detail?: string;
  durationMs?: number;
  endsHidden?: boolean;
  onUndo: () => void;
  onEnd: (tabs: TerminalInstance[], toastId: string) => void;
}

/** Keeps several tabs just taken off the layout alive behind one undo toast,
 *  then ends them together. */
export function holdTabs({
  projectName,
  taken,
  toastId,
  title,
  detail,
  durationMs = UNDO_CLOSE_DURATION_MS,
  endsHidden = true,
  onUndo,
  onEnd,
}: HoldTabsOptions) {
  const ids = taken.flatMap((part) => part.tabs.map((t) => t.tab.id));
  // Whoever comes first, undo or the end, takes them; the other finds none.
  const claim = () => ids.flatMap((id) => takePendingClose(id)?.tab ?? []);
  const undo = () => {
    const back = claim();
    toast.dismiss(toastId);
    if (back.length === 0) return;
    for (const t of back) {
      if (isTerminalTab(t)) ReleasePaneStatus(projectName, t.id).catch(() => {});
    }
    onUndo();
  };
  for (const { pane, tabs } of taken) {
    for (const { tab, idx } of tabs) {
      registerPendingClose({ tab, paneId: pane.id, tabIdx: idx, projectName, toastId, finalized: false, undo });
      if (isTerminalTab(tab)) HoldPaneStatus(projectName, tab.id).catch(() => {});
    }
  }
  showUndoCloseToast({
    toastId,
    title,
    detail,
    durationMs,
    endsHidden,
    onUndo: undo,
    onFinalize: () => {
      const gone = claim();
      if (gone.length > 0) onEnd(gone, toastId);
    },
  });
}
