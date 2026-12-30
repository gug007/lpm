import { DollarSign, X } from "lucide-react";
import { FIELD_CLASS } from "../ui/fields";
import { fromShell, isSecretName, isSecretText, shellNameOf, type McpEntryDraft } from "./mcpDraft";
import { McpSecretNote } from "./McpSecretNote";

export interface McpEntryFiles {
  names: string[];
  shared: boolean;
}

interface McpEnvRowProps {
  entry: McpEntryDraft;
  // "variable" or "header", for the buttons and placeholders.
  noun: string;
  invalid: boolean;
  files: McpEntryFiles;
  onChange: (patch: Partial<McpEntryDraft>) => void;
  onRemove: () => void;
}

const INPUT = `${FIELD_CLASS} min-w-0 px-2 py-1 font-mono text-[12px]`;

/** One environment variable or header. A secret written in the file as text says
 *  so under it. */
export function McpEnvRow({ entry: e, noun, invalid, files, onChange, onRemove }: McpEnvRowProps) {
  const exposed = isSecretText(e) && files.names.length > 0;
  // A variable still named after its key follows the key.
  const rename = (key: string) =>
    onChange(e.fromShell && e.value === shellNameOf(e.key) ? { key, value: shellNameOf(key) } : { key });
  return (
    <>
      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto_auto] items-center gap-1.5">
        <input
          value={e.key}
          onChange={(ev) => rename(ev.target.value.replace(/\s+/g, ""))}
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
              onChange={(ev) => onChange({ value: ev.target.value.replace(/\s+/g, "") })}
              placeholder={shellNameOf(e.key) || "NAME"}
              aria-label={`Shell variable for ${e.key || noun}`}
              spellCheck={false}
              className="min-w-0 flex-1 bg-transparent py-1 outline-none"
            />
          </span>
        ) : (
          <input
            type={e.hidden || (isSecretName(e.key) && !e.value.includes("${")) ? "password" : "text"}
            value={e.value}
            onChange={(ev) => onChange({ value: ev.target.value })}
            placeholder={e.hidden ? "•••••••• kept as it is" : "value"}
            aria-label={`Value of ${e.key || noun}`}
            autoComplete="off"
            spellCheck={false}
            className={`${INPUT} ${exposed ? "!border-[var(--accent-amber)]" : ""}`}
          />
        )}
        <button
          type="button"
          onClick={() => onChange(e.fromShell ? { fromShell: false, value: "" } : fromShell(e))}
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
          onClick={onRemove}
          aria-label={`Remove ${e.key || noun}`}
          className="grid h-7 w-7 place-items-center rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--accent-red-text)]"
        >
          <X size={13} />
        </button>
      </div>
      {exposed && (
        <McpSecretNote files={files.names} shared={files.shared} onFromShell={() => onChange(fromShell(e))} />
      )}
    </>
  );
}
