import { useMemo } from "react";
import { DiffCodeLine } from "./DiffCodeLine";
import { DiffHunkLine } from "./DiffHunkLine";
import { DiffRowList } from "./DiffRowList";
import { gutterDigits, type DiffRow } from "./diffRows";
import { useRowTokens } from "./syntaxTokens";

interface DiffRowsViewProps {
  rows: DiffRow[];
  filePath?: string;
}

/** A diff already read into rows. */
export function DiffRowsView({ rows, filePath }: DiffRowsViewProps) {
  const tokenMap = useRowTokens(rows, filePath);
  const gutterWidth = useMemo(() => ({ width: `calc(${gutterDigits(rows)}ch + 0.5rem)` }), [rows]);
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
