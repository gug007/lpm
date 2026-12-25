import type { ReactNode } from "react";
import type { SavedLayoutNode } from "../../savedLayouts";

function thumbNode(node: SavedLayoutNode, key: string, large: boolean): ReactNode {
  if (node.kind === "leaf") {
    return <span key={key} className={`min-h-0 min-w-0 flex-1 bg-current opacity-45 ${large ? "rounded-[2px]" : "rounded-[1px]"}`} />;
  }
  return (
    <span
      key={key}
      className={`flex min-h-0 min-w-0 flex-1 ${large ? "gap-0.5" : "gap-px"} ${node.direction === "row" ? "flex-row" : "flex-col"}`}
    >
      <span className="flex min-h-0 min-w-0" style={{ flex: node.ratio }}>
        {thumbNode(node.a, `${key}a`, large)}
      </span>
      <span className="flex min-h-0 min-w-0" style={{ flex: 1 - node.ratio }}>
        {thumbNode(node.b, `${key}b`, large)}
      </span>
    </span>
  );
}

/** A layout drawn small: its panes, split the way they were saved. `large`
 *  fills the width it's given. */
export function LayoutThumb({ node, large = false }: { node: SavedLayoutNode; large?: boolean }) {
  return (
    <span
      aria-hidden
      className={
        large
          ? "flex h-[46px] w-full rounded-md bg-[var(--bg-active)] p-0.5"
          : "flex h-[12px] w-[16px] shrink-0 rounded-[2px] border border-current p-px opacity-80"
      }
    >
      {thumbNode(node, "r", large)}
    </span>
  );
}
