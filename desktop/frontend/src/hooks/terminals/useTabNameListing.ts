import { useEffect, type RefObject } from "react";
import { IS_MIRROR_WINDOW } from "../../mirror";
import { collectTerminals, isTerminalTab, type PaneNode } from "../../paneTree";
import { listTabNames, tabNames } from "../../tabNames";

// Lists the project's tabs by name for `lpm focus` (revealRequest.ts).
export function useTabNameListing(
  projectName: string,
  treeRef: RefObject<PaneNode | null>,
  restoreSettled: RefObject<Promise<void>>,
): void {
  useEffect(() => {
    if (IS_MIRROR_WINDOW) return;
    return listTabNames(projectName, async () => {
      await restoreSettled.current;
      const tree = treeRef.current;
      if (!tree) return [];
      return collectTerminals(tree)
        .filter(isTerminalTab)
        .map((t) => ({ id: t.id, names: tabNames(t) }));
    });
  }, [projectName, treeRef, restoreSettled]);
}
