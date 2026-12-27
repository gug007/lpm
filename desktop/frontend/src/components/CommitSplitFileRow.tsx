import { useMemo } from "react";
import { carryPick, leavesSome, pickedLines } from "../commitParts";
import type { useCommitFiles } from "../hooks/useCommitFiles";
import type { CommitSplit } from "../hooks/useCommitSplit";
import { tickedRows } from "../tickedRows";
import type { FileLines } from "../todoResult";
import { DEFAULT_STATUS, STATUS_DISPLAY } from "./changedFileStatus";
import { DiffRowsView } from "./DiffRowsView";
import { DiffViewer } from "./DiffViewer";
import { LineCounts } from "./LineCounts";

/** What the split's rows read their files' changes from. */
export interface CommitSplitFiles {
  changes: Pick<ReturnType<typeof useCommitFiles>, "files" | "expanded" | "toggleDiff">;
  lineCounts: ReadonlyMap<string, FileLines> | null;
}

interface CommitSplitFileRowProps extends CommitSplitFiles {
  split: CommitSplit;
  file: string;
  /** Which of the split's commits it goes in. */
  index: number;
}

/** One file of a split's commit: what changed in it, and the commit it goes in. */
export function CommitSplitFileRow({ split, file, index, changes, lineCounts }: CommitSplitFileRowProps) {
  const { expanded } = changes;
  const status = changes.files.find((f) => f.path === file)?.status ?? "";
  const letter = STATUS_DISPLAY[status] ?? DEFAULT_STATUS;
  const pick = split.picks.get(file);
  const some = pick && leavesSome(pick) ? pick : null;
  const lines = some ? pickedLines(some) : lineCounts?.get(file);
  const open = expanded.path === file;
  const read = open ? expanded.changes : null;
  const rows = useMemo(
    () => (some && read ? tickedRows(read, carryPick(some, read, "text").pick.ticked) : null),
    [some, read],
  );
  const groups = split.groups ?? [];

  return (
    <li>
      <div className="flex items-center gap-2 px-3 py-0.5 text-[11.5px]">
        <span className={`w-3 shrink-0 text-center text-[11px] font-bold ${letter.color}`} title={status}>
          {letter.label}
        </span>
        <span
          onClick={() => changes.toggleDiff(file)}
          className="min-w-0 flex-1 cursor-pointer truncate font-mono text-[var(--text-secondary)]"
          title={file}
        >
          {file}
        </span>
        {some && <span className="shrink-0 text-[11px] text-[var(--text-muted)]">only its ticked changes</span>}
        {lines && <LineCounts added={lines.added} removed={lines.removed} className="shrink-0 text-[11px]" />}
        <select
          value={index}
          disabled={split.busy !== false}
          aria-label={`Commit for ${file}`}
          onChange={(e) => split.move(file, Number(e.target.value))}
          className="shrink-0 rounded border border-[var(--border)] bg-[var(--bg-primary)] px-1 py-0.5 text-[11px] text-[var(--text-secondary)] outline-none hover:border-[var(--text-muted)]/50 disabled:opacity-50"
        >
          {groups.map((_, j) => (
            <option key={j} value={j}>
              Commit {split.landed + j + 1}
            </option>
          ))}
          <option value={groups.length}>New commit</option>
        </select>
        <button
          type="button"
          onClick={() => changes.toggleDiff(file)}
          aria-expanded={open}
          aria-label={`${open ? "Hide" : "Show"} the diff of ${file}`}
          className={`shrink-0 text-[11px] text-[var(--text-muted)] transition-transform duration-150 hover:text-[var(--text-primary)] ${
            open ? "rotate-90" : ""
          }`}
        >
          &#9654;
        </button>
      </div>
      {open && (
        <div className="my-1 border-b border-[var(--border)]">
          {rows ? (
            <DiffRowsView rows={rows} filePath={file} />
          ) : (
            <DiffViewer diff={expanded.diff} loading={expanded.loading} filePath={file} />
          )}
        </div>
      )}
    </li>
  );
}
