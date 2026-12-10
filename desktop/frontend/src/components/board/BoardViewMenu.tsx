import { useRef, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { AGENT_STATE_LABEL, AGENT_STATE_TONE } from "../../agentStatus";
import {
  BOARD_GROUPS,
  PREVIEW_SIZES,
  type BoardGroup,
  type BoardPreviewKind,
  type BoardPreviewSize,
} from "../../boardModel";
import { useBoard } from "../../store/board";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { MenuCheck } from "../ui/MenuCheck";
import { SegmentedControl } from "../ui/SegmentedControl";

const SIZE_OPTIONS = (Object.keys(PREVIEW_SIZES) as BoardPreviewSize[]).map((value) => ({
  value,
  label: PREVIEW_SIZES[value].label,
}));

const KIND_OPTIONS: { value: BoardPreviewKind; label: string }[] = [
  { value: "chat", label: "Chat" },
  { value: "terminal", label: "Terminal" },
];

// Each group in the words and colours the sidebar gives its state.
const groupLook = (group: BoardGroup) =>
  group === "seen"
    ? { label: "Seen", tone: "text-[var(--text-muted)]" }
    : { label: AGENT_STATE_LABEL[group], tone: AGENT_STATE_TONE[group] };

const SECTION = "px-3 pb-1 pt-2 text-[10.5px] font-medium uppercase tracking-wide text-[var(--text-muted)]";
const LINK =
  "rounded px-1 text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]";

/** How the board draws its cards: which states show a preview, whether it shows
 *  the chat or the terminal, and how tall it stands. */
export function BoardViewMenu({ counts }: { counts: Partial<Record<BoardGroup, number>> }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const hidden = useBoard((s) => s.hidden);
  const size = useBoard((s) => s.size);
  const setHidden = useBoard((s) => s.setHidden);
  const toggle = (group: BoardGroup) =>
    setHidden(hidden.includes(group) ? hidden.filter((g) => g !== group) : [...hidden, group]);
  const setSize = useBoard((s) => s.setSize);
  const kind = useBoard((s) => s.kind);
  const setKind = useBoard((s) => s.setKind);
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`flex h-[26px] items-center gap-1.5 rounded-md border border-[var(--border)] px-2.5 text-[11px] font-medium transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] ${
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
          <div className="flex items-center justify-between pr-2">
            <div className={SECTION}>Previews</div>
            <div className="flex items-center gap-0.5 pt-1">
              <button type="button" data-menu-aux="" className={LINK} onClick={() => setHidden([])}>
                Show all
              </button>
              <button type="button" data-menu-aux="" className={LINK} onClick={() => setHidden([...BOARD_GROUPS])}>
                Hide all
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
                <span className="text-[11px] tabular-nums text-[var(--text-muted)]">{counts[group] ?? 0}</span>
                <MenuCheck on={!hidden.includes(group)} />
              </button>
            );
          })}
          <div className="my-1 border-t border-[var(--border)]" />
          <div className={SECTION}>Preview</div>
          <div className="px-3 pb-2 pt-1">
            <SegmentedControl value={kind} options={KIND_OPTIONS} onChange={setKind} fullWidth ariaLabel="Preview" />
          </div>
          <div className={SECTION}>Preview size</div>
          <div className="px-3 pb-2 pt-1">
            <SegmentedControl
              value={size}
              options={SIZE_OPTIONS}
              onChange={setSize}
              fullWidth
              ariaLabel="Preview size"
            />
          </div>
          <div className="max-w-[340px] border-t border-[var(--border)] px-3 pb-1.5 pt-2 text-[11px] leading-snug text-[var(--text-muted)]">
            The eye button on a card shows or hides just that card's preview. Chat works for Claude Code and
            Codex; other agents show their terminal.
          </div>
        </ContextMenuShell>
      )}
    </>
  );
}
