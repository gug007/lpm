import { describe, expect, it } from "vitest";
import type * as monacoNs from "monaco-editor";
import { unifiedSpot } from "./unifiedSpot";

function change(
  originalStartLineNumber: number,
  originalEndLineNumber: number,
  modifiedStartLineNumber: number,
  modifiedEndLineNumber: number,
): monacoNs.editor.ILineChange {
  return { originalStartLineNumber, originalEndLineNumber, modifiedStartLineNumber, modifiedEndLineNumber, charChanges: undefined };
}

describe("unifiedSpot", () => {
  // Old 9 became new 9-10.
  const replaced = [change(9, 9, 9, 10)];

  it("puts a replaced line with the removed lines, above what replaced it", () => {
    expect(unifiedSpot(replaced, 9)).toEqual({ after: 8, removed: true });
  });

  it("follows an unchanged line to where it moved", () => {
    expect(unifiedSpot(replaced, 8)).toEqual({ after: 8, removed: false });
    expect(unifiedSpot(replaced, 10)).toEqual({ after: 11, removed: false });
  });

  it("puts a deleted line where it was taken out", () => {
    // Old 5-6 deleted after new line 4.
    const deleted = [change(5, 6, 4, 0)];
    expect(unifiedSpot(deleted, 6)).toEqual({ after: 4, removed: true });
    expect(unifiedSpot(deleted, 7)).toEqual({ after: 5, removed: false });
  });

  it("counts lines added before it, not after it", () => {
    // New 4-5 added after old 3.
    const added = [change(3, 0, 4, 5)];
    expect(unifiedSpot(added, 3)).toEqual({ after: 3, removed: false });
    expect(unifiedSpot(added, 4)).toEqual({ after: 6, removed: false });
  });

  it("adds up every change above it", () => {
    const changes = [change(2, 0, 3, 4), change(5, 6, 6, 0), change(9, 9, 9, 11)];
    expect(unifiedSpot(changes, 8)).toEqual({ after: 8, removed: false });
    expect(unifiedSpot(changes, 9)).toEqual({ after: 8, removed: true });
    expect(unifiedSpot(changes, 12)).toEqual({ after: 14, removed: false });
  });
});
