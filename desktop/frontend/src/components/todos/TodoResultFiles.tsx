import { Check } from "lucide-react";
import { count } from "../../count";
import { lineTotals, splitFiles, type FileLines, type RunFiles } from "../../todoResult";
import { LineCounts } from "../LineCounts";
import { TodoEarlierFiles } from "./TodoEarlierFiles";
import { TodoFileRows } from "./TodoFileRows";
import { TODO_FILE_COUNTS } from "./todoStyles";

interface TodoResultFilesProps {
  // The uncommitted files where the to-do ran.
  files: FileLines[];
  // What its run changed; null when lpm can't tell.
  run: RunFiles | null;
  root: string;
}

// The files a to-do's run changed, apart from those that were already changed
// where it ran; every uncommitted one when lpm can't tell the two.
export function TodoResultFiles({ files, run, root }: TodoResultFilesProps) {
  const { own, others, before } = splitFiles(files, run);
  if (!run && own.length === 0) return <p className="text-[12px] text-[var(--text-muted)]">No uncommitted changes.</p>;
  const total = lineTotals(own);
  const uncommitted = new Set(files.map((f) => f.path));
  return (
    <div className="flex flex-col gap-1.5">
      {own.length === 0 ? (
        <p className="flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)]">
          <Check size={13} aria-hidden />
          This run changed no files.
        </p>
      ) : (
        <div className="flex flex-col gap-1">
          <div className="flex items-baseline gap-2 text-[11.5px] text-[var(--text-muted)]">
            <span className="flex-1">
              {run ? `This run changed ${count(own.length, "file", "files")}` : `Uncommitted · ${count(own.length, "file", "files")}`}
            </span>
            <LineCounts added={total.added} removed={total.removed} className={TODO_FILE_COUNTS} />
          </div>
          <TodoFileRows files={own} root={root} uncommitted={uncommitted} />
        </div>
      )}
      {others.length > 0 && <TodoEarlierFiles files={others} root={root} before={before} />}
    </div>
  );
}
