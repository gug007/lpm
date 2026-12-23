import { useEffect, type RefObject } from "react";
import { IS_MIRROR_WINDOW } from "../../mirror";
import { collectPanes, collectTerminals, isTerminalTab, mapPane, type PaneNode } from "../../paneTree";
import { knownStatusEntries, onStatusEntriesChange } from "../../projectStatusEntries";

/** `tree` with the tabs among `ids` marked as running an agent that reports. */
export function markReporting(tree: PaneNode, ids: ReadonlySet<string | undefined>): PaneNode {
  let next = tree;
  for (const pane of collectPanes(tree)) {
    if (!pane.tabs.some((t) => ids.has(t.id) && isTerminalTab(t) && !t.agentReports)) continue;
    next = mapPane(next, pane.id, (p) => ({
      ...p,
      tabs: p.tabs.map((t) => (ids.has(t.id) && isTerminalTab(t) ? { ...t, agentReports: true } : t)),
    }));
  }
  return next;
}

// Remembers which tabs' agents have said what they are doing. Its status goes
// away once it has been looked at, and without this an idle agent couldn't be
// told from one that never reports, as with its hooks turned off.
export function useAgentReports({
  projectName,
  tree,
  treeRef,
  applyTree,
}: {
  projectName: string;
  tree: PaneNode | null;
  treeRef: RefObject<PaneNode | null>;
  applyTree: (next: PaneNode | null, focus?: string | null) => void;
}) {
  const waiting = !!tree && collectTerminals(tree).some((t) => isTerminalTab(t) && !t.agentReports);
  useEffect(() => {
    if (IS_MIRROR_WINDOW || !waiting) return;
    const check = () => {
      const current = treeRef.current;
      const entries = knownStatusEntries(projectName);
      if (!current || !entries?.length) return;
      const next = markReporting(current, new Set(entries.map((e) => e.paneID)));
      if (next !== current) applyTree(next);
    };
    check();
    return onStatusEntriesChange(check);
  }, [projectName, waiting, treeRef, applyTree]);
}
