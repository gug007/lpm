import { useEffect, useRef, useState } from "react";
import { RowMenuItem } from "./RowMenuItem";
import { errorText } from "../../../hooks/useJobCommands";

export type LoadNames = () => Promise<string[]>;

// The open picker: a field to find or type a name, and the names to tick.
export function NamePickerMenu({
  value,
  onChange,
  anyLabel,
  noun,
  load,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  anyLabel: string | null;
  noun: string;
  load?: LoadNames;
}) {
  const [query, setQuery] = useState("");
  const [known, setKnown] = useState<string[] | null>(load ? null : []);
  const [problem, setProblem] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Asked once, when the menu opens.
  const loadRef = useRef(load);
  useEffect(() => {
    inputRef.current?.focus();
    const load = loadRef.current;
    if (!load) return;
    let live = true;
    load().then(
      (names) => live && setKnown(names),
      (err) => {
        if (!live) return;
        setKnown([]);
        setProblem(errorText(err));
      },
    );
    return () => {
      live = false;
    };
  }, []);

  const typed = query.trim();
  const lower = typed.toLowerCase();
  const all = [...value, ...(known ?? []).filter((n) => !value.includes(n))];
  const shown = lower ? all.filter((n) => n.toLowerCase().includes(lower)) : all;
  const exists = all.some((n) => n.toLowerCase() === lower);
  const toggle = (name: string) =>
    onChange(value.includes(name) ? value.filter((n) => n !== name) : [...value, name]);
  const add = () => {
    if (!typed) return;
    const match = all.find((n) => n.toLowerCase() === lower) ?? typed;
    if (!value.includes(match)) onChange([...value, match]);
    setQuery("");
  };

  return (
    <>
      <div className="border-b border-[var(--border)] p-1.5">
        <input
          ref={inputRef}
          value={query}
          placeholder={`Find or type a ${noun}`}
          aria-label={`Find or type a ${noun}`}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          className="w-full rounded-md bg-[var(--bg-secondary)] px-2 py-1 text-[13px] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1">
        {anyLabel && <RowMenuItem label={anyLabel} active={value.length === 0} onClick={() => onChange([])} />}
        {shown.map((name) => (
          <RowMenuItem key={name} label={name} active={value.includes(name)} onClick={() => toggle(name)} />
        ))}
        {typed && !exists && <RowMenuItem label={`Add “${typed}”`} active={false} onClick={add} />}
        {known === null && <p className="px-2.5 py-1.5 text-[12px] text-[var(--text-muted)]">Loading…</p>}
        {problem && <p className="px-2.5 py-1.5 text-[12px] leading-snug text-[var(--text-muted)]">{problem}</p>}
      </div>
    </>
  );
}
