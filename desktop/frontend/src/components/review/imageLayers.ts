import { fitScale, scaledSize, type Size } from "../imageFit";

/** The picture's own size; null for an SVG that names none, which WebKit
 *  reports as 0 × 0. */
export function naturalSize({ naturalWidth: w, naturalHeight: h }: { naturalWidth: number; naturalHeight: number }): Size | null {
  return w > 0 && h > 0 ? { w, h } : null;
}

/** How big two pictures drawn over each other are in `box`: both at one scale,
 *  so a picture that grew looks bigger. One without a size takes the other's. */
export function layerSizes(before: Size | null, after: Size | null, box: Size): { stage: Size; before: Size; after: Size } {
  const known = before ?? after ?? box;
  const a = before ?? known;
  const b = after ?? known;
  const both = { w: Math.max(a.w, b.w), h: Math.max(a.h, b.h) };
  const scale = fitScale(both, box);
  return { stage: scaledSize(both, scale), before: scaledSize(a, scale), after: scaledSize(b, scale) };
}

/** Where along the stage a pointer is, 0 to 100. */
export function swipeAt(clientX: number, stage: { left: number; width: number }): number {
  if (stage.width <= 0) return 50;
  return Math.round(Math.max(0, Math.min(1, (clientX - stage.left) / stage.width)) * 100);
}
