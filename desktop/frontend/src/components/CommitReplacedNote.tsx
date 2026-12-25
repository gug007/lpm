interface CommitReplacedNoteProps {
  disabled: boolean;
  onPutBack: () => void;
}

/** Under the message: the AI's took the place of a typed one, and the way back. */
export function CommitReplacedNote({ disabled, onPutBack }: CommitReplacedNoteProps) {
  return (
    <div role="status" className="-mt-2 flex items-center gap-1.5 px-1 text-[11px] text-[var(--text-muted)]">
      <span>AI replaced the message you typed</span>
      <span aria-hidden>·</span>
      <button
        type="button"
        onClick={onPutBack}
        disabled={disabled}
        className="rounded px-0.5 font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] disabled:opacity-40"
      >
        Put mine back
      </button>
    </div>
  );
}
