import { Check, TriangleAlert } from "lucide-react";
import { basename } from "../path";

const NAMED = 2;

/** On the Merge dialog: whether the merge will stop on conflicts, and where. */
export function MergeTrialLine({ trial }: { trial: readonly string[] | "checking" }) {
  if (trial === "checking") return <p className="mt-1 text-[11px] text-[var(--text-muted)]">Checking for conflicts…</p>;
  if (trial.length === 0) {
    return (
      <p className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
        <Check size={12} aria-hidden className="shrink-0 text-[var(--accent-green)]" />
        No conflicts
      </p>
    );
  }
  const names = trial.slice(0, NAMED).map((path) => basename(path));
  const shown = new Set(names).size === names.length ? names : trial.slice(0, NAMED);
  const more = trial.length - shown.length;
  return (
    <p title={trial.join("\n")} className="mt-1 flex items-center gap-1.5 text-[11px] text-[var(--accent-amber-text)]">
      <TriangleAlert size={12} aria-hidden className="shrink-0 text-[var(--accent-amber)]" />
      <span className="shrink-0">
        {trial.length === 1 ? "1 file" : `${trial.length} files`} will conflict
      </span>
      <span className="ml-0.5 truncate text-[var(--text-muted)]">
        <span className="font-mono">{shown.join(", ")}</span>
        {more > 0 && ` and ${more} more`}
      </span>
    </p>
  );
}
