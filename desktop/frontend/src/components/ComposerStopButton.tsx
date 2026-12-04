import { Square } from "lucide-react";
import { COMPOSER_TOOLTIP_DELAY_MS } from "../composerText";
import { SEND_SEAT_WIDTH_CLASS } from "./composerSendStyles";
import { Tooltip } from "./ui/Tooltip";

// Send's seat while the agent works and nothing is typed, at Send's width so
// the row holds still: stops it, as Esc in its terminal would. Esc here first
// moves to the terminal, or over the chat waits for a second, so it takes two.
export function ComposerStopButton({ onStop }: { onStop: () => void }) {
  return (
    <Tooltip content="Stop  ·  Esc Esc" delay={COMPOSER_TOOLTIP_DELAY_MS}>
      <button
        type="button"
        onClick={onStop}
        aria-label="Stop the agent"
        className={`flex h-7 ${SEND_SEAT_WIDTH_CLASS} shrink-0 items-center justify-center rounded-lg bg-[var(--composer-active-bg)] text-[var(--composer-fg)] ring-1 ring-inset ring-[var(--composer-border)] transition-colors hover:bg-[color-mix(in_srgb,var(--composer-fg)_20%,transparent)] active:bg-[color-mix(in_srgb,var(--composer-fg)_26%,transparent)]`}
      >
        <Square size={10} fill="currentColor" strokeWidth={0} />
      </button>
    </Tooltip>
  );
}
