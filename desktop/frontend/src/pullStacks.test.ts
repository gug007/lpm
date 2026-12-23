import { describe, expect, it } from "vitest";
import { nestPulls, stackLabel, type PullStack } from "./pullStacks";
import type { ProjectPull } from "./pulls";

const pull = (number: number, on?: number) =>
  ({ number, stack: { place: 1, of: 1, base: "main", on } as PullStack }) as ProjectPull;
const read = (pulls: ProjectPull[], all = pulls) => nestPulls(pulls, all).map((r) => "-".repeat(r.depth) + r.pull.number);

describe("nestPulls", () => {
  it("puts each one after the one it's built on, where the stack's newest was", () => {
    expect(read([pull(9), pull(8, 6), pull(7), pull(6, 5), pull(5), pull(4)])).toEqual(["9", "5", "-6", "--8", "7", "4"]);
    expect(read([pull(8, 5), pull(7, 6), pull(6, 5), pull(5)])).toEqual(["5", "-8", "-6", "--7"]);
  });

  it("follows the next one down that is in the same group, and leaves a list without stacks as it is", () => {
    const [a, b, c] = [pull(5), pull(6, 5), pull(7, 6)];
    expect(read([c, a], [c, b, a])).toEqual(["5", "-7"]);
    expect(read([c], [c, b, a])).toEqual(["7"]);
    expect(read([pull(3), pull(2, 99), pull(1)])).toEqual(["3", "2", "1"]);
    expect(nestPulls([{ number: 1 } as ProjectPull], [])).toEqual([{ pull: { number: 1 }, depth: 0 }]);
  });

  it("loses none of two that say they're built on each other", () => {
    expect(nestPulls([pull(1, 2), pull(2, 1)], [pull(1, 2), pull(2, 1)])).toHaveLength(2);
  });
});

it("says its place and what it merges into", () => {
  expect(stackLabel({ place: 1, of: 2, base: "main" })).toBe("1 of 2 · merges into main");
  expect(stackLabel({ place: 2, of: 2, on: 38, base: "refactor/settings-form" })).toBe("2 of 2 · on #38");
});
