import { useState } from "react";
import { Pin, PinOff } from "lucide-react";
import type { notes } from "../../bridge/models";
import { PlusIcon, PencilIcon, TrashIcon, SidebarIcon, SearchIcon } from "./icons";
import { NoteDraftMark } from "./notes/NoteDraftMark";
import { ChatNameInput } from "./notes/ChatNameInput";
import { DeleteChatDialog } from "./notes/DeleteChatDialog";
import { SharedNotesChip } from "./notes/SharedNotesChip";

interface ChatListProps {
  chats: notes.Chat[];
  activeId: string | null;
  // Chats with a note started and not sent.
  drafts: readonly string[];
  // The original whose notes a copy shows, when this project is a copy.
  sharedWith: string;
  // The chat whose name is being typed.
  namingId: string | null;
  onNaming: (id: string) => void;
  onNamed: (typed: boolean) => void;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onSearch: () => void;
  onRename: (id: string, title: string) => void;
  onPin: (id: string, pinned: boolean) => void;
  onDelete: (id: string) => void;
  onCollapse: () => void;
  canDelete: boolean;
}

export function ChatList({
  chats,
  activeId,
  drafts,
  sharedWith,
  namingId,
  onNaming,
  onNamed,
  onSelect,
  onCreate,
  onSearch,
  onRename,
  onPin,
  onDelete,
  onCollapse,
  canDelete,
}: ChatListProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  return (
    <div className="-ml-2 flex w-52 shrink-0 flex-col border-r border-[var(--border)] pr-2">
      <div className="flex items-center justify-between px-2 pb-2 pt-3">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
          Chats
        </span>
        <div className="flex items-center gap-0.5">
          <button
            onClick={onSearch}
            className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            title="Search notes"
            aria-label="Search notes"
          >
            <SearchIcon />
          </button>
          <button
            onClick={onCreate}
            className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            title="New chat"
            aria-label="New chat"
          >
            <PlusIcon />
          </button>
          <button
            onClick={onCollapse}
            className="flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            title="Collapse sidebar"
            aria-label="Collapse sidebar"
          >
            <SidebarIcon />
          </button>
        </div>
      </div>
      {sharedWith && (
        <div className="flex min-w-0 px-2 pb-2">
          <SharedNotesChip sharedWith={sharedWith} />
        </div>
      )}
      <div className="flex-1 overflow-y-auto pb-2">
        {chats.map((c) => {
          const active = c.id === activeId;
          const renaming = c.id === namingId;
          // Row holds nested interactive children (rename input, pencil,
          // trash), which is why this isn't a <button> — role+key handler
          // gives keyboard parity without breaking HTML nesting rules.
          return (
            <div
              key={c.id}
              role="button"
              tabIndex={renaming ? -1 : 0}
              aria-pressed={active}
              onClick={() => !renaming && onSelect(c.id)}
              onKeyDown={(e) => {
                if (renaming || e.target !== e.currentTarget) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect(c.id);
                }
              }}
              className={`group flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1.5 text-sm transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--text-primary)]/30 ${
                active
                  ? "bg-[var(--bg-hover)] text-[var(--text-primary)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]/60"
              }`}
            >
              {renaming ? (
                <ChatNameInput chat={c} onRename={onRename} onDone={onNamed} />
              ) : (
                <>
                  {c.pinned && <Pin size={11} aria-label="Pinned" className="shrink-0 text-[var(--text-muted)]" />}
                  <span className="flex-1 truncate">{c.title}</span>
                  <span className="shrink-0 text-[11px] text-[var(--text-muted)] group-hover:hidden group-focus-within:hidden">
                    {!active && drafts.includes(c.id) ? <NoteDraftMark /> : relativeShort(c.updatedAt)}
                  </span>
                  <div className="hidden shrink-0 items-center gap-0.5 group-hover:flex group-focus-within:flex">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onPin(c.id, !c.pinned);
                      }}
                      className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-primary)] hover:text-[var(--text-primary)]"
                      title={c.pinned ? "Unpin" : "Pin to top"}
                      aria-label={c.pinned ? "Unpin chat" : "Pin chat to top"}
                    >
                      {c.pinned ? <PinOff size={12} /> : <Pin size={12} />}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onNaming(c.id);
                      }}
                      className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-primary)] hover:text-[var(--text-primary)]"
                      title="Rename"
                      aria-label="Rename chat"
                    >
                      <PencilIcon />
                    </button>
                    {canDelete && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmDeleteId(c.id);
                        }}
                        className="flex h-5 w-5 items-center justify-center rounded text-[var(--text-muted)] hover:bg-[var(--bg-primary)] hover:text-[var(--accent-red)]"
                        title="Delete"
                        aria-label="Delete chat"
                      >
                        <TrashIcon />
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      <DeleteChatDialog
        chat={chats.find((c) => c.id === confirmDeleteId) ?? null}
        onCancel={() => setConfirmDeleteId(null)}
        onDelete={onDelete}
      />
    </div>
  );
}

function relativeShort(ts: number): string {
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 604800) return `${Math.floor(s / 86400)}d`;
  return new Date(ts).toLocaleDateString([], { month: "short", day: "numeric" });
}
