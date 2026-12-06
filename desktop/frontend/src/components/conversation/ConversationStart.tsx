import { providerMeta } from "../../agentStatus";
import { useAgentDialog } from "../../agentDialogScreen";
import type { AgentSessionProvider } from "../../agentSession";
import { COLUMN } from "./conversationScope";
import { ConversationAsk } from "./ConversationAsk";
import { ConversationKeys } from "./ConversationKeys";

// A chat with nothing in it yet: the keys it takes, or the question the agent
// asks before it starts, such as whether to trust the folder, which comes
// before the hooks that would report it waiting. Read only while it's shown.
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
  if (!dialog) return <ConversationKeys agent={agent} />;
  return (
    <div className={`${COLUMN} py-10`}>
      <ConversationAsk terminalId={terminalId} agent={providerMeta(agent).short} since={null} onShowTerminal={onShowTerminal} />
    </div>
  );
}
