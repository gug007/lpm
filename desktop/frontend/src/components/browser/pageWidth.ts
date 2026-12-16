const MIN_WIDTH = 240;

/** The width a drag of `moved` leaves the page at, or null once it reaches the
 *  pane's full `room`. The page stays centered, so its edge keeps up with the
 *  pointer only when it grows by the same on both sides. */
export function draggedWidth(from: number, moved: number, room: number): number | null {
  const width = Math.round(from + moved * 2);
  return width >= room ? null : Math.max(Math.min(MIN_WIDTH, room), width);
}
