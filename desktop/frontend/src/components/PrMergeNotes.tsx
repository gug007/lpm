import type { PrMergeAction } from "../hooks/usePrMergeAction";

const NOTE = "rounded-md px-2 py-1.5 text-[11px] leading-snug";

/** Why the merge button is held back, and what GitHub said when a merge failed. */
export function PrMergeNotes({ action, className = "" }: { action: PrMergeAction; className?: string }) {
  const { status, error } = action;
  return (
    <>
      {status.kind === "blocked" && status.note && (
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
