import { File } from "lucide-react";
import { useUncommittedCount } from "../hooks/useUncommittedCount";
import { BTN_ON_NOTE } from "./ui/buttons";

/** Says a new pull request will leave out what isn't committed, with the way to
 *  the Commit window. Nothing while everything is committed. */
export function PrUncommittedNote({
  projectPath,
  noun,
  committing,
  disabled,
  onCommit,
}: {
  projectPath: string;
  /** "pull request" or "merge request". */
  noun: string;
  committing: boolean;
  disabled: boolean;
  onCommit: () => void;
}) {
  const count = useUncommittedCount(projectPath, committing);
  if (count === 0) return null;
  const one = count === 1;
  return (
    <div className="flex shrink-0 items-center gap-2 rounded-lg bg-[color-mix(in_srgb,var(--accent-amber)_12%,transparent)] py-1.5 pl-2.5 pr-2 text-[12px] leading-snug text-[var(--text-secondary)]">
      <File size={13} aria-hidden className="shrink-0 text-[var(--accent-amber)]" />
      <p role="status" className="min-w-0 flex-1">
        {one
          ? `1 changed file isn't committed, so it won't be in this ${noun}.`
          : `${count} changed files aren't committed, so they won't be in this ${noun}.`}
      </p>
      <button type="button" onClick={onCommit} disabled={disabled} className={BTN_ON_NOTE}>
        {one ? "Commit it" : "Commit them"}
      </button>
    </div>
  );
}
