import { useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, MessagesSquare, PanelLeft, Pencil, Pin, PinOff, Plus, Trash2 } from "lucide-react";
import type { notes } from "../../../bridge/models";
import { useAnchoredPanel } from "../../hooks/useAnchoredPanel";
import { useDismissOnEscape } from "../../hooks/useDismissOnEscape";
import { useOverlay } from "../../store/overlay";
import { BTN_SECONDARY } from "../ui/buttons";
import { ChatNameInput } from "./ChatNameInput";
import { DeleteChatDialog } from "./DeleteChatDialog";
import { NoteDraftMark } from "./NoteDraftMark";

const PANEL_WIDTH = 240;
const ITEM =
  "mx-1.5 flex w-[calc(100%-12px)] items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors hover:bg-[var(--bg-hover)]";
const ROW = `${ITEM} text-[var(--text-secondary)] hover:text-[var(--text-primary)]`;
const DELETE = `${ITEM} text-[var(--accent-red-text)]`;
const NAMING = "mx-1.5 flex w-[calc(100%-12px)] items-center px-1.5 py-1";

interface NotesChatSwitcherProps {
  chats: notes.Chat[];
  activeId: string | null;
  // Chats with a note started and not sent.
  drafts: readonly string[];
  // The chat whose name is being typed, in its row here.
  namingId: string | null;
  // The pane has no room for the chat list, so what can be done to a chat there
  // is here.
  narrow: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onShowList: () => void;
  onNaming: (id: string) => void;
  onNamed: (typed: boolean) => void;
  onRename: (id: string, title: string) => void;
  onPin: (id: string, pinned: boolean) => void;
  onDelete: (id: string) => void;
}

// The chat the notes belong to, in the page header: switch to another, start
// one, or open the chat list beside the notes. In a narrow pane, where the list
// never opens, the open chat is renamed, pinned and deleted here.
export function NotesChatSwitcher({
  chats,
  activeId,
  drafts,
  namingId,
  narrow,
  onSelect,
  onCreate,
  onShowList,
  onNaming,
  onNamed,
  onRename,
  onPin,
  onDelete,
}: NotesChatSwitcherProps) {
  const [opened, setOpen] = useState(false);
  const [deleting, setDeleting] = useState<notes.Chat | null>(null);
  const naming = namingId !== null;
  const open = opened || naming;
  const close = () => setOpen(false);
  const { triggerRef, panelRef, style } = useAnchoredPanel<HTMLButtonElement, HTMLDivElement>({
    open,
    onClose: close,
    width: PANEL_WIDTH,
    side: "below",
    align: "right",
    flip: true,
  });
  useOverlay(open);
  // While a name is typed, Escape is the field's.
  useDismissOnEscape(open, close, () => naming);
  const active = chats.find((c) => c.id === activeId);
  const pick = (run: () => void) => () => {
    close();
    run();
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Chat: ${active?.title ?? "none"}`}
        title="Switch chat"
        className={`${BTN_SECONDARY} flex max-w-[220px] items-center gap-1.5`}
      >
        <MessagesSquare size={14} strokeWidth={1.8} className="shrink-0 text-[var(--text-muted)]" />
        <span className="truncate">{active?.title ?? "Chats"}</span>
        <ChevronDown size={13} strokeWidth={2} className="shrink-0 text-[var(--text-muted)]" />
      </button>
      {open &&
        style &&
        createPortal(
          <div
            ref={panelRef}
            style={style}
            role="menu"
            aria-label="Chats"
            className="z-[80] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] py-1.5 shadow-2xl"
          >
            <div className="max-h-64 overflow-y-auto">
              {chats.map((c) =>
                c.id === namingId ? (
                  <div key={c.id} className={NAMING}>
                    <ChatNameInput chat={c} onRename={onRename} onDone={onNamed} />
                  </div>
                ) : (
                <button
                  key={c.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={c.id === activeId}
                  onClick={pick(() => onSelect(c.id))}
                  className={ROW}
                >
                  {c.pinned && <Pin size={12} aria-label="Pinned" className="shrink-0 text-[var(--text-muted)]" />}
                  <span className="min-w-0 flex-1 truncate">{c.title}</span>
                  {c.id !== activeId && drafts.includes(c.id) && <NoteDraftMark />}
                  {c.id === activeId && <Check size={14} strokeWidth={2} className="shrink-0 text-[var(--text-primary)]" />}
                </button>
                ),
              )}
            </div>
            <div className="my-1.5 h-px bg-[var(--border)]" />
            <button type="button" role="menuitem" onClick={pick(onCreate)} className={ROW}>
              <Plus size={14} strokeWidth={1.8} className="shrink-0" />
              New chat
            </button>
            {!narrow && (
              <button type="button" role="menuitem" onClick={pick(onShowList)} className={ROW}>
                <PanelLeft size={14} strokeWidth={1.8} className="shrink-0" />
                Show chat list
              </button>
            )}
            {narrow && active && (
              <>
                <div className="my-1.5 h-px bg-[var(--border)]" />
                <button type="button" role="menuitem" onClick={pick(() => onNaming(active.id))} className={ROW}>
                  <Pencil size={14} strokeWidth={1.8} className="shrink-0" />
                  <span className="truncate">Rename “{active.title}”…</span>
                </button>
                <button type="button" role="menuitem" onClick={pick(() => onPin(active.id, !active.pinned))} className={ROW}>
                  {active.pinned ? (
                    <PinOff size={14} strokeWidth={1.8} className="shrink-0" />
                  ) : (
                    <Pin size={14} strokeWidth={1.8} className="shrink-0" />
                  )}
                  {active.pinned ? "Unpin" : "Pin to top"}
                </button>
                {chats.length > 1 && (
                  <button type="button" role="menuitem" onClick={pick(() => setDeleting(active))} className={DELETE}>
                    <Trash2 size={14} strokeWidth={1.8} className="shrink-0" />
                    Delete chat…
                  </button>
                )}
              </>
            )}
          </div>,
          document.body,
        )}
      <DeleteChatDialog chat={deleting} onCancel={() => setDeleting(null)} onDelete={onDelete} />
    </>
  );
}
