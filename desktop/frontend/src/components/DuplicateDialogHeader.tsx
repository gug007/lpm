import type { ReactNode } from "react";
import { GitBranch, X } from "lucide-react";
import { RunPromptPreview } from "./RunPromptPreview";
import type { ComposerValue } from "../composerValue";

const NOTE = "mt-1 text-[12px] leading-snug text-[var(--text-muted)]";

interface DuplicateDialogHeaderProps {
  projectName: string;
  isWorktree: boolean;
  notGitRepo: boolean;
  // Opened from a prompt box: the prompt, how many copies are made and how many
  // of them get it.
  run?: { prompt: ComposerValue; copies: number; prompted: number; onEditPrompt: () => void };
  onClose: () => void;
}

// What the dialog is about to make, and for Run in duplicates the prompt it is
// about to send. The dialog is dragged by it.
export function DuplicateDialogHeader({ projectName, isWorktree, notGitRepo, run, onClose }: DuplicateDialogHeaderProps) {
  const name = <span className="font-mono text-[var(--text-secondary)]">{projectName}</span>;
  let intro: ReactNode;
  if (run) {
    const { copies, prompted } = run;
    const some = prompted > 0 && prompted < copies ? `${prompted} of ` : "";
    intro = (
      <>
        Runs this prompt in {name} and {prompted === 0 ? "makes" : "in"} {some}
        {copies} fresh {copies === 1 ? "copy" : "copies"} of it.
      </>
    );
  } else {
    intro = (
      <>
        {isWorktree ? "Create linked Git worktrees for" : "Create standalone copies of"} {name} to run agents or
        services in parallel.
      </>
    );
  }

  return (
    <div data-modal-drag-handle className="flex shrink-0 items-start gap-3 px-6 pb-1 pt-6">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent-cyan)]/10 text-[var(--accent-cyan)] ring-1 ring-inset ring-[var(--accent-cyan)]/20">
        {isWorktree ? (
          <GitBranch size={18} />
        ) : (
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="8" y="8" width="12" height="12" rx="2" />
            <path d="M4 16V6a2 2 0 0 1 2-2h10" />
          </svg>
        )}
      </div>
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold leading-tight text-[var(--text-primary)]">
          {run ? "Run in duplicates" : isWorktree ? "New worktree" : "Duplicate"}
        </h3>
        <p className={NOTE}>{intro}</p>
        {run && <RunPromptPreview prompt={run.prompt} onEdit={run.onEditPrompt} />}
        {isWorktree && !notGitRepo && (
          <p className={NOTE}>
            Creates a branch and shares Git history. Uncommitted files stay behind, and ignored ones only come along when
            ticked under Options; the project root must be the Git root.
          </p>
        )}
        {notGitRepo && (
          <p className="mt-1 text-[12px] leading-snug text-[var(--accent-red)]">
            {projectName} isn't a Git repository, so it can't have worktrees. Use Duplicate for a standalone copy
            instead.
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="-mr-1 -mt-1 ml-auto shrink-0 rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
      >
        <X size={16} />
      </button>
    </div>
  );
}
