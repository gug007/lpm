import type { RefObject } from "react";
import { resumableSessionOf, resumableSessionRefOf } from "../../agentSession";
import { isInteractivePaneSessionDead } from "../../components/InteractivePane";
import { collectPanes, findTerminalLocation, mapPane, type PaneNode, type TerminalInstance } from "../../paneTree";
import { pendingClosesForProject, type PendingClose } from "../../pendingClose";

interface HeldChatOptions {
  projectName: string;
  resumeCmd: string;
  // Asked for from a phone: whoever is at this Mac keeps the tabs they're on.
  background: boolean;
  treeRef: RefObject<PaneNode | null>;
  focusedRef: RefObject<string | null>;
  applyTree: (next: PaneNode | null, focus?: string | null) => void;
}

// Bringing back a tab whose agent was quit, or whose terminal ended, would
// continue nothing: that chat starts again in a new one.
const mayStillRun = (tab: TerminalInstance) => !tab.agentEnded && !isInteractivePaneSessionDead(tab.id);

function heldCloseOf(projectName: string, resumeCmd: string): PendingClose | undefined {
  const sessionId = resumableSessionRefOf(resumeCmd)?.sessionId;
  const holdsChat = (tab: TerminalInstance) =>
    tab.resumeCmd === resumeCmd || (sessionId !== undefined && resumableSessionOf(tab)?.sessionId === sessionId);
  return pendingClosesForProject(projectName).findLast(({ tab }) => holdsChat(tab) && mayStillRun(tab));
}

function shownAs(tree: PaneNode, before: PaneNode): PaneNode {
  return collectPanes(before).reduce((next, was) => {
    const shown = was.tabs[was.activeTabIdx]?.id;
    return mapPane(next, was.id, (p) => ({
      ...p,
      activeTabIdx: Math.max(0, p.tabs.findIndex((t) => t.id === shown)),
      activeServiceName: was.activeServiceName,
    }));
  }, tree);
}

/** Undoes the close that still holds the chat `resumeCmd` continues and shows its
 *  tab: its agent runs on until the toast ends, and another one would write to the
 *  same conversation. False when no close holds it. */
export function bringBackHeldChat({
  projectName,
  resumeCmd,
  background,
  treeRef,
  focusedRef,
  applyTree,
}: HeldChatOptions): boolean {
  const held = heldCloseOf(projectName, resumeCmd);
  if (!held) return false;
  const before = treeRef.current;
  const focused = focusedRef.current;
  held.undo();
  const tree = treeRef.current;
  const at = tree && findTerminalLocation(tree, held.tab.id);
  if (!at) return false;
  if (background && before) {
    applyTree(shownAs(tree, before), focused);
    return true;
  }
  const next = mapPane(tree, at.paneId, (p) => ({ ...p, activeTabIdx: at.tabIdx, activeServiceName: undefined }));
  applyTree(next, at.paneId);
  return true;
}
