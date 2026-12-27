import { BoardToggleButton } from "./BoardToggleButton";
import { ExpandSidebarButton } from "./ExpandSidebarButton";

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
      {sidebarCollapsed && (
        <div
          className={`absolute top-[14px] native-chrome:top-[12px] z-10 flex items-center gap-0.5 ${isFullscreen ? "left-2" : "left-[81px] native-chrome:left-2"}`}
        >
          <ExpandSidebarButton onExpand={onExpand} />
          <BoardToggleButton />
        </div>
      )}
    </div>
  );
}
