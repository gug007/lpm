import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { CHAT_SEARCH_MIN, type ChatHit, type ChatSearch } from "../../conversation/chatSearch";
import { ConversationChatHit } from "./ConversationChatHit";
import { chatHitId } from "./chatHitId";

// The project's other chats that say what's typed in find, newest first.
export function ConversationChatHits({
  listId,
  label,
  query,
  groups,
  result,
  searching,
  error,
  selected,
  onSelect,
  onOpen,
}: {
  listId: string;
  label: string;
  query: string;
  groups: { sessionId: string; hits: ChatHit[] }[];
  result: ChatSearch;
  searching: boolean;
  error: string | null;
  /** Among each chat's title and then its lines, one after another. */
  selected: number;
  onSelect: (index: number) => void;
  onOpen: (index: number) => void;
}) {
  useEffect(() => {
    document.getElementById(chatHitId(listId, selected))?.scrollIntoView({ block: "nearest" });
  }, [listId, selected]);
  const words = query.trim();
  let next = 0;
  const note = (text: string) => <p className="px-2 py-1.5 text-xs text-[var(--text-muted)]">{text}</p>;
  if (words.length < CHAT_SEARCH_MIN) return note(`Find what was asked and answered in every ${label} chat.`);
  if (error) return <p className="px-2 py-1.5 text-xs text-[var(--accent-red-text)]">Couldn't search the other chats.</p>;
  if (searching && groups.length === 0) {
    return (
      <p className="flex items-center gap-1.5 px-2 py-1.5 text-xs text-[var(--text-muted)]">
        <Loader2 size={12} className="animate-spin" aria-hidden="true" />
        Searching {label} chats…
      </p>
    );
  }
  return (
    <>
      {groups.length === 0 ? (
        note(`No other ${label} chat says “${words}”.`)
      ) : (
        <div
          id={listId}
          role="listbox"
          aria-label={`Other ${label} chats`}
          aria-busy={searching}
          className={`max-h-[min(360px,50vh)] overflow-y-auto transition-opacity ${searching ? "opacity-60" : ""}`}
        >
          {groups.map((group) => {
            const first = next;
            next += group.hits.length + 1;
            return (
              <ConversationChatHit
                key={group.sessionId}
                listId={listId}
                first={first}
                hits={group.hits}
                selected={selected}
                onSelect={onSelect}
                onOpen={onOpen}
              />
            );
          })}
        </div>
      )}
      {result.more && note(`Searched the latest ${result.searched} chats.`)}
    </>
  );
}
