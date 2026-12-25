import { GitMerge } from "lucide-react";
import { mergedNote, workAtRisk, type CopyCheck } from "../copyCheck";
import { count } from "../count";
import { headCommits, unsavedWorkLines } from "../unsavedWork";
import { UnsavedPaths } from "./UnsavedPaths";

const MUTED = "mt-3 text-[12px] text-[var(--text-muted)]";

// What deleting this copy loses, in red, and what it doesn't because its pull
// request has merged.
export function UnsavedWorkNotes({ check }: { check: CopyCheck | undefined }) {
  if (!check) return <p className={MUTED}>Checking for unsaved work…</p>;
  if (check.failed) return <p className={MUTED}>Couldn't check for unsaved work.</p>;
  const work = workAtRisk(check);
  const lines = work ? unsavedWorkLines(work) : [];
  const note = mergedNote(check);
  return (
    <>
      {lines.length > 0 && (
        <div className="mt-3 rounded-lg bg-[color-mix(in_srgb,var(--accent-red)_12%,var(--bg-primary))] px-3 py-2 text-[12px] leading-snug text-[var(--accent-red-text)]">
          <p className="font-medium">Work that exists only here:</p>
          <ul className="mt-1 list-disc space-y-1 pl-4">
            {lines.map(({ text, paths }) => (
              <li key={text}>
                {text}
                {paths && paths.length > 0 && <UnsavedPaths paths={paths} />}
              </li>
            ))}
          </ul>
        </div>
      )}
      {check.work && check.merged === undefined && (
        <p className={MUTED}>
          Checking whether its {count(headCommits(check.work), "commit is", "commits are")} merged…
        </p>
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
