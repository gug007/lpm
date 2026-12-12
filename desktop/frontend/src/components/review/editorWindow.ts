// A diff in the stack is as tall as its content, but its editor draws only a
// window of it around the viewport: an editor laid out at a long file's full
// height would put every line of it on the page at once. The window reaches
// this far past each edge of the view, so a scroll lands in lines already drawn
// and the window has to move only now and then.
export const WINDOW_OVERSCAN_PX = 900;

export interface EditorWindow {
  top: number;
  height: number;
}

// The slice of a diff `full` px tall that its editor draws while the viewport
// shows [viewTop, viewTop + viewHeight) of it. `current` is kept while the view
// sits well inside it.
export function editorWindow(
  full: number,
  viewTop: number,
  viewHeight: number,
  current: EditorWindow | null,
): EditorWindow {
  const height = Math.max(0, Math.min(full, Math.max(0, viewHeight) + 2 * WINDOW_OVERSCAN_PX));
  const maxTop = full - height;
  if (current && current.height === height && current.top <= maxTop) {
    const slack = WINDOW_OVERSCAN_PX / 3;
    const roomAbove = current.top === 0 || viewTop >= current.top + slack;
    const roomBelow = current.top === maxTop || viewTop + viewHeight <= current.top + height - slack;
    if (roomAbove && roomBelow) return current;
  }
  const top = Math.max(0, Math.min(maxTop, Math.round(viewTop - WINDOW_OVERSCAN_PX)));
  return { top, height };
}
