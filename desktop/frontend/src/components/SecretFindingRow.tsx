import { openRepoFile } from "../repoFileOpen";
import { findingPlace, type SecretFinding } from "../secretScan";

interface SecretFindingRowProps {
  finding: SecretFinding;
  projectPath: string;
  busy: boolean;
  onLeaveOut: (path: string) => void;
  onIgnore: (finding: SecretFinding) => void;
}

const ACTION_CLASS =
  "shrink-0 rounded-md border border-[var(--border)] bg-[var(--bg-primary)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-40";

/** One credential in the commit: what it is, and where, as a link to the line.
 *  A long path gives up its folders first, never the line. */
export function SecretFindingRow({ finding, projectPath, busy, onLeaveOut, onIgnore }: SecretFindingRowProps) {
  const { path, line, rule, masked } = finding;
  const place = findingPlace(finding);
  const nameAt = path.lastIndexOf("/") + 1;
  return (
    <li className="flex items-center gap-2 text-[12px]">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-[var(--text-primary)]">{rule}</span>
          {masked && <span className="shrink-0 font-mono text-[11px] text-[var(--text-secondary)]">{masked}</span>}
        </div>
        <button
          type="button"
          onClick={() => void openRepoFile(projectPath, path, { line, overDialog: true })}
          title={`Open ${place}`}
          aria-label={`Open ${place}`}
          className="group flex max-w-full rounded font-mono text-[11px] text-[var(--text-muted)] focus-visible:outline focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-[var(--accent-blue)]"
        >
          <span className="min-w-0 shrink-[9999] truncate">{path.slice(0, nameAt)}</span>
          <span className="flex min-w-0 text-[var(--text-primary)] underline decoration-[var(--text-muted)] underline-offset-2 group-hover:decoration-[var(--text-primary)]">
            <span className="truncate">{path.slice(nameAt)}</span>
            {line > 0 && <span className="shrink-0">:{line}</span>}
          </span>
        </button>
      </div>
      <button type="button" disabled={busy} onClick={() => onLeaveOut(path)} className={ACTION_CLASS}>
        Leave file out
      </button>
      <button type="button" disabled={busy} onClick={() => onIgnore(finding)} className={ACTION_CLASS}>
        {line > 0 ? "Ignore line" : "Ignore"}
      </button>
    </li>
  );
}
