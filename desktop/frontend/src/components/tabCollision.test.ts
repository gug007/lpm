import type { CollisionDetection } from "@dnd-kit/core";
import { expect, it } from "vitest";
import { tabPreferringCollision } from "./tabCollision";
import { tabStripDropId } from "./tabDropIds";

type Args = Parameters<CollisionDetection>[0];
// A strip or, with its pane and place among the pane's tabs, a tab.
type Place = { left: number; width: number; tab?: { paneId: string; index: number } };

// What the pointer at `x` picks, among the strips and tabs of panes side by side.
function over(x: number, places: Record<string, Place>) {
  const rects = new Map(
    Object.entries(places).map(([id, { left, width }]) => [id, { left, width, top: 0, height: 24, right: left + width, bottom: 24 }]),
  );
  const args = {
    active: { id: "b" },
    collisionRect: { left: x - 50, width: 100, top: 0, height: 24, right: x + 50, bottom: 24 },
    droppableRects: rects,
    droppableContainers: Object.entries(places).map(([id, { tab }]) => ({
      id,
      rect: { current: rects.get(id) },
      data: { current: tab },
    })),
    pointerCoordinates: { x, y: 12 },
  };
  return tabPreferringCollision(args as unknown as Args)[0]?.id;
}

const ONE = tabStripDropId("one");
const TWO = tabStripDropId("two");

// Services on the strip's first 200px, a pinned tab, another tab, empty space.
const PANE = {
  [ONE]: { left: 0, width: 600 },
  a: { left: 210, width: 100, tab: { paneId: "one", index: 0 } },
  b: { left: 312, width: 100, tab: { paneId: "one", index: 1 } },
};

it("picks the tab under the pointer", () => {
  expect(over(350, PANE)).toBe("b");
});

it("picks the first tab when the pointer is on the services before it", () => {
  expect(over(100, PANE)).toBe("a");
});

it("picks the strip past its last tab", () => {
  expect(over(500, PANE)).toBe(ONE);
});

it("picks the strip of a pane with services alone", () => {
  const panes = {
    [ONE]: { left: 0, width: 400 },
    [TWO]: { left: 405, width: 300 },
    c: { left: 411, width: 100, tab: { paneId: "two", index: 0 } },
  };
  expect(over(100, panes)).toBe(ONE);
});

it("leaves out the tabs scrolled out of the strip beside it", () => {
  const panes = {
    [ONE]: { left: 0, width: 400 },
    a: { left: 350, width: 100, tab: { paneId: "one", index: 0 } },
    b: { left: 452, width: 100, tab: { paneId: "one", index: 1 } },
    [TWO]: { left: 405, width: 400 },
    c: { left: 500, width: 200, tab: { paneId: "two", index: 0 } },
  };
  expect(over(505, panes)).toBe("c");
  expect(over(460, panes)).toBe("c");
});
