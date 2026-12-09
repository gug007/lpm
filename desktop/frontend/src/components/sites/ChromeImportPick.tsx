import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { importKey, suggestedImport, type ChromeImportRow } from "../../sites";
import { FIELD_CLASS } from "../ui/fields";
import { ChromeImportRowItem } from "./ChromeImportRowItem";

const LIST =
  "flex max-h-[260px] min-h-0 flex-col overflow-y-auto rounded-lg border border-[var(--border)]";
const SECTION =
  "flex items-center justify-between gap-2 border-t border-[var(--border)] bg-[var(--bg-secondary)] px-3 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] first:border-t-0";

// Import from Chrome, second step: the file's logins. The ones the project
// keeps or its agents have been to come first, already ticked; the rest of
// the file stays folded under them until asked for.
export function ChromeImportPick({
  rows,
  picked,
  onChange,
  disabled,
}: {
  rows: ChromeImportRow[];
  picked: Set<string>;
  onChange: (picked: Set<string>) => void;
  disabled: boolean;
}) {
  const [query, setQuery] = useState("");
  const [more, setMore] = useState(false);
  const suggested = useMemo(() => rows.filter(suggestedImport), [rows]);
  const rest = useMemo(() => rows.filter((r) => !suggestedImport(r)), [rows]);
  const q = query.trim().toLowerCase();
  const found = useMemo(
    () =>
      q
        ? rows.filter(
            (r) => r.site.includes(q) || r.username.toLowerCase().includes(q),
          )
        : [],
    [rows, q],
  );

  const toggle = (row: ChromeImportRow) => {
    const next = new Set(picked);
    const key = importKey(row);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onChange(next);
  };
  const item = (row: ChromeImportRow) => (
    <ChromeImportRowItem
      key={importKey(row)}
      row={row}
      checked={picked.has(importKey(row))}
      onToggle={() => toggle(row)}
      disabled={disabled}
    />
  );

  const allSuggested = suggested.every((r) => picked.has(importKey(r)));
  const tickSuggested = () => {
    const next = new Set(picked);
    for (const r of suggested) {
      if (allSuggested) next.delete(importKey(r));
      else next.add(importKey(r));
    }
    onChange(next);
  };
  const preview = rest
    .slice(0, 3)
    .map((r) => r.site)
    .join(", ");

  return (
    <div className="flex min-h-0 flex-col gap-2">
      {rows.length > 8 && (
        <input
          className={`${FIELD_CLASS} px-2.5 py-1.5`}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search sites"
          aria-label="Search sites"
          spellCheck={false}
          autoCapitalize="off"
          disabled={disabled}
        />
      )}
      {q ? (
        <ul className={LIST}>
          {found.map(item)}
          {found.length === 0 && (
            <li className="px-3 py-5 text-center text-[12px] text-[var(--text-muted)]">
              No site matches “{query.trim()}”.
            </li>
          )}
        </ul>
      ) : suggested.length === 0 ? (
        <ul className={LIST}>{rows.map(item)}</ul>
      ) : (
        <ul className={LIST}>
          <li className={SECTION}>
            <span>{`Suggested · ${suggested.length}`}</span>
            <button
              type="button"
              disabled={disabled}
              onClick={tickSuggested}
              className="rounded px-1.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {allSuggested ? "Untick all" : "Tick all"}
            </button>
          </li>
          {suggested.map(item)}
          {rest.length > 0 && (
            <li className="border-t border-[var(--border)]">
              <button
                type="button"
                aria-expanded={more}
                onClick={() => setMore(!more)}
                className="flex w-full items-center gap-2 bg-[var(--bg-secondary)] px-3 py-2 text-left text-[12px] text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
              >
                <span className="min-w-0 flex-1 truncate">
                  {`${rest.length} more in the file · ${preview}${rest.length > 3 ? "…" : ""}`}
                </span>
                <ChevronDown
                  size={13}
                  className={`shrink-0 transition-transform ${more ? "rotate-180" : ""}`}
                />
              </button>
            </li>
          )}
          {more && rest.map(item)}
        </ul>
      )}
    </div>
  );
}
