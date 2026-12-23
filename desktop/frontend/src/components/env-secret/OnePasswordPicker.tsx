import { ChevronLeft, FileKey2, KeyRound, Type } from "lucide-react";
import { useEffect, useState, type KeyboardEvent } from "react";
import { OnePasswordFields, OnePasswordItems } from "../../../bridge/commands";
import { envSecret, type OnePasswordField, type OnePasswordItem } from "../../envSecret";
import { BTN_SECONDARY_SM, ICON_ACTION } from "../ui/buttons";
import { FIELD_CLASS, HELPER_TEXT } from "../ui/fields";
import { OnePasswordRow } from "./OnePasswordRow";

interface OnePasswordPickerProps {
  projectName: string;
  onPick: (reference: string) => void;
}

interface Row {
  key: string;
  title: string;
  detail: string;
  secret: boolean;
  pick: () => void;
}

/** An item, then the field of it that holds the value. */
export function OnePasswordPicker({ projectName, onPick }: OnePasswordPickerProps) {
  const [items, setItems] = useState<OnePasswordItem[] | null>(null);
  const [item, setItem] = useState<OnePasswordItem | null>(null);
  const [fields, setFields] = useState<OnePasswordField[] | null>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [error, setError] = useState("");
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let gone = false;
    setError("");
    const asked = item
      ? OnePasswordFields(projectName, item.id, item.vaultId).then((found) => !gone && setFields(found))
      : OnePasswordItems(projectName).then((found) => !gone && setItems(found));
    asked.catch((err) => !gone && setError(String(err)));
    return () => {
      gone = true;
    };
  }, [projectName, item, tries]);

  const show = (next: OnePasswordItem | null) => {
    setItem(next);
    setFields(null);
    setQuery("");
    setActive(0);
  };

  const pasted = envSecret(query)?.store === "onePassword" ? query.trim() : null;
  const needle = pasted ? "" : query.trim().toLowerCase();
  const all: Row[] = item
    ? (fields ?? []).map((field) => ({
        key: field.reference,
        title: field.label,
        detail: field.section,
        secret: field.secret,
        pick: () => onPick(field.reference),
      }))
    : (items ?? []).map((one) => ({
        key: one.id,
        title: one.title,
        detail: one.vault,
        secret: false,
        pick: () => show(one),
      }));
  const rows: Row[] = pasted
    ? [{ key: pasted, title: envSecret(pasted)?.place ?? "", detail: "", secret: true, pick: () => onPick(pasted) }]
    : all.filter((row) => `${row.title} ${row.detail}`.toLowerCase().includes(needle));
  const loading = !error && !pasted && (item ? fields === null : items === null);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((at) => Math.max(0, Math.min(rows.length - 1, at + step)));
    } else if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      rows[active]?.pick();
    } else if (e.key === "Backspace" && item && !query) {
      show(null);
    }
  };

  return (
    <div className="flex min-h-0 flex-col" onKeyDown={onKeyDown}>
      <div className="flex shrink-0 items-center gap-1 p-2">
        {item && (
          <button type="button" onClick={() => show(null)} aria-label="Back to all items" className={ICON_ACTION}>
            <ChevronLeft size={14} />
          </button>
        )}
        <input
          key={item?.id ?? "items"}
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          placeholder={item ? `Which field of ${item.title}?` : "Search 1Password or paste a reference"}
          aria-label={item ? `Fields of ${item.title}` : "Search 1Password"}
          spellCheck={false}
          className={`${FIELD_CLASS} min-w-0 px-2.5 py-1.5 text-[12px]!`}
        />
      </div>
      {error && !pasted ? (
        <div className="flex flex-col items-start gap-2 px-3 pb-3">
          <p role="alert" className={HELPER_TEXT}>
            {error}
          </p>
          <button type="button" onClick={() => setTries((n) => n + 1)} className={BTN_SECONDARY_SM}>
            Try again
          </button>
        </div>
      ) : loading ? (
        <p className={`${HELPER_TEXT} px-3 pb-3`}>Opening 1Password…</p>
      ) : rows.length === 0 ? (
        <p className={`${HELPER_TEXT} px-3 pb-3`}>{item && !needle ? "Nothing is filled in here." : "No matches."}</p>
      ) : (
        <div role="listbox" className="max-h-64 min-h-0 overflow-y-auto px-1 pb-1">
          {rows.map((row, i) => (
            <OnePasswordRow
              key={row.key}
              title={row.title}
              detail={row.detail}
              icon={
                item || pasted ? row.secret ? <KeyRound size={13} /> : <Type size={13} /> : <FileKey2 size={13} />
              }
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
