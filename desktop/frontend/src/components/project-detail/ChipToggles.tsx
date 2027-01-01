interface ChipTogglesProps {
  options: string[];
  value: string[];
  onChange: (next: string[]) => void;
}

// A row of names to turn on and off. The picked ones keep the order they were picked in.
export function ChipToggles({ options, value, onChange }: ChipTogglesProps) {
  const selected = new Set(value);
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((name) => {
        const on = selected.has(name);
        return (
          <button
            key={name}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((n) => n !== name) : [...value, name])}
            className={
              "rounded-lg border px-3 py-1.5 text-[13px] font-medium transition-colors " +
              (on
                ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-primary)]"
                : "border-[var(--border)] bg-[var(--bg-secondary)] text-[var(--text-secondary)] hover:border-[var(--text-primary)] hover:text-[var(--text-primary)]")
            }
          >
            {name}
          </button>
        );
      })}
    </div>
  );
}
