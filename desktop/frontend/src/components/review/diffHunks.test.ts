import { describe, expect, it } from "vitest";
import type * as monacoNs from "monaco-editor";
import { inDiff } from "./diffHunks";

const change = (o1: number, o2: number, m1: number, m2: number) =>
  ({
    originalStartLineNumber: o1,
    originalEndLineNumber: o2,
    modifiedStartLineNumber: m1,
    modifiedEndLineNumber: m2,
  }) as monacoNs.editor.ILineChange;

describe("inDiff", () => {
  // Line 10 became 10–11, and line 30 was removed (after what is now line 30).
  const changes = [change(10, 10, 10, 11), change(30, 30, 30, 0)];

  it("takes a changed line and the three on each side of it", () => {
    const taken = Array.from({ length: 40 }, (_, i) => i + 1).filter((line) => inDiff(changes, "new", line));
    expect(taken).toEqual([7, 8, 9, 10, 11, 12, 13, 14, 28, 29, 30, 31, 32, 33]);
  });

  it("counts the old side by its own lines", () => {
    expect([6, 7, 13, 14, 27, 33, 34].map((line) => inDiff(changes, "old", line))).toEqual([
      false,
      true,
      true,
      false,
      true,
      true,
      false,
    ]);
  });

  it("takes lines together only when nothing between them is left out", () => {
    expect(inDiff(changes, "new", 9, 12)).toBe(true);
    expect(inDiff(changes, "new", 12, 29)).toBe(false);
    expect(inDiff([change(10, 10, 10, 10), change(17, 17, 17, 17)], "new", 10, 17)).toBe(true);
    expect(inDiff([change(10, 10, 10, 10), change(18, 18, 18, 18)], "new", 10, 18)).toBe(false);
  });

  it("takes nothing until the diff is in", () => {
    expect(inDiff(null, "new", 1)).toBe(false);
  });
});
