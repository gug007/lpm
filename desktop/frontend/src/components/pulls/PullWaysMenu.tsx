import { ArrowRight, Copy, FileDiff, GitBranch, MessageSquare, SearchCheck } from "lucide-react";
import { plural } from "../../projectArchive";
import { pullChatAgent } from "../../pullChat";
import type { ProjectPull } from "../../pulls";
import type { PullWay } from "../../pullWays";
import { useAppStore } from "../../store/app";
import { displayNameForProjectName } from "../ProjectNameDisplay";
import { ContextMenuShell } from "../ui/ContextMenuShell";
import { PullWayItem } from "./PullWayItem";

interface PullWaysMenuProps {
  anchor: HTMLElement;
  pull: ProjectPull;
  projectName: string;
  canCopy: boolean;
  /** Another of the project's copies, already on its branch. */
  holder: string | null;
  onPick: (way: PullWay) => void;
  onOpenHolder: () => void;
  onClose: () => void;
}

const WIDTH = 340;
const HEADING = "px-2.5 pb-1 text-[11px] font-medium text-[var(--text-muted)]";

function changesSize({ changedFiles, additions = 0, deletions = 0 }: ProjectPull) {
  if (changedFiles === undefined) return "Every file it changes, side by side";
  return (
    <>
      {plural(changedFiles, "file")}, <span className="text-[var(--accent-green-text)]">+{additions}</span>{" "}
      <span className="text-[var(--accent-red-text)]">−{deletions}</span>
    </>
  );
}

export function PullWaysMenu({
  anchor,
  pull,
  projectName,
  canCopy,
  holder,
  onPick,
  onOpenHolder,
  onClose,
}: PullWaysMenuProps) {
  const projects = useAppStore((s) => s.projects);
  const project = displayNameForProjectName(projectName, projects);
  return (
    <ContextMenuShell anchor={anchor} align="end" minWidth={WIDTH} onClose={onClose}>
      <div className="px-1.5 py-0.5" style={{ width: WIDTH }}>
        <div className={`${HEADING} pt-1.5`}>Here, without making a copy</div>
        <PullWayItem
          Icon={MessageSquare}
          label="Ask about it"
          detail={`Chat with ${pullChatAgent(projectName)} about the changes`}
          onClick={() => onPick("ask")}
        />
        <PullWayItem
          Icon={SearchCheck}
          label="Review it"
          detail="Get a list of problems to check"
          onClick={() => onPick("review")}
        />
        <PullWayItem Icon={FileDiff} label="Read the changes" detail={changesSize(pull)} onClick={() => onPick("read")} />
        {(canCopy || holder) && (
          <>
            <div className="mx-1 my-1.5 h-px bg-[var(--border)]" />
            <div className={`${HEADING} pt-1`}>In a copy of its own</div>
          </>
        )}
        {holder && (
          <PullWayItem
            Icon={ArrowRight}
            accent
            label={`Open ${displayNameForProjectName(holder, projects)}`}
            detail="It's already on this branch"
            onClick={onOpenHolder}
          />
        )}
        {canCopy && (
          <>
            <PullWayItem
              Icon={GitBranch}
              accent
              label="Continue in a worktree"
              detail={`Linked to ${project}, shares its Git history`}
              onClick={() => onPick("worktree")}
            />
            <PullWayItem
              Icon={Copy}
              accent
              label="Continue in a duplicate"
              detail={`A separate, full copy of ${project}`}
              onClick={() => onPick("duplicate")}
            />
          </>
        )}
      </div>
    </ContextMenuShell>
  );
}
