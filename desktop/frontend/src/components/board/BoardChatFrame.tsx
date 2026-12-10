import { ChevronLeft, ChevronRight, SquareArrowOutUpRight, X } from "lucide-react";
import { useEventListener } from "../../hooks/useEventListener";

// Where the chat's project view stands over the board: ProjectColumns moves its
// wrapper here, so the project's live terminals never remount.
export const BOARD_CHAT_PANEL =
  "fixed inset-x-[72px] top-[52px] bottom-5 z-[41] flex flex-col overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-primary)] px-6 pb-6 shadow-2xl";

const ROUND =
  "pointer-events-auto flex items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] shadow-lg transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";

// Keys meant for what has focus: the terminal takes Esc and arrows as its own,
// and so do fields, menus and dialogs.
function keysBelongElsewhere(e: KeyboardEvent): boolean {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return true;
  const target = e.target instanceof Element ? e.target : null;
  if (target?.closest("input, textarea, select, [contenteditable], .xterm, .monaco-editor, [data-text-scope]"))
    return true;
  return document.querySelector("[data-context-menu], [data-modal-overlay]") !== null;
}

interface BoardChatFrameProps {
  /** The card's place on the board, -1 once it has left it. */
  position: number;
  count: number;
  title: string;
  onStep: (step: 1 | -1) => void;
  onClose: () => void;
  onOpenFull: () => void;
}

/** Around a card's chat opened over the board: a backdrop that closes it, the
 *  arrows to the card before and after, and the way out to its full view. */
export function BoardChatFrame({ position, count, title, onStep, onClose, onOpenFull }: BoardChatFrameProps) {
  const many = count > 1;

  useEventListener("keydown", (e) => {
    if (keysBelongElsewhere(e)) return;
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowLeft" && many) onStep(-1);
    else if (e.key === "ArrowRight" && many) onStep(1);
    else return;
    e.preventDefault();
  });

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/50" onClick={onClose} aria-hidden="true" />
      <div className="pointer-events-none fixed inset-x-[72px] top-0 z-[42] flex h-[52px] items-center gap-3 px-1">
        <span className="min-w-0 flex-1 truncate text-[12px] text-white/80">
          {position >= 0 && (
            <span className="tabular-nums text-white/60">
              {position + 1} of {count} ·{" "}
            </span>
          )}
          {title}
        </span>
        <button
          type="button"
          onClick={onOpenFull}
          className={`${ROUND} h-7 gap-1.5 px-3 text-[11.5px] font-medium`}
          title="Leave the board for this project"
        >
          <SquareArrowOutUpRight size={12} />
          Open full view
        </button>
        <button
          type="button"
          onClick={onClose}
          className={`${ROUND} h-7 w-7`}
          aria-label="Close the chat"
          title="Close (Esc)"
        >
          <X size={14} />
        </button>
      </div>
      {many && (
        <>
          <button
            type="button"
            onClick={() => onStep(-1)}
            className={`${ROUND} fixed left-4 top-1/2 z-[42] h-9 w-9 -translate-y-1/2`}
            aria-label="Previous agent"
            title="Previous agent (←)"
          >
            <ChevronLeft size={16} />
          </button>
          <button
            type="button"
            onClick={() => onStep(1)}
            className={`${ROUND} fixed right-4 top-1/2 z-[42] h-9 w-9 -translate-y-1/2`}
            aria-label="Next agent"
            title="Next agent (→)"
          >
            <ChevronRight size={16} />
          </button>
        </>
      )}
    </>
  );
}
