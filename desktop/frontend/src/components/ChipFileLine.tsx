import { STATUS_DISPLAY } from "./changedFileStatus";
import type { DiffFile } from "./composerChips";
import { LineCounts } from "./LineCounts";

// A file of a diff chip: its status letter, its path, and the lines it adds and
// removes. Without `file`, when those aren't known, only the path.
export function ChipFileLine({ path, file }: { path: string; file?: DiffFile }) {
  const status = file && STATUS_DISPLAY[file.status];
  return (
    <>
      {status && <span className={`w-3 shrink-0 ${status.color}`}>{status.label}</span>}
      <span className="min-w-0 flex-1 truncate text-[var(--text-secondary)]" title={path}>
        {path}
      </span>
      {file && <LineCounts added={file.added} removed={file.removed} className="shrink-0" />}
    </>
  );
}
