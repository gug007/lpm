import { useAgentDialog } from "../../agentDialogScreen";
import { openToReply } from "../../store/composerDrafts";
import { hasInteractivePaneSession } from "../InteractivePane";
import { MiniViewReply } from "../miniview/MiniViewReply";
import { BoardCardAsk } from "./BoardCardAsk";
import { BoardCardWaiting } from "./BoardCardWaiting";

interface BoardCardReplyProps {
  terminalId: string;
  since: number | null;
  agentName: string;
  onOpen: () => void;
}

/** How a waiting card answers its agent: the question on its screen with its
 *  choices, else a line to reply in. A tab this window hasn't opened can't be
 *  answered from here, so Reply opens its chat ready to type in. */
export function BoardCardReply({ terminalId, since, agentName, onOpen }: BoardCardReplyProps) {
  const dialog = useAgentDialog(terminalId);
  if (!hasInteractivePaneSession(terminalId)) {
    const reply = () => {
      openToReply(terminalId);
      onOpen();
    };
    return <BoardCardWaiting waiting={null} onReply={reply} onOpen={onOpen} />;
  }
  if (dialog) return <BoardCardAsk terminalId={terminalId} since={since} dialog={dialog} onOpen={onOpen} />;
  return <MiniViewReply terminalId={terminalId} agentName={agentName} />;
}
