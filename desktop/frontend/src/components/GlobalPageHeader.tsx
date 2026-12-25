import type { ComponentProps } from "react";
import { useIsFullscreen } from "../hooks/useIsFullscreen";
import { useAppStore } from "../store/app";
import { collapsedTitleInset } from "./collapsedInset";
import { NO_DRAG_STYLE } from "./project-detail/constants";
import { PageHeader } from "./ui/PageHeader";

// The column an app-wide page keeps its header and content to, as wide as a
// project's own pages (SUBPAGE_COLUMN).
export const GLOBAL_COLUMN = "mx-auto w-full max-w-[848px]";

// A page's scroller, with GLOBAL_COLUMN inside it. The scrollbar takes room on
// both sides, outside the page's, so the column stays in line with the header's.
export const GLOBAL_SCROLL =
  "min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable_both-edges] supports-[scrollbar-gutter:stable]:-mx-2";

// How far the column's title still has to move over to clear the traffic lights,
// beyond the room the centered column leaves (see collapsedTitleInset).
function collapsedColumnInset(isFullscreen: boolean): string {
  return isFullscreen
    ? "pl-[clamp(0px,54px-(100%-848px)/2,54px)]"
    : "pl-[clamp(0px,122px-(100%-848px)/2,122px)] native-chrome:pl-[clamp(0px,54px-(100%-848px)/2,54px)]";
}

// The header of an app-wide page (Stats, Ports, Automations), in the window's
// title-bar row, clear of the traffic lights while the sidebar is folded away.
// `wide` is for a page that needs the whole window: a dashboard, a photo grid.
// The header drags the window, all but its actions and badge: a press that
// starts a drag never reaches a search box or a button.
export function GlobalPageHeader({
  wide = false,
  badge,
  actions,
  ...props
}: Omit<ComponentProps<typeof PageHeader>, "className"> & { wide?: boolean }) {
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const isFullscreen = useIsFullscreen();
  const collapsedInset = (wide ? collapsedTitleInset : collapsedColumnInset)(isFullscreen);
  const inset = `transition-[padding] duration-200 ${sidebarCollapsed ? collapsedInset : ""}`;
  return (
    <div className={`app-drag -mx-6 shrink-0 px-6 pt-1 ${wide ? inset : ""}`}>
      <div className={wide ? "" : `${GLOBAL_COLUMN} ${inset}`}>
        <PageHeader
          {...props}
          badge={
            badge && (
              <span className="flex min-w-0 items-center" style={NO_DRAG_STYLE}>
                {badge}
              </span>
            )
          }
          actions={
            actions && (
              <div className="flex items-center gap-2" style={NO_DRAG_STYLE}>
                {actions}
              </div>
            )
          }
          className="mb-0"
        />
      </div>
    </div>
  );
}
