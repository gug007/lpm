import type { PrMergeAction } from "../hooks/usePrMergeAction";

/** Whether the merged branch goes from GitHub too, or that GitHub sees to it. */
export function PrMergeDeleteBranch({
  action,
  deletesItself,
  site,
}: {
  action: PrMergeAction;
  deletesItself: boolean;
  site: string;
}) {
  if (deletesItself) {
    return <p className="text-[11px] text-[var(--text-muted)]">{site} deletes the branch once it's merged.</p>;
  }
  return (
    <label className="flex w-fit cursor-pointer items-center gap-1.5 text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]">
      <input
        type="checkbox"
        checked={action.deleteBranch}
        onChange={(e) => action.setDeleteBranch(e.target.checked)}
        disabled={action.busy}
        className="h-3 w-3 accent-[var(--accent-blue)]"
      />
      Delete the branch on {site}
    </label>
  );
}
