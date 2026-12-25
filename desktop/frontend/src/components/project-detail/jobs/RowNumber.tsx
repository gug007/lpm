import { useState, type KeyboardEvent } from "react";

// The quiet right-aligned number field the rows use for counts and lengths. What
// is typed stays as typed until the field is left or Return is pressed: only
// then does a number too low move to the lowest one allowed, and an empty field
// take the last good number back.
export function RowNumber({
  value,
  min,
  ariaLabel,
  onChange,
}: {
  value: number;
  min: number;
  ariaLabel?: string;
  onChange: (value: number) => void;
}) {
  const [typed, setTyped] = useState<string | null>(null);

  const parse = (text: string) => (text.trim() === "" ? NaN : Number(text));
  const allowed = (n: number) => Number.isInteger(n) && n >= min;

  const settle = () => {
    if (typed === null) return;
    const n = parse(typed);
    if (!Number.isNaN(n) && !allowed(n)) onChange(Math.max(min, Math.floor(n)));
    setTyped(null);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    // The editor saves on Return with a modifier: a number that isn't settled
    // is settled first, to be seen before it is saved.
    if (typed !== null && !allowed(parse(typed))) e.preventDefault();
    settle();
  };

  return (
    <input
      type="number"
      min={min}
      aria-label={ariaLabel}
      value={typed ?? value}
      onChange={(e) => {
        setTyped(e.target.value);
        const n = parse(e.target.value);
        if (allowed(n)) onChange(n);
      }}
      onBlur={settle}
      onKeyDown={onKeyDown}
      className="w-12 border-none bg-transparent text-right text-[13px] text-[var(--text-secondary)] outline-none transition-colors hover:text-[var(--text-primary)] focus:text-[var(--text-primary)]"
    />
  );
}
