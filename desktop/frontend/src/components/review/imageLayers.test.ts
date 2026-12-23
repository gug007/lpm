import { describe, expect, it } from "vitest";
import { layerSizes, naturalSize, swipeAt } from "./imageLayers";

describe("layerSizes", () => {
  it("draws both at one scale, so a picture that grew looks bigger", () => {
    const sizes = layerSizes({ w: 100, h: 100 }, { w: 200, h: 400 }, { w: 1000, h: 200 });
    expect(sizes).toEqual({ stage: { w: 100, h: 200 }, before: { w: 50, h: 50 }, after: { w: 100, h: 200 } });
  });

  it("never draws a small picture larger than it is", () => {
    expect(layerSizes({ w: 16, h: 16 }, { w: 32, h: 32 }, { w: 500, h: 500 }).stage).toEqual({ w: 32, h: 32 });
  });

  it("gives a picture without a size the other's", () => {
    expect(layerSizes(null, { w: 40, h: 20 }, { w: 500, h: 500 }).before).toEqual({ w: 40, h: 20 });
    expect(layerSizes(null, null, { w: 300, h: 200 }).stage).toEqual({ w: 300, h: 200 });
  });
});

it("reads no size off an SVG that names none", () => {
  expect(naturalSize({ naturalWidth: 0, naturalHeight: 0 })).toBeNull();
  expect(naturalSize({ naturalWidth: 12, naturalHeight: 8 })).toEqual({ w: 12, h: 8 });
});

it("keeps the swipe on the picture", () => {
  const stage = { left: 100, width: 200 };
  expect([50, 100, 150, 300, 900].map((x) => swipeAt(x, stage))).toEqual([0, 0, 25, 100, 100]);
});
