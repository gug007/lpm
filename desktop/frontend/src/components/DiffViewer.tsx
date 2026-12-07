import { useMemo } from "react";
import { tokenStyle } from "../highlight";
import { gutterDigits, hunkLabel, parseDiffRows } from "./diffRows";
import { useRowTokens } from "./syntaxTokens";

interface DiffViewerProps {
  diff: string;
  loading?: boolean;
  filePath?: string;
}

const MARKER = { add: "+", del: "-", ctx: " " } as const;
const ROW_BG = { add: "bg-green-500/10", del: "bg-red-500/10", ctx: "" } as const;
const FALLBACK_COLOR = {
  add: "text-green-400",
  del: "text-red-400",
  ctx: "text-[var(--text-muted)]",
} as const;
const GUTTER =
  "shrink-0 select-none pl-2 text-right tabular-nums text-[var(--text-muted)] opacity-60";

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
          const tokens = tokenMap.get(i);
          return (
            <div key={i} className={`flex ${ROW_BG[row.type]}`}>
              <span className={GUTTER} style={gutterWidth}>
                {row.oldNo ?? ""}
              </span>
              <span className={GUTTER} style={gutterWidth}>
                {row.newNo ?? ""}
              </span>
              <span className={`whitespace-pre pl-2 pr-3 ${tokens ? "" : FALLBACK_COLOR[row.type]}`}>
                {MARKER[row.type]}
                {tokens && tokens.length > 0
                  ? tokens.map((t, j) => (
                      <span key={j} className="code-token" style={tokenStyle(t)}>
                        {t.content}
                      </span>
                    ))
                  : row.text}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
