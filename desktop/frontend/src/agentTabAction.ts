import { closeAgentTab } from "./agentTabClose";
import type { AgentTabAction } from "./components/SidebarAgentMenu";
import type { SidebarAgentRow } from "./sidebarAgents";
import { useAppStore } from "./store/app";
import { useTabShares } from "./store/tabShares";

/** Does to an agent's tab what its menu asks, without opening it: the same
 *  requests a phone or another Mac sends by terminal id, which mount the
 *  project if it wasn't. `at` is where the menu was. */
export function runAgentTabAction(
  projectName: string,
  agent: SidebarAgentRow,
  action: AgentTabAction,
  at: { x: number; y: number },
): void {
  const id = agent.terminalId;
  if (!id) return;
  if (action === "share") {
    useTabShares.getState().openShareDialog({
      terminalId: id,
      project: projectName,
      label: agent.title,
      anchor: { left: at.x, top: at.y, right: at.x, bottom: at.y },
    });
    return;
  }
  if (action === "close") return closeAgentTab(projectName, id, agent);
  useAppStore.getState().triggerRemoteTerminalOp(projectName, action, id, "", []);
}
