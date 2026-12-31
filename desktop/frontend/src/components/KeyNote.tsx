/** What saving a key came to, when it isn't simply saved: why its provider
 *  refused it, or that it couldn't be asked. */
export interface KeyOutcome {
  refused: boolean;
  text: string;
}

export function KeyNote({ note }: { note: KeyOutcome }) {
  return (
    <span role="status" className={note.refused ? "text-[var(--accent-red-text)]" : "text-[var(--accent-amber-text)]"}>
      {note.text}
    </span>
  );
}
