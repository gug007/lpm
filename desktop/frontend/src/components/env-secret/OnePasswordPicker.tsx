import { FileKey2, KeyRound, Type } from "lucide-react";
import { useEffect, useState } from "react";
import { OnePasswordFields, OnePasswordItems } from "../../../bridge/commands";
import { envSecret, type OnePasswordField, type OnePasswordItem } from "../../envSecret";
import { OnePasswordList, type OnePasswordListRow } from "./OnePasswordList";

interface OnePasswordPickerProps {
  projectName: string;
  onPick: (reference: string) => void;
}

/** An item, then the field of it that holds the value. */
export function OnePasswordPicker({ projectName, onPick }: OnePasswordPickerProps) {
  const [items, setItems] = useState<OnePasswordItem[] | null>(null);
  const [item, setItem] = useState<OnePasswordItem | null>(null);
  const [fields, setFields] = useState<OnePasswordField[] | null>(null);
  const [query, setQuery] = useState("");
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
  };

  const pasted = envSecret(query)?.store === "onePassword" ? query.trim() : null;
  const needle = query.trim().toLowerCase();
  const all: OnePasswordListRow[] = item
    ? (fields ?? []).map((field) => ({
        key: field.reference,
        title: field.label,
        detail: field.section,
        icon: field.secret ? <KeyRound size={13} /> : <Type size={13} />,
        pick: () => onPick(field.reference),
      }))
    : (items ?? []).map((one) => ({
        key: one.id,
        title: one.title,
        detail: one.vault,
        icon: <FileKey2 size={13} />,
        pick: () => show(one),
      }));
  const rows: OnePasswordListRow[] = pasted
    ? [
        {
          key: pasted,
          title: envSecret(pasted)?.place ?? "",
          detail: "",
          icon: <KeyRound size={13} />,
          pick: () => onPick(pasted),
        },
      ]
    : all.filter((row) => `${row.title} ${row.detail}`.toLowerCase().includes(needle));

  return (
    <OnePasswordList
      key={item?.id ?? "items"}
      rows={rows}
      query={query}
      onQuery={setQuery}
      placeholder={item ? `Which field of ${item.title}?` : "Search 1Password or paste a reference"}
      searchLabel={item ? `Fields of ${item.title}` : "Search 1Password"}
      loading={!pasted && (item ? fields === null : items === null)}
      error={pasted ? "" : error}
      onRetry={() => setTries((n) => n + 1)}
      empty={item && !needle ? "Nothing is filled in here." : "No matches."}
      onBack={item ? () => show(null) : undefined}
    />
  );
}
