import { Bot } from "lucide-react";
import type { ToolItem } from "../../conversation/types";
import { ConversationAgentBody } from "./ConversationAgentBody";
import { ConversationCardHeading } from "./ConversationCardHeading";
import { agentTone } from "./ConversationMark";
import { FAILED_RING, SURFACE, useConversationState } from "./conversationScope";
import { useListedFold } from "./useListedFold";

// A subagent the agent sent off, on a card of its own: what it was asked, then
// how it's going and what it found. While the list over the composer shows it,
// only what it was asked and a word for how it stands.
export function ConversationAgent({ item }: { item: ToolItem }) {
  const live = useConversationState((state) => state.live);
  const fold = useListedFold([item]);
  return (
    <div className={`min-w-0 overflow-hidden rounded-xl ${SURFACE} ${item.state === "failed" ? FAILED_RING : ""}`}>
      <ConversationCardHeading
        icon={Bot}
        title={item.subject || item.verb}
        aside={fold && <span className="shrink-0 text-[var(--text-muted)]">· {agentTone(item, live)}</span>}
        fold={fold}
      />
      {(!fold || fold.open) && <ConversationAgentBody item={item} />}
    </div>
  );
}
