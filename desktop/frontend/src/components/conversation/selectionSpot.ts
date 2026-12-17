interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

const GAP = 6;
const EDGE = 8;

// Where a bar of `size` goes for the selected `lines`, within `view`: over the
// first, else under the last, else at the top of a selection that fills the
// view. Null while they're scrolled out of it. Measured from the view's corner.
export function selectionSpot(
  lines: Box[],
  view: Box,
  size: { width: number; height: number },
): { left: number; top: number } | null {
  const first = lines[0];
  const last = lines[lines.length - 1];
  if (!first || last.bottom <= view.top || first.top >= view.bottom) return null;
  const over = first.top - GAP - size.height;
  const under = last.bottom + GAP;
  const top =
    over >= view.top + EDGE ? over : under + size.height <= view.bottom - EDGE ? under : view.top + EDGE;
  const widest = view.right - EDGE - size.width;
  const left = Math.max(view.left + EDGE, Math.min((first.left + first.right - size.width) / 2, widest));
  return { left: Math.round(left - view.left), top: Math.round(top - view.top) };
}
