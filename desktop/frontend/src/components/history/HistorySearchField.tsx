import { Search, X } from "lucide-react";
import { useRef, type KeyboardEvent } from "react";
import { isImeComposing } from "../../imeComposing";

interface HistorySearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  /** How many commits match; empty while nothing is typed. */
  count: string;
  /** Moves the selection by one result, down or up. */
  onStep: (by: 1 | -1) => void;
}

export function HistorySearchField({ value, onChange, count, onStep }: HistorySearchFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const clear = () => {
    onChange("");
    inputRef.current?.focus();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (isImeComposing(e)) return;
    if (e.key === "Escape" && value) {
      e.preventDefault();
      e.stopPropagation();
      clear();
    } else if (value && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      onStep(e.key === "ArrowDown" ? 1 : -1);
    }
  };
  return (
    <label className="ml-auto flex h-7 w-64 min-w-28 items-center gap-2 rounded-md border border-[var(--border)] bg-[var(--bg-secondary)] px-2 text-[var(--text-muted)] focus-within:border-[var(--accent-cyan)]">
      <Search size={12} className="shrink-0" />
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Search commits…"
        aria-label="Search commits"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        className="min-w-0 flex-1 bg-transparent text-[12px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
      />
      {value && (
        <>
          <span role="status" className="shrink-0 text-[11px] tabular-nums">
            {count}
          </span>
          <button
            type="button"
            onClick={clear}
            aria-label="Clear search"
            className="flex h-4 w-4 shrink-0 items-center justify-center rounded transition-colors hover:text-[var(--text-primary)]"
          >
            <X size={12} />
          </button>
        </>
      )}
    </label>
  );
}
