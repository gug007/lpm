import { describe, expect, it } from "vitest";
import { mergeIntoText, mergeRowNote, staysText, type CopyMerge } from "./copyMerge";

const merge = (over: Partial<CopyMerge> = {}): CopyMerge => ({
  into: "main",
  commits: 2,
  uncommitted: 0,
  open: false,
  ...over,
});

describe("merging a copy into its original", () => {
  it("counts what the original lacks", () => {
    expect(mergeRowNote(merge())).toBe("2 commits");
    expect(mergeRowNote(merge({ commits: 1 }))).toBe("1 commit");
    expect(mergeRowNote(merge({ commits: 0 }))).toBe("Up to date");
  });

  it("says where it goes", () => {
    expect(mergeIntoText(merge(), "shop", "worktree")).toBe(
      "2 commits from this worktree go into main, the branch shop is on.",
    );
    expect(mergeIntoText(merge({ commits: 1, into: "" }), "shop", "copy")).toBe("1 commit from this copy goes into shop.");
    expect(mergeIntoText(merge({ open: true }), "shop", "copy")).toMatch(/^shop is in the middle of another merge\./);
  });

  it("says what stays behind", () => {
    expect(staysText(merge(), "copy")).toBeNull();
    expect(staysText(merge({ uncommitted: 1 }), "copy")).toBe(
      "1 file with changes that aren't committed stays in the copy only.",
    );
    expect(staysText(merge({ uncommitted: 3 }), "worktree")).toBe(
      "3 files with changes that aren't committed stay in the worktree only.",
    );
  });
});
