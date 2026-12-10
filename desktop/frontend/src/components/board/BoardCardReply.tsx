import { useAgentDialog } from "../../agentDialogScreen";
import { hasInteractivePaneSession } from "../InteractivePane";
import { MiniViewReply } from "../miniview/MiniViewReply";

/** How a waiting card answers its agent, the way its mini view would. Only a
 *  tab open in this window can be answered from here. */
export function BoardCardReply({ terminalId, agentName }: { terminalId: string; agentName: string }) {
  const dialog = useAgentDialog(terminalId);
  if (!hasInteractivePaneSession(terminalId)) return null;
  return <MiniViewReply terminalId={terminalId} agentName={agentName} dialog={dialog} waiting />;
}
