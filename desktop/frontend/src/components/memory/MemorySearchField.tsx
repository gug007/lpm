import { isImeComposing } from "../../imeComposing";
import { SearchIcon, XIcon } from "../icons";

interface MemorySearchFieldProps {
  value: string;
  onChange: (value: string) => void;
}

export function MemorySearchField({ value, onChange }: MemorySearchFieldProps) {
  return (
    <div className="relative flex items-center">
      <span className="pointer-events-none absolute left-3 text-[var(--text-muted)]">
        <SearchIcon />
      </span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || isImeComposing(e) || !value) return;
          e.preventDefault();
          e.stopPropagation();
          onChange("");
        }}
        placeholder="Search titles, goals and text"
        aria-label="Search sessions"
        spellCheck={false}
        data-text-scope=""
        className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)] pl-9 pr-9 text-[13px] text-[var(--text-primary)] outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--text-muted)]"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear search"
          title="Clear search"
          className="absolute right-2 flex h-6 w-6 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <XIcon />
        </button>
      )}
    </div>
  );
}
