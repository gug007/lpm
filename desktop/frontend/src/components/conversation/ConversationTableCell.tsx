import type { CSSProperties, ReactNode } from "react";

const CELL = "border-b border-[var(--border)] px-2.5 py-1.5 align-top";
const HEAD = `${CELL} bg-[var(--bg-secondary)] text-left font-medium text-[var(--text-secondary)]`;

export function ConversationTableCell({ head, style, children }: { head?: boolean; style?: CSSProperties; children?: ReactNode }) {
  const Tag = head ? "th" : "td";
  return (
    <Tag style={style} className={head ? HEAD : CELL}>
      {children}
    </Tag>
  );
}
