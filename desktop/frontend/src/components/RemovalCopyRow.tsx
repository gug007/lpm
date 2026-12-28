import { isSettled, riskPills, type CopyCheck } from "../copyCheck";
import { agentPill } from "../copyActivity";
import { useCopyActivity } from "../hooks/useCopyActivity";
import { worktreeBranch } from "../unsavedWork";
import type { ProjectInfo } from "../types";
import { RemovalTick } from "./RemovalTick";

interface RemovalCopyRowProps {
  project: ProjectInfo;
  label: string;
  // Absent while it's being checked.
  check: CopyCheck | undefined;
  // Unticked: it's left alone.
  stays?: boolean;
  // Absent where it can't be left out.
  onToggle?: () => void;
}

const PILL = "shrink-0 rounded-full px-2 py-0.5 text-[11px] leading-4";
const RED_PILL = `${PILL} bg-[color-mix(in_srgb,var(--accent-red)_14%,transparent)] text-[var(--accent-red-text)]`;
const AMBER_PILL = `${PILL} bg-[color-mix(in_srgb,var(--accent-amber)_16%,transparent)] text-[var(--accent-amber-text)]`;
const MUTED_PILL = `${PILL} bg-[var(--bg-hover)] text-[var(--text-muted)]`;

// Where the check stands once nothing in the copy is known to be lost.
function calmPill(check: CopyCheck | undefined): string | null {
  if (!isSettled(check)) return "checking…";
  if (check.failed) return "couldn't check";
  return check.work && (check.merged ? "merged" : "clean");
}

// A copy or worktree in a batch delete, with the work that dies with its folder.
export function RemovalCopyRow({ project, label, check, stays = false, onToggle }: RemovalCopyRowProps) {
  const activity = useCopyActivity(project);
  const agent = activity && agentPill(activity);
  const pills = check ? riskPills(check) : [];
  const calm = pills.length === 0 || !isSettled(check) ? calmPill(check) : null;
  return (
    <li>
      <label className={`flex items-center gap-2 px-3 py-1.5 ${onToggle ? "cursor-pointer" : ""}`}>
        {onToggle && <RemovalTick label={label} checked={!stays} onToggle={onToggle} />}
        <div className="min-w-0 flex-auto">
          <div
            className={`truncate text-[13px] ${stays ? "text-[var(--text-muted)]" : "text-[var(--text-primary)]"}`}
            title={label}
          >
            {label}
          </div>
          {project.worktree && !stays && (
            <div className="truncate font-mono text-[11px] text-[var(--text-muted)]">
              and branch {worktreeBranch(project)}
            </div>
          )}
        </div>
        {/* Gives way before the name does: its pills go one under the other. */}
        <div className="flex shrink-[999] flex-wrap justify-end gap-1">
          {stays ? (
            <span className={MUTED_PILL}>{["stays", ...pills].join(" · ")}</span>
          ) : (
            <>
              {agent && <span className={AMBER_PILL}>{agent}</span>}
              {pills.map((pill) => (
                <span key={pill} className={RED_PILL}>
                  {pill}
                </span>
              ))}
              {calm && <span className={MUTED_PILL}>{calm}</span>}
            </>
          )}
        </div>
      </label>
    </li>
  );
}
