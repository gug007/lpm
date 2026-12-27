import { ConversationLimitReset } from "./ConversationLimitReset";
import { LINK_BUTTON, PILL_BUTTON, QUIET_BUTTON, useConversationScope } from "./conversationScope";

interface ConversationNoticeActionsProps {
  label: string;
  run: () => void;
  /** When the plan's limit that stopped it resets: null where the agent didn't say, absent for any other stop. */
  resetsAt?: number | null;
}

// What to do next under a turn that stopped, where the tab can't move to
// another account (ConversationLimitActions).
export function ConversationNoticeActions({ label, run, resetsAt }: ConversationNoticeActionsProps) {
  const { showTerminal, terminalId } = useConversationScope();
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
      {terminalId && resetsAt !== undefined && <ConversationLimitReset terminalId={terminalId} resetsAt={resetsAt} />}
      <button type="button" onClick={run} className={resetsAt && resetsAt > Date.now() ? QUIET_BUTTON : PILL_BUTTON}>
        {label}
      </button>
      <button type="button" onClick={showTerminal} className={LINK_BUTTON}>
        Show terminal
      </button>
    </div>
  );
}
