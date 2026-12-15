import type { ReactNode } from "react";
import { useResizableWidth } from "../../hooks/useResizableWidth";
import type { FilesTreeSide } from "../../store/settings";

const TREE_WIDTH_KEY = "lpm:filesTreeWidth";
const TREE_WIDTH_MIN = 180;
const TREE_WIDTH_MAX = 480;
const TREE_WIDTH_DEFAULT = 260;

// The column the file tree sits in, beside what it opens, with a handle on the
// edge that faces it.
export function FilesRail({ side, children }: { side: FilesTreeSide; children: ReactNode }) {
  const { width, handleResizeStart } = useResizableWidth({
    initial: TREE_WIDTH_DEFAULT,
    min: TREE_WIDTH_MIN,
    max: TREE_WIDTH_MAX,
    edge: side === "left" ? "right" : "left",
    storageKey: TREE_WIDTH_KEY,
  });
  return (
    <div
      className={`relative flex shrink-0 flex-col border-[var(--border)] ${side === "left" ? "border-r" : "border-l"}`}
      // A narrow (split) pane still leaves the editor most of the width.
      style={{ width, maxWidth: "45%" }}
    >
      {children}
      <div
        onMouseDown={handleResizeStart}
        aria-hidden
        className={`absolute inset-y-0 z-10 w-3 cursor-col-resize before:absolute before:inset-y-0 before:left-1/2 before:w-px before:-translate-x-1/2 hover:before:bg-[var(--accent-cyan)]/30 active:before:bg-[var(--accent-cyan)]/50 ${
          side === "left" ? "-right-1.5" : "-left-1.5"
        }`}
      />
    </div>
  );
}
