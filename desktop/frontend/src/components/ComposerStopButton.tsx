import { Square } from "lucide-react";
import { COMPOSER_TOOLTIP_DELAY_MS } from "../composerText";
import { stopSeatClass } from "./composerSendStyles";
import { Tooltip } from "./ui/Tooltip";

// Send's seat while the agent works and nothing is typed: stops it, as Esc in
// its terminal would.
export interface ComposerStopButtonProps {
  onStop: () => void;
  keys: string;
}

export function ComposerStopButton({ onStop, keys }: ComposerStopButtonProps) {
  return (
    <Tooltip content={`Stop the agent  ·  ${keys}`} delay={COMPOSER_TOOLTIP_DELAY_MS}>
      <button
        type="button"
        onClick={onStop}
        aria-label="Stop the agent"
        className={`flex h-7 ${stopSeatClass(keys)} shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--composer-active-bg)] text-[var(--composer-fg)] ring-1 ring-inset ring-[var(--composer-border)] transition-colors hover:bg-[color-mix(in_srgb,var(--composer-fg)_20%,transparent)] active:bg-[color-mix(in_srgb,var(--composer-fg)_26%,transparent)]`}
      >
        <Square size={10} fill="currentColor" strokeWidth={0} />
        <span className="text-[12px] font-medium @max-[26rem]:hidden">Stop</span>
        <span className="text-[11px] text-[var(--composer-fg-muted)] @max-[26rem]:hidden">{keys.toLowerCase()}</span>
      </button>
    </Tooltip>
  );
}
