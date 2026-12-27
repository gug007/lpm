import { AlertTriangle } from "lucide-react";
import { limitResetIn } from "../../conversation/planLimit";
import type { NoticeItem } from "../../conversation/types";
import { useAgentHeld } from "../../conversation/useAgentHeld";
import { isPlanLimitText } from "../../limitSwitchOffer";
import { ConversationLimitActions } from "./ConversationLimitActions";
import { ConversationLimited } from "./ConversationLimited";
import { ConversationLimitWait } from "./ConversationLimitWait";
import { ConversationNoticeActions } from "./ConversationNoticeActions";
import { useConversationScope } from "./conversationScope";

interface ConversationFailedProps {
  item: NoticeItem;
  /** It's the last entry and the agent is idle: what to do next is offered. */
  next: boolean;
  onTryAgain: () => void;
}

// A failed request, which stopped the turn. One a plan's limit stopped says so,
// and offers another account or to go on at the reset, unless Claude waits for
// that by itself.
export function ConversationFailed({ item, next, onTryAgain }: ConversationFailedProps) {
  const { session, terminalId, accounts } = useConversationScope();
  const limited = isPlanLimitText(item.text);
  const held = useAgentHeld(terminalId, next && limited && session.provider === "claude");
  if (item.resumed) return <ConversationLimitWait text={item.text} when={null} />;
  if (held?.kind === "limit") return <ConversationLimitWait text={item.text} when={held.when} />;
  if (limited) {
    const resetsAt = limitResetIn(item.text, item.at ?? Date.now());
    return (
      <ConversationLimited item={item} resetsAt={resetsAt}>
        {next &&
          (accounts ? (
            <ConversationLimitActions accounts={accounts} instead={{ label: "Try again", run: onTryAgain }} resetsAt={resetsAt} />
          ) : (
            <ConversationNoticeActions label="Try again" run={onTryAgain} resetsAt={resetsAt} />
          ))}
      </ConversationLimited>
    );
  }
  return (
    <div className="flex flex-col gap-1.5 rounded-[10px] bg-[color-mix(in_srgb,var(--accent-red)_7%,transparent)] px-3 py-2.5 shadow-[inset_2px_0_0_var(--accent-red)]">
      <p className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)]">
        <AlertTriangle size={14} aria-hidden="true" className="shrink-0 text-[var(--accent-red-text)]" />
        The request failed and the turn stopped
      </p>
      <p className="select-text break-words text-[12.5px] text-[var(--text-secondary)]">{item.text}</p>
      {next && <ConversationNoticeActions label="Try again" run={onTryAgain} />}
    </div>
  );
}
