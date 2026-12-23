import { useMemo } from "react";
import { DiffCodeLine } from "./DiffCodeLine";
import { gutterDigits, hunkLabel, parseDiffRows } from "./diffRows";
import { useRowTokens } from "./syntaxTokens";

interface DiffViewerProps {
  diff: string;
  loading?: boolean;
  filePath?: string;
}

export function DiffViewer({ diff, loading, filePath }: DiffViewerProps) {
  const rows = useMemo(() => parseDiffRows(diff), [diff]);
  const tokenMap = useRowTokens(rows, filePath);
  const gutterWidth = { width: `calc(${gutterDigits(rows)}ch + 0.5rem)` };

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
    <div className="max-h-[250px] overflow-auto border-t border-[var(--border)] bg-[var(--bg-primary)] py-1 font-mono text-[11px] leading-[1.6]">
      <div className="min-w-fit">
        {rows.map((row, i) => {
          if (row.kind === "hunk") {
            return (
              <div
                key={i}
                className="my-0.5 whitespace-pre bg-[var(--accent-blue)]/10 px-3 text-[10.5px] text-[var(--accent-blue-text)] first:mt-0"
              >
                {hunkLabel(row)}
              </div>
            );
          }
          if (row.kind === "note") {
            return (
              <div key={i} className="whitespace-pre px-3 text-[var(--text-muted)]">
                {row.text}
              </div>
            );
          }
          return <DiffCodeLine key={i} row={row} tokens={tokenMap.get(i)} gutterWidth={gutterWidth} />;
        })}
      </div>
    </div>
  );
}
