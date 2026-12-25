import type { CSSProperties } from "react";

const GAP = 8;
const MARGIN = 8;

type Edges = Pick<DOMRect, "top" | "bottom" | "left" | "right">;

interface PanelSize {
  // The height the panel takes when nothing holds it back.
  height: number;
  width?: number;
  // Which edge of the anchor the panel lines up with.
  align: "left" | "right";
}

/** Where a panel opened from `anchor` goes: under it, above it when there is no
 *  room below, and on the bigger side, cut to fit, when neither has enough. */
export function placePanel(
  anchor: Edges,
  { height, width, align }: PanelSize,
  view: { width: number; height: number } = { width: window.innerWidth, height: window.innerHeight },
): CSSProperties {
  const below = view.height - anchor.bottom - GAP - MARGIN;
  const above = anchor.top - GAP - MARGIN;
  const under = below >= height || below >= above;
  const edge = align === "left" ? anchor.left : view.width - anchor.right;
  const farthest = width === undefined ? edge : view.width - MARGIN - width;
  return {
    position: "fixed",
    ...(under ? { top: anchor.bottom + GAP } : { bottom: view.height - anchor.top + GAP }),
    [align]: Math.max(MARGIN, Math.min(edge, farthest)),
    ...(width === undefined ? {} : { width }),
    maxHeight: Math.max(0, under ? below : above),
  };
}
