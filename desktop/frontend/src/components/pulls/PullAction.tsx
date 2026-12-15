import { ArrowRight, LoaderCircle } from "lucide-react";
import type { ProjectPull } from "../../pulls";
import { useAppStore } from "../../store/app";
import { usePulls } from "../../store/pulls";
import { BTN_SECONDARY_SM } from "../ui/buttons";

interface PullActionProps {
  pull: ProjectPull;
  projectName: string;
  canCheckOut: boolean;
}

const BUTTON = `${BTN_SECONDARY_SM} inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap`;

/** Checks the pull request out in a worktree of its own, or opens the project
 *  that already has it. */
export function PullAction({ pull, projectName, canCheckOut }: PullActionProps) {
  const checkout = usePulls((s) => s.projects[projectName]?.checkouts[pull.number]);
  const checkOut = usePulls((s) => s.checkOut);
  // A copy removed since the list was read no longer has it.
  const holder = useAppStore((s) =>
    pull.checkedOutIn && s.projects.some((p) => p.name === pull.checkedOutIn) ? pull.checkedOutIn : null,
  );

  if (checkout?.state === "busy") {
    return (
      <span role="status" className={`${BUTTON} pointer-events-none text-[var(--text-secondary)]!`}>
        <LoaderCircle size={12} className="animate-spin text-[var(--accent-amber)]" />
        Checking out…
      </span>
    );
  }
  if (holder === projectName) {
    return <span className="shrink-0 whitespace-nowrap text-[12px] text-[var(--text-muted)]">You're on it</span>;
  }
  if (holder) {
    return (
      <button
        type="button"
        onClick={() => useAppStore.getState().selectProject(holder)}
        aria-label={`Open #${pull.number}`}
        className={`${BUTTON} text-[var(--accent-blue-text)]!`}
      >
        Open
        <ArrowRight size={12} />
      </button>
    );
  }
  if (!canCheckOut) return null;
  return (
    <button
      type="button"
      onClick={() => void checkOut(projectName, pull)}
      aria-label={`${checkout ? "Try again to check out" : "Check out"} #${pull.number}`}
      title="Check out in a worktree of its own"
      className={BUTTON}
    >
      {checkout ? "Try again" : "Check out"}
    </button>
  );
}
