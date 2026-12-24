import { type CSSProperties } from "react";
import { chordLabel } from "../keys";
import { BoardToggleButton } from "./BoardToggleButton";
import { SidebarIcon } from "./icons";

export function MainTopBar({
  sidebarCollapsed,
  isFullscreen,
  onExpand,
}: {
  sidebarCollapsed: boolean;
  isFullscreen: boolean;
  onExpand: () => void;
}) {
  return (
    <div className="app-drag flex h-2 shrink-0 items-center">
      <div
        className={`absolute top-[14px] native-chrome:top-[12px] z-10 flex items-center gap-0.5 ${isFullscreen ? "left-2" : "left-[81px] native-chrome:left-2"} ${sidebarCollapsed ? "opacity-100" : "opacity-0 pointer-events-none"}`}
      >
        <button
          onClick={onExpand}
          style={{ "--app-draggable": "no-drag" } as CSSProperties}
          className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          title={`Expand sidebar (${chordLabel({ key: "b", meta: true })})`}
        >
          <SidebarIcon />
        </button>
        <BoardToggleButton />
      </div>
    </div>
  );
}
