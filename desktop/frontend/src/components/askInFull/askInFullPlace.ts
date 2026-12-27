const WIDTH = 600;
const NARROWEST = 360;
/** Clear of the sidebar's edge, which is dragged to resize it. */
const GAP = 6;
const MARGIN = 8;

export interface AskInFullPlace {
  top: number;
  left: number;
  width: number;
}

/** Where a sidebar question opened in full goes: beside the sidebar, whose edge
 *  is at `edge`, level with its card's `top` and whole inside the window. In a
 *  window too narrow for that it's narrower, then laid over the sidebar. */
export function askInFullPlace(
  top: number,
  edge: number,
  height: number,
  view: { width: number; height: number },
): AskInFullPlace {
  const beside = edge + GAP;
  const width = Math.min(
    Math.max(Math.min(WIDTH, view.width - MARGIN - beside), NARROWEST),
    view.width - 2 * MARGIN,
  );
  return {
    top: Math.max(MARGIN, Math.min(top, view.height - MARGIN - height)),
    left: Math.min(beside, view.width - MARGIN - width),
    width,
  };
}
