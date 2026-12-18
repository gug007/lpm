import { expect, it } from "vitest";
import { stepSpeed, TTS_SPEEDS } from "./speeds";

it("steps to the next speed either way, and stops at the ends", () => {
  expect(stepSpeed(1, 1)).toBe(1.25);
  expect(stepSpeed(1, -1)).toBe(0.75);
  expect(stepSpeed(TTS_SPEEDS[0], -1)).toBeNull();
  expect(stepSpeed(TTS_SPEEDS[TTS_SPEEDS.length - 1], 1)).toBeNull();
});

it("steps from a speed that isn't one of them to the nearest one that way", () => {
  expect(stepSpeed(1.1, 1)).toBe(1.25);
  expect(stepSpeed(1.1, -1)).toBe(1);
});
