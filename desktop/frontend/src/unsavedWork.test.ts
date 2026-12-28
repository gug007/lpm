import { beforeEach, describe, expect, it, vi } from "vitest";

const git = vi.hoisted(() => ({
  status: {} as Record<string, unknown> | null,
  files: [] as { path: string; status: string }[],
  defaultBranch: "main",
  commitCount: 0,
  onlyHere: null as { commits: number; offHead: number } | null,
}));

vi.mock("../bridge/commands", () => ({
  GitStatus: vi.fn(async () => git.status),
  GitChangedFiles: vi.fn(async () => git.files),
  GitDefaultBranch: vi.fn(async () => git.defaultBranch),
  GitCommitCount: vi.fn(async () => git.commitCount),
  CopyOnlyHere: vi.fn(async () => git.onlyHere),
}));

import { CopyOnlyHere, GitCommitCount } from "../bridge/commands";
import {
  headCommits,
  loadUnsavedWork,
  unsavedWorkLines,
  withoutMerged,
  worktreeBranch,
  worktreeBranchName,
  type UnsavedWork,
} from "./unsavedWork";

const texts = (work: UnsavedWork | null) => unsavedWorkLines(work!, "shop").map((line) => line.text);

beforeEach(() => {
  git.status = { isGitRepo: true, branch: "main", hasUpstream: true, ahead: 0 };
  git.files = [];
  git.defaultBranch = "main";
  git.commitCount = 0;
  git.onlyHere = null;
  vi.mocked(GitCommitCount).mockClear();
});

describe("loadUnsavedWork", () => {
  it("is null outside a git repository", async () => {
    git.status = { isGitRepo: false };
    expect(await loadUnsavedWork("/copy")).toBeNull();
  });

  it("doesn't pass a repository Git can't read for no repository", async () => {
    git.status = { isGitRepo: false, unreadable: true };
    await expect(loadUnsavedWork("/copy")).rejects.toThrow();
  });

  it("counts changed files once each, untracked files, and commits ahead of the upstream", async () => {
    git.status = { isGitRepo: true, branch: "main", hasUpstream: true, ahead: 2 };
    git.files = [
      { path: "README.md", status: "modified" },
      { path: "README.md", status: "modified" },
      { path: "src/gone.ts", status: "deleted" },
      { path: "notes.txt", status: "untracked" },
    ];
    expect(await loadUnsavedWork("/copy")).toEqual({
      changed: 2,
      untracked: 1,
      changedPaths: ["README.md", "src/gone.ts"],
      untrackedPaths: ["notes.txt"],
      unpushed: 2,
      base: null,
    });
    expect(GitCommitCount).not.toHaveBeenCalled();
  });

  it("counts a branch without an upstream against the default branch", async () => {
    git.status = { isGitRepo: true, branch: "lpm/storefront-8MZUXf", hasUpstream: false };
    git.commitCount = 3;
    expect(await loadUnsavedWork("/wt")).toEqual({
      changed: 0,
      untracked: 0,
      changedPaths: [],
      untrackedPaths: [],
      unpushed: 3,
      base: "main",
    });
    expect(GitCommitCount).toHaveBeenCalledWith("/wt", "main", "HEAD");
  });

  it("counts only the commits nothing else has when the computer can tell", async () => {
    git.status = { isGitRepo: true, branch: "main", hasUpstream: true, ahead: 2 };
    git.onlyHere = { commits: 0, offHead: 0 };
    expect(texts(await loadUnsavedWork("/copy"))).toEqual([]);
    git.status = { isGitRepo: true, branch: "main", hasUpstream: false };
    git.onlyHere = { commits: 3, offHead: 1 };
    expect(texts(await loadUnsavedWork("/copy"))).toEqual(["3 commits found nowhere else"]);
    expect(CopyOnlyHere).toHaveBeenLastCalledWith("/copy", true);
    expect(GitCommitCount).not.toHaveBeenCalled();
  });

  it("falls back to the upstream when a paired computer has no such command", async () => {
    git.status = { isGitRepo: true, branch: "main", hasUpstream: true, ahead: 2 };
    vi.mocked(CopyOnlyHere).mockRejectedValueOnce(new Error("unknown command"));
    expect(texts(await loadUnsavedWork("/copy"))).toEqual(["2 commits not pushed"]);
  });

  it("doesn't pass a list of files it couldn't read for a clean copy", async () => {
    git.status = { isGitRepo: true, branch: "main", hasUpstream: true, uncommitted: 2 };
    await expect(loadUnsavedWork("/copy")).rejects.toThrow();
  });

  it("doesn't compare the default branch with itself", async () => {
    git.status = { isGitRepo: true, branch: "main", hasUpstream: false };
    expect((await loadUnsavedWork("/copy"))?.unpushed).toBe(0);
    expect(GitCommitCount).not.toHaveBeenCalled();
  });
});

describe("unsavedWorkLines", () => {
  it("is empty when nothing would be lost", () => {
    expect(texts({ changed: 0, untracked: 0, unpushed: 0, base: null })).toEqual([]);
  });

  it("names each kind of unsaved work", () => {
    expect(texts({ changed: 1, untracked: 2, unpushed: 1, base: null })).toEqual([
      "1 changed file not committed",
      "2 untracked files",
      "1 commit not pushed",
    ]);
    expect(texts({ changed: 0, untracked: 0, unpushed: 4, base: "main" })).toEqual([
      "4 commits not on main",
    ]);
  });
});

describe("work only a repository of its own has", () => {
  const work = { changed: 0, untracked: 0, unpushed: 0, base: null };

  it("counts the commits checked out apart from those on other branches", () => {
    expect(headCommits({ ...work, onlyHere: { commits: 3, offHead: 1 } })).toBe(2);
    expect(headCommits({ ...work, unpushed: 4, base: "main" })).toBe(4);
  });

  it("names stashes, which a merged pull request says nothing about", () => {
    const stashed = { ...work, onlyHere: { commits: 2, offHead: 0, stashes: 1 } };
    expect(texts(stashed)).toEqual(["1 stash", "2 commits found nowhere else"]);
    expect(texts(withoutMerged(stashed))).toEqual(["1 stash"]);
  });
});

describe("withoutMerged", () => {
  it("keeps the commits a merged pull request doesn't have", () => {
    const work = { changed: 0, untracked: 0, unpushed: 0, base: null };
    expect(texts(withoutMerged({ ...work, onlyHere: { commits: 3, offHead: 1 } }))).toEqual([
      "1 commit found nowhere else",
    ]);
    expect(texts(withoutMerged({ ...work, onlyHere: { commits: 3, offHead: 0 } }))).toEqual([]);
    expect(texts(withoutMerged({ ...work, unpushed: 3, base: "main" }))).toEqual([]);
  });
});

describe("worktreeBranch", () => {
  it("is the one the project names, for a worktree started from an issue", () => {
    expect(worktreeBranch({ name: "storefront-8MZUXf", worktreeBranch: "45-cart-badge" })).toBe("45-cart-badge");
  });

  it("is otherwise named after the project, without its computer", () => {
    expect(worktreeBranch({ name: "peer-aaaaaaaa-storefront-8MZUXf" })).toBe("lpm/storefront-8MZUXf");
  });
});

describe("worktreeBranchName", () => {
  it("matches the branch lpm creates for a worktree", () => {
    expect(worktreeBranchName("storefront-8MZUXf")).toBe("lpm/storefront-8MZUXf");
    expect(worktreeBranchName("Project name/@{draft}.lock")).toBe("lpm/Project-name-draft-lock");
    expect(worktreeBranchName("---")).toBe("lpm/worktree");
  });
});
