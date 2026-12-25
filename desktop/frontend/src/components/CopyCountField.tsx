import { useState } from "react";

const STEP_CLASS =
  "flex h-8 w-8 items-center justify-center text-lg text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-30";

interface CopyCountFieldProps {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  // What is counted, in the plural, for screen readers.
  what: string;
}

// How many to make: − and +, or the number typed. While it's typed the field may
// be empty or out of range, and the count keeps its last good value.
export function CopyCountField({ value, min, max, onChange, what }: CopyCountFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);

  const step = (delta: number) => {
    setDraft(null);
    onChange(Math.min(max, Math.max(min, value + delta)));
  };
  const type = (text: string) => {
    const digits = text.replace(/\D/g, "").slice(0, 4);
    const n = Math.min(max, Number(digits));
    setDraft(Number(digits) > max ? String(max) : digits);
    if (n >= min) onChange(n);
  };

  return (
    <div className="inline-flex items-center overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)] has-[input:focus]:border-[var(--accent-cyan)]">
      <button
        type="button"
        onClick={() => step(-1)}
        disabled={value <= min}
        className={STEP_CLASS}
        aria-label={`Fewer ${what}`}
      >
        −
      </button>
      <input
        value={draft ?? String(value)}
        onChange={(e) => type(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onClick={(e) => e.currentTarget.select()}
        onBlur={() => setDraft(null)}
        inputMode="numeric"
        aria-label={`Number of ${what}`}
        className="h-8 w-11 border-x border-[var(--border)] bg-transparent text-center text-[13px] font-semibold tabular-nums text-[var(--text-primary)] outline-none"
      />
      <button
        type="button"
        onClick={() => step(1)}
        disabled={value >= max}
        className={STEP_CLASS}
        aria-label={`More ${what}`}
      >
        +
      </button>
    </div>
  );
}
