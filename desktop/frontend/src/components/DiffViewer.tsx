import { useMemo } from "react";
import { DiffCodeLine } from "./DiffCodeLine";
import { DiffHunkLine } from "./DiffHunkLine";
import { DiffRowList } from "./DiffRowList";
import { gutterDigits, parseDiffRows } from "./diffRows";
import { useRowTokens } from "./syntaxTokens";

interface DiffViewerProps {
  diff: string;
  loading?: boolean;
  filePath?: string;
}

export function DiffViewer({ diff, loading, filePath }: DiffViewerProps) {
  const rows = useMemo(() => parseDiffRows(diff), [diff]);
  const tokenMap = useRowTokens(rows, filePath);
  const gutterWidth = useMemo(() => ({ width: `calc(${gutterDigits(rows)}ch + 0.5rem)` }), [rows]);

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

  return (
    <div className="border-t border-[var(--border)] bg-[var(--bg-primary)]">
      <DiffRowList
        rows={rows}
        renderRow={(row, i) => {
          if (row.kind === "hunk") return <DiffHunkLine key={i} row={row} />;
          if (row.kind === "note") {
            return (
              <div key={i} className="whitespace-pre px-3 text-[var(--text-muted)]">
                {row.text}
              </div>
            );
          }
          return <DiffCodeLine key={i} row={row} tokens={tokenMap.get(i)} gutterWidth={gutterWidth} />;
        }}
      />
    </div>
  );
}
