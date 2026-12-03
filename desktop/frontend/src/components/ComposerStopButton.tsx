import { Square } from "lucide-react";
import { COMPOSER_TOOLTIP_DELAY_MS } from "../composerText";
import { Tooltip } from "./ui/Tooltip";

// Send's place while the agent works and nothing is typed: stops it, as Esc in
// its terminal would. Esc here first moves to the terminal, so it takes two.
export function ComposerStopButton({ onStop }: { onStop: () => void }) {
  return (
    <Tooltip content="Stop  ·  Esc Esc" delay={COMPOSER_TOOLTIP_DELAY_MS}>
      <button
        type="button"
        onClick={onStop}
        aria-label="Stop the agent"
        className="flex h-7 shrink-0 items-center justify-center rounded-lg bg-[var(--text-primary)] px-2.5 text-[var(--bg-primary)] transition-colors hover:bg-[color-mix(in_srgb,var(--text-primary)_85%,transparent)] active:bg-[color-mix(in_srgb,var(--text-primary)_75%,transparent)]"
      >
        <Square size={11} fill="currentColor" strokeWidth={0} />
      </button>
    </Tooltip>
  );
}
