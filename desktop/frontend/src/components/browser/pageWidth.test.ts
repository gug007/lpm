import { describe, expect, it } from "vitest";
import { draggedWidth, pageSizeOf } from "./pageWidth";

describe("a page's width", () => {
  it("belongs to the button that set it, or to none after a drag", () => {
    expect([null, 768, 390, 512].map(pageSizeOf)).toEqual(["full", "tablet", "phone", null]);
  });

  it("grows by the same on both sides, so the edge stays under the pointer", () => {
    expect(draggedWidth(390, 50, 1200)).toBe(490);
    expect(draggedWidth(390, -40.4, 1200)).toBe(309);
  });

  it("is the full width once dragged out to the pane's edge", () => {
    expect(draggedWidth(768, 215, 1200)).toBe(1198);
    expect(draggedWidth(768, 216, 1200)).toBeNull();
    expect(draggedWidth(768, 900, 1200)).toBeNull();
  });

  it("never gets too narrow to use, or wider than a small pane", () => {
    expect(draggedWidth(390, -500, 1200)).toBe(240);
    expect(draggedWidth(180, -10, 200)).toBe(200);
  });
});
