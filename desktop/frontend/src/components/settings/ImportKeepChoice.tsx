const CHOICES = [
  { label: "Keep mine", replace: false },
  { label: "Replace", replace: true },
];

export function ImportKeepChoice({
  name,
  replace,
  onChange,
}: {
  name: string;
  replace: boolean;
  onChange: (replace: boolean) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={`${name} exists already`}
      className="flex shrink-0 rounded-[7px] border border-[var(--border)] p-0.5"
    >
      {CHOICES.map((choice) => (
        <button
          key={choice.label}
          type="button"
          role="radio"
          aria-checked={replace === choice.replace}
          onClick={() => onChange(choice.replace)}
          className={`rounded-[5px] px-2 py-0.5 text-[11px] font-medium outline-none transition-colors focus-visible:ring-1 focus-visible:ring-[var(--accent-cyan)]/60 ${
            replace === choice.replace
              ? "bg-[var(--bg-active)] text-[var(--text-primary)]"
              : "text-[var(--text-muted)] hover:text-[var(--text-secondary)]"
          }`}
        >
          {choice.label}
        </button>
      ))}
    </div>
  );
}
