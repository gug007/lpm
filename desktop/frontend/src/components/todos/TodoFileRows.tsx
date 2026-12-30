import { joinPath } from "../../path";
import { openFileViewer } from "../../store/fileViewer";
import { shownFiles, type FileLines } from "../../todoResult";
import { LineCounts } from "../LineCounts";
import { TODO_FILE_COUNTS } from "./todoStyles";

interface TodoFileRowsProps {
  files: FileLines[];
  root: string;
  // Those still uncommitted open on their diff, the rest on the file.
  uncommitted?: ReadonlySet<string>;
}

// Changed files, the most changed first, each opening on what changed in it.
export function TodoFileRows({ files, root, uncommitted }: TodoFileRowsProps) {
  const { shown, more } = shownFiles(files);
  const open = (path: string) =>
    openFileViewer({ absPath: joinPath(root, path), line: 0, col: 0, projectRoot: root, diff: uncommitted?.has(path) ?? true });
  return (
    <ul className="overflow-hidden rounded-md border border-[var(--border)] bg-[var(--bg-primary)]">
      {shown.map((file) => {
        const cut = file.path.lastIndexOf("/");
        return (
          <li key={file.path} className="border-t border-[var(--border)] first:border-t-0">
            <button
              type="button"
              title={`What changed in ${file.path}`}
              onClick={() => open(file.path)}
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
              <LineCounts added={file.added} removed={file.removed} className={TODO_FILE_COUNTS} />
            </button>
          </li>
        );
      })}
      {more > 0 && <li className="border-t border-[var(--border)] px-2.5 py-1 text-[11.5px] text-[var(--text-muted)]">… {more} more</li>}
    </ul>
  );
}
