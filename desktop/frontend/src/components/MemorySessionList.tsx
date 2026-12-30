import { useMemo } from "react";
import type { ContentZoom } from "../hooks/useContentZoom";
import type { MemoryTab } from "../hooks/useMemoryTabs";
import { MEMORY_SEARCH_FROM, memoryRows } from "../memorySearch";
import { stageOf } from "../memoryStage";
import type { MemorySession } from "../types";
import { MemoryStamp } from "./MemoryStamp";
import { SearchHighlight } from "./SearchHighlight";
import { SquarePenIcon, TrashIcon } from "./icons";
import { MemorySearchField } from "./memory/MemorySearchField";
import { SessionTabs } from "./memory/SessionTabs";

interface MemorySessionListProps {
  sessions: MemorySession[];
  // The open tabs whose agent keeps each session, by its name.
  tabs: ReadonlyMap<string, MemoryTab[]>;
  zoom: ContentZoom;
  // Kept by the tab, so coming back from a session finds the same results.
  query: string;
  onQuery: (query: string) => void;
  onOpen: (name: string) => void;
  onRename: (session: MemorySession) => void;
  onDelete: (session: MemorySession) => void;
}

// Rename and delete sit outside the card button rather than inside it — a button
// nested in a button is invalid, and the row stays one keyboard stop for opening.
export function MemorySessionList({
  sessions,
  tabs,
  zoom,
  query,
  onQuery,
  onOpen,
  onRename,
  onDelete,
}: MemorySessionListProps) {
  const rows = useMemo(
    () =>
      memoryRows(sessions, query).map((row) => ({
        ...row,
        stage: query.trim() ? null : stageOf(row.session.content),
      })),
    [sessions, query],
  );
  const searchable = sessions.length >= MEMORY_SEARCH_FROM || query !== "";
  return (
    <div className="min-h-0 flex-1 overflow-y-auto" ref={zoom.surfaceRef}>
      <div className="mx-auto max-w-2xl px-6 pb-5" style={{ zoom: zoom.zoom }}>
        {searchable ? (
          <div className="sticky top-0 z-10 bg-[var(--bg-primary)] pb-3 pt-5">
            <MemorySearchField value={query} onChange={onQuery} />
          </div>
        ) : (
          <div className="h-5" />
        )}
        {rows.length === 0 && (
          <p role="status" className="px-3 py-8 text-center text-[13px] text-[var(--text-muted)]">
            No session matches “{query.trim()}”.
          </p>
        )}
        <ul className="flex flex-col gap-2.5">
          {rows.map(({ session: s, subtitle, found, stage }) => {
            const open = tabs.get(s.name);
            return (
              <li
                key={s.name}
                className="group relative rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)]/50 transition-colors hover:border-[var(--text-muted)]/40 hover:bg-[var(--bg-hover)]"
              >
                <button
                  onClick={() => onOpen(s.name)}
                  className={`flex w-full flex-col gap-1 rounded-xl px-4 pt-3.5 text-left ${open ? "pb-2" : "pb-3.5"}`}
                >
                  <span className="flex w-full items-baseline gap-3">
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--text-primary)]">
                      <SearchHighlight text={s.title} query={query} />
                    </span>
                    <span className="group-hover:invisible group-focus-within:invisible">
                      <MemoryStamp session={s} />
                    </span>
                  </span>
                  {subtitle && (
                    <span className="line-clamp-1 text-xs leading-5 text-[var(--text-muted)]">
                      <SearchHighlight text={subtitle} query={query} />
                    </span>
                  )}
                  {stage && (
                    <span className="line-clamp-1 text-xs leading-5 text-[var(--text-secondary)]">
                      {stage.next && <span className="font-medium text-[var(--text-primary)]">Next: </span>}
                      {stage.text}
                    </span>
                  )}
                  {found && (
                    <span className="line-clamp-1 text-xs leading-5 text-[var(--text-secondary)]">
                      <SearchHighlight text={found} query={query} />
                    </span>
                  )}
                </button>
                <span className="absolute right-3 top-3 flex items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
                  <button
                    onClick={() => onRename(s)}
                    title="Rename session"
                    aria-label={`Rename ${s.title}`}
                    className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-primary)] hover:text-[var(--text-primary)]"
                  >
                    <SquarePenIcon size={13} />
                  </button>
                  <button
                    onClick={() => onDelete(s)}
                    title="Delete session"
                    aria-label={`Delete ${s.title}`}
                    className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-primary)] hover:text-[var(--accent-red)]"
                  >
                    <TrashIcon />
                  </button>
                </span>
                {open && <SessionTabs tabs={open} className="mx-4 border-t border-[var(--border)] pb-2.5 pt-2" />}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
