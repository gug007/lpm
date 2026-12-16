import { useEffect, useState } from "react";
import { isTime } from "../../quietHours";

interface TimeInputProps {
  value: string;
  label: string;
  onChange: (value: string) => void;
}

/** A time of day, taken when the field is left: typing 21 passes through 02:00. */
export function TimeInput({ value, label, onChange }: TimeInputProps) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);

  const commit = () => {
    if (!isTime(draft)) setDraft(value);
    else if (draft !== value) onChange(draft);
  };

  return (
    <input
      type="time"
      value={draft}
      aria-label={label}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      className="rounded-md border border-[var(--border)] bg-[var(--bg-primary)] px-2 py-1.5 text-xs tabular-nums text-[var(--text-primary)] outline-none transition-[border-color,box-shadow] duration-150 hover:border-[var(--text-muted)] focus-visible:border-[var(--accent-green)] focus-visible:ring-2 focus-visible:ring-[var(--accent-green)]/30"
    />
  );
}
