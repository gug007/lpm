import { providerMeta } from "../../agentStatus";
import { chatTitle, type ChatHit } from "../../conversation/chatSearch";
import { relativeTime } from "../../relativeTime";
import { ConversationChatHitRow } from "./ConversationChatHitRow";

// One of the project's other chats that says the words: its title, which opens
// it at the latest match, when it was last used, and where the words are, each
// a row that opens it there, with who said them.
export function ConversationChatHit({
  listId,
  first,
  hits,
  selected,
  onSelect,
  onOpen,
}: {
  listId: string;
  /** The title's place in the list; the lines follow it. */
  first: number;
  hits: ChatHit[];
  selected: number;
  onSelect: (index: number) => void;
  onOpen: (index: number) => void;
}) {
  const chat = hits[0];
  const agent = providerMeta(chat.provider).short;
  const row = (index: number) => ({ listId, index, selected: index === selected, onSelect, onOpen });
  return (
    <div role="group" aria-label={chatTitle(chat)} className="py-[5px]">
      <ConversationChatHitRow {...row(first)}>
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-[var(--text-primary)]">{chatTitle(chat)}</span>
          <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-muted)]">
            {relativeTime(Math.floor(chat.updatedAt / 1000))}
          </span>
        </div>
      </ConversationChatHitRow>
      {hits.map((hit, index) => (
        <ConversationChatHitRow key={index} {...row(first + 1 + index)}>
          <p className="line-clamp-2 break-words text-xs leading-[1.45] text-[var(--text-secondary)]">
            <span className="text-[var(--text-muted)]">{hit.saidBy === "prompt" ? "You" : agent}: </span>
            {hit.before}
            <mark className="rounded-[2px] bg-[color-mix(in_srgb,var(--accent-amber)_35%,transparent)] text-inherit">{hit.found}</mark>
            {hit.after}
          </p>
        </ConversationChatHitRow>
      ))}
    </div>
  );
}
