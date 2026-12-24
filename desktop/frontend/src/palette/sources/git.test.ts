import { describe, expect, it, vi } from "vitest";
import { searchPalette } from "../search";
import type { PaletteItem } from "../types";
import { gitItems, type GitActs, type GitState } from "./git";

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
const acts = (): GitActs => ({ commit: vi.fn(), push: vi.fn(), pull: vi.fn(), sync: vi.fn(), switchBranch: vi.fn() });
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
