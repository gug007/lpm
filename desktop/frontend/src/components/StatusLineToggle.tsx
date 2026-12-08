import { useId } from "react";
import { Switch } from "./ui/Switch";

export function StatusLineToggle({
  checked,
  disabled,
  label,
  description,
  onChange,
}: {
  checked: boolean;
  disabled: boolean;
  label: string;
  description: string;
  onChange: (checked: boolean) => void;
}) {
  const descriptionId = useId();

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-describedby={descriptionId}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="inline-flex h-7 items-center gap-2 rounded-md px-2 text-left outline-none transition-colors hover:bg-[var(--bg-hover)] focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)] disabled:opacity-40"
    >
      <span className="whitespace-nowrap text-[12px] text-[var(--text-secondary)]">
        {label}
      </span>
      <span id={descriptionId} className="sr-only">
        {description}
      </span>
      <Switch checked={checked} />
    </button>
  );
}
