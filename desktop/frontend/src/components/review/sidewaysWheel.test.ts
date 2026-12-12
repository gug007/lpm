import { describe, expect, it } from "vitest";
import { sidewaysDelta } from "./sidewaysWheel";

const wheel = (deltaX: number, deltaY: number, extra: Partial<WheelEvent> = {}) => ({
  deltaX,
  deltaY,
  deltaMode: 0,
  shiftKey: false,
  ctrlKey: false,
  metaKey: false,
  ...extra,
});

describe("sidewaysDelta", () => {
  it("pans on a mostly sideways scroll and leaves an upright one to the page", () => {
    expect(sidewaysDelta(wheel(30, 4), true)).toBe(30);
    expect(sidewaysDelta(wheel(4, 30), true)).toBe(0);
    expect(sidewaysDelta(wheel(0, 0), true)).toBe(0);
  });

  it("turns shift+wheel sideways off the Mac only", () => {
    expect(sidewaysDelta(wheel(0, 120, { shiftKey: true }), false)).toBe(120);
    expect(sidewaysDelta(wheel(0, 120, { shiftKey: true }), true)).toBe(0);
  });

  it("scales a wheel counted in lines", () => {
    expect(sidewaysDelta(wheel(0, 3, { shiftKey: true, deltaMode: 1 }), false)).toBe(120);
  });

  it("leaves zoom gestures alone", () => {
    expect(sidewaysDelta(wheel(30, 0, { ctrlKey: true }), true)).toBe(0);
    expect(sidewaysDelta(wheel(30, 0, { metaKey: true }), false)).toBe(0);
  });
});
