import { describe, expect, it } from "vitest";
import { keepsFullscreen } from "./fullscreenPane";

describe("keepsFullscreen", () => {
  it("holds while its pane has focus", () => {
    expect(keepsFullscreen("p1", true, "p1")).toBe(true);
  });

  it("holds while no pane has focus", () => {
    expect(keepsFullscreen("p1", true, null)).toBe(true);
    expect(keepsFullscreen("p1", true, undefined)).toBe(true);
  });

  it("ends when a pane it covers takes focus, as a split's new pane does", () => {
    expect(keepsFullscreen("p1", true, "p2")).toBe(false);
  });

  it("ends when its pane is gone", () => {
    expect(keepsFullscreen("p1", false, "p1")).toBe(false);
  });
});
