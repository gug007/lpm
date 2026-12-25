import { describe, expect, it, vi } from "vitest";
import { commitGroups, moveFile, readyToCommit, withMessage, type CommitGroup } from "./commitSplit";

const groups: CommitGroup[] = [
  { message: "feat(billing): verify signatures", files: ["route.ts", "stripe.ts"] },
  { message: "chore(deps): bump stripe", files: ["package.json"] },
];

describe("moveFile", () => {
  it("moves a file into another group", () => {
    expect(moveFile(groups, "stripe.ts", 1)).toEqual([
      { message: "feat(billing): verify signatures", files: ["route.ts"] },
      { message: "chore(deps): bump stripe", files: ["package.json", "stripe.ts"] },
    ]);
  });

  it("starts a new group past the last one", () => {
    expect(moveFile(groups, "route.ts", 2)).toEqual([
      { message: "feat(billing): verify signatures", files: ["stripe.ts"] },
      { message: "chore(deps): bump stripe", files: ["package.json"] },
      { message: "", files: ["route.ts"] },
    ]);
  });

  it("drops a group its last file left", () => {
    expect(moveFile(groups, "package.json", 0)).toEqual([
      { message: "feat(billing): verify signatures", files: ["route.ts", "stripe.ts", "package.json"] },
    ]);
  });
});

describe("readyToCommit", () => {
  it("needs a message on every group", () => {
    expect(readyToCommit(groups)).toBe(true);
    expect(readyToCommit(withMessage(groups, 1, "  "))).toBe(false);
    expect(readyToCommit([])).toBe(false);
  });
});

describe("commitGroups", () => {
  it("commits every group in order with its trimmed message", async () => {
    const commit = vi.fn(() => Promise.resolve(null));
    await expect(commitGroups(withMessage(groups, 0, " feat: a \n"), commit)).resolves.toEqual({ done: 2 });
    expect(commit.mock.calls).toEqual([
      ["feat: a", ["route.ts", "stripe.ts"], 0],
      ["chore(deps): bump stripe", ["package.json"], 1],
    ]);
  });

  it("stops at the first failure and says how many landed", async () => {
    const commit = vi.fn().mockResolvedValueOnce(null).mockRejectedValueOnce("nothing to commit");
    await expect(commitGroups([...groups, groups[0]], commit)).resolves.toEqual({
      done: 1,
      error: "nothing to commit",
    });
    expect(commit).toHaveBeenCalledTimes(2);
  });

  it("hands back what a hook found in the commit it stopped", async () => {
    const failure = { hook: "pre-commit", summary: null, output: "", changed: [] };
    const commit = vi.fn().mockResolvedValueOnce(null).mockResolvedValueOnce(failure);
    await expect(commitGroups([...groups, groups[0]], commit)).resolves.toEqual({ done: 1, failure });
    expect(commit).toHaveBeenCalledTimes(2);
  });
});
