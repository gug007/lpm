import { useAgentDialog } from "../agentDialogScreen";
import { isPeerName } from "../peer/markers";
import type { SidebarAgentRow } from "../sidebarAgents";
import { useAgentAnswer } from "./useAgentAnswer";
import { usePeerAgentAsk } from "./usePeerAgentAsk";

/** What a waiting agent asks and the way to answer it, wherever its project is:
 *  read off its terminal here, or by the paired computer it runs on. */
export function useRowAsk(projectName: string, agent: SidebarAgentRow, onOpen: () => void) {
  const onPeer = isPeerName(projectName);
  const screen = useAgentDialog(onPeer ? null : agent.terminalId);
  const dialog = screen?.mcpForm ? null : screen;
  const here = useAgentAnswer(agent.terminalId ?? "", dialog, onOpen, agent.since);
  const there = usePeerAgentAsk(projectName, onPeer ? agent.terminalId : null, agent.since, onOpen);
  return onPeer ? there : { dialog, ...here };
}
