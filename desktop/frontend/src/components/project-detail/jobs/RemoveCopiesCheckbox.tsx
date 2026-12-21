interface RemoveCopiesCheckboxProps {
  checked: boolean;
  // A copy can't be removed out from under a live run.
  running: boolean;
  onChange: (checked: boolean) => void;
}

export function RemoveCopiesCheckbox({ checked, running, onChange }: RemoveCopiesCheckboxProps) {
  return (
    <label
      title={running ? "A run is in progress — stop it first" : undefined}
      className={`mt-3 flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)] ${
        running
          ? "opacity-50"
          : "cursor-pointer transition-colors hover:text-[var(--text-primary)]"
      }`}
    >
      <input
        type="checkbox"
        checked={checked && !running}
        disabled={running}
        onChange={(e) => onChange(e.target.checked)}
        className="accent-[var(--accent-blue)] h-3 w-3"
      />
      Also remove the copies its runs created
    </label>
  );
}
