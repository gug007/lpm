import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ProjectInfo, PullRequestInfo } from "./types";

const disk = vi.hoisted(() => ({
  work: {} as Record<string, unknown>,
  pr: {} as Record<string, unknown>,
}));
vi.mock("../bridge/commands", () => ({
  BranchPullRequest: vi.fn(async (root: string) => {
    if (disk.pr[root] === "offline") throw "gh: offline";
    return disk.pr[root] ?? null;
  }),
}));
vi.mock("./unsavedWork", async (original) => ({
  ...(await original<object>()),
  loadUnsavedWork: vi.fn(async (root: string) => {
    if (disk.work[root] === "offline") throw "not connected";
    return disk.work[root] ?? null;
  }),
}));

import { BranchPullRequest } from "../bridge/commands";
import { byRisk, checkCopy, losesNothing, mergedNote, riskPills, unchangedSince, type CopyCheck } from "./copyCheck";
import type { OnlyHere, UnsavedWork } from "./unsavedWork";

const work = (only: Partial<OnlyHere> = {}, more: Partial<UnsavedWork> = {}): UnsavedWork => ({
  changed: 0,
  untracked: 0,
  unpushed: 0,
  base: null,
  onlyHere: { commits: 0, offHead: 0, stashes: 0, head: "abc", ignored: [], ...only },
  ...more,
});
const merged = (more: Partial<PullRequestInfo> = {}) => ({ number: 41, state: "MERGED", headMerged: true, ...more });
const copy = (name: string) => ({ name, root: `/${name}`, parentName: "app" }) as ProjectInfo;

beforeEach(() => {
  disk.work = {};
  disk.pr = {};
  vi.mocked(BranchPullRequest).mockClear();
});

describe("checkCopy", () => {
  it("asks for a pull request only when it could answer for a commit", async () => {
    disk.work["/a"] = work();
    expect(await checkCopy("/a")).toEqual({ work: work(), merged: null });
    expect(BranchPullRequest).not.toHaveBeenCalled();
    await checkCopy("/a", { expectMerged: true });
    expect(BranchPullRequest).toHaveBeenCalledTimes(1);
  });

  it("tells what's in the folder before the pull request is found", async () => {
    disk.work["/a"] = work({ commits: 4 }, { changed: 1 });
    disk.pr["/a"] = merged();
    const heard: CopyCheck[] = [];
    const check = await checkCopy("/a", { onWork: (c) => heard.push(c) });
    expect(heard).toHaveLength(1);
    expect(riskPills(heard[0])).toEqual(["1 uncommitted file"]);
    expect(check.merged?.number).toBe(41);
  });

  it("keeps the commits at risk unless the pull request holds every one of them", async () => {
    disk.work["/a"] = work({ commits: 4 });
    for (const pr of [null, "offline", merged({ headMerged: false }), merged({ headMerged: undefined }), merged({ state: "OPEN" })]) {
      disk.pr["/a"] = pr;
      const check = await checkCopy("/a");
      expect(riskPills(check)).toEqual(["4 commits found nowhere else"]);
      expect(mergedNote(check)).toBeNull();
      expect(losesNothing(check)).toBe(false);
    }
  });
});

describe("a merged copy", () => {
  const note = async (w: UnsavedWork, pr = merged()) => {
    disk.work["/a"] = w;
    disk.pr["/a"] = pr;
    const check = await checkCopy("/a");
    return [mergedNote(check), losesNothing(check)];
  };

  it("loses nothing when its pull request has all of its commits", async () => {
    expect(await note(work({ commits: 4 }))).toEqual([
      "Pull request #41 is merged with all 4 commits. Nothing is lost.",
      true,
    ]);
    expect((await note(work({ commits: 1 }), merged({ host: "gitlab" })))[0]).toBe(
      "Merge request !41 is merged with its commit. Nothing is lost.",
    );
  });

  it("says no more than that with something else left in the copy", async () => {
    const plain = ["Pull request #41 is merged with all 4 commits.", false];
    expect(await note(work({ commits: 4 }, { changed: 1 }))).toEqual(plain);
    expect(await note(work({ commits: 4 }, { untracked: 1 }))).toEqual(plain);
    expect(await note(work({ commits: 4, stashes: 1 }))).toEqual(plain);
    expect(await note(work({ commits: 5, offHead: 1 }))).toEqual(plain);
  });

  it("doesn't promise anything for a computer that can't tell what else is in it", async () => {
    expect(await note(work({}, { unpushed: 4, onlyHere: undefined }))).toEqual([
      "Pull request #41 is merged with all 4 commits.",
      false,
    ]);
    expect((await note(work({ commits: 4, head: undefined })))[1]).toBe(false);
    expect((await note(work({ commits: 4, ignored: undefined })))[1]).toBe(false);
  });
});

describe("losesNothing", () => {
  it("is false for a copy that couldn't be read, or isn't yet", async () => {
    disk.work["/a"] = "offline";
    const check = await checkCopy("/a", { expectMerged: true });
    expect(check.failed).toBe(true);
    expect(losesNothing(check)).toBe(false);
    expect(losesNothing(undefined)).toBe(false);
    expect(losesNothing({ work: work(), merged: undefined })).toBe(false);
  });
});

describe("byRisk", () => {
  const [a, b, c, d] = ["a", "b", "c", "d"].map(copy);
  const clean: CopyCheck = { work: work(), merged: null };
  const dirty: CopyCheck = { work: work({}, { changed: 3 }), merged: null };

  it("puts copies with work to lose first, then the unread ones, else in order", () => {
    const checks = new Map([
      ["/a", clean],
      ["/b", { work: null, merged: null, failed: true }],
      ["/c", dirty],
      ["/d", dirty],
    ]);
    expect(byRisk([a, b, c, d], checks)).toEqual({ copies: [c, d, b, a], checked: true });
  });

  it("moves nothing until every copy has been checked", () => {
    expect(byRisk([a, b], new Map([["/b", dirty]]))).toEqual({ copies: [a, b], checked: false });
    const looking = new Map<string, CopyCheck>([["/a", { work: work({ commits: 1 }), merged: undefined }], ["/b", dirty]]);
    expect(byRisk([a, b], looking)).toEqual({ copies: [a, b], checked: false });
  });
});

describe("unchangedSince", () => {
  const checks = new Map<string, CopyCheck>([["/a", { work: work(), merged: { number: 41 } as never }]]);

  it("notices a new file, a new commit and a copy it can't read", async () => {
    disk.work["/a"] = work();
    expect(await unchangedSince([copy("a")], checks)).toBe(true);
    disk.work["/a"] = work({}, { untracked: 1 });
    expect(await unchangedSince([copy("a")], checks)).toBe(false);
    disk.work["/a"] = work({ head: "def" });
    expect(await unchangedSince([copy("a")], checks)).toBe(false);
    disk.work["/a"] = "offline";
    expect(await unchangedSince([copy("a")], checks)).toBe(false);
  });
});
