import { count } from "../../count";
import { joinPath } from "../../path";
import { openFileViewer } from "../../store/fileViewer";
import { lineTotals, shownFiles, type FileLines } from "../../todoResult";
import { LineCounts } from "../LineCounts";

const COUNTS = "shrink-0 font-mono text-[11px] font-semibold";

// The files left changed where the to-do ran, the most changed first, each
// opening on its diff.
export function TodoResultFiles({ files, root }: { files: FileLines[]; root: string }) {
  if (files.length === 0) return <p className="text-[12px] text-[var(--text-muted)]">No uncommitted changes.</p>;
  const { shown, more } = shownFiles(files);
  const total = lineTotals(files);
  const openDiff = (path: string) =>
    openFileViewer({ absPath: joinPath(root, path), line: 0, col: 0, projectRoot: root, diff: true });
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline gap-2 text-[11.5px] text-[var(--text-muted)]">
        <span className="flex-1">Uncommitted · {count(files.length, "file", "files")}</span>
        <LineCounts added={total.added} removed={total.removed} className={COUNTS} />
      </div>
      <ul className="overflow-hidden rounded-md border border-[var(--border)] bg-[var(--bg-primary)]">
        {shown.map((file) => {
          const cut = file.path.lastIndexOf("/");
          return (
            <li key={file.path} className="border-t border-[var(--border)] first:border-t-0">
              <button
                type="button"
                title={`What changed in ${file.path}`}
                onClick={() => openDiff(file.path)}
                className="flex h-7 w-full min-w-0 items-center gap-2 px-2.5 text-left hover:bg-[var(--bg-hover)]"
              >
                <span className="flex min-w-0 flex-1 font-mono text-[11.5px]">
                  {cut > 0 && (
                    <span dir="rtl" className="min-w-0 shrink truncate text-[var(--text-muted)]">
                      <bdi>{file.path.slice(0, cut + 1)}</bdi>
                    </span>
                  )}
                  <span className="shrink-0 text-[var(--text-primary)]">{file.path.slice(cut + 1)}</span>
                </span>
                <LineCounts added={file.added} removed={file.removed} className={COUNTS} />
              </button>
            </li>
          );
        })}
        {more > 0 && <li className="border-t border-[var(--border)] px-2.5 py-1 text-[11.5px] text-[var(--text-muted)]">… {more} more</li>}
      </ul>
    </div>
  );
}
