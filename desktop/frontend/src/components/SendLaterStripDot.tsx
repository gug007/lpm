import type { PromptTone } from "../sendLater/status";
import type { StripGroup, StripLabel } from "../sendLater/stripLayout";
import { TONE_TEXT } from "../sendLater/toneStyles";

const DOT: Record<PromptTone, string> = {
  scheduled: "bg-[var(--accent-blue)]",
  waiting: "bg-[var(--accent-amber)]",
  missed: "border border-[var(--composer-fg-muted)] bg-transparent",
};

// The prompt box's own background, so the line stops at the label. The hover
// wash is see-through and goes on top of it.
const SURFACE =
  "bg-[var(--composer-surface)] hover:[background-image:linear-gradient(var(--composer-hover-bg),var(--composer-hover-bg))] focus-visible:[background-image:linear-gradient(var(--composer-hover-bg),var(--composer-hover-bg))]";

interface SendLaterStripDotProps {
  group: StripGroup;
  // Null where there's no room for even the clock time.
  label: StripLabel | null;
  tone: PromptTone;
  // Every prompt behind the dot in full, whatever the label leaves out.
  title: string;
  open: boolean;
  onClick: (dot: HTMLElement) => void;
}

export function SendLaterStripDot({ group, label, tone, title, open, onClick }: SendLaterStripDotProps) {
  const side = group.pinned
    ? "-translate-x-full flex-row-reverse"
    : group.flipped
      ? "-translate-x-[calc(100%-12px)] flex-row-reverse"
      : "-translate-x-1";
  return (
    <button
      type="button"
      data-send-later-dot
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={title}
      title={title}
      onClick={(e) => onClick(e.currentTarget)}
      className={`absolute top-0 flex h-5 items-center gap-1.5 rounded-md px-1 outline-none ${SURFACE} ${side}`}
      style={{ left: `${group.x * 100}%`, maxWidth: label && !group.pinned ? group.room - 4 : undefined }}
    >
      <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${DOT[tone]}`} />
      {label && (
        <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap">
          <span className={`tabular-nums ${label.cuts ? "min-w-0 truncate" : "shrink-0"} ${TONE_TEXT[tone]}`}>
            {label.when}
          </span>
          {label.words && <span className="min-w-0 truncate text-[var(--composer-fg-muted)]">{label.words}</span>}
          <span className="shrink-0 text-[var(--composer-fg-muted)]">›</span>
        </span>
      )}
    </button>
  );
}
