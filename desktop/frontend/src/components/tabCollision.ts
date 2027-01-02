import { pointerWithin, rectIntersection, type Collision, type CollisionDetection } from "@dnd-kit/core";
import { MINI_VIEW_DROP_ID, isEdgeDropId, isStripDropId, stripDropPaneId } from "./tabDropIds";

type Args = Parameters<CollisionDetection>[0];

// What a pointer on a pane's strip is aimed at: the tab under it, else the
// strip's end, or its first tab from what stands before that (the services).
// Only the pane's own tabs count: one scrolled out of the strip beside it is
// still measured where it would stand.
function inStrip({ droppableContainers, droppableRects, pointerCoordinates }: Args, hits: Collision[], strip: Collision): Collision {
  const paneId = stripDropPaneId(String(strip.id));
  const tabHit = hits.find((c) => c.data?.droppableContainer.data.current?.paneId === paneId);
  if (tabHit) return tabHit;
  const first = droppableContainers.find(({ data }) => data.current?.paneId === paneId && data.current.index === 0);
  if (!first || !pointerCoordinates) return strip;
  const rect = droppableRects.get(first.id);
  return rect && pointerCoordinates.x < rect.left ? { id: first.id } : strip;
}

// Tab droppables and strip droppables overlap: every tab's rect sits
// inside its strip's rect, so corner- and center-based collision
// strategies can pick the strip when the cursor is on a tab — especially
// at the very-left edge of the first tab where their corners coincide,
// sending the drop to the end of the list. Prefer the pointer-hit tab,
// then a strip, then a pane edge; fall back to rect intersection when the
// pointer isn't over anything (e.g. past the last tab in an empty strip
// area). A pane edge only counts under the pointer, so a drag that just
// grazes one never splits a pane.
export const tabPreferringCollision: CollisionDetection = (args) => {
  const pointerHits = pointerWithin(args);
  if (pointerHits.length > 0) {
    const strip = pointerHits.find((c) => isStripDropId(String(c.id)));
    if (strip) return [inStrip(args, pointerHits, strip)];
    const tabHit = pointerHits.find((c) => !isEdgeDropId(String(c.id)));
    return tabHit ? [tabHit] : pointerHits;
  }
  return rectIntersection({
    ...args,
    droppableContainers: args.droppableContainers.filter(
      (c) => !isEdgeDropId(String(c.id)) && c.id !== MINI_VIEW_DROP_ID,
    ),
  });
};
