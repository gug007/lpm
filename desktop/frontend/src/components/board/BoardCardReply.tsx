import { useAgentDialog } from "../../agentDialogScreen";
import { hasInteractivePaneSession } from "../InteractivePane";
import { MiniViewReply } from "../miniview/MiniViewReply";
import { BoardCardAsk } from "./BoardCardAsk";

interface BoardCardReplyProps {
  terminalId: string;
  agentName: string;
  onOpen: () => void;
}

/** How a waiting card answers its agent: the question on its screen with its
 *  choices, else a line to reply in. Only a tab open in this window can be
 *  answered from here. */
export function BoardCardReply({ terminalId, agentName, onOpen }: BoardCardReplyProps) {
  const dialog = useAgentDialog(terminalId);
  if (!hasInteractivePaneSession(terminalId)) return null;
  if (dialog) return <BoardCardAsk terminalId={terminalId} dialog={dialog} onOpen={onOpen} />;
  return <MiniViewReply terminalId={terminalId} agentName={agentName} dialog={null} waiting />;
}
