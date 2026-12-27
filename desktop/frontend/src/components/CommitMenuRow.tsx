interface CommitMenuRowProps {
  label: string;
  /** The keys that do the same. */
  hint?: string;
  title?: string;
  disabled?: boolean;
  onClick: () => void;
}

/** One way to commit, in the menu beside a commit dialog's button. */
export function CommitMenuRow({ label, hint, title, disabled = false, onClick }: CommitMenuRowProps) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className="flex w-full items-center gap-3 px-3 py-1.5 text-left text-xs text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40"
    >
      <span className="whitespace-nowrap">{label}</span>
      {hint && <span className="ml-auto shrink-0 text-[11px] text-[var(--text-muted)]">{hint}</span>}
    </button>
  );
}
