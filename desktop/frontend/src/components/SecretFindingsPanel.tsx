import { findingKey, type SecretFinding } from "../secretScan";
import { AlertCircleIcon, XIcon } from "./icons";
import { SecretFindingRow } from "./SecretFindingRow";

interface SecretFindingsPanelProps {
  findings: SecretFinding[];
  projectPath: string;
  busy: boolean;
  /** What going ahead does, such as "Commit anyway"; null when no commit waits. */
  anyway: string | null;
  onLeaveOut: (path: string) => void;
  onIgnore: (finding: SecretFinding) => void;
  onCommitAnyway: () => void;
  onDismiss: () => void;
}

/** What the secret check found in the commit, each with a way past it. */
export function SecretFindingsPanel({
  findings,
  projectPath,
  busy,
  anyway,
  onLeaveOut,
  onIgnore,
  onCommitAnyway,
  onDismiss,
}: SecretFindingsPanelProps) {
  if (findings.length === 0) return null;
  const count = findings.length;
  return (
    <div
      role="alert"
      className="flex flex-col gap-2 rounded-lg border border-[var(--accent-amber)]/40 bg-[var(--accent-amber)]/10 p-3"
    >
      <div className="flex items-center gap-2 text-[12px] font-medium text-[var(--accent-amber-text)]">
        <span className="flex shrink-0 [&>svg]:h-3.5 [&>svg]:w-3.5">
          <AlertCircleIcon />
        </span>
        {count === 1 ? "This commit may contain a secret" : `This commit may contain ${count} secrets`}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Back to the commit"
          className="ml-auto rounded p-0.5 text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] [&>svg]:h-3 [&>svg]:w-3"
        >
          <XIcon />
        </button>
      </div>
      <ul className="flex max-h-40 flex-col gap-2 overflow-y-auto">
        {findings.map((f) => (
          <SecretFindingRow
            key={findingKey(f)}
            finding={f}
            projectPath={projectPath}
            busy={busy}
            onLeaveOut={onLeaveOut}
            onIgnore={onIgnore}
          />
        ))}
      </ul>
      {anyway && (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={onCommitAnyway}
            className="rounded-md px-2.5 py-1 text-[12px] font-medium text-[var(--accent-amber-text)] transition-colors hover:bg-[var(--accent-amber)]/15 disabled:opacity-40"
          >
            {anyway}
          </button>
        </div>
      )}
    </div>
  );
}
