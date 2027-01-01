interface UsageUseHereProps {
  // The project on screen, as it's named there.
  project: string;
  // Its new sessions already start on this account.
  inUse: boolean;
  onUse: () => void;
}

/** At the end of an account's card in the Usage window: starts the open
 *  project's new sessions on it, or says that they already do. */
export function UsageUseHere({ project, inUse, onUse }: UsageUseHereProps) {
  if (inUse) {
    return (
      <span className="max-w-36 truncate pl-1 text-[11px] text-[var(--text-muted)]" title={`In use in ${project}`}>
        In use in {project}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onUse}
      title={`New sessions in ${project} start on this account`}
      className="-my-1 ml-1 h-[22px] max-w-36 truncate rounded-md border border-[var(--border)] px-2 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-blue)]"
    >
      Use in {project}
    </button>
  );
}
