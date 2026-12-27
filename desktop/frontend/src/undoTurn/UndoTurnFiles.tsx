import { LineCounts } from "../components/LineCounts";
import { count } from "../count";
import { folderName } from "../path";
import type { UndoFile } from "./undoTurn";

const ROW = "flex h-7 items-center gap-2.5 border-t border-[var(--border)] px-2.5 first:border-t-0";

// The files an undo puts back, with what the agent did to them: one it made
// goes, one it deleted comes back. The names alone, but where two are the same.
export function UndoTurnFiles({ files, total }: { files: UndoFile[]; total: number }) {
  if (files.length === 0) return null;
  const names = files.map((file) => folderName(file.path) || file.path);
  const more = total - files.length;
  return (
    <ul className="mt-1 overflow-hidden rounded-lg border border-[var(--border)] text-xs">
      {files.map((file, i) => (
        <li key={file.path} title={file.path} className={ROW}>
          <span className="min-w-0 flex-1 truncate font-mono text-[var(--text-primary)]">
            {names.indexOf(names[i]) === names.lastIndexOf(names[i]) ? names[i] : file.path}
          </span>
          {file.created ? (
            <span className="shrink-0 font-medium text-[var(--accent-red-text)]">Deleted</span>
          ) : file.deleted ? (
            <span className="shrink-0 font-medium text-[var(--accent-green-text)]">Restored</span>
          ) : (
            <LineCounts added={file.added} removed={file.removed} className="shrink-0 font-mono font-semibold" />
          )}
        </li>
      ))}
      {more > 0 && <li className={`${ROW} text-[var(--text-muted)]`}>and {count(more, "more file", "more files")}</li>}
    </ul>
  );
}
