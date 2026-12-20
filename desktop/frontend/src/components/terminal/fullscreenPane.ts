// Whether a fullscreened pane stays fullscreen: it covers every other pane, so
// it ends once it's gone or focus moves to one it hides, as a split's new pane
// takes focus.
export function keepsFullscreen(
  fullscreenPaneId: string,
  exists: boolean,
  focusedPaneId: string | null | undefined,
): boolean {
  return exists && (!focusedPaneId || focusedPaneId === fullscreenPaneId);
}
