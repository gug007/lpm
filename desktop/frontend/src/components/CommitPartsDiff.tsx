import { useMemo } from "react";
import type { FileChanges } from "../commitParts";
import { DiffCodeLine } from "./DiffCodeLine";
import { DiffHunkLine } from "./DiffHunkLine";
import { DiffRowList } from "./DiffRowList";
import { gutterDigits } from "./diffRows";
import { useRowTokens } from "./syntaxTokens";
import { TriStateCheckbox } from "./TriStateCheckbox";

interface CommitPartsDiffProps {
  path: string;
  changes: FileChanges;
  /** Null while the file goes in, or stays out, as a whole. */
  ticked: ReadonlySet<number> | null;
  fileTicked: boolean;
  busy: boolean;
  onToggle: (index: number) => void;
}

const TICKS = "sticky left-0 z-[1] flex w-7 shrink-0 justify-center bg-[var(--bg-primary)]";

function summary(ticked: number, total: number): string {
  if (ticked === 0) return `${total} changes. Tick the ones to commit.`;
  if (ticked === total) return `${total} changes. Untick one to leave it for later.`;
  return `${ticked} of ${total} changes ${ticked === 1 ? "goes" : "go"} in. The rest ${
    total - ticked === 1 ? "stays" : "stay"
  } uncommitted.`;
}

/** A file's diff in the commit window with a tick on each of its changes, so
 *  some can go in and the rest wait. */
export function CommitPartsDiff({ path, changes, ticked, fileTicked, busy, onToggle }: CommitPartsDiffProps) {
  const { rows, changeOf } = changes;
  const tokens = useRowTokens(rows, path);
  const gutterWidth = useMemo(() => ({ width: `calc(${gutterDigits(rows)}ch + 0.5rem)` }), [rows]);
  const total = changes.changes.length;
  const isTicked = (i: number) => (ticked ? ticked.has(i) : fileTicked);
  const tickedCount = ticked ? ticked.size : fileTicked ? total : 0;

  return (
    <div className="border-t border-[var(--border)] bg-[var(--bg-primary)]">
      <p className="px-3 pt-1.5 text-[11px] text-[var(--text-muted)]" aria-live="polite">
        {summary(tickedCount, total)}
        {changes.modeChanged && tickedCount < total && " The file's new permissions go in with all of them."}
      </p>
      <DiffRowList
        rows={rows}
        renderRow={(row, i) => {
          if (row.kind === "hunk") return <DiffHunkLine key={i} row={row} />;
          if (row.kind === "note") return null;
          const at = changeOf[i];
          const first = at !== null && changeOf[i - 1] !== at;
          return (
            <DiffCodeLine
              key={i}
              row={row}
              tokens={tokens.get(i)}
              gutterWidth={gutterWidth}
              leftOut={at !== null && !isTicked(at)}
              lead={
                <span className={TICKS}>
                  {first && (
                    <TriStateCheckbox
                      state={isTicked(at) ? "all" : "none"}
                      onToggle={() => onToggle(at)}
                      disabled={busy}
                      ariaLabel={`Commit the change at line ${changes.changes[at].newStart}`}
                    />
                  )}
                  {at !== null && !first && (
                    <span
                      className={`w-px ${isTicked(at) ? "bg-[var(--accent-blue)]/50" : "bg-[var(--text-muted)]/25"}`}
                    />
                  )}
                </span>
              }
            />
          );
        }}
      />
    </div>
  );
}
