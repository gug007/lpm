import { useEffect, type RefObject } from "react";
import { IS_MIRROR_WINDOW } from "../../mirror";
import {
  collectPanes,
  collectTerminals,
  isTerminalTab,
  mapPane,
  type PaneNode,
  type TerminalInstance,
} from "../../paneTree";
import { knownStatusEntries, onStatusEntriesChange } from "../../projectStatusEntries";
import { STATUS_RUNNING, STATUS_WAITING, type StatusEntry } from "../../types";

type Reports = readonly Pick<StatusEntry, "paneID" | "value">[];

// A tab marked as left by an agent that names no conversation: nothing but the
// agent getting to work there says it is back.
const awaitsReturn = (t: TerminalInstance) => t.agentEnded === true && !t.resumeCmd;

function reported(t: TerminalInstance, entries: Reports): TerminalInstance {
  const own = entries.filter((e) => e.paneID === t.id);
  if (!isTerminalTab(t) || own.length === 0) return t;
  const back = awaitsReturn(t) && own.some((e) => e.value === STATUS_RUNNING || e.value === STATUS_WAITING);
  if (t.agentReports && !back) return t;
  return { ...t, agentReports: true, ...(back && { agentEnded: undefined }) };
}

/** `tree` with the tabs `entries` speak for marked as running an agent that reports. */
export function markReporting(tree: PaneNode, entries: Reports): PaneNode {
  let next = tree;
  for (const pane of collectPanes(tree)) {
    const tabs = pane.tabs.map((t) => reported(t, entries));
    if (tabs.every((t, i) => t === pane.tabs[i])) continue;
    next = mapPane(next, pane.id, (p) => ({ ...p, tabs }));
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
  const waiting = !!tree && collectTerminals(tree).some((t) => isTerminalTab(t) && (!t.agentReports || awaitsReturn(t)));
  useEffect(() => {
    if (IS_MIRROR_WINDOW || !waiting) return;
    const check = () => {
      const current = treeRef.current;
      const entries = knownStatusEntries(projectName);
      if (!current || !entries?.length) return;
      const next = markReporting(current, entries);
      if (next !== current) applyTree(next);
    };
    check();
    return onStatusEntriesChange(check);
  }, [projectName, waiting, treeRef, applyTree]);
}
