import { FilesDiffEditor } from "./FilesDiffEditor";

interface FilesConflictCompareProps {
  path: string;
  theirs: string;
  mine: string;
  wordWrap: boolean;
}

const IGNORE = () => {};
const LABEL = "min-w-0 flex-1 truncate px-4 py-1.5";

// The version on disk beside the unsaved one, to choose between them.
export function FilesConflictCompare({ path, theirs, mine, wordWrap }: FilesConflictCompareProps) {
  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 border-b border-[var(--border)] text-[11px] text-[var(--text-secondary)]">
        <span className={LABEL}>On disk</span>
        <span className={`${LABEL} border-l border-[var(--border)]`}>Yours, not saved</span>
      </div>
      <div className="min-h-0 flex-1">
        <FilesDiffEditor
          path={path}
          original={theirs}
          value={mine}
          onChange={IGNORE}
          onSave={IGNORE}
          readOnly
          wordWrap={wordWrap}
          evenSplit
        />
      </div>
    </div>
  );
}
