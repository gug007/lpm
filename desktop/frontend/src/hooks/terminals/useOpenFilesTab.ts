import { useCallback, type RefObject } from "react";
import { collectPanes, type PaneNode } from "../../paneTree";
import { useFilesFocus, type FilesAsk } from "../../store/filesFocus";
import type { useOpenUtilityTab } from "./useOpenUtilityTab";

// The project's Files tab, wherever it is or a new one, on what it's asked for:
// every uncommitted change, a file, or the filter with words in it.
export function useOpenFilesTab(
  treeRef: RefObject<PaneNode | null>,
  openUtilityTab: ReturnType<typeof useOpenUtilityTab>,
  addFilesToPane: (paneId?: string) => void,
) {
  return useCallback(
    async (ask: FilesAsk) => {
      await openUtilityTab("files", addFilesToPane);
      const panes = treeRef.current ? collectPanes(treeRef.current) : [];
      const pane = panes.find((p) => p.tabs.some((t) => t.kind === "files"));
      if (pane) useFilesFocus.getState().request(pane.id, ask);
    },
    [treeRef, openUtilityTab, addFilesToPane],
  );
}
