import { Plus } from "lucide-react";
import { blankEntry, type McpEntryDraft } from "./mcpDraft";
import { McpEnvRow, type McpEntryFiles } from "./McpEnvRow";

interface McpEnvRowsProps {
  label: string;
  noun: string;
  entries: McpEntryDraft[];
  invalid: boolean;
  files: McpEntryFiles;
  onChange: (entries: McpEntryDraft[]) => void;
}

// Environment variables or headers, a name and a value each. A value can come
// from the shell the agent runs in (`${NAME}`) instead of sitting in the file;
// one already written in the file shows as dots and stays unless replaced.
export function McpEnvRows({ label, noun, entries, invalid, files, onChange }: McpEnvRowsProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[11.5px] font-medium text-[var(--text-muted)]">{label}</span>
      {entries.map((e) => (
        <McpEnvRow
          key={e.id}
          entry={e}
          noun={noun}
          invalid={invalid}
          files={files}
          onChange={(patch) => onChange(entries.map((x) => (x.id === e.id ? { ...x, ...patch } : x)))}
          onRemove={() => onChange(entries.filter((x) => x.id !== e.id))}
        />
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
