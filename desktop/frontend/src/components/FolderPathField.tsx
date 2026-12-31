import { useLayoutEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { modalInputDefaults } from "../forms/styles";

interface FolderPathFieldProps {
  text: string;
  // The rest of the folder Tab completes, shown after what is typed.
  ghost: string;
  onType: (text: string) => void;
  onPaste: (event: ClipboardEvent<HTMLInputElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}

// The path of the folder listed under it, to type or paste another one into.
export function FolderPathField({ text, ghost, onType, onPaste, onKeyDown }: FolderPathFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const [fits, setFits] = useState(true);

  // A path longer than the field shows its end, which is the part being typed.
  useLayoutEffect(() => {
    const field = input.current;
    if (!field) return;
    setFits(field.scrollWidth <= field.clientWidth);
    if (field.selectionStart === text.length) field.scrollLeft = field.scrollWidth;
  }, [text, ghost]);

  return (
    <div className="mt-3 flex h-9 shrink-0 items-center gap-3 rounded-lg border border-[var(--border)] bg-[var(--bg-secondary)] px-3 font-mono text-[12.5px] focus-within:border-[var(--accent-cyan)]">
      <span className="relative flex min-w-0 flex-1 items-center">
        {ghost && fits && (
          <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre">
            <span className="invisible">{text}</span>
            <span className="text-[var(--text-muted)]">{ghost}</span>
          </span>
        )}
        <input
          {...modalInputDefaults}
          ref={input}
          autoFocus
          value={text}
          onChange={(e) => onType(e.target.value)}
          onPaste={onPaste}
          onKeyDown={onKeyDown}
          aria-label="Folder path"
          aria-description="Type to narrow the folders, Tab to complete one, Return to open it"
          className="relative w-full min-w-0 bg-transparent p-0 text-[var(--text-primary)] outline-none"
        />
      </span>
      {ghost && <span className="shrink-0 font-sans text-[11px] text-[var(--text-muted)]">Tab to complete</span>}
    </div>
  );
}
