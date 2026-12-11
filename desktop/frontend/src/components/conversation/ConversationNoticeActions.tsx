import { LINK_BUTTON, PILL_BUTTON, useConversationScope } from "./conversationScope";

interface ConversationNoticeActionsProps {
  label: string;
  run: () => void;
}

// What to do next under a turn that stopped, where the tab can't move to
// another account (ConversationLimitActions).
export function ConversationNoticeActions({ label, run }: ConversationNoticeActionsProps) {
  const { showTerminal } = useConversationScope();
  return (
    <div className="mt-1 flex items-center gap-3">
      <button type="button" onClick={run} className={PILL_BUTTON}>
        {label}
      </button>
      <button type="button" onClick={showTerminal} className={LINK_BUTTON}>
        Show terminal
      </button>
    </div>
  );
}
