import { SegmentedControl } from "../ui/SegmentedControl";
import { reviewScopeCounts } from "./reviewScopeCounts";
import { branchCaption, type BranchChanges } from "./useBranchChanges";
import { turnCaption, type TurnChanges } from "./useLastTurn";

export type ReviewScope = "uncommitted" | "turn" | "branch";

interface ReviewScopeSwitchProps {
  scope: ReviewScope;
  // How many files are uncommitted, or null while that is unknown.
  uncommitted: number | null;
  turn: TurnChanges;
  branch: BranchChanges;
  // How many of the scope's files are ticked off, of how many.
  viewed: number;
  files: number;
  onChange: (scope: ReviewScope) => void;
}

function label(text: string, count: number | null) {
  return (
    <>
      {text}
      {count !== null && <span className="ml-1 tabular-nums text-[var(--text-muted)]">{count}</span>}
    </>
  );
}

function captionOf(scope: ReviewScope, turn: TurnChanges, branch: BranchChanges): string | null {
  if (scope === "turn") {
    if (turn.status === "error") return turn.message;
    return turn.status === "ready" && turn.turn ? `${turnCaption(turn.turn)} · read-only` : null;
  }
  if (branch.status === "error") return branch.message;
  if (branch.status !== "ready") return null;
  if (!branch.base) return "No branch to compare with: this is the default branch and it has no upstream.";
  return scope === "branch" ? `${branchCaption(branch.base)} · read-only` : null;
}

// Under the rail's Changes view: the uncommitted files, what the agent's last
// turn changed, or everything the branch's own commits changed since it left
// its base.
export function ReviewScopeSwitch({ scope, uncommitted, turn, branch, viewed, files, onChange }: ReviewScopeSwitchProps) {
  const base = branch.status === "ready" ? branch.base : null;
  const last = turn.status === "ready" ? turn.turn : null;
  const counts = reviewScopeCounts(scope, turn, branch);
  const caption = captionOf(scope, turn, branch);
  return (
    <div className="shrink-0 px-2 pt-1.5">
      <SegmentedControl<ReviewScope>
        value={scope}
        fullWidth
        compact
        dense
        variant="subtle"
        ariaLabel="Changes to review"
        onChange={onChange}
        options={[
          { value: "uncommitted", label: label("Uncommitted", uncommitted) },
          {
            value: "turn",
            label: label("Last turn", counts.turn),
            tooltip: last ? `What changed in ${turnCaption(last).replace(/^The/, "the")}` : undefined,
          },
          {
            value: "branch",
            label: label("Branch", counts.branch),
            disabled: branch.status === "ready" && !base,
            tooltip: base ? `Everything the branch's ${branchCaption(base)} changed` : undefined,
          },
        ]}
      />
      {caption && <p className="px-1 pt-1 text-[11px] leading-snug text-[var(--text-muted)]">{caption}</p>}
      {files > 0 && (
        <p className="px-1 pt-1 text-[11px] leading-snug tabular-nums text-[var(--text-secondary)]">
          {viewed} of {files} viewed
        </p>
      )}
    </div>
  );
}
