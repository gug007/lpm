import { describe, expect, it } from "vitest";
import { clipSound } from "./clipSound";

const RATE = 1000;
// Sound between each [from, to] second pair, silence elsewhere.
const clip = (seconds: number, ...spans: [number, number][]) => {
  const samples = new Float32Array(seconds * RATE);
  for (const [from, to] of spans) for (let i = from * RATE; i < to * RATE; i++) samples[i] = Math.sin(i) * 0.5;
  return samples;
};

describe("clipSound", () => {
  it("finds where the voice starts and stops", () => {
    const { span } = clipSound(clip(1, [0.3, 0.7]), RATE);
    expect(span[0]).toBeCloseTo(0.27, 2);
    expect(span[1]).toBeCloseTo(0.73, 2);
  });

  it("finds the pauses between, leaving out ones too short to be a pause", () => {
    const { pauses } = clipSound(clip(3, [0.2, 1], [1.3, 1.8], [1.85, 2.5]), RATE);
    expect(pauses).toHaveLength(1);
    expect(pauses[0][0]).toBeCloseTo(1, 2);
    expect(pauses[0][1]).toBeCloseTo(1.3, 2);
  });

  it("is the whole clip, with no pauses, when it's silent", () => {
    expect(clipSound(new Float32Array(500), RATE)).toEqual({ span: [0, 0.5], pauses: [] });
  });
});
