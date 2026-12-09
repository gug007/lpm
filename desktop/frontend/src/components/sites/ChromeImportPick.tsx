import { useMemo, useState } from "react";
import { importKey, type ChromeImportRow } from "../../sites";
import { FIELD_CLASS } from "../ui/fields";

const CHIP =
  "rounded-full border border-[var(--border)] px-1.5 py-px text-[10.5px] text-[var(--text-muted)]";

// Import from Chrome, second step: the file's logins, to tick the ones the
// project's agents need. Sites they've been to come first.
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
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) => r.site.includes(q) || r.username.toLowerCase().includes(q),
    );
  }, [rows, query]);

  const toggle = (row: ChromeImportRow) => {
    const next = new Set(picked);
    const key = importKey(row);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onChange(next);
  };

  return (
    <div className="flex min-h-0 flex-col gap-2">
      {rows.length > 8 && (
        <input
          autoFocus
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
      <ul className="flex max-h-[260px] min-h-0 flex-col overflow-y-auto rounded-lg border border-[var(--border)]">
        {shown.map((row) => {
          const key = importKey(row);
          return (
            <li
              key={key}
              className="border-b border-[var(--border)] last:border-b-0"
            >
              <label className="flex cursor-pointer items-center gap-2.5 px-3 py-2 hover:bg-[var(--bg-hover)]">
                <input
                  type="checkbox"
                  className="accent-[var(--accent-blue)]"
                  checked={picked.has(key)}
                  onChange={() => toggle(row)}
                  disabled={disabled}
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[12.5px] font-medium text-[var(--text-primary)]">
                    {row.site}
                  </span>
                  <span className="truncate text-[11.5px] text-[var(--text-muted)]">
                    {row.username || "No username"}
                  </span>
                </span>
                {row.saved && (
                  <span className={CHIP}>Saved · gets the new password</span>
                )}
                {!row.saved && row.used && (
                  <span className={CHIP}>Agents here used it</span>
                )}
              </label>
            </li>
          );
        })}
        {shown.length === 0 && (
          <li className="px-3 py-5 text-center text-[12px] text-[var(--text-muted)]">
            No site matches “{query.trim()}”.
          </li>
        )}
      </ul>
    </div>
  );
}
