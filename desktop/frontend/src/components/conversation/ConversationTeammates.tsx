import { Users } from "lucide-react";
import { count } from "../../count";
import { teammateAccent } from "../../conversation/teammates";
import type { TeammateItem } from "../../conversation/types";
import { clockLabel } from "../../sendLater/time";
import { ConversationGroupCard } from "./ConversationGroupCard";
import { ConversationTeammate } from "./ConversationTeammate";
import { ConversationTeammateName } from "./ConversationTeammateName";
import { ConversationTeammateRow } from "./ConversationTeammateRow";

// What teammates sent, delivered together: one message as a card of its own,
// a teammate going idle with nothing to say as a quiet line, and several as
// one card with a line each.
export function ConversationTeammates({ item }: { item: TeammateItem }) {
  const { messages } = item;
  const only = messages.length === 1 ? messages[0] : undefined;
  if (only?.state === "idle" && !only.text) {
    const accent = teammateAccent(only);
    return (
      <p className="flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
        <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: `var(--accent-${accent})` }} />
        <span>
          <ConversationTeammateName message={only} className="font-semibold" />{" "}
          went idle{item.at !== undefined && ` · ${clockLabel(item.at)}`}
        </span>
      </p>
    );
  }
  if (only) return <ConversationTeammate id={item.id} message={only} at={item.at} />;
  return (
    <ConversationGroupCard
      icon={Users}
      label="From teammates"
      title={count(messages.length, "teammate message", "teammate messages")}
      aside={
        item.at !== undefined && (
          <span className="ml-auto shrink-0 text-xs tabular-nums text-[var(--text-muted)]">{clockLabel(item.at)}</span>
        )
      }
    >
      {messages.map((message, i) => (
        <ConversationTeammateRow key={i} id={`${item.id}:${i}`} message={message} />
      ))}
    </ConversationGroupCard>
  );
}
