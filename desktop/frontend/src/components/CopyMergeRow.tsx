import { mergeRowNote } from "../copyMerge";
import type { CopyMergeTarget } from "../hooks/useCopyMerge";
import { CornerUpLeftIcon } from "./icons";

interface CopyMergeRowProps {
  target: CopyMergeTarget;
  busy: boolean;
  onClick: () => void;
}

// In a copy's Git menu: brings its commits into the project it was made from.
export function CopyMergeRow({ target: { label, look, error }, busy, onClick }: CopyMergeRowProps) {
  return (
    <button
      onClick={onClick}
      disabled={busy || !look || look.commits === 0}
      title={error ?? (look?.commits === 0 ? `${label} has all of its commits` : undefined)}
      className="flex w-full items-center gap-2.5 px-4 py-2 text-left text-[13px] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40 [&>svg]:h-3.5 [&>svg]:w-3.5 [&>svg]:shrink-0"
    >
      <CornerUpLeftIcon />
      <span className="min-w-0 flex-1 truncate">Merge into {label}</span>
      {look && <span className="shrink-0 text-[12px] text-[var(--text-muted)]">{mergeRowNote(look)}</span>}
    </button>
  );
}
