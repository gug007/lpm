import { Square } from "lucide-react";
import { COMPOSER_TOOLTIP_DELAY_MS } from "../composerText";
import { stopSeatClass } from "./composerSendStyles";
import { Tooltip } from "./ui/Tooltip";

export interface ComposerStopButtonProps {
  onStop: () => void;
  keys: string;
  // Pressed, and the agent hasn't stopped yet: another press does nothing.
  stopping: boolean;
}

// Stops the agent, as Esc in its terminal would. It fills Send's seat while
// nothing is typed, and is a small square beside Send (`compact`) once something is.
export function ComposerStopButton({ onStop, keys, stopping, compact = false }: ComposerStopButtonProps & { compact?: boolean }) {
  const label = stopping ? "Stopping…" : "Stop the agent";
  const tone = stopping
    ? "cursor-default text-[var(--composer-fg-muted)]"
    : "text-[var(--composer-fg)] hover:bg-[color-mix(in_srgb,var(--composer-fg)_20%,transparent)] active:bg-[color-mix(in_srgb,var(--composer-fg)_26%,transparent)]";
  return (
    <Tooltip content={stopping ? label : `${label}  ·  ${keys}`} delay={COMPOSER_TOOLTIP_DELAY_MS}>
      <button
        type="button"
        onClick={stopping ? undefined : onStop}
        // The correction being written keeps the cursor.
        onMouseDown={compact ? (e) => e.preventDefault() : undefined}
        aria-label={label}
        aria-disabled={stopping || undefined}
        className={`flex h-7 ${compact ? "w-7" : stopSeatClass(keys)} shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--composer-active-bg)] ring-1 ring-inset ring-[var(--composer-border)] transition-colors ${tone}`}
      >
        {stopping && !compact ? (
          <span className="text-[12px] font-medium">Stopping…</span>
        ) : (
          <Square size={10} fill="currentColor" strokeWidth={0} className={stopping ? "opacity-60" : undefined} />
        )}
        {!stopping && !compact && (
          <>
            <span className="text-[12px] font-medium">Stop</span>
            <span className="text-[11px] text-[var(--composer-fg-muted)] @max-[26rem]:hidden">{keys.toLowerCase()}</span>
          </>
        )}
      </button>
    </Tooltip>
  );
}
