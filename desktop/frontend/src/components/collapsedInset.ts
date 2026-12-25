// Where a page title in the title-bar row starts while the sidebar is folded
// away: just past the expand and board buttons MainTopBar puts after the
// traffic lights (81px + 28px + 2px + 28px + a 7px gap), or at the window's edge
// in fullscreen and with native chrome (8px + 58px + 12px).
export function collapsedTitleInset(isFullscreen: boolean): string {
  return isFullscreen ? "pl-[78px]" : "pl-[146px] native-chrome:pl-[78px]";
}

// Where a bar that covers the whole window starts: past the traffic lights, or
// at the window's edge in fullscreen and with native chrome.
export function windowButtonsInset(isFullscreen: boolean): string {
  return isFullscreen ? "pl-3.5" : "pl-[81px] native-chrome:pl-3.5";
}

// The same room for a project's header, whose row starts 12px left of the page.
export const COLLAPSED_HEADER_INSET = "pl-[134px] native-chrome:pl-[66px]";
