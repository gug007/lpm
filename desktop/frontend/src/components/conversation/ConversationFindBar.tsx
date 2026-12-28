import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Loader2, Search, X } from "lucide-react";
import { chatGroups, chatSession, chatStops, type ChatStop } from "../../conversation/chatSearch";
import { useChatSearch } from "../../conversation/useChatSearch";
import type { ConversationFeed } from "../../conversation/useConversationFeed";
import { getProjectTerminals } from "../../terminals";
import { findResultsLabel } from "../terminal/terminalFind";
import { chatHitId } from "./chatHitId";
import { ConversationChatHits } from "./ConversationChatHits";
import { ConversationFindButton } from "./ConversationFindButton";
import { ConversationFindScope, type FindScope } from "./ConversationFindScope";
import { COLUMN, FLOATING_SURFACE, HAIRLINE, type ConversationActions } from "./conversationScope";
import type { ConversationFind } from "./useConversationFind";
import { useFindFurtherBack } from "./useFindFurtherBack";

// Find in the conversation, in a row of its own over it that covers none of it,
// or in every chat of the project, listed under the row. `focusKey` changes each
// time the shortcut asks again, to land in the field.
export function ConversationFindBar({
  find,
  focusKey,
  feed,
  goFar,
  projectName,
  sessionId,
  chats,
  zoom,
}: {
  find: ConversationFind;
  focusKey: number;
  /** The chat, to look further back than what's loaded of it. */
  feed: Pick<ConversationFeed, "list" | "lookBack">;
  /** To an entry too far back to go through with find. */
  goFar: (id: string) => void;
  projectName: string;
  sessionId: string | undefined;
  chats: ConversationActions["chats"];
  zoom: number;
}) {
  const field = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [scope, setScope] = useState<FindScope>("chat");
  const [selected, setSelected] = useState(0);
  const everywhere = !!chats && scope === "all";
  const back = useFindFurtherBack(find, feed, !everywhere, goFar);
  const search = useChatSearch(projectName, find.query, sessionId, everywhere);
  // The chats hidden from Resume session stay out of these results too.
  const groups = useMemo(() => {
    const hidden = new Set(getProjectTerminals(projectName).hiddenSessions ?? []);
    return chatGroups(search.result.hits.filter((hit) => !hidden.has(`${hit.provider}:${hit.sessionId}`)));
  }, [search.result.hits, projectName]);
  const stops = useMemo(() => chatStops(groups), [groups]);
  const at = Math.min(selected, stops.length - 1);
  useEffect(() => {
    field.current?.focus();
    field.current?.select();
  }, [focusKey]);
  const open = (stop: ChatStop | undefined) => {
    if (!stop || !chats) return;
    find.close();
    chats.open(chatSession(stop.hit), find.query.trim(), stop.item);
  };
  const pickScope = (next: FindScope) => {
    setScope(next);
    setSelected(0);
    field.current?.focus();
  };
  const placeholder = everywhere ? `Find in ${chats.label} chats` : "Find in the chat";
  return (
    <div
      role="search"
      className={`@container relative z-30 shrink-0 border-b bg-[var(--terminal-bg)] ${HAIRLINE}`}
    >
      <div className={`${COLUMN} relative flex flex-wrap items-center gap-x-1 py-1.5 @lg:flex-nowrap`} style={{ zoom }}>
        <Search size={13} aria-hidden="true" className="shrink-0 text-[var(--text-muted)]" />
        <input
          ref={field}
          value={find.query}
          onChange={(e) => {
            setSelected(0);
            find.search(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              find.close();
            } else if (everywhere && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
              e.preventDefault();
              if (stops.length > 0) setSelected((at + (e.key === "ArrowDown" ? 1 : -1) + stops.length) % stops.length);
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (everywhere) open(stops[at]);
              else if (e.shiftKey) back.previous();
              else find.step(1);
            }
          }}
          placeholder={placeholder}
          aria-label={placeholder}
          aria-controls={everywhere ? listId : undefined}
          aria-activedescendant={everywhere && at >= 0 ? chatHitId(listId, at) : undefined}
          spellCheck={false}
          className="ml-1 h-7 min-w-0 flex-1 bg-transparent text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
        />
        {!everywhere && find.searching && (
          <span aria-live="polite" className="flex shrink-0 items-center gap-1.5 px-1 text-xs tabular-nums text-[var(--text-muted)]">
            {back.looking && <Loader2 size={12} aria-hidden="true" className="animate-spin" />}
            {back.note ?? findResultsLabel({ index: find.current, count: find.count, capped: false })}
          </span>
        )}
        {everywhere && search.searching && (
          <Loader2 size={12} aria-label="Searching" className="mx-1 shrink-0 animate-spin text-[var(--text-muted)]" />
        )}
        {!everywhere && (
          <>
            <ConversationFindButton label="Previous match" onClick={back.previous} disabled={find.count === 0}>
              <ChevronUp size={14} />
            </ConversationFindButton>
            <ConversationFindButton label="Next match" onClick={() => find.step(1)} disabled={find.count === 0}>
              <ChevronDown size={14} />
            </ConversationFindButton>
          </>
        )}
        {chats && (
          <ConversationFindScope
            scope={scope}
            label={chats.label}
            count={everywhere && find.searching ? find.count : null}
            onScope={pickScope}
          />
        )}
        <ConversationFindButton label="Close" onClick={find.close}>
          <X size={14} />
        </ConversationFindButton>
        {everywhere && (
          <div className={`absolute inset-x-6 top-full mt-1 rounded-lg border p-1 shadow-lg ${FLOATING_SURFACE}`}>
            <ConversationChatHits
              listId={listId}
              label={chats.label}
              query={find.query}
              groups={groups}
              result={search.result}
              searching={search.searching}
              error={search.error}
              selected={at}
              onSelect={setSelected}
              onOpen={(index) => open(stops[index])}
            />
          </div>
        )}
      </div>
    </div>
  );
}
