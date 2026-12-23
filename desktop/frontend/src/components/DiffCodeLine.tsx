import type { ReactNode } from "react";
import { tokenStyle, type Token } from "../highlight";
import type { DiffRow } from "./diffRows";

const MARKER = { add: "+", del: "-", ctx: " " } as const;
const ROW_BG = { add: "bg-green-500/10", del: "bg-red-500/10", ctx: "" } as const;
const FALLBACK_COLOR = {
  add: "text-green-400",
  del: "text-red-400",
  ctx: "text-[var(--text-muted)]",
} as const;
const GUTTER =
  "shrink-0 select-none pl-2 text-right tabular-nums text-[var(--text-muted)]";

interface DiffCodeLineProps {
  row: Extract<DiffRow, { kind: "code" }>;
  tokens?: Token[];
  gutterWidth: { width: string };
  /** What stands before the line numbers. */
  lead?: ReactNode;
  /** A change left out of the commit reads as the text around it. */
  leftOut?: boolean;
}

export function DiffCodeLine({ row, tokens, gutterWidth, lead, leftOut = false }: DiffCodeLineProps) {
  return (
    <div className={`flex ${leftOut ? "" : ROW_BG[row.type]}`}>
      {lead}
      <span className={GUTTER} style={gutterWidth}>
        {row.oldNo ?? ""}
      </span>
      <span className={GUTTER} style={gutterWidth}>
        {row.newNo ?? ""}
      </span>
      <span
        className={`whitespace-pre pl-2 pr-3 ${tokens ? "" : FALLBACK_COLOR[row.type]} ${leftOut ? "opacity-50" : ""}`}
      >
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
}
