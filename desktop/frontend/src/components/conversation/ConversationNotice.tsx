import { FoldVertical } from "lucide-react";
import { providerMeta } from "../../agentStatus";
import { formatDuration } from "../../jobsFormat";
import { CARRY_ON, noticeKind } from "../../conversation/notices";
import type { StopRecap } from "../../conversation/stopRecap";
import type { NoticeItem } from "../../conversation/types";
import { Tooltip } from "../ui/Tooltip";
import { ConversationContextCard } from "./ConversationContextCard";
import { ConversationFailed } from "./ConversationFailed";
import { LINK_BUTTON, useConversationScope, useConversationState } from "./conversationScope";
import { ConversationStopRecap } from "./ConversationStopRecap";

// What happened to the conversation itself. A failed request is a card that says
// the turn stopped, or that it goes on once the plan's limit resets; a stop is
// a quiet line, or a recap of where the turn had got to when it had to-dos or
// edits; after a compaction the agent no longer sees what's above, which a band
// says. Under the last entry, with the agent idle, each offers the next step.
export function ConversationNotice({ item, recap }: { item: NoticeItem; recap?: StopRecap }) {
  const { session, send } = useConversationScope();
  const next = useConversationState((state) => !state.live && state.newest === item.id);
  const after = useConversationState((state) => state.stopped.get(item.id));
  const meter = useConversationState((state) => (state.compaction === item.id ? state.meter : undefined));
  const kind = noticeKind(item);
  const carryOn = () => send(CARRY_ON);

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
  if (kind === "error") return <ConversationFailed item={item} next={next} onTryAgain={carryOn} />;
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
