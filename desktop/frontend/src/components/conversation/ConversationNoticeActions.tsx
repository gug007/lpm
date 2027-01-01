import { ConversationLimitAgents } from "./ConversationLimitAgents";
import { ConversationLimitReset } from "./ConversationLimitReset";
import { LINK_BUTTON, PILL_BUTTON, QUIET_BUTTON, useConversationScope } from "./conversationScope";

interface ConversationNoticeActionsProps {
  label: string;
  run: () => void;
  /** When the plan's limit that stopped it resets: null where the agent didn't say, absent for any other stop. */
  resetsAt?: number | null;
  /** The plan's limit stopped it, so another agent can go on with it. */
  limited?: boolean;
}

// What to do next under a turn that stopped, where the tab can't move to
// another account (ConversationLimitActions).
export function ConversationNoticeActions({ label, run, resetsAt, limited = resetsAt !== undefined }: ConversationNoticeActionsProps) {
  const { showTerminal, terminalId, continueIn } = useConversationScope();
  const handsOver = limited && !!continueIn;
  const quiet = handsOver || (!!resetsAt && resetsAt > Date.now());
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1.5">
      {terminalId && resetsAt !== undefined && <ConversationLimitReset terminalId={terminalId} resetsAt={resetsAt} />}
      {handsOver && <ConversationLimitAgents onPick={continueIn} />}
      <button type="button" onClick={run} className={quiet ? QUIET_BUTTON : PILL_BUTTON}>
        {label}
      </button>
      <button type="button" onClick={showTerminal} className={LINK_BUTTON}>
        Show terminal
      </button>
    </div>
  );
}
