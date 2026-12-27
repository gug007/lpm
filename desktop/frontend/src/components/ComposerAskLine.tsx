import { PenLine, X } from "lucide-react";
import type { ReactNode } from "react";

/** A button on the line. */
export const ASK_LINE_BUTTON =
  "h-6 shrink-0 rounded-md bg-[color-mix(in_srgb,var(--composer-fg)_8%,transparent)] px-2 text-[11px] font-medium text-[var(--composer-fg)] transition-colors enabled:hover:bg-[color-mix(in_srgb,var(--composer-fg)_13%,transparent)] disabled:opacity-45";

// The amber line over the message box while what's in it is for the agent's
// question: what it goes as, the ways to send it, and a way out.
export function ComposerAskLine({
  what,
  about,
  close,
  onClose,
  children,
}: {
  what: string;
  about?: string;
  /** What the cross does. */
  close: string;
  onClose: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="mb-1.5 flex items-center gap-2 rounded-lg bg-[color-mix(in_srgb,var(--accent-amber)_10%,transparent)] py-1 pl-2.5 pr-1 text-xs">
      <PenLine size={13} aria-hidden="true" className="shrink-0 text-[var(--accent-amber-text)]" />
      <span className="min-w-0 flex-1 truncate text-[var(--composer-fg-secondary)]">
        <span className="font-medium text-[var(--accent-amber-text)]">{what}</span>
        {about && ` · ${about}`}
      </span>
      {children}
      <button
        type="button"
        aria-label={close}
        title={`${close} (Esc)`}
        onClick={onClose}
        className="flex size-6 shrink-0 items-center justify-center rounded-md text-[var(--composer-fg-muted)] transition-colors hover:bg-[var(--composer-hover-bg)] hover:text-[var(--composer-fg)]"
      >
        <X size={13} aria-hidden="true" />
      </button>
    </div>
  );
}
