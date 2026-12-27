import type { AgentSessionProvider } from "../../agentSession";
import type { PendingPrompt } from "../../conversation/pending";
import { ConversationPendingPrompt } from "./ConversationPendingPrompt";
import { useTakeBack } from "./useTakeBack";

// The prompts on their way to the agent, oldest first.
export function ConversationPendingPrompts({
  terminalId,
  agent,
  pending,
  edit,
  onDismiss,
  onShowTerminal,
}: {
  terminalId: string;
  agent: AgentSessionProvider;
  pending: PendingPrompt[];
  edit: (text: string, images?: Record<string, string>) => void;
  onDismiss: (id: string) => void;
  onShowTerminal: () => void;
}) {
  const { taking, takeBack } = useTakeBack(terminalId, pending, onDismiss, edit);
  return pending.map((prompt) => (
    <ConversationPendingPrompt
      key={prompt.id}
      prompt={prompt}
      onDismiss={onDismiss}
      onTakeBack={agent === "claude" ? takeBack : undefined}
      takingBack={taking !== null}
      onShowTerminal={onShowTerminal}
    />
  ));
}
