import { useState, type ReactNode } from "react";
import { Moon } from "lucide-react";
import { useLimitAwakeNote } from "../../hooks/useLimitAwakeNote";
import { keepAwakeFor } from "../../sendLater/limitAwake";

interface LimitAwakeNoteProps {
  projectName: string;
  // The prompt that waits for the reset, and when it goes out.
  id: string;
  at: number;
  now: number;
  // The bar's own second line, while there is nothing to say.
  children: ReactNode;
}

/** The limit bar's second line once something continues at the reset: it goes
 *  out only from this machine, awake with lpm open. */
export function LimitAwakeNote({ projectName, id, at, now, children }: LimitAwakeNoteProps) {
  const note = useLimitAwakeNote(projectName, id, at, now);
  const [starting, setStarting] = useState(false);
  if (!note) return <>{children}</>;
  const start = () => {
    setStarting(true);
    void keepAwakeFor(id, at).finally(() => setStarting(false));
  };
  return (
    <span
      className={`flex flex-wrap items-center gap-x-2 gap-y-1 ${note.warns ? "text-[var(--accent-amber-text)]" : ""}`}
    >
      <span className="flex min-w-0 items-baseline gap-1.5">
        <Moon size={12} strokeWidth={1.75} className="shrink-0 translate-y-0.5" aria-hidden />
        <span aria-live="polite">{note.words}</span>
      </span>
      {note.offers && (
        <button
          type="button"
          disabled={starting}
          onClick={start}
          className="shrink-0 rounded-md border border-[color-mix(in_srgb,var(--accent-amber)_40%,var(--border))] px-1.5 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-50"
        >
          Keep awake until then
        </button>
      )}
    </span>
  );
}
