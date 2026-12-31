import { describe, expect, it } from "vitest";
import { FITTED, MAX_ZOOM, moveBy, pictureStyle, zoomBy, zoomIn, zoomOut, zoomWheel } from "./pictureZoom";

describe("zooming a picture", () => {
  it("keeps what's under the pointer under it", () => {
    const at = { x: 0.3, y: -0.2 };
    const under = (v: { scale: number; x: number; y: number }) => [(at.x - v.x) / v.scale, (at.y - v.y) / v.scale];
    const once = zoomBy(FITTED, 2, at);
    const twice = zoomBy(once, 1.5, at);
    expect(under(once)[0]).toBeCloseTo(0.3);
    expect(under(twice)[0]).toBeCloseTo(0.3);
    expect(under(twice)[1]).toBeCloseTo(-0.2);
  });

  it("goes no smaller than fitted, and no bigger than it can", () => {
    expect(zoomOut(FITTED)).toBe(FITTED);
    expect(zoomOut(zoomIn(FITTED))).toBe(FITTED);
    expect(zoomBy(FITTED, 100).scale).toBe(MAX_ZOOM);
    expect(zoomWheel(FITTED, -20, { x: 0, y: 0 }).scale).toBeCloseTo(1.221);
  });

  it("moves only as far as the picture goes", () => {
    const view = zoomBy(FITTED, 2);
    expect(moveBy(view, 0.2, 0)).toEqual({ scale: 2, x: 0.2, y: 0 });
    expect(moveBy(view, 3, -3)).toEqual({ scale: 2, x: 0.5, y: -0.5 });
    expect(moveBy(FITTED, 1, 1)).toEqual(FITTED);
    expect(zoomBy({ scale: 4, x: 1.5, y: 0 }, 0.5)).toEqual({ scale: 2, x: 0.5, y: 0 });
  });

  it("is cut at its frame, wherever it's moved to", () => {
    expect(pictureStyle(FITTED, 8)).toBeUndefined();
    expect(pictureStyle({ scale: 2, x: 0, y: 0 }, 8)).toEqual({
      transform: "translate(0%, 0%) scale(2)",
      clipPath: "inset(25% 25% 25% 25% round 4px)",
    });
    expect(pictureStyle({ scale: 2, x: 0.5, y: -0.5 }, 8)!.clipPath).toBe("inset(50% 50% 0% 0% round 4px)");
  });
});
