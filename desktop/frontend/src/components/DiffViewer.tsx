import { useMemo } from "react";
import { DiffRowsView } from "./DiffRowsView";
import { parseDiffRows } from "./diffRows";

interface DiffViewerProps {
  diff: string;
  loading?: boolean;
  filePath?: string;
}

export function DiffViewer({ diff, loading, filePath }: DiffViewerProps) {
  const rows = useMemo(() => parseDiffRows(diff), [diff]);

  if (loading) {
    return (
      <div className="px-3 py-3 text-[11px] text-[var(--text-muted)]">
        Loading diff...
      </div>
    );
  }

  if (!diff.trim()) {
    return (
      <div className="px-3 py-3 text-[11px] text-[var(--text-muted)]">
        No changes
      </div>
    );
  }

  return <DiffRowsView rows={rows} filePath={filePath} />;
}
