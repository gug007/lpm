import { Bot } from "lucide-react";
import type { ToolItem } from "../../conversation/types";
import { agentTone, type MarkTone } from "./ConversationMark";
import { ConversationAgentRow } from "./ConversationAgentRow";
import { ConversationGroupCard } from "./ConversationGroupCard";
import { useConversationState } from "./conversationScope";
import { useListedFold } from "./useListedFold";

// Subagents sent off together, on one card: how many and how many still work,
// then a line each, what it was asked and where it is. A line opens to what
// it found. While the list over the composer shows them, only the heading.
export function ConversationAgents({ items }: { items: ToolItem[] }) {
  const live = useConversationState((state) => state.live);
  const fold = useListedFold(items);
  const tones = items.map((item) => agentTone(item, live));
  const of = (tone: MarkTone) => tones.filter((t) => t === tone).length;
  const status = (["running", "failed", "stopped"] as const)
    .map((tone) => of(tone) > 0 && `${of(tone)} ${tone}`)
    .filter(Boolean);
  return (
    <ConversationGroupCard
      icon={Bot}
      title={`${items.length} agents`}
      aside={<span className="shrink-0 text-[var(--text-muted)]">· {status.length > 0 ? status.join(", ") : "all done"}</span>}
      fold={fold}
    >
      {items.map((item) => (
        <ConversationAgentRow key={item.id} item={item} />
      ))}
    </ConversationGroupCard>
  );
}
