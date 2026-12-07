import { useAgentScreenTail } from "../../conversation/useAgentScreenTail";
import { MONO, SURFACE } from "./conversationScope";

// Under "needs you" when what the agent asks can't be read as a choice: how its
// screen ends, enough to tell whether it can wait without opening the terminal.
export function ConversationScreenTail({ terminalId }: { terminalId: string }) {
  const lines = useAgentScreenTail(terminalId);
  if (lines.length === 0) return null;
  return (
    <pre
      className={`overflow-hidden whitespace-pre-wrap rounded-lg px-3 py-2 leading-[1.5] text-[var(--text-secondary)] [overflow-wrap:anywhere] ${SURFACE} ${MONO}`}
    >
      {lines.join("\n")}
    </pre>
  );
}
