import type { MouseEvent, ReactNode } from "react";
import { Check, X, type LucideIcon } from "lucide-react";
import { useConfirmFlashFor } from "../../hooks/useConfirmFlash";
import { Tooltip } from "../ui/Tooltip";
import { ProgressRing } from "./ProgressRing";

// A failure stays up longer than a success: it's the one worth reading.
const FAILED_MS = 2500;
const POP = "motion-safe:animate-[confirm-pop_160ms_cubic-bezier(0.2,0.9,0.3,1.3)]";
// A card waits a moment, so passing over the row on the way elsewhere doesn't open it.
const CARD_DELAY_MS = 300;

export interface EntryAction {
  /** Tells one that can come and go from the button that takes its place. */
  id?: string;
  label: string;
  icon: LucideIcon;
  /** With `confirm`, a promise of whether it worked: the button then answers in place. */
  onClick: (e: MouseEvent) => void | Promise<boolean>;
  /** What the button says for a moment after it's used: a check and `done`, or a cross and `failed`. */
  confirm?: { done: string; failed: string };
  /** Its menu is open: the button keeps its tooltip down, and the card stays up. */
  expanded?: boolean;
  /** Under way (a reading aloud): the button is tinted, and the card stays up. */
  active?: boolean;
  /** Set or not (a pin): tinted and filled while it's on. */
  on?: boolean;
  spin?: boolean;
  /** Shown in place of the label while it's hovered: a card with buttons of its own (Read aloud's engines). */
  card?: ReactNode;
  /** The card's buttons each finish the job, so a click on one takes it down. */
  cardCloses?: boolean;
  /** How far along it is, from 0 to 1: a ring in place of its icon. */
  progress?: number;
  tint?: "violet";
  /** Why it can't be used here: the button is dimmed and says so. */
  off?: string;
}

// What an entry offers: a row that stays under it when `inline`, otherwise a
// card shown while it's hovered or holds the focus. Its right-click menu has
// the rest.
export function ConversationEntryActions({
  actions,
  className,
  inline,
  tips = inline ? "bottom" : "top",
}: {
  actions: EntryAction[];
  className: string;
  inline?: boolean;
  /** The side its tooltips open on. */
  tips?: "top" | "bottom";
}) {
  const [flashed, flash] = useConfirmFlashFor<{ label: string; ok: boolean; said: string }>();
  const buttons = actions.map(({ id, label, icon: Icon, onClick, expanded, confirm, active, on, spin, card, cardCloses, progress, tint, off }, i) => {
    const answer = flashed?.label === label ? flashed : null;
    const Shown = !answer ? Icon : answer.ok ? Check : X;
    const tone = off
      ? "cursor-default text-[var(--text-muted)] opacity-40"
      : tint && !answer
      ? "text-[var(--accent-violet)]"
      : !answer
      ? `hover:text-[var(--text-primary)] ${expanded ? "bg-[var(--bg-hover)] text-[var(--text-primary)]" : active || on ? "text-[var(--accent-blue)]" : inline ? "text-[var(--text-muted)]" : "text-[var(--text-secondary)]"}`
      : answer.ok
        ? "text-[var(--accent-green-text)]"
        : "text-[var(--accent-red-text)]";
    return (
      // Under a reply the tooltip opens below the row, off the words it copies.
      <Tooltip
        key={id ?? i}
        content={answer?.said ?? off ?? card ?? label}
        side={tips}
        {...(card && !answer ? { interactive: true, wide: true, flush: true, flip: true, delay: CARD_DELAY_MS, dismissOnClick: cardCloses } : {})}
      >
        <button
          type="button"
          aria-label={off ? `${label}. ${off}` : label}
          aria-disabled={off ? true : undefined}
          aria-haspopup={expanded === undefined ? undefined : "menu"}
          aria-expanded={expanded}
          aria-pressed={on}
          onClick={(e) => {
            const done = onClick(e);
            if (!confirm || !(done instanceof Promise)) return;
            void done.then((ok) =>
              flash({ label, ok, said: ok ? confirm.done : confirm.failed }, ok ? undefined : FAILED_MS),
            );
          }}
          // An icon swapped under the pointer would take the pointer's leaving with it.
          className={`flex h-6 w-6 items-center justify-center rounded-md [&>svg]:pointer-events-none ${off ? "" : "hover:bg-[var(--bg-hover)]"} ${tone}`}
        >
          {progress !== undefined ? (
            <ProgressRing share={progress} />
          ) : (
          <Shown size={13} aria-hidden="true" className={answer ? POP : spin ? "animate-spin" : on ? "fill-current" : undefined} />
          )}
        </button>
      </Tooltip>
    );
  });
  const status = (
    <span role="status" className="sr-only">
      {flashed?.said}
    </span>
  );
  if (inline) {
    return (
      <div data-find-skip className={`flex items-center gap-0.5 ${className}`}>
        {buttons}
        {status}
      </div>
    );
  }
  const shown = actions.some((a) => a.expanded || a.active) || flashed
    ? "opacity-100"
    : "pointer-events-none opacity-0 group-focus-within/entry:pointer-events-auto group-focus-within/entry:opacity-100 group-hover/entry:pointer-events-auto group-hover/entry:opacity-100";
  return (
    <div data-find-skip className={`absolute z-10 transition-opacity ${shown} ${className}`}>
      <div className="flex items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)] p-0.5 shadow-sm">
        {buttons}
      </div>
      {status}
    </div>
  );
}
