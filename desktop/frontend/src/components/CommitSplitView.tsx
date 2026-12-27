import { Fragment, useState } from "react";
import { COMMIT_HINT, COMMIT_PUSH_HINT } from "../commitKeys";
import { readyToCommit } from "../commitSplit";
import { count } from "../count";
import { useOutsideClick } from "../hooks/useOutsideClick";
import type { CommitSplit } from "../hooks/useCommitSplit";
import { CommitMenuRow } from "./CommitMenuRow";
import { CommitPlace } from "./CommitPlace";
import type { CommitSplitFiles } from "./CommitSplitFileRow";
import { CommitSplitGroup } from "./CommitSplitGroup";
import { CommitSplitHookPanel } from "./CommitSplitHookPanel";
import { ChevronDownIcon, XIcon } from "./icons";

interface CommitSplitViewProps extends CommitSplitFiles {
  split: CommitSplit;
  projectName: string;
  projectPath: string;
  onBack: () => void;
  onClose: () => void;
  onDone: () => void;
  /** It stopped before the last commit, with the ones before it made. */
  onStopped: () => void;
}

/** The commit dialog once the changes are split: each commit's message,
 *  editable, and its files, which can move between commits. They are made in
 *  the order listed. */
export function CommitSplitView({
  split,
  projectName,
  projectPath,
  changes,
  lineCounts,
  onBack,
  onClose,
  onDone,
  onStopped,
}: CommitSplitViewProps) {
  const groups = split.groups ?? [];
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useOutsideClick<HTMLDivElement>(() => setMenuOpen(false), menuOpen);
  const busy = split.busy !== false;
  const canCommit = !busy && readyToCommit(groups);
  const commits = count(groups.length, "commit", "commits");
  const label = `Make ${commits}`;

  const commit = async (andPush: boolean, skipHooks = false) => {
    setMenuOpen(false);
    if (!canCommit) return;
    if (await split.commitAll(andPush, skipHooks)) onDone();
    else onStopped();
  };

  return (
    <>
      <div data-modal-drag-handle className="flex items-center gap-3 px-5 pb-3 pt-5">
        <h3 className="shrink-0 text-base font-semibold text-[var(--text-primary)]">Commit in Parts</h3>
        <CommitPlace projectName={projectName} projectPath={projectPath} />
        <button
          onClick={onClose}
          disabled={busy}
          aria-label="Close"
          className="ml-auto shrink-0 rounded-md p-0.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
        >
          <XIcon />
        </button>
      </div>
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto px-5 pb-4">
        <p className="text-xs text-[var(--text-muted)]">
          {split.landed > 0
            ? `${count(split.landed, "commit", "commits")} made, ${groups.length} to go in this order.`
            : `${commits}, made in this order.`}{" "}
          Edit a message or move a file to another commit.
        </p>
        {groups.map((_, i) => (
          <Fragment key={i}>
            <CommitSplitGroup
              split={split}
              index={i}
              changes={changes}
              lineCounts={lineCounts}
              onCommit={(andPush) => void commit(andPush)}
            />
            {i === 0 && (
              <CommitSplitHookPanel split={split} projectPath={projectPath} onRetry={(push, skip) => void commit(push, skip)} />
            )}
          </Fragment>
        ))}
      </div>
      <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] px-5 py-3">
        <button
          onClick={onBack}
          disabled={busy}
          className="rounded-lg px-3.5 py-1.5 text-sm font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] disabled:opacity-40"
        >
          Back
        </button>
        <div ref={menuRef} className="relative flex">
          <button
            onClick={() => void commit(false)}
            disabled={!canCommit}
            className="rounded-l-lg bg-[var(--text-primary)] px-4 py-1.5 text-sm font-medium text-[var(--bg-primary)] transition-all hover:opacity-90 disabled:opacity-30"
          >
            {split.busy === "push" ? "Pushing..." : split.busy === "commit" ? "Committing..." : label}
          </button>
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            disabled={!canCommit}
            aria-label="More ways to commit"
            className="rounded-r-lg border-l border-[var(--bg-primary)]/20 bg-[var(--text-primary)] px-1.5 py-1.5 text-[var(--bg-primary)]/70 transition-all hover:text-[var(--bg-primary)] hover:opacity-90 disabled:opacity-30"
          >
            <ChevronDownIcon />
          </button>
          {menuOpen && (
            <div className="absolute bottom-full right-0 z-10 mb-1 min-w-48 rounded-lg border border-[var(--border)] bg-[var(--bg-primary)] py-1 shadow-lg">
              {(
                [
                  { text: label, hint: COMMIT_HINT, push: false },
                  { text: `${label} and push`, hint: COMMIT_PUSH_HINT, push: true },
                ] as const
              ).map((opt) => (
                <CommitMenuRow key={opt.text} label={opt.text} hint={opt.hint} onClick={() => void commit(opt.push)} />
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
