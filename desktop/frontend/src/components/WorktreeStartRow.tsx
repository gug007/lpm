import type { WorktreeStart } from "../hooks/useWorktreeStart";
import { BranchPicker } from "./BranchPicker";
import { branchKey } from "./branchUtils";
import { CARD_CLASS, HELPER_TEXT, SECTION_LABEL } from "./ui/fields";

const LATEST_LINK =
  "text-[var(--text-primary)] underline decoration-[var(--text-muted)] underline-offset-[3px] transition-colors hover:decoration-[var(--text-primary)]";

interface WorktreeStartRowProps {
  root: string;
  start: WorktreeStart;
}

// In the New worktree dialog: the branch the worktrees start from, and what
// comes along with it.
export function WorktreeStartRow({ root, start }: WorktreeStartRowProps) {
  const { repo, choices, from, outdated, note, pick } = start;
  const current = repo?.status.branch ?? "";
  const shown = from ? branchKey(from) : current;

  return (
    <div className={CARD_CLASS}>
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <span className={`${SECTION_LABEL} shrink-0`}>Start from</span>
        {/* Return picks a branch here, and would create the worktree outside. */}
        <div onKeyDown={(e) => e.key === "Enter" && e.stopPropagation()}>
          <BranchPicker
            projectPath={root}
            label={shown}
            ariaLabel={`Start from ${shown}`}
            branches={choices}
            isSelected={(b) => (from ? branchKey(b) === branchKey(from) : !b.remote && b.name === current)}
            onSelect={pick}
            disabled={!!outdated || choices.length === 0}
            align="right"
            menuClassName="w-80"
          />
        </div>
      </div>
      <p className={`-mt-1 min-h-4 px-4 pb-3 ${HELPER_TEXT}`}>
        {outdated ? (
          `Update lpm on ${outdated} to start from another branch.`
        ) : (
          <>
            {note?.text}
            {note?.behind && <span className="text-[var(--accent-amber-text)]">{note.behind}</span>}
            {note?.rest}
            {note?.latest && (
              <>
                {" "}
                <button type="button" onClick={() => pick(note.latest!)} className={LATEST_LINK}>
                  Start from {branchKey(note.latest)}
                </button>
              </>
            )}
          </>
        )}
      </p>
    </div>
  );
}
