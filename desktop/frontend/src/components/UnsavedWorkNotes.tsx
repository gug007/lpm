import { FileDiff, GitMerge } from "lucide-react";
import { mergedNote, workAtRisk, type CopyCheck } from "../copyCheck";
import { count } from "../count";
import { headCommits, unsavedWorkLines } from "../unsavedWork";
import { UnsavedPaths } from "./UnsavedPaths";

const MUTED = "mt-3 text-[12px] text-[var(--text-muted)]";

interface UnsavedWorkNotesProps {
  check: CopyCheck | undefined;
  // What the project the copy was made from is called.
  original: string;
  // The check is taking longer than anyone is made to wait for.
  overdue: boolean;
  // Opens the copy's changed files.
  onReview: () => void;
}

// What deleting this copy loses, in red, and what it doesn't because its pull
// request has merged.
export function UnsavedWorkNotes({ check, original, overdue, onReview }: UnsavedWorkNotesProps) {
  if (!check) return <p className={MUTED}>{overdue ? "Still checking" : "Checking"} for unsaved work…</p>;
  if (check.failed) return <p className={MUTED}>Couldn't check for unsaved work.</p>;
  const work = workAtRisk(check);
  const lines = work ? unsavedWorkLines(work, original) : [];
  const lastFiles = lines.filter((line) => line.reviewable).at(-1);
  const note = mergedNote(check);
  const unsettled = check.work && check.merged === undefined ? headCommits(check.work) : 0;
  return (
    <>
      {lines.length > 0 && (
        <div className="mt-3 rounded-lg bg-[color-mix(in_srgb,var(--accent-red)_12%,var(--bg-primary))] px-3 py-2 text-[12px] leading-snug text-[var(--accent-red-text)]">
          <p className="font-medium">Work that exists only here:</p>
          <ul className="mt-1 list-disc space-y-1 pl-4">
            {lines.map((line) => (
              <li key={line.text}>
                {line.text}
                {line.paths && line.paths.length > 0 && <UnsavedPaths paths={line.paths} />}
                {line === lastFiles && (
                  <button
                    type="button"
                    onClick={onReview}
                    className="my-1 flex items-center gap-1.5 rounded-md bg-[var(--bg-primary)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
                  >
                    <FileDiff size={12} aria-hidden="true" />
                    Review changes
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {unsettled > 0 && (
        <p className={MUTED}>Checking whether its {count(unsettled, "commit is", "commits are")} merged…</p>
      )}
      {note && (
        <p className="mt-3 flex gap-2 rounded-lg bg-[var(--bg-hover)] px-3 py-2 text-[12px] leading-snug text-[var(--text-secondary)]">
          <GitMerge size={13} aria-hidden="true" className="mt-px shrink-0 text-[var(--accent-purple-text)]" />
          {note}
        </p>
      )}
    </>
  );
}
