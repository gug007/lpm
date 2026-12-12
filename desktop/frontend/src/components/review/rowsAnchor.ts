import type { StackLayout } from "./stackLayout";

// The row the viewport was reading when the file list changed, and how far into it.
export type RowsAnchor = { paths: string[]; index: number; offset: number };

export function captureRowsAnchor(
  layout: StackLayout,
  paths: string[],
  scrollTop: number,
): RowsAnchor | null {
  const index = paths.length ? layout.indexAt(scrollTop) : -1;
  return index >= 0 ? { paths, index, offset: scrollTop - layout.top(index) } : null;
}

// Back on the row it was reading, or on the next one still listed when that row
// left with the change; null when none is.
export function anchoredTop(layout: StackLayout, anchor: RowsAnchor): number | null {
  for (let i = anchor.index; i < anchor.paths.length; i++) {
    const at = layout.indexOf(anchor.paths[i]);
    if (at >= 0) return layout.top(at) + (i === anchor.index ? anchor.offset : 0);
  }
  return null;
}
