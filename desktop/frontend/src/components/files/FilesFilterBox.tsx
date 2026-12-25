import type { KeyboardEvent, ReactNode, RefObject } from "react";
import { SearchIcon, XIcon } from "../icons";
import { TEXT_INPUT, fieldInputClass } from "./searchFieldStyles";

interface FilesFilterBoxProps {
  inputRef: RefObject<HTMLInputElement | null>;
  query: string;
  onQueryChange: (query: string) => void;
  onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
  onFocusChange: (focused: boolean) => void;
  // The row that Enter opens, while there is one.
  enterRowId?: string;
  changesOnly: boolean;
  // Beside the box: the New file button, where the tree can change.
  children?: ReactNode;
}

export function FilesFilterBox({
  inputRef,
  query,
  onQueryChange,
  onKeyDown,
  onFocusChange,
  enterRowId,
  changesOnly,
  children,
}: FilesFilterBoxProps) {
  return (
    <div className="flex shrink-0 items-center gap-1 px-2 pb-1 pt-2">
      <div className="relative min-w-0 flex-1">
        <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] [&>svg]:h-3 [&>svg]:w-3">
          <SearchIcon />
        </span>
        <input
          {...TEXT_INPUT}
          ref={inputRef}
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => onFocusChange(true)}
          onBlur={() => onFocusChange(false)}
          aria-activedescendant={enterRowId}
          placeholder={changesOnly ? "Filter changed files…" : "Filter files…"}
          aria-label="Filter files"
          className={`${fieldInputClass(false)} pl-7 pr-6`}
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              onQueryChange("");
              inputRef.current?.focus();
            }}
            aria-label="Clear filter"
            className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)] [&>svg]:h-3 [&>svg]:w-3"
          >
            <XIcon />
          </button>
        )}
      </div>
      {children}
    </div>
  );
}
