import { Switch } from "./Switch";

/** The on/off switch as a button of its own, for a row that isn't one. */
export function Toggle({
  enabled,
  onChange,
  disabled = false,
  "aria-label": ariaLabel,
}: {
  enabled: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  "aria-label"?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={enabled}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onChange(!enabled)}
      className="inline-flex shrink-0 cursor-pointer rounded-full outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-green)]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-secondary)] disabled:cursor-not-allowed disabled:opacity-50"
    >
      <Switch checked={enabled} />
    </button>
  );
}
