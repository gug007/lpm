import { Clock } from "lucide-react";
import { sendTerminalInput } from "../../terminal-io";
import { ConversationLimitActions } from "./ConversationLimitActions";
import { LINK_BUTTON, PILL_BUTTON, useConversationScope } from "./conversationScope";

// Claude drops its wait on Esc, and stays at its prompt.
const ESC = "\x1b";

interface ConversationLimitWaitProps {
  /** Claude's line for the limit it hit. */
  text: string;
  /** When Claude goes on by itself: "at 4am"; null once it did. */
  when: string | null;
}

// A turn the plan's limit stopped only until it resets: Claude waits, and then
// goes on by itself. It can be told not to, or go on now on another account.
export function ConversationLimitWait({ text, when }: ConversationLimitWaitProps) {
  const { terminalId, accounts, showTerminal } = useConversationScope();
  const stay = () => {
    if (terminalId) void sendTerminalInput(terminalId, ESC);
  };
  return (
    <div className="flex flex-col gap-1.5 rounded-[10px] bg-[color-mix(in_srgb,var(--accent-blue)_9%,transparent)] px-3 py-2.5">
      <p className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)]">
        <Clock size={14} aria-hidden="true" className="shrink-0 text-[var(--accent-blue)]" />
        {when === null ? "Claude went on by itself once the limit reset" : `Claude will continue by itself ${when}`}
      </p>
      <p className="select-text break-words text-[12.5px] text-[var(--text-secondary)]">{text}</p>
      {when !== null &&
        (accounts ? (
          <ConversationLimitActions accounts={accounts} instead={{ label: "Don't continue", run: stay }} always />
        ) : (
          <div className="mt-1 flex items-center gap-3">
            <button type="button" onClick={stay} className={PILL_BUTTON}>
              Don't continue
            </button>
            <button type="button" onClick={showTerminal} className={LINK_BUTTON}>
              Show terminal
            </button>
          </div>
        ))}
    </div>
  );
}
