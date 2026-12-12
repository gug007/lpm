import { providerMeta } from "../../agentStatus";
import { useAgentDialog } from "../../agentDialogScreen";
import type { AgentSessionProvider } from "../../agentSession";
import { COLUMN, useConversationScope } from "./conversationScope";
import { ConversationAsk } from "./ConversationAsk";
import { ConversationKeys } from "./ConversationKeys";
import { ConversationRecentChats } from "./ConversationRecentChats";
import { ConversationStartTodos } from "./ConversationStartTodos";

// A chat with nothing in it yet: what it can start from (a recent chat, a
// to-do) and the keys it takes, or the question the agent asks before it
// starts, such as whether to trust the folder, which comes before the hooks
// that would report it waiting. Read only while it's shown.
export function ConversationStart({
  terminalId,
  agent,
  active,
  onShowTerminal,
}: {
  terminalId: string;
  agent: AgentSessionProvider;
  active: boolean;
  onShowTerminal: () => void;
}) {
  const dialog = useAgentDialog(active ? terminalId : null);
  const { projectName, session, recent, send } = useConversationScope();
  if (!dialog) {
    return (
      <ConversationKeys agent={agent}>
        {recent && <ConversationRecentChats projectName={projectName} self={session.sessionId} recent={recent} />}
        <ConversationStartTodos projectName={projectName} terminalId={terminalId} agent={agent} send={send} />
      </ConversationKeys>
    );
  }
  return (
    <div className={`${COLUMN} py-10`}>
      <ConversationAsk terminalId={terminalId} agent={providerMeta(agent).short} since={null} onShowTerminal={onShowTerminal} />
    </div>
  );
}
