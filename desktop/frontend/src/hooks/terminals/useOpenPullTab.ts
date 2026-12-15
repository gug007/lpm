import { useCallback, type RefObject } from "react";
import { collectPanes, type PaneNode, type PullTabSeed } from "../../paneTree";

// Show a pull request's changes: focus the tab already on it, wherever it is in
// the layout, or open one in `paneId`.
export function useOpenPullTab(
  treeRef: RefObject<PaneNode | null>,
  focusTerminal: (paneId: string, tabIdx: number) => void,
  addPullToPane: (seed: PullTabSeed, paneId: string) => void,
) {
  return useCallback(
    (seed: PullTabSeed, paneId: string) => {
      const panes = treeRef.current ? collectPanes(treeRef.current) : [];
      for (const pane of panes) {
        const tabIdx = pane.tabs.findIndex((t) => t.kind === "pull" && t.pull?.number === seed.number);
        if (tabIdx >= 0) return focusTerminal(pane.id, tabIdx);
      }
      addPullToPane(seed, paneId);
    },
    [treeRef, focusTerminal, addPullToPane],
  );
}
