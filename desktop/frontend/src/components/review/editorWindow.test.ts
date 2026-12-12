import { describe, expect, it } from "vitest";
import { editorWindow, WINDOW_OVERSCAN_PX as O } from "./editorWindow";

describe("editorWindow", () => {
  it("draws a short diff whole", () => {
    expect(editorWindow(600, -200, 900, null)).toEqual({ top: 0, height: 600 });
    expect(editorWindow(600, 300, 900, null)).toEqual({ top: 0, height: 600 });
  });

  it("draws a long diff as the view plus the overscan either side", () => {
    expect(editorWindow(100_000, 50_000, 900, null)).toEqual({ top: 50_000 - O, height: 900 + 2 * O });
  });

  it("stays inside the diff at both ends", () => {
    const height = 900 + 2 * O;
    expect(editorWindow(100_000, -5000, 900, null)).toEqual({ top: 0, height });
    expect(editorWindow(100_000, 99_500, 900, null)).toEqual({ top: 100_000 - height, height });
    expect(editorWindow(100_000, 200_000, 900, null)).toEqual({ top: 100_000 - height, height });
  });

  it("keeps the window while the view has room inside it", () => {
    const current = editorWindow(100_000, 50_000, 900, null);
    expect(editorWindow(100_000, 50_200, 900, current)).toBe(current);
    expect(editorWindow(100_000, 49_800, 900, current)).toBe(current);
  });

  it("moves the window once the view nears its edge", () => {
    const current = editorWindow(100_000, 50_000, 900, null);
    const next = editorWindow(100_000, 50_000 + O, 900, current);
    expect(next).not.toBe(current);
    expect(next.top).toBe(50_000);
  });

  it("keeps a window pinned to an end of the diff", () => {
    const first = editorWindow(100_000, 0, 900, null);
    expect(editorWindow(100_000, -3000, 900, first)).toBe(first);
    const last = editorWindow(100_000, 99_100, 900, null);
    expect(editorWindow(100_000, 99_900, 900, last)).toBe(last);
  });

  it("refits when the diff or the viewport changes size", () => {
    const current = editorWindow(100_000, 50_000, 900, null);
    expect(editorWindow(100_000, 50_000, 700, current).height).toBe(700 + 2 * O);
    expect(editorWindow(1000, 0, 900, current)).toEqual({ top: 0, height: 1000 });
  });
});
