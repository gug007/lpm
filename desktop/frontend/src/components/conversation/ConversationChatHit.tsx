import { providerMeta } from "../../agentStatus";
import { chatTitle, type ChatHit } from "../../conversation/chatSearch";
import { relativeTime } from "../../relativeTime";

// One of the project's other chats that says the words: its title, when it was
// last used, and where the words are, each with who said them.
export function ConversationChatHit({
  id,
  hits,
  selected,
  onHover,
  onOpen,
}: {
  id: string;
  hits: ChatHit[];
  selected: boolean;
  onHover: () => void;
  onOpen: () => void;
}) {
  const first = hits[0];
  const agent = providerMeta(first.provider).short;
  return (
    <div
      id={id}
      role="option"
      aria-selected={selected}
      onMouseMove={onHover}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onOpen}
      className={`cursor-pointer rounded-md px-2 py-1.5 ${selected ? "bg-[var(--bg-active)]" : ""}`}
    >
      <div className="flex min-w-0 items-baseline gap-2">
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-[var(--text-primary)]">{chatTitle(first)}</span>
        <span className="shrink-0 text-[11px] tabular-nums text-[var(--text-muted)]">
          {relativeTime(Math.floor(first.updatedAt / 1000))}
        </span>
      </div>
      {hits.map((hit, index) => (
        <p key={index} className="mt-0.5 line-clamp-2 break-words text-xs leading-[1.45] text-[var(--text-secondary)]">
          <span className="text-[var(--text-muted)]">{hit.saidBy === "prompt" ? "You" : agent}: </span>
          {hit.before}
          <mark className="rounded-[2px] bg-[color-mix(in_srgb,var(--accent-amber)_35%,transparent)] text-inherit">{hit.found}</mark>
          {hit.after}
        </p>
      ))}
    </div>
  );
}
