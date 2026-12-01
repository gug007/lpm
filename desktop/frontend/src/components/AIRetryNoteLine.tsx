import { retryNoteReason, type AIRetryNote } from "../aiLimit";
import { useNow } from "../hooks/useNow";

interface AIRetryNoteLineProps {
  note: AIRetryNote;
  // Opens the stop again, to write it on another account.
  onChange?: () => void;
}

/** Under a result written after its first run stopped at a limit: who wrote
 *  it, and when the account that ran out is back. */
export function AIRetryNoteLine({ note, onChange }: AIRetryNoteLineProps) {
  const now = useNow(true, 60000);
  return (
    <div className="flex min-w-0 items-center gap-2 text-[11.5px] text-[var(--text-muted)]">
      <span className="shrink-0 rounded-full bg-[var(--bg-hover)] px-2 py-0.5 text-[var(--text-secondary)]">
        Written {note.onAccount ? "on" : "with"} {note.by}
      </span>
      <span className="min-w-0 truncate">{retryNoteReason(note, now)}</span>
      {onChange && (
        <button
          type="button"
          onClick={onChange}
          className="shrink-0 text-[var(--text-secondary)] underline underline-offset-2 hover:text-[var(--text-primary)]"
        >
          Change
        </button>
      )}
    </div>
  );
}
