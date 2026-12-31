import { closeAgentTab } from "./agentTabClose";
import type { AgentTabAction } from "./components/SidebarAgentMenu";
import { statusProvider } from "./agentStatus";
import { stopAgentTab } from "./hooks/useAgentStop";
import { agentName, type SidebarAgentRow } from "./sidebarAgents";
import { useAppStore } from "./store/app";
import { useTabRename } from "./store/tabRename";
import { useTabShares } from "./store/tabShares";
import { terminalTarget } from "./store/terminalTargets";
import { useTTSStore } from "./store/tts";
import { isReading } from "./tts/readingTab";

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
  if (action === "rename") {
    useTabRename.getState().ask({
      project: projectName,
      terminalId: id,
      name: agentName(agent),
      emoji: terminalTarget(id)?.emoji,
    });
    return;
  }
  if (action === "readAnswer" && isReading(id)) return useTTSStore.getState().stopReading();
  if (action === "stop") return stopAgentTab(id, statusProvider(agent.key));
  if (action === "close") return closeAgentTab(projectName, id, agent);
  useAppStore.getState().triggerRemoteTerminalOp(projectName, action, id, "", []);
}
