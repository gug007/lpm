import type { ReactNode } from "react";
import { XIcon } from "../icons";

interface TerminalNoticeBarProps {
  testId: string;
  // A color: amber for a warning, red for a stop.
  tone: string;
  headline: string;
  aside?: ReactNode;
  detail: ReactNode;
  onDismiss: () => void;
  // What someone can do about it.
  children: ReactNode;
}

/** Under a terminal: what stopped the command or agent in it. */
export function TerminalNoticeBar({ testId, tone, headline, aside, detail, onDismiss, children }: TerminalNoticeBarProps) {
  return (
    <div
      role="status"
      data-testid={testId}
      className="terminal-surface terminal-accents relative flex shrink-0 flex-wrap items-center gap-x-2.5 gap-y-1.5 border-t px-3 py-1.5 text-[12px]"
      style={{
        borderTopColor: `color-mix(in srgb, ${tone} 40%, var(--border))`,
        background: `color-mix(in srgb, ${tone} 6%, var(--terminal-bg))`,
      }}
    >
      <span className="flex min-w-0 flex-1 basis-64 items-baseline gap-2">
        <span className="h-1.5 w-1.5 shrink-0 -translate-y-px rounded-full" style={{ background: tone }} />
        <span className="min-w-0">
          <span className="font-semibold text-[var(--text-primary)]">{headline}</span>
          {aside && (
            <span className="text-[var(--text-secondary)]">
              {" · "}
              {aside}
            </span>
          )}
          <span className="block text-[var(--text-muted)]">{detail}</span>
        </span>
      </span>
      <span className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
        {children}
        <button
          type="button"
          aria-label="Dismiss"
          onClick={onDismiss}
          className="flex shrink-0 items-center rounded-md px-1 py-0.5 text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <XIcon />
        </button>
      </span>
    </div>
  );
}
