import { byRisk, riskPills, type CopyChecks } from "../copyCheck";
import { useHalfCutRow } from "../hooks/useHalfCutRow";
import type { SparedChoice } from "../hooks/useSpared";
import { RemovalCopyRow } from "./RemovalCopyRow";
import type { ProjectInfo } from "../types";

interface DeletedCopiesListProps {
  // Copies and worktrees whose folders go with the removal.
  copies: ProjectInfo[];
  checks: CopyChecks;
  labelOf: (copy: ProjectInfo) => string;
  // Which of them stay after all. Absent where all of them go.
  choice?: SparedChoice;
  // Nothing in the ones that go would be lost.
  safe?: boolean;
  className?: string;
}

// The folders a removal deletes for good, each with the work lost with it.
export function DeletedCopiesList({ copies, checks, labelOf, choice, safe, className = "" }: DeletedCopiesListProps) {
  const sorted = byRisk(copies, checks);
  const { ref, maxHeight } = useHalfCutRow<HTMLUListElement>(200, [copies, checks]);
  const going = copies.filter((p) => !choice?.spared.has(p.name));
  const atRisk = sorted.checked ? going.filter((p) => riskPills(checks.get(p.root)!).length > 0).length : 0;
  return (
    <section
      className={`rounded-lg border border-[color-mix(in_srgb,var(--accent-red)_45%,transparent)] ${className}`}
    >
      <h4 className="flex flex-wrap justify-between gap-x-3 px-3 py-1.5 text-[11px] font-medium text-[var(--accent-red-text)]">
        <span>Deleted from disk · can't undo</span>
        {going.length > 1 && atRisk > 0 && (
          <span>
            {atRisk} of {going.length} {atRisk === 1 ? "has" : "have"} unsaved work
          </span>
        )}
        {safe && <span className="text-[var(--text-secondary)]">Nothing is lost</span>}
      </h4>
      <ul ref={ref} style={{ maxHeight }} className="overflow-y-auto pb-1">
        {sorted.copies.map((copy) => (
          <RemovalCopyRow
            key={copy.name}
            project={copy}
            label={labelOf(copy)}
            check={checks.get(copy.root)}
            stays={choice?.spared.has(copy.name)}
            onToggle={choice && (() => choice.toggle(copy))}
          />
        ))}
      </ul>
    </section>
  );
}
