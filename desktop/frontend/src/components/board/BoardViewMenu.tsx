import { useRef, useState } from "react";
import { LayoutList, SlidersHorizontal } from "lucide-react";
import { AGENT_STATE_LABEL, AGENT_STATE_TONE } from "../../agentStatus";
import { BOARD_GROUPS, type BoardGroup, type BoardPreviewKind, type BoardSort } from "../../boardModel";
import { useBoard } from "../../store/board";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { MenuCheck } from "../ui/MenuCheck";
import { SegmentedControl } from "../ui/SegmentedControl";
import { BoardPreviewHeight } from "./BoardPreviewHeight";

const KIND_OPTIONS: { value: BoardPreviewKind; label: string }[] = [
  { value: "chat", label: "Chat" },
  { value: "terminal", label: "Terminal" },
];

const SORT_OPTIONS: { value: BoardSort; label: string; tooltip?: string }[] = [
  { value: "status", label: "By status", tooltip: "What needs you first, longest waiting first, then problems, then what just finished" },
  { value: "manual", label: "Sidebar order" },
];

// Each group in the words and colours the sidebar gives its state.
const groupLook = (group: BoardGroup) =>
  group === "seen"
    ? { label: "Seen", tone: "text-[var(--text-muted)]" }
    : group === "idle"
      ? { label: AGENT_STATE_LABEL.idle, tone: "text-[var(--text-secondary)]" }
      : { label: AGENT_STATE_LABEL[group], tone: AGENT_STATE_TONE[group] };

const SECTION = "px-3 pb-1 pt-2 text-[11px] font-medium text-[var(--text-muted)]";
const CONTROL = "px-3 pb-1.5";
const LINK =
  "rounded px-1 text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";

/** How the board draws its cards: the way into the Board cards builder, which
 *  states show a preview, whether it shows the chat or the terminal and how
 *  tall it stands, and the cards' order. */
export function BoardViewMenu({ onCustomize }: { onCustomize: () => void }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const hidden = useBoard((s) => s.hidden);
  const setHidden = useBoard((s) => s.setHidden);
  const toggle = (group: BoardGroup) =>
    setHidden(hidden.includes(group) ? hidden.filter((g) => g !== group) : [...hidden, group]);
  const kind = useBoard((s) => s.kind);
  const setKind = useBoard((s) => s.setKind);
  const sort = useBoard((s) => s.sort);
  const setSort = useBoard((s) => s.setSort);
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`flex h-7 items-center gap-1.5 rounded-md border border-[var(--border)] px-2.5 text-[11px] font-medium transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] ${
          open ? "bg-[var(--bg-active)] text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
        }`}
      >
        <SlidersHorizontal size={12} />
        View
      </button>
      {open && buttonRef.current && (
        <ContextMenuShell
          anchor={buttonRef.current}
          trigger={buttonRef.current}
          align="end"
          minWidth={260}
          onClose={() => setOpen(false)}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onCustomize();
            }}
            className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <LayoutList size={13} className="text-[var(--text-muted)]" aria-hidden="true" />
            Customize cards…
          </button>
          <div className="my-1 border-t border-[var(--border)]" />
          <div className="flex items-center justify-between pr-2">
            <div className={SECTION}>Show a preview on</div>
            <div className="flex items-center gap-0.5 pt-1">
              <button type="button" data-menu-aux="" className={LINK} onClick={() => setHidden([])}>
                All
              </button>
              <button type="button" data-menu-aux="" className={LINK} onClick={() => setHidden([...BOARD_GROUPS])}>
                None
              </button>
            </div>
          </div>
          {BOARD_GROUPS.map((group) => {
            const { label, tone } = groupLook(group);
            return (
              <button
                key={group}
                type="button"
                role="menuitemcheckbox"
                aria-checked={!hidden.includes(group)}
                onClick={() => toggle(group)}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <span className={`flex-1 ${tone}`}>{label}</span>
                <MenuCheck on={!hidden.includes(group)} />
              </button>
            );
          })}
          <div className="my-1 border-t border-[var(--border)]" />
          <div className={SECTION}>Preview shows</div>
          <div className={CONTROL}>
            <SegmentedControl
              compact
              fullWidth
              value={kind}
              options={KIND_OPTIONS}
              onChange={setKind}
              ariaLabel="Preview shows"
            />
          </div>
          <div className={SECTION}>Preview height</div>
          <div className={CONTROL}>
            <BoardPreviewHeight />
          </div>
          <div className={SECTION}>Order</div>
          <div className={CONTROL}>
            <SegmentedControl
              compact
              fullWidth
              value={sort}
              options={SORT_OPTIONS}
              onChange={setSort}
              ariaLabel="Order"
            />
          </div>
          <div className="max-w-[340px] border-t border-[var(--border)] px-3 pb-1.5 pt-2 text-[11px] leading-snug text-[var(--text-muted)]">
            Point at a card for the eye button that shows or hides just its preview. Chat works for Claude Code
            and Codex; other agents show their terminal.
          </div>
        </ContextMenuShell>
      )}
    </>
  );
}
