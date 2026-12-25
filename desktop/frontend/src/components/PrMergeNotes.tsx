import type { PrBranchUpdate } from "../hooks/usePrBranchUpdate";
import type { PrMergeAction } from "../hooks/usePrMergeAction";
import { PrUpdateNote } from "./PrUpdateNote";

const NOTE = "rounded-md px-2 py-1.5 text-[11px] leading-snug";

/** Why the merge button is held back, and what GitHub said when a merge failed. */
export function PrMergeNotes({
  action,
  update,
  className = "",
}: {
  action: PrMergeAction;
  update: PrBranchUpdate;
  className?: string;
}) {
  const { status, error } = action;
  return (
    <>
      {(status.behind || update.error) && (
        <PrUpdateNote behind={status.behind && status.note} update={update} className={className} />
      )}
      {status.kind === "blocked" && status.note && !status.behind && (
        <p
          className={`${NOTE} ${className} bg-[color-mix(in_srgb,var(--accent-amber)_12%,transparent)] text-[var(--text-secondary)]`}
        >
          {status.note}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className={`${NOTE} ${className} line-clamp-4 whitespace-pre-wrap break-words bg-[color-mix(in_srgb,var(--accent-red)_10%,transparent)] text-[var(--accent-red)]`}
        >
          {error}
        </p>
      )}
    </>
  );
}
