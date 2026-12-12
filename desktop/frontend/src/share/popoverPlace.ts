import type { ShareAnchor } from "../store/tabShares";

const GAP = 6;
const MARGIN = 8;
// Below its anchor unless that leaves less than this; then it moves up.
const MIN_ROOM = 320;
const UNANCHORED_TOP = 56;

export interface PopoverPlace {
  left: number;
  top: number;
  maxHeight: number;
}

// Where the share popover goes: under its anchor, its right edge on a button's
// (its left edge on a menu's point), inside the window, and scrolling inside
// when it's taller than the room it has. With nothing to open beside, as from
// the palette: centred, near the top of the window.
export function placeSharePopover(
  anchor: ShareAnchor | undefined,
  width: number,
  viewport: { width: number; height: number },
): PopoverPlace {
  const preferred = !anchor
    ? (viewport.width - width) / 2
    : anchor.right - anchor.left < 1
      ? anchor.left
      : anchor.right - width;
  const left = Math.max(MARGIN, Math.min(preferred, viewport.width - width - MARGIN));
  const below = (anchor?.bottom ?? UNANCHORED_TOP) + GAP;
  const top = Math.max(MARGIN, Math.min(below, viewport.height - MIN_ROOM - MARGIN));
  return { left, top, maxHeight: viewport.height - top - MARGIN };
}
