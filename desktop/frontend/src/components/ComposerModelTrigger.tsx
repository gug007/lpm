import type { MouseEvent } from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import { COMPOSER_TOOLTIP_DELAY_MS } from "../composerText";
import { Tooltip } from "./ui/Tooltip";

// The composer's model button: the model at full strength with its level a
// shade quieter beside it, so the two halves read as one phrase, not as a label
// and a tag. With no model known, a placeholder in the tone of the icons around it.
export function ComposerModelTrigger({
  model,
  effort,
  open,
  applying = false,
  disabled = false,
  onMouseDown,
  onClick,
}: {
  model: string;
  effort: string;
  open: boolean;
  applying?: boolean;
  disabled?: boolean;
  onMouseDown: (e: MouseEvent) => void;
  onClick: () => void;
}) {
  const summary = [model, effort].filter(Boolean).join(" · ");
  return (
    <Tooltip
      content={summary ? `Model  ·  ${summary}` : "Model"}
      delay={COMPOSER_TOOLTIP_DELAY_MS}
      disabled={open}
      triggerClassName="flex min-w-0"
    >
      <button
        type="button"
        onMouseDown={onMouseDown}
        onClick={onClick}
        disabled={applying || disabled}
        aria-label={summary ? `Model: ${summary}` : "Model"}
        aria-haspopup="menu"
        aria-expanded={open}
        className={`flex h-7 min-w-0 items-center gap-1.5 rounded-lg px-2 text-[12px] leading-none transition-colors hover:bg-[var(--composer-hover-bg)] disabled:opacity-60 ${
          open ? "bg-[var(--composer-hover-bg)]" : ""
        }`}
      >
        {model ? (
          <>
            <span className="max-w-[112px] truncate text-[var(--composer-fg)]">{model}</span>
            {effort && <span className="max-w-[72px] truncate text-[var(--composer-fg-muted)]">{effort}</span>}
          </>
        ) : (
          <span className="text-[var(--composer-fg-muted)]">Model</span>
        )}
        {/* The spinner takes the chevron's slot rather than adding one, so a
            switch in flight doesn't shift the whole button row. */}
        {applying ? (
          <Loader2 size={12} className="shrink-0 animate-spin text-[var(--composer-fg-muted)]" />
        ) : (
          <ChevronDown size={12} strokeWidth={2} className="shrink-0 text-[var(--composer-fg-muted)]" />
        )}
      </button>
    </Tooltip>
  );
}
