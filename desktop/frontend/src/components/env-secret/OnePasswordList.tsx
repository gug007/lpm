import { ChevronLeft } from "lucide-react";
import { useState, type KeyboardEvent, type ReactNode } from "react";
import { BTN_SECONDARY_SM, ICON_ACTION } from "../ui/buttons";
import { FIELD_CLASS, HELPER_TEXT } from "../ui/fields";
import { OnePasswordRow } from "./OnePasswordRow";

export interface OnePasswordListRow {
  key: string;
  title: string;
  detail: string;
  icon: ReactNode;
  pick: () => void;
}

interface OnePasswordListProps {
  /** What `query` leaves. */
  rows: OnePasswordListRow[];
  query: string;
  onQuery: (query: string) => void;
  placeholder: string;
  searchLabel: string;
  listLabel?: string;
  loading: boolean;
  error: string;
  onRetry: () => void;
  /** Said when there are no rows. */
  empty: string;
  /** Back to the items, from the fields of one. */
  onBack?: () => void;
}

/** What 1Password has to pick from, with a search that the keyboard moves through. */
export function OnePasswordList({
  rows,
  query,
  onQuery,
  placeholder,
  searchLabel,
  listLabel,
  loading,
  error,
  onRetry,
  empty,
  onBack,
}: OnePasswordListProps) {
  const [active, setActive] = useState(0);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((at) => Math.max(0, Math.min(rows.length - 1, at + step)));
    } else if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      rows[active]?.pick();
    } else if (e.key === "Backspace" && !query) {
      onBack?.();
    }
  };

  return (
    <div className="flex min-h-0 flex-col" onKeyDown={onKeyDown}>
      <div className="flex shrink-0 items-center gap-1 p-2">
        {onBack && (
          <button type="button" onClick={onBack} aria-label="Back to all items" className={ICON_ACTION}>
            <ChevronLeft size={14} />
          </button>
        )}
        <input
          autoFocus
          value={query}
          onChange={(e) => {
            onQuery(e.target.value);
            setActive(0);
          }}
          placeholder={placeholder}
          aria-label={searchLabel}
          spellCheck={false}
          className={`${FIELD_CLASS} min-w-0 px-2.5 py-1.5 text-[12px]!`}
        />
      </div>
      {error ? (
        <div className="flex flex-col items-start gap-2 px-3 pb-3">
          <p role="alert" className={HELPER_TEXT}>
            {error}
          </p>
          <button type="button" onClick={onRetry} className={BTN_SECONDARY_SM}>
            Try again
          </button>
        </div>
      ) : loading ? (
        <p className={`${HELPER_TEXT} px-3 pb-3`}>Opening 1Password…</p>
      ) : rows.length === 0 ? (
        <p className={`${HELPER_TEXT} px-3 pb-3`}>{empty}</p>
      ) : (
        <div role="listbox" aria-label={listLabel} className="max-h-64 min-h-0 overflow-y-auto px-1 pb-1">
          {rows.map((row, i) => (
            <OnePasswordRow
              key={row.key}
              title={row.title}
              detail={row.detail}
              icon={row.icon}
              active={i === active}
              onPick={row.pick}
              onHover={() => i !== active && setActive(i)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
