import { AlertTriangle, FoldVertical } from "lucide-react";
import { providerMeta } from "../../agentStatus";
import { formatDuration } from "../../jobsFormat";
import { noticeKind } from "../../conversation/notices";
import type { StopRecap } from "../../conversation/stopRecap";
import type { NoticeItem } from "../../conversation/types";
import { isPlanLimitText } from "../../limitSwitchOffer";
import { toast } from "../../notifications/toast";
import { Tooltip } from "../ui/Tooltip";
import { ConversationContextCard } from "./ConversationContextCard";
import { ConversationLimitActions } from "./ConversationLimitActions";
import { LINK_BUTTON, PILL_BUTTON, useConversationScope, useConversationState } from "./conversationScope";
import { ConversationStopRecap } from "./ConversationStopRecap";

// What the agent is told to pick up where it left off.
const CARRY_ON = "continue";

// What happened to the conversation itself. A failed request is a card that says
// the turn stopped, and one a plan's limit stopped offers another account; a
// stop is a quiet line, or a recap of where the turn had got to when it had
// to-dos or edits; after a compaction the agent no longer sees what's above,
// which a band says. Under the last entry, with the agent idle, each offers
// the next step.
export function ConversationNotice({ item, recap }: { item: NoticeItem; recap?: StopRecap }) {
  const { session, send, showTerminal, accounts } = useConversationScope();
  const next = useConversationState((state) => !state.live && state.newest === item.id);
  const after = useConversationState((state) => state.stopped.get(item.id));
  const meter = useConversationState((state) => (state.compaction === item.id ? state.meter : undefined));
  const kind = noticeKind(item);
  const carryOn = () => {
    if (!send(CARRY_ON)) toast.error("Couldn't send it. Try from the terminal.");
  };

  if (kind === "compacted") {
    return (
      <p className="flex items-start gap-2.5 rounded-[10px] bg-[color-mix(in_srgb,var(--accent-blue)_9%,transparent)] px-3 py-2 text-[12.5px] leading-[1.45] text-[var(--text-secondary)]">
        <FoldVertical size={14} aria-hidden="true" className="mt-px shrink-0 text-[var(--accent-blue)]" />
        <span className="min-w-0 flex-1">
          <span className="font-semibold text-[var(--text-primary)]">Context compacted.</span> The agent now works from
          a summary of everything above.
        </span>
        {meter && (
          <Tooltip content={<ConversationContextCard read={meter} />} wide flush side="top" align="end" delay={150}>
            <span tabIndex={0} className={`shrink-0 cursor-default ${LINK_BUTTON}`}>
              {meter.usage.left}% left now
            </span>
          </Tooltip>
        )}
      </p>
    );
  }
  if (kind === "error") {
    return (
      <div className="flex flex-col gap-1.5 rounded-[10px] bg-[color-mix(in_srgb,var(--accent-red)_7%,transparent)] px-3 py-2.5 shadow-[inset_2px_0_0_var(--accent-red)]">
        <p className="flex items-center gap-2 text-[13px] font-semibold text-[var(--text-primary)]">
          <AlertTriangle size={14} aria-hidden="true" className="shrink-0 text-[var(--accent-red-text)]" />
          The request failed and the turn stopped
        </p>
        <p className="select-text break-words text-[12.5px] text-[var(--text-secondary)]">{item.text}</p>
        {next &&
          (accounts && isPlanLimitText(item.text) ? (
            <ConversationLimitActions accounts={accounts} onTryAgain={carryOn} />
          ) : (
            <div className="mt-1 flex items-center gap-3">
              <button type="button" onClick={carryOn} className={PILL_BUTTON}>
                Try again
              </button>
              <button type="button" onClick={showTerminal} className={LINK_BUTTON}>
                Show terminal
              </button>
            </div>
          ))}
      </div>
    );
  }
  if (kind === "interrupted") {
    const said = `You stopped ${providerMeta(session.provider).short}${after !== undefined ? ` after ${formatDuration(after)}` : ""}`;
    if (recap) return <ConversationStopRecap recap={recap} said={said} next={next} onContinue={carryOn} />;
    return (
      <p className="flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
        <span>{said}</span>
        {next && (
          <button type="button" onClick={carryOn} className={LINK_BUTTON}>
            Continue
          </button>
        )}
      </p>
    );
  }
  return <p className="text-center text-xs text-[var(--text-muted)]">{item.text}</p>;
}
