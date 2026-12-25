import { useState } from "react";
import { Folder } from "lucide-react";
import { FIELD_CLASS } from "./ui/fields";

interface CopyFolderFieldProps {
  value: string;
  onChange: (name: string) => void;
  // Existing folders the copies could join.
  folders: string[];
}

// The sidebar folder the new copies go in: a new name, or one of the folders
// that already exist.
export function CopyFolderField({ value, onChange, folders }: CopyFolderFieldProps) {
  const [open, setOpen] = useState(false);
  const query = value.trim().toLowerCase();
  // An exact match is dropped, so the list goes once a name is fully entered.
  const matches = folders.filter((n) => {
    const name = n.toLowerCase();
    return name.includes(query) && name !== query;
  });

  return (
    <div className="relative">
      <Folder
        size={14}
        className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 transition-colors ${
          query ? "text-[var(--accent-cyan)]" : "text-[var(--text-muted)]"
        }`}
      />
      <input
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && open) {
            e.stopPropagation();
            setOpen(false);
          }
        }}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        placeholder="Folder name (optional)"
        className={`${FIELD_CLASS} h-9 pl-9 pr-3`}
      />

      {open && matches.length > 0 && (
        <div className="absolute inset-x-0 top-full z-20 mt-1 max-h-44 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] p-1 shadow-2xl">
          {matches.map((n) => (
            <button
              key={n}
              type="button"
              // Keep the input focused so the click lands before blur.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange(n);
                setOpen(false);
              }}
              title={n}
              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              <Folder size={13} className="shrink-0 text-[var(--text-muted)]" />
              <span className="min-w-0 flex-1 truncate">{n}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
