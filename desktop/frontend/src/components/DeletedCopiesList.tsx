import { byRisk, type CopyChecks } from "../copyCheck";
import { useHalfCutRow } from "../hooks/useHalfCutRow";
import { RemovalCopyRow } from "./RemovalCopyRow";
import type { ProjectInfo } from "../types";

interface DeletedCopiesListProps {
  // Copies and worktrees whose folders go with the removal.
  copies: ProjectInfo[];
  checks: CopyChecks;
  labelOf: (copy: ProjectInfo) => string;
  className?: string;
}

// The folders a removal deletes for good, each with the work lost with it.
export function DeletedCopiesList({ copies, checks, labelOf, className = "" }: DeletedCopiesListProps) {
  const sorted = byRisk(copies, checks);
  const { ref, maxHeight } = useHalfCutRow<HTMLUListElement>(200, [copies, checks]);
  return (
    <section
      className={`rounded-lg border border-[color-mix(in_srgb,var(--accent-red)_45%,transparent)] ${className}`}
    >
      <h4 className="flex flex-wrap justify-between gap-x-3 px-3 py-1.5 text-[11px] font-medium text-[var(--accent-red-text)]">
        <span>Deleted from disk · can't undo</span>
        {copies.length > 1 && sorted.atRisk > 0 && (
          <span>
            {sorted.atRisk} of {copies.length} {sorted.atRisk === 1 ? "has" : "have"} unsaved work
          </span>
        )}
      </h4>
      <ul ref={ref} style={{ maxHeight }} className="overflow-y-auto pb-1">
        {sorted.copies.map((copy) => (
          <RemovalCopyRow key={copy.name} project={copy} label={labelOf(copy)} check={checks.get(copy.root)} />
        ))}
      </ul>
    </section>
  );
}
