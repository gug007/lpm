import { describe, expect, it } from "vitest";
import { iconLook, iconTone, TONE_SIDE } from "./iconTone";

type Rgba = [number, number, number, number];
const CLEAR: Rgba = [0, 0, 0, 0];

// A TONE_SIDE square: `inner` inside a disc of radius r, `outer` around it.
function disc(r: number, inner: Rgba, outer: Rgba = CLEAR, core?: { r: number; color: Rgba }): number[] {
  const px: number[] = [];
  const c = TONE_SIDE / 2;
  for (let y = 0; y < TONE_SIDE; y++) {
    for (let x = 0; x < TONE_SIDE; x++) {
      const d = Math.hypot(x + 0.5 - c, y + 0.5 - c);
      px.push(...(core && d < core.r ? core.color : d < r ? inner : outer));
    }
  }
  return px;
}

const looks = (px: number[]) => [iconLook(iconTone(px), true), iconLook(iconTone(px), false)];

describe("iconLook", () => {
  it("draws a one-tone glyph in the text color on either theme", () => {
    expect(looks(disc(12, [24, 23, 23, 255]))).toEqual(["tint", "tint"]);
    expect(looks(disc(12, [255, 255, 255, 255]))).toEqual(["tint", "tint"]);
  });

  it("leaves a two-tone mark alone", () => {
    expect(looks(disc(14, [255, 255, 255, 255], CLEAR, { r: 7, color: [0, 0, 0, 255] }))).toEqual(["plain", "plain"]);
  });

  it("leaves an icon on a square of its own alone", () => {
    expect(looks(disc(8, [255, 255, 255, 255], [20, 20, 30, 255]))).toEqual(["plain", "plain"]);
    expect(looks(disc(8, [255, 255, 255, 255], [244, 128, 36, 255]))).toEqual(["plain", "plain"]);
  });

  it("puts a dark colored mark on a plate in the dark only", () => {
    expect(looks(disc(12, [26, 43, 92, 255]))).toEqual(["plate", "plain"]);
    expect(looks(disc(12, [244, 128, 36, 255]))).toEqual(["plain", "plain"]);
  });

  it("draws an icon it couldn't measure as it is", () => {
    expect(iconLook(null, true)).toBe("plain");
    expect(looks(disc(0, [0, 0, 0, 255]))).toEqual(["plain", "plain"]);
  });
});
