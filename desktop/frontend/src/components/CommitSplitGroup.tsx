import { onCommitKey } from "../commitKeys";
import { withMessage } from "../commitSplit";
import type { CommitSplit } from "../hooks/useCommitSplit";
import { CommitSplitFileRow, type CommitSplitFiles } from "./CommitSplitFileRow";

interface CommitSplitGroupProps extends CommitSplitFiles {
  split: CommitSplit;
  /** Which of the split's commits this is. */
  index: number;
  onCommit: (andPush: boolean) => void;
}

/** One commit of a split: its message, and its files with the commit each
 *  goes in. */
export function CommitSplitGroup({ split, index, changes, lineCounts, onCommit }: CommitSplitGroupProps) {
  const groups = split.groups ?? [];
  const group = groups[index];
  const busy = split.busy !== false;
  const number = split.landed + index + 1;
  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-secondary)]">
      <div className="flex items-start gap-2 px-3 pt-2.5">
        <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--bg-active)] text-[10px] font-medium tabular-nums text-[var(--text-secondary)]">
          {number}
        </span>
        <textarea
          value={group.message}
          onChange={(e) => split.setGroups(withMessage(groups, index, e.target.value))}
          onKeyDown={(e) => onCommitKey(e, onCommit)}
          aria-label={`Message for commit ${number}`}
          placeholder="Describe this commit..."
          disabled={busy}
          rows={Math.min(4, Math.max(1, group.message.split("\n").length))}
          spellCheck={false}
          className="min-w-0 flex-1 resize-none bg-transparent font-mono text-[12.5px] leading-[1.5] text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] disabled:opacity-60"
        />
      </div>
      <ul className="mt-2 flex flex-col border-t border-[var(--border)]/70 py-1">
        {group.files.map((file) => (
          <CommitSplitFileRow
            key={file}
            split={split}
            file={file}
            index={index}
            changes={changes}
            lineCounts={lineCounts}
          />
        ))}
      </ul>
    </div>
  );
}
