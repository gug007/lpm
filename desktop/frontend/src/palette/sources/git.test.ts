import { describe, expect, it, vi } from "vitest";
import { flatRows, searchPalette } from "../search";
import type { PaletteItem } from "../types";
import { forgeWords } from "../../gitForge";
import type { PullRequestInfo } from "../../types";
import { gitItems, type GitActs, type GitState, type PullsState } from "./git";

const project = { name: "web", label: "Web", root: "/w" };
const git = (patch: Partial<GitState> = {}): GitState => ({
  branch: "main",
  detached: false,
  uncommitted: 0,
  ahead: 0,
  behind: 0,
  hasUpstream: true,
  hasRemote: true,
  diff: null,
  ...patch,
});
const acts = (): GitActs => ({ commit: vi.fn(), push: vi.fn(), pull: vi.fn(), sync: vi.fn(), switchBranch: vi.fn(), openPr: vi.fn(), createPr: vi.fn(), pulls: vi.fn() });
const titles = (state: GitState) => gitItems(project, state, acts()).map((i) => i.title);

describe("gitItems", () => {
  it("offers what the branch has to do", () => {
    const state = git({ uncommitted: 3, ahead: 2, diff: { files: 3, linesAdded: 13, linesRemoved: 2 } });
    expect(titles(state)).toEqual(["Commit changes…", "Push 2 commits", "Pull", "Switch branch…"]);
    expect(gitItems(project, state, acts())[0].detail).toBe("3 files, +13 −2");
  });

  it("leaves out Commit and Push with nothing to commit or push", () => {
    expect(titles(git({ behind: 1 }))).toEqual(["Pull 1 commit", "Switch branch…"]);
  });

  it("pulls before pushing when the branch has both", () => {
    const a = acts();
    const state = git({ ahead: 1, behind: 3 });
    const sync = gitItems(project, state, a)[0];
    expect(sync.title).toBe("Pull 3 commits, then push 1");
    sync.open.run();
    expect(a.sync).toHaveBeenCalledWith(project, state);
  });

  it("pushes a branch the remote doesn't have yet, but not a detached commit", () => {
    expect(titles(git({ hasUpstream: false }))).toEqual(["Push this branch", "Switch branch…"]);
    expect(titles(git({ hasUpstream: false, detached: true }))).toEqual(["Switch branch…"]);
  });

  it("comes before a setting that matches as well", () => {
    const setting: PaletteItem = {
      id: "setting:commit",
      kind: "setting",
      title: "Commit messages",
      open: { label: "Open", run: vi.fn() },
    };
    const groups = searchPalette([setting, ...gitItems(project, git({ uncommitted: 1 }), acts())], "com", "all");
    expect(groups.map((g) => g.title)).toEqual(["Git", "Settings"]);
  });
});

describe("gitItems, pull requests", () => {
  const pr = { number: 42, title: "Add a trial", url: "https://x/pull/42", state: "OPEN" } as PullRequestInfo;
  const pulls = (patch: Partial<PullsState> = {}): PullsState => ({ words: forgeWords("github"), pr, waiting: 3, ...patch });
  const settings: PaletteItem[] = ["Pull request instructions", "Write PR descriptions on open", "Projects"].map((title) => ({
    id: `setting:${title}`,
    kind: "setting",
    title,
    open: { label: "Open", run: vi.fn() },
  }));
  const found = (query: string, state = pulls(), a = acts()) =>
    flatRows(searchPalette([...settings, ...gitItems(project, git({ behind: 2 }), a, state)], query, "all"));
  const first = (query: string, n: number, state = pulls()) => found(query, state).slice(0, n).map((r) => r.item.title);

  it("finds the branch's own and the list ahead of the settings", () => {
    for (const query of ["pr", "PR", "pull req", "pull request"]) {
      expect(first(query, 2)).toEqual(["Open pull request #42", "Pull requests"]);
    }
    expect(found("pull req")[1].item.detail).toBe("3 waiting for your review");
    const marked = found("pr")[0];
    expect(marked.ranges).toEqual([]);
  });

  it("still pulls for the word pull", () => {
    expect(first("pull", 1)).toEqual(["Pull 2 commits"]);
  });

  it("creates one when the branch has none, and offers neither before anyone looked", () => {
    const a = acts();
    const rows = found("pr", pulls({ pr: null, waiting: 0 }), a);
    expect(rows.slice(0, 2).map((r) => [r.item.title, r.item.detail])).toEqual([
      ["Create pull request…", "main"],
      ["Pull requests", "Web"],
    ]);
    rows[0].item.open.run();
    expect(a.createPr).toHaveBeenCalledWith(project);
    rows[1].item.open.run();
    expect(a.pulls).toHaveBeenCalledWith(project);
    expect(gitItems(project, git(), acts(), pulls({ pr: undefined })).map((i) => i.id)).not.toContain("git:create-pr");
  });

  it("says merge request on GitLab, and nothing without a remote", () => {
    const lab = pulls({ words: forgeWords("gitlab"), pr: { ...pr, host: "gitlab" } });
    expect(first("mr", 2, lab)).toEqual(["Open merge request !42", "Merge requests"]);
    expect(titles(git({ hasUpstream: false, hasRemote: false }))).toEqual(["Switch branch…"]);
  });
});
