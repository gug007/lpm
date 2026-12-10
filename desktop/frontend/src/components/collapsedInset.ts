// Where a page title in the title-bar row starts while the sidebar is folded
// away: just past the expand and board buttons MainTopBar puts after the
// traffic lights (85px + 20px + 4px + 20px + a 7px gap), or at the window's edge
// in fullscreen and with native chrome (12px + 44px + 12px).
export function collapsedTitleInset(isFullscreen: boolean): string {
  return isFullscreen ? "pl-[68px]" : "pl-[136px] native-chrome:pl-[68px]";
}

// The same room for a project's header, whose row starts 12px left of the page.
export const COLLAPSED_HEADER_INSET = "pl-[124px] native-chrome:pl-14";
