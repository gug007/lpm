import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { isImeComposing } from "../../../imeComposing";
import { SearchIcon } from "../../icons";
import { PROJECTS_WITHOUT_SEARCH, matchingProjects, type ProjectOption } from "../../../projectOptions";
import { RowMenuItem } from "./RowMenuItem";
import { revealActive } from "./revealActive";

const HEADER_CLASS =
  "shrink-0 px-3.5 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]";

// The projects of a menu, to tick or pick, which scroll on their own so what the
// menu puts below them stays in view. A long list gets a field to find one,
// focused as it opens; Return takes the first match.
export function ProjectPickList({
  header,
  options,
  picked,
  onPick,
  detailOf,
}: {
  header: string;
  options: ProjectOption[];
  picked: string[];
  onPick: (project: string) => void;
  // What a project says at the right of its row.
  detailOf?: (project: string) => string | undefined;
}) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const searchable = options.length > PROJECTS_WITHOUT_SEARCH;
  const shown = useMemo(() => matchingProjects(options, searchable ? query : ""), [options, query, searchable]);

  useEffect(() => {
    revealActive(listRef.current);
    inputRef.current?.focus({ preventScroll: true });
  }, []);

  // From the rows, Up at the top goes back to the field and typing goes on in it.
  const onRowKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const input = inputRef.current;
    if (!input || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "ArrowUp" && document.activeElement === listRef.current?.querySelector("button")) {
      e.preventDefault();
      input.focus();
    } else if ((e.key.length === 1 && e.key !== " ") || e.key === "Backspace") {
      input.focus();
    }
  };

  return (
    <>
      {searchable && (
        <label className="flex shrink-0 items-center gap-2 border-b border-[var(--border)] px-3.5 py-2.5 text-[var(--text-muted)]">
          <SearchIcon />
          <input
            ref={inputRef}
            value={query}
            placeholder="Find a project"
            aria-label="Find a project"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || e.metaKey || e.ctrlKey || isImeComposing(e)) return;
              e.preventDefault();
              if (!query.trim() || shown.length === 0) return;
              onPick(shown[0].value);
              setQuery("");
            }}
            className="min-w-0 flex-1 border-none bg-transparent text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
          />
        </label>
      )}
      <div className={HEADER_CLASS}>{header}</div>
      <div ref={listRef} onKeyDown={onRowKey} className="min-h-[60px] flex-1 overflow-y-auto px-1 pb-1">
        {shown.map((o) => (
          <RowMenuItem
            key={o.value}
            label={o.label}
            active={picked.includes(o.value)}
            onClick={() => onPick(o.value)}
            detail={detailOf?.(o.value)}
            query={searchable ? query : undefined}
          />
        ))}
        {shown.length === 0 && (
          <p className="px-2.5 py-1.5 text-[13px] text-[var(--text-muted)]">
            {options.length === 0 ? "No projects yet." : `Nothing matches “${query.trim()}”.`}
          </p>
        )}
      </div>
    </>
  );
}
