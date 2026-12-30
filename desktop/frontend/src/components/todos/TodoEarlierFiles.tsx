import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { count } from "../../count";
import { lineTotals, type FileLines } from "../../todoResult";
import { LineCounts } from "../LineCounts";
import { TodoFileRows } from "./TodoFileRows";
import { TODO_FILE_COUNTS } from "./todoStyles";

interface TodoEarlierFilesProps {
  files: FileLines[];
  root: string;
  // Every one was already uncommitted as the run began.
  before: boolean;
}

// The uncommitted files that aren't the run's, folded to one line.
export function TodoEarlierFiles({ files, root, before }: TodoEarlierFilesProps) {
  const [open, setOpen] = useState(false);
  const total = lineTotals(files);
  const said = before
    ? `${count(files.length, "file was", "files were")} changed before it`
    : count(files.length, "other uncommitted file", "other uncommitted files");
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((on) => !on)}
        className="flex h-7 items-center gap-1.5 rounded-md border border-[var(--border)] bg-[var(--bg-primary)] px-2.5 text-left text-[12px] text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-secondary)]"
      >
        <ChevronRight size={12} aria-hidden className={`shrink-0 transition-transform ${open ? "rotate-90" : ""}`} />
        <span className="min-w-0 flex-1 truncate">{said}</span>
        <LineCounts added={total.added} removed={total.removed} className={TODO_FILE_COUNTS} />
      </button>
      {open && <TodoFileRows files={files} root={root} />}
    </div>
  );
}
