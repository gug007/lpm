import { useState } from "react";
import { outputLineCount, outputPreview, type HookPlace } from "../hookPreview";

interface CommitHookOutputProps {
  output: string;
  place: HookPlace;
}

/** What a commit hook printed, folded to the lines that report something and
 *  the files they are in, with the whole of it a click away. */
export function CommitHookOutput({ output, place }: CommitHookOutputProps) {
  const [open, setOpen] = useState(false);
  if (!output.trim()) return null;
  const total = outputLineCount(output);
  const preview = outputPreview(output, place);
  const folds = preview.length < total;
  return (
    <div className="overflow-hidden rounded-md border border-[var(--border)] bg-[var(--bg-secondary)]">
      <pre className="max-h-60 overflow-auto whitespace-pre px-2.5 py-2 font-mono text-[11px] leading-[1.55] text-[var(--text-secondary)]">
        {open
          ? output
          : preview.map((line, i) => (
              <div key={i} className={line.file ? "font-semibold text-[var(--text-primary)]" : undefined}>
                {line.text}
              </div>
            ))}
      </pre>
      {folds && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="w-full border-t border-[var(--border)] px-2.5 py-1 text-left text-[11px] text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          {open ? "Show less" : `Show all output (${total} lines)`}
        </button>
      )}
    </div>
  );
}
