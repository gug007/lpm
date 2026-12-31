import { KeepAwakeCheckbox } from "./KeepAwakeCheckbox";

// A checkbox under one of the Keep awake menu's choices, for that choice alone.
export function KeepAwakeSubOption({
  id,
  checked,
  disabled = false,
  onChange,
  children,
}: {
  id: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  children: string;
}) {
  return (
    <label
      htmlFor={id}
      className={`group flex min-h-[22px] select-none items-center gap-2 text-[11px] ${
        disabled ? "opacity-50" : "cursor-pointer"
      } ${checked ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]"}`}
    >
      <KeepAwakeCheckbox id={id} checked={checked} disabled={disabled} onChange={onChange} />
      {children}
    </label>
  );
}
