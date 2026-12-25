import { useState } from "react";
import { Pin, PinOff } from "lucide-react";
import type { notes } from "../../bridge/models";
import { PlusIcon, PencilIcon, TrashIcon, SidebarIcon, SearchIcon } from "./icons";
import { NoteDraftMark } from "./notes/NoteDraftMark";
import { RenameInput } from "./RenameInput";
import { ConfirmDialog } from "./ui/ConfirmDialog";

interface ChatListProps {
  chats: notes.Chat[];
  activeId: string | null;
  // Chats with a note started and not sent.
  drafts: readonly string[];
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
  onSelect,
  onCreate,
  onSearch,
  onRename,
  onPin,
  onDelete,
  onCollapse,
  canDelete,
}: ChatListProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const confirmChat = confirmDeleteId
    ? chats.find((c) => c.id === confirmDeleteId)
    : null;

  return (
    <div className="-ml-2 flex w-52 shrink-0 flex-col border-r border-[var(--border)] pr-2 @max-[36rem]/notes:hidden">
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
      <div className="flex-1 overflow-y-auto pb-2">
        {chats.map((c) => {
          const active = c.id === activeId;
          const renaming = c.id === renamingId;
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
                <RenameInput
                  initialValue={c.title}
                  onCommit={(v) => {
                    const trimmed = v.trim();
                    if (trimmed && trimmed !== c.title) onRename(c.id, trimmed);
                    setRenamingId(null);
                  }}
                  onCancel={() => setRenamingId(null)}
                />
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
                        setRenamingId(c.id);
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

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete chat?"
        body={
          <>
            This will permanently delete{" "}
            <span className="font-medium text-[var(--text-primary)]">
              {confirmChat?.title}
            </span>{" "}
            and every message inside it.
          </>
        }
        confirmLabel="Delete"
        variant="destructive"
        onCancel={() => setConfirmDeleteId(null)}
        onConfirm={() => {
          if (confirmDeleteId) onDelete(confirmDeleteId);
          setConfirmDeleteId(null);
        }}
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
