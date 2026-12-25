import { expect, it } from "vitest";
import { halfCutHeight } from "./useHalfCutRow";

const rows = (...heights: number[]) =>
  heights.map((height, i) => ({ top: heights.slice(0, i).reduce((a, b) => a + b, 0), height }));

it("ends half-way through a row, whatever the rows' heights", () => {
  expect(halfCutHeight(rows(56, 56, 32, 32, 48, 48), 272, 200)).toBe(200);
  expect(halfCutHeight(rows(32, 32, 32, 32, 32, 32, 32), 224, 200)).toBe(176);
});

it("doesn't cut a list that fits", () => {
  expect(halfCutHeight(rows(56, 56, 32), 144, 200)).toBeUndefined();
});
