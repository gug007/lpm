import { DollarSign, Plus, X } from "lucide-react";
import { FIELD_CLASS } from "../ui/fields";
import { blankEntry, type McpEntryDraft } from "./mcpDraft";

interface McpEnvRowsProps {
  label: string;
  // "variable" or "header", for the buttons and placeholders.
  noun: string;
  entries: McpEntryDraft[];
  invalid: boolean;
  onChange: (entries: McpEntryDraft[]) => void;
}

const INPUT = `${FIELD_CLASS} min-w-0 px-2 py-1 font-mono text-[12px]`;

// Environment variables or headers, a name and a value each. A value can come
// from the shell the agent runs in (`${NAME}`) instead of sitting in the file;
// one already written in the file shows as dots and stays unless replaced.
export function McpEnvRows({ label, noun, entries, invalid, onChange }: McpEnvRowsProps) {
  const set = (id: number, patch: Partial<McpEntryDraft>) =>
    onChange(entries.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  // A variable still named after its key follows the key.
  const rename = (e: McpEntryDraft, key: string) =>
    set(e.id, e.fromShell && e.value === e.key ? { key, value: key } : { key });
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11.5px] font-medium text-[var(--text-muted)]">{label}</span>
      {entries.map((e) => (
        <div key={e.id} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto_auto] items-center gap-1.5">
          <input
            value={e.key}
            onChange={(ev) => rename(e, ev.target.value.replace(/\s+/g, ""))}
            placeholder={noun === "header" ? "Authorization" : "API_KEY"}
            aria-label={`${noun} name`}
            aria-invalid={invalid || undefined}
            spellCheck={false}
            className={INPUT}
          />
          {e.fromShell ? (
            <span className={`${FIELD_CLASS} flex items-center px-2 font-mono text-[12px] focus-within:border-[var(--accent-cyan)]`}>
              <span className="text-[var(--accent-cyan)]">$</span>
              <input
                value={e.value}
                onChange={(ev) => set(e.id, { value: ev.target.value.replace(/\s+/g, "") })}
                placeholder={e.key || "NAME"}
                aria-label={`Shell variable for ${e.key || noun}`}
                spellCheck={false}
                className="min-w-0 flex-1 bg-transparent py-1 outline-none"
              />
            </span>
          ) : (
            <input
              type={e.hidden || (/key|token|secret|pass|auth/i.test(e.key) && !e.value.includes("${")) ? "password" : "text"}
              value={e.value}
              onChange={(ev) => set(e.id, { value: ev.target.value })}
              placeholder={e.hidden ? "•••••••• kept as it is" : "value"}
              aria-label={`Value of ${e.key || noun}`}
              autoComplete="off"
              spellCheck={false}
              className={INPUT}
            />
          )}
          <button
            type="button"
            onClick={() => set(e.id, e.fromShell ? { fromShell: false, value: "" } : { fromShell: true, value: e.key })}
            aria-pressed={e.fromShell}
            title={e.fromShell ? "Type the value instead" : "From your shell: read it from the agent's environment, so it's not in the file"}
            aria-label={`${e.key || noun} from your shell`}
            className={`grid h-7 w-7 place-items-center rounded-md ${
              e.fromShell
                ? "bg-[var(--accent-cyan)]/15 text-[var(--accent-cyan)]"
                : "text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            }`}
          >
            <DollarSign size={13} />
          </button>
          <button
            type="button"
            onClick={() => onChange(entries.filter((x) => x.id !== e.id))}
            aria-label={`Remove ${e.key || noun}`}
            className="grid h-7 w-7 place-items-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--accent-red-text)]"
          >
            <X size={13} />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...entries, blankEntry()])}
        className="flex w-fit items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      >
        <Plus size={12} />
        Add {noun}
      </button>
    </div>
  );
}
