import { askClose, busyInRow } from "./closeGuard";
import type { OpenAgentLine } from "./openAgentLines";
import type { SidebarAgentRow } from "./sidebarAgents";
import { useAppStore } from "./store/app";

/** Close an agent's tab from outside its project, asking first while the agent
 *  is mid-task (`row` says whether it is). */
export function closeAgentTab(project: string, terminalId: string, row?: SidebarAgentRow): void {
  const run = (op: "close" | "closeWhenDone") =>
    useAppStore.getState().triggerRemoteTerminalOp(project, op, terminalId, "", []);
  const busy = row ? busyInRow(row) : null;
  if (!busy) return run("close");
  askClose({
    what: "tab",
    agents: [busy],
    closeNow: () => run("close"),
    closeWhenDone: () => run("closeWhenDone"),
  });
}

/** Close an agent listed in its project's card, asking first while it is
 *  mid-task or nothing says whether it is. */
export function closeListedAgent(project: string, line: OpenAgentLine): void {
  if (!line.unsure) return closeAgentTab(project, line.terminalId, line.row);
  const close = () => useAppStore.getState().triggerRemoteTerminalOp(project, "close", line.terminalId, "", []);
  askClose({
    what: "tab",
    agents: [{ key: line.terminalId, name: line.title, count: 1, asking: 0 }],
    unsure: true,
    closeNow: close,
    closeWhenDone: close,
  });
}

/** Close several idle agents' tabs at once, behind one Undo. */
export function closeIdleAgentTabs(project: string, terminalIds: string[]): void {
  useAppStore.getState().triggerRemoteTerminalOp(project, "closeIdle", "", "", terminalIds);
}
